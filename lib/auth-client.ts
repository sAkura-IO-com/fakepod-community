import { i18nClient } from "@better-auth/i18n/client";
import { passkeyClient } from "@better-auth/passkey/client";
import {
  emailOTPClient,
  inferAdditionalFields,
  magicLinkClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// 只能是 import type：服务端的 auth 连着数据库，值导入会进客户端 bundle
import type { auth } from "./auth";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<typeof auth>(),
    emailOTPClient(),
    magicLinkClient(),
    passkeyClient(),
    i18nClient(),
  ],
});

export const { signIn, signUp, signOut, useSession } = authClient;
