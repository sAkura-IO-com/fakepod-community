import type { OAuth2Tokens } from "better-auth/oauth2";
import type { GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  return EMAIL_PATTERN.test(email) ? email : null;
}

type GiteeEmail = {
  email?: unknown;
  state?: unknown;
  scope?: unknown;
};

/**
 * Gitee 默认只返回公开邮箱；用户勾选了「访问邮箱数据」权限时，
 * 可通过 /api/v5/emails 拿到已确认的主邮箱。
 */
async function fetchGiteePrimaryEmail(accessToken: string): Promise<string | null> {
  try {
    const response = await fetch("https://gitee.com/api/v5/emails", {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;

    const emails = data as GiteeEmail[];
    const confirmed = emails.filter((item) => item?.state === "confirmed");
    const primary = confirmed.find(
      (item) => Array.isArray(item.scope) && item.scope.includes("primary"),
    );
    return (
      normalizeEmail(primary?.email) ??
      confirmed.map((item) => normalizeEmail(item?.email)).find(Boolean) ??
      null
    );
  } catch {
    return null;
  }
}

async function getGiteeUserInfo(
  tokens: OAuth2Tokens,
): Promise<GenericOAuthUserInfo | null> {
  if (!tokens.accessToken) return null;

  const response = await fetch("https://gitee.com/api/v5/user", {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${tokens.accessToken}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;

  const profile = (await response.json()) as Record<string, unknown>;
  const publicEmail = normalizeEmail(profile.email);
  const primaryEmail = publicEmail
    ? null
    : await fetchGiteePrimaryEmail(tokens.accessToken);
  const email = publicEmail ?? primaryEmail;

  const id =
    typeof profile.id === "number" || typeof profile.id === "string"
      ? String(profile.id)
      : typeof profile.login === "string"
        ? profile.login
        : null;

  const resolvedEmail =
    email ?? (id ? `gitee-${id}@users.noreply.gitee.com` : undefined);

  return {
    ...profile,
    // Better Auth 要求 OAuth 登录必须带邮箱。未公开邮箱且未授权邮箱权限时，
    // 使用与 Gitee 账号绑定的稳定占位邮箱；已绑定用户仍通过 providerId + accountId 命中。
    email: resolvedEmail,
    emailVerified: Boolean(email),
  };
}

export function createGiteeOAuthConfig({
  clientId,
  clientSecret,
}: {
  clientId: string;
  clientSecret: string;
}): GenericOAuthConfig {
  return {
    providerId: "gitee",
    name: "Gitee",
    clientId,
    clientSecret,
    authorizationUrl: "https://gitee.com/oauth/authorize",
    tokenUrl: "https://gitee.com/oauth/token",
    userInfoUrl: "https://gitee.com/api/v5/user",
    scopes: ["user_info", "emails"],
    // Gitee 未文档化支持 PKCE，使用服务端 client_secret 交换令牌
    pkce: false,
    getUserInfo: getGiteeUserInfo,
    mapProfileToUser: (profile) => ({
      image:
        typeof profile.avatar_url === "string" ? profile.avatar_url : undefined,
      name:
        typeof profile.name === "string" && profile.name.trim()
          ? profile.name
          : typeof profile.login === "string"
            ? profile.login
            : undefined,
    }),
  };
}
