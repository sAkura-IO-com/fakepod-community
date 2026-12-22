import "server-only";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { projectCategory } from "@/db/schema";
import { categoryNameKey } from "@/lib/validation";

export type CategoryOption = { id: string; name: string };

/** 社区共享分类列表，按名称排序。 */
export async function listProjectCategories(): Promise<CategoryOption[]> {
  return db
    .select({ id: projectCategory.id, name: projectCategory.name })
    .from(projectCategory)
    .orderBy(asc(projectCategory.name));
}

export async function projectCategoryExists(id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: projectCategory.id })
    .from(projectCategory)
    .where(eq(projectCategory.id, id))
    .limit(1);
  return Boolean(row);
}

async function findCategoryByKey(key: string): Promise<CategoryOption | null> {
  const [row] = await db
    .select({ id: projectCategory.id, name: projectCategory.name })
    .from(projectCategory)
    .where(eq(projectCategory.nameKey, key))
    .limit(1);
  return row ?? null;
}

/**
 * 按名称查找社区分类，不存在则创建。
 * 名称已做过归一化（trim + 连续空白合并），去重忽略大小写；并发创建撞唯一索引时回读已有行。
 */
export async function findOrCreateProjectCategory(
  name: string,
  createdBy: string | null,
): Promise<{ category: CategoryOption; created: boolean }> {
  const key = categoryNameKey(name);
  const existing = await findCategoryByKey(key);
  if (existing) return { category: existing, created: false };

  try {
    const [row] = await db
      .insert(projectCategory)
      .values({ name, nameKey: key, createdBy })
      .returning({ id: projectCategory.id, name: projectCategory.name });
    return { category: row, created: true };
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    if (e.code === "23505" || e.cause?.code === "23505") {
      const raced = await findCategoryByKey(key);
      if (raced) return { category: raced, created: false };
    }
    throw error;
  }
}
