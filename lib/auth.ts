import { i18n } from "@better-auth/i18n";
import { passkey as passkeyPlugin } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { magicLink } from "better-auth/plugins/magic-link";
import { genericOAuth } from "better-auth/plugins";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendAuthOtp, sendMagicLinkEmail } from "@/lib/email/auth-emails";

import { createGiteeOAuthConfig } from "./better-auth/gitee";
import { getPasskeyAuthenticatorSource } from "./better-auth/passkey-authenticator";
import { zhAuthErrors } from "./better-auth/zh-errors";

const githubClientId = process.env.GITHUB_CLIENT_ID;
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET;
const giteeClientId = process.env.GITEE_CLIENT_ID;
const giteeClientSecret = process.env.GITEE_CLIENT_SECRET;
const appUrl = (
  process.env.BETTER_AUTH_URL ?? "https://fakepod-s31.localhost"
).replace(/\/$/, "");

function passkeyRelyingParty(url: string) {
  try {
    const parsed = new URL(url);
    return { rpID: parsed.hostname, origin: parsed.origin };
  } catch {
    return { rpID: "localhost", origin: "http://localhost:3000" };
  }
}

const { rpID, origin: passkeyOrigin } = passkeyRelyingParty(appUrl);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
  },
  socialProviders: {
    ...(githubClientId && githubClientSecret
      ? {
          github: {
            clientId: githubClientId,
            clientSecret: githubClientSecret,
          },
        }
      : {}),
  },
  account: {
    accountLinking: {
      enabled: true,
      // 邮箱相同也不自动合并，必须先用已有方式登录再到 /profile 主动绑定
      disableImplicitLinking: true,
      // 允许已登录用户绑定不同邮箱的 GitHub 账号，绑定后仍通过 providerId + accountId 关联
      allowDifferentEmails: true,
      // Gitee 不返回邮箱验证状态，主动绑定场景需标记为可信提供方
      trustedProviders: ["gitee"],
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        input: false,
      },
    },
  },
  onAPIError: {
    errorURL: `${appUrl}/login`,
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      storeOTP: "hashed",
      overrideDefaultEmailVerification: true,
      sendVerificationOnSignUp: true,
      changeEmail: { enabled: true },
      async sendVerificationOTP({ email, otp, type }) {
        await sendAuthOtp({ email, otp, type });
      },
    }),
    magicLink({
      expiresIn: 60 * 10,
      storeToken: "hashed",
      async sendMagicLink({ email, url }) {
        await sendMagicLinkEmail({ email, url });
      },
    }),
    passkeyPlugin({
      rpName: "FAKE POD NANO",
      rpID,
      origin: passkeyOrigin,
      registration: {
        afterVerification: async ({ verification }) => {
          const name = getPasskeyAuthenticatorSource(
            verification.registrationInfo?.aaguid,
          );
          return name ? { name } : undefined;
        },
      },
    }),
    i18n({
      defaultLocale: "zh",
      translations: { zh: zhAuthErrors },
    }),
    ...(giteeClientId && giteeClientSecret
      ? [
          genericOAuth({
            config: [
              createGiteeOAuthConfig({
                clientId: giteeClientId,
                clientSecret: giteeClientSecret,
              }),
            ],
          }),
        ]
      : []),
    // 必须放最后，否则会被其它插件覆盖 cookie
    nextCookies(),
  ],
});
