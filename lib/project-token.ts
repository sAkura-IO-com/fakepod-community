import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { project, projectCategory, projectToken } from "@/db/schema";

export const PROJECT_TOKEN_PREFIX = "fpt_";
export const MAX_PROJECT_TOKENS = 20;

/** 生成项目级 CI 令牌；明文只返回一次，库里只存 SHA-256 哈希与前 12 位前缀。 */
export function generateProjectToken() {
  const token = `${PROJECT_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
  return {
    token,
    tokenHash: hashProjectToken(token),
    tokenPrefix: token.slice(0, 12),
  };
}

export function hashProjectToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization")?.trim();
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() || null;
}

export type ProjectTokenAuth =
  | {
      ok: true;
      tokenId: string;
      project: {
        id: string;
        title: string;
        summary: string;
        readme: string;
        repoUrl: string;
        categoryId: string | null;
        categoryName: string | null;
        updatedAt: Date;
      };
    }
  | { ok: false; status: 401; error: string };

const LAST_USED_UPDATE_INTERVAL_MS = 60_000;

/**
 * 校验 `Authorization: Bearer <token>`，得到令牌绑定的项目。
 * 令牌只授予该项目发布固件的权限，不代表任何用户会话。
 */
export async function authenticateProjectToken(
  request: Request,
): Promise<ProjectTokenAuth> {
  const token = readBearerToken(request);
  if (!token || !token.startsWith(PROJECT_TOKEN_PREFIX) || token.length < 20) {
    return {
      ok: false,
      status: 401,
      error: "缺少有效的项目令牌（Authorization: Bearer ***）",
    };
  }

  const [row] = await db
    .select({
      tokenId: projectToken.id,
      lastUsedAt: projectToken.lastUsedAt,
      projectId: project.id,
      title: project.title,
      summary: project.summary,
      readme: project.readme,
      repoUrl: project.repoUrl,
      categoryId: project.categoryId,
      categoryName: projectCategory.name,
      updatedAt: project.updatedAt,
    })
    .from(projectToken)
    .innerJoin(project, eq(project.id, projectToken.projectId))
    .leftJoin(projectCategory, eq(projectCategory.id, project.categoryId))
    .where(eq(projectToken.tokenHash, hashProjectToken(token)))
    .limit(1);
  if (!row) return { ok: false, status: 401, error: "令牌无效或已撤销" };

  const now = new Date();
  if (
    !row.lastUsedAt ||
    now.getTime() - row.lastUsedAt.getTime() > LAST_USED_UPDATE_INTERVAL_MS
  ) {
    await db
      .update(projectToken)
      .set({ lastUsedAt: now })
      .where(eq(projectToken.id, row.tokenId));
  }

  return {
    ok: true,
    tokenId: row.tokenId,
    project: {
      id: row.projectId,
      title: row.title,
      summary: row.summary,
      readme: row.readme,
      repoUrl: row.repoUrl,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      updatedAt: row.updatedAt,
    },
  };
}
