"use server";

import { revalidatePath } from "next/cache";
import { count, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { project, projectToken } from "@/db/schema";
import {
  generateProjectToken,
  MAX_PROJECT_TOKENS,
} from "@/lib/project-token";
import { canManageProject, getSession } from "@/lib/session";

type ActionError = { ok: false; error: string };

function fail(error: string): ActionError {
  return { ok: false, error };
}

const nameSchema = z
  .string()
  .trim()
  .min(1, "请输入令牌名称")
  .max(60, "令牌名称最多 60 个字符");

async function loadProjectForManage(id: string) {
  const session = await getSession();
  if (!session) return { ok: false, error: "请先登录" } as const;
  const [row] = await db
    .select()
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  if (!row) return { ok: false, error: "项目不存在" } as const;
  if (!canManageProject(session, row)) {
    return { ok: false, error: "没有权限" } as const;
  }
  return { ok: true, session, project: row } as const;
}

function revalidateTokens(projectId: string) {
  revalidatePath(`/projects/${projectId}/tokens`);
}

export type CreatedProjectToken = {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  token: string;
};

/** 创建项目级 CI 令牌；明文 token 只在本次返回值里出现。 */
export async function createProjectToken(
  projectId: string,
  name: string,
): Promise<{ ok: true; token: CreatedProjectToken } | ActionError> {
  if (!z.uuid().safeParse(projectId).success) return fail("项目不存在");
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "令牌名称不合法");
  }

  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const [existing] = await db
    .select({ value: count() })
    .from(projectToken)
    .where(eq(projectToken.projectId, projectId));
  if (Number(existing?.value ?? 0) >= MAX_PROJECT_TOKENS) {
    return fail(`每个项目最多 ${MAX_PROJECT_TOKENS} 个令牌`);
  }

  const generated = generateProjectToken();
  const [row] = await db
    .insert(projectToken)
    .values({
      projectId,
      name: parsed.data,
      tokenHash: generated.tokenHash,
      tokenPrefix: generated.tokenPrefix,
      createdBy: found.session.user.id,
    })
    .returning({
      id: projectToken.id,
      name: projectToken.name,
      tokenPrefix: projectToken.tokenPrefix,
      createdAt: projectToken.createdAt,
    });
  revalidateTokens(projectId);
  return {
    ok: true,
    token: {
      id: row.id,
      name: row.name,
      tokenPrefix: row.tokenPrefix,
      createdAt: row.createdAt.toISOString(),
      token: generated.token,
    },
  };
}

/** 撤销（删除）项目令牌，立即失效。 */
export async function deleteProjectToken(
  id: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(id).success) return fail("令牌不存在");

  const [row] = await db
    .select({ id: projectToken.id, projectId: projectToken.projectId })
    .from(projectToken)
    .where(eq(projectToken.id, id))
    .limit(1);
  if (!row) return fail("令牌不存在");

  const found = await loadProjectForManage(row.projectId);
  if (!found.ok) return fail(found.error);

  await db.delete(projectToken).where(eq(projectToken.id, id));
  revalidateTokens(row.projectId);
  return { ok: true };
}
