"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { firmware, project, projectAttachment, projectImage, user } from "@/db/schema";
import { revalidateProjectContent } from "@/lib/revalidate";
import { getSession } from "@/lib/session";
import { deleteObject, listObjects } from "@/lib/storage";

type ActionError = { ok: false; error: string };

function fail(error: string): ActionError {
  return { ok: false, error };
}

async function requireAdminSession() {
  const session = await getSession();
  if (!session) return { ok: false, adminId: null } as const;
  if (session.user.role !== "admin") return { ok: false, adminId: null } as const;
  return { ok: true, adminId: session.user.id } as const;
}

function revalidateAdmin() {
  revalidatePath("/admin/users");
  revalidateProjectContent(undefined, "action");
}

export async function setUserRole(
  userId: string,
  role: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(userId).success && !z.string().min(1).safeParse(userId).success) {
    return fail("用户不存在");
  }
  const parsed = z.enum(["user", "admin"]).safeParse(role);
  if (!parsed.success) return fail("角色不合法");
  const auth = await requireAdminSession();
  if (!auth.ok) return fail("没有权限");
  if (userId === auth.adminId && parsed.data === "user") {
    return fail("不能取消自己的管理员身份");
  }

  const updated = await db
    .update(user)
    .set({ role: parsed.data, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ id: user.id });
  if (updated.length === 0) return fail("用户不存在");
  revalidateAdmin();
  return { ok: true };
}

export async function deleteUserById(
  userId: string,
): Promise<{ ok: true } | ActionError> {
  const auth = await requireAdminSession();
  if (!auth.ok) return fail("没有权限");
  if (userId === auth.adminId) return fail("不能删除自己");

  const [firmwareFiles, imageFiles, attachmentFiles, ownedProjects] =
    await Promise.all([
      db
        .select({ storageKey: firmware.storageKey })
        .from(firmware)
        .innerJoin(project, eq(project.id, firmware.projectId))
        .where(eq(project.ownerId, userId)),
      db
        .select({ storageKey: projectImage.storageKey })
        .from(projectImage)
        .innerJoin(project, eq(project.id, projectImage.projectId))
        .where(eq(project.ownerId, userId)),
      db
        .select({ storageKey: projectAttachment.storageKey })
        .from(projectAttachment)
        .innerJoin(project, eq(project.id, projectAttachment.projectId))
        .where(eq(project.ownerId, userId)),
      db
        .select({ id: project.id })
        .from(project)
        .where(eq(project.ownerId, userId)),
    ]);

  const deleted = await db
    .delete(user)
    .where(eq(user.id, userId))
    .returning({ id: user.id });
  if (deleted.length === 0) return fail("用户不存在");
  await Promise.allSettled(
    [
      ...firmwareFiles,
      ...imageFiles,
      ...attachmentFiles,
    ]
      .map((f) => f.storageKey)
      .concat(ownedProjects.map((p) => `covers/${p.id}.webp`))
      .map((key) => deleteObject(key)),
  );
  revalidateAdmin();
  return { ok: true };
}

export async function deleteStoredObject(
  key: string,
): Promise<{ ok: true } | ActionError> {
  const auth = await requireAdminSession();
  if (!auth.ok) return fail("没有权限");
  if (!key.trim() || key.length > 300) return fail("对象不存在");

  await Promise.all([
    db.delete(firmware).where(eq(firmware.storageKey, key)),
    db.delete(projectImage).where(eq(projectImage.storageKey, key)),
    db.delete(projectAttachment).where(eq(projectAttachment.storageKey, key)),
  ]);
  const coverMatch = /^covers\/([0-9a-f-]{36})\.webp$/i.exec(key.trim());
  if (coverMatch && z.uuid().safeParse(coverMatch[1]).success) {
    await db
      .update(project)
      .set({ coverUrl: null, updatedAt: new Date() })
      .where(eq(project.id, coverMatch[1]));
  }
  await deleteObject(key);
  revalidateAdmin();
  return { ok: true };
}

/** 清理 R2 中没有对应数据库记录的固件 / 画廊对象；头像对象不在此处理。 */
export async function cleanupOrphanStorageObjects(): Promise<
  { ok: true; deleted: number; freedBytes: number } | ActionError
> {
  const auth = await requireAdminSession();
  if (!auth.ok) return fail("没有权限");

  const [objects, firmwareRows, imageRows, attachmentRows, coverRows] =
    await Promise.all([
      listObjects(),
      db.select({ storageKey: firmware.storageKey }).from(firmware),
      db.select({ storageKey: projectImage.storageKey }).from(projectImage),
      db
        .select({ storageKey: projectAttachment.storageKey })
        .from(projectAttachment),
      db
        .select({ id: project.id })
        .from(project)
        .where(sql`${project.coverUrl} is not null`),
    ]);
  const linkedKeys = new Set([
    ...firmwareRows.map((row) => row.storageKey),
    ...imageRows.map((row) => row.storageKey),
    ...attachmentRows.map((row) => row.storageKey),
    ...coverRows.map((row) => `covers/${row.id}.webp`),
  ]);
  const orphans = objects.filter(
    (object) =>
      (object.key.startsWith("firmware/") ||
        object.key.startsWith("gallery/") ||
        object.key.startsWith("covers/") ||
        object.key.startsWith("attachments/")) &&
      !linkedKeys.has(object.key),
  );

  const results = await Promise.allSettled(
    orphans.map(async (object) => {
      await deleteObject(object.key);
      return object.size;
    }),
  );
  let deleted = 0;
  let freedBytes = 0;
  for (const result of results) {
    if (result.status === "fulfilled") {
      deleted += 1;
      freedBytes += result.value;
    }
  }
  revalidateAdmin();
  return { ok: true, deleted, freedBytes };
}
