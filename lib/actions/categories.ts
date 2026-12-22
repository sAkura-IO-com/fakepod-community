"use server";

import { findOrCreateProjectCategory, type CategoryOption } from "@/lib/categories";
import { getSession } from "@/lib/session";
import { categoryNameSchema } from "@/lib/validation";

export type CreateCategoryResult =
  | { ok: true; category: CategoryOption; created: boolean }
  | { ok: false; error: string };

/** 新建或复用社区共享的硬件分类（需要登录；同名忽略大小写，已存在时直接返回已有分类）。 */
export async function createProjectCategory(
  input: unknown,
): Promise<CreateCategoryResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "请先登录" };
  const parsed = categoryNameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "分类名称不合法",
    };
  }

  const result = await findOrCreateProjectCategory(
    parsed.data,
    session.user.id,
  );
  return { ok: true, ...result };
}
