"use server";

import { and, count, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { firmware, project, projectAttachment, projectImage } from "@/db/schema";
import { projectCategoryExists } from "@/lib/categories";
import { canManageProject, getSession } from "@/lib/session";
import { revalidateProjectContent } from "@/lib/revalidate";
import { fetchRepositoryInfo as fetchRepositoryInfoFromRemote } from "@/lib/repository";
import { deleteObject, objectExists, presignUpload } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  firmwareMetaSchema,
  IMAGE_MIME_BY_EXTENSION,
  isFirmwareArchiveFileName,
  MAX_ATTACHMENT_BYTES,
  MAX_FIRMWARE_BYTES,
  MAX_GALLERY_IMAGE_BYTES,
  MAX_GALLERY_IMAGES,
  MAX_PROJECT_ATTACHMENTS,
  MAX_PROJECT_COVER_BYTES,
  projectInputSchema,
} from "@/lib/validation";

type ActionError = { ok: false; error: string };

function fail(error: string): ActionError {
  return { ok: false, error };
}

function firstError(error: z.ZodError): ActionError {
  return fail(error.issues[0]?.message ?? "输入不合法");
}

async function cleanupUploadedObject(storageKey: string) {
  try {
    await deleteObject(storageKey);
  } catch (error) {
    console.error(`清理未登记的上传对象失败：${storageKey}`, error);
  }
}

type ManagedProject =
  | { ok: false; error: string }
  | { ok: true; project: typeof project.$inferSelect };

async function loadProjectForManage(id: string): Promise<ManagedProject> {
  const session = await getSession();
  if (!session) return { ok: false, error: "请先登录" };
  const [row] = await db
    .select()
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  if (!row) return { ok: false, error: "项目不存在" };
  if (!canManageProject(session, row)) {
    return { ok: false, error: "没有权限" };
  }
  return { ok: true, project: row };
}

function revalidateProject(projectId: string) {
  revalidateProjectContent(projectId, "action");
}

/** 从 GitHub / Gitee 仓库读取名称、简介与 README，供新建/编辑项目表单自动填充。 */
export async function fetchRepositoryInfo(
  input: unknown,
): Promise<
  | {
      ok: true;
      repoUrl: string;
      title: string;
      summary: string;
      readme: string;
    }
  | ActionError
> {
  const session = await getSession();
  if (!session) return fail("请先登录");
  if (typeof input !== "string") return fail("请输入仓库链接");
  if (input.trim().length > 300) return fail("仓库链接最多 300 个字符");

  const result = await fetchRepositoryInfoFromRemote(input);
  if (!result.ok) return fail(result.error);
  return { ok: true, ...result.data };
}

export async function createProject(
  input: unknown,
): Promise<{ ok: true; id: string } | ActionError> {
  const session = await getSession();
  if (!session) return fail("请先登录");
  const parsed = projectInputSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  if (
    parsed.data.categoryId &&
    !(await projectCategoryExists(parsed.data.categoryId))
  ) {
    return fail("分类不存在");
  }

  const [row] = await db
    .insert(project)
    .values({ ownerId: session.user.id, ...parsed.data })
    .returning({ id: project.id });
  revalidateProject(row.id);
  return { ok: true, id: row.id };
}

export async function updateProject(
  id: string,
  input: unknown,
): Promise<{ ok: true } | ActionError> {
  const parsed = projectInputSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  if (!z.uuid().safeParse(id).success) return fail("项目不存在");
  const found = await loadProjectForManage(id);
  if (!found.ok) return fail(found.error);
  if (
    parsed.data.categoryId &&
    parsed.data.categoryId !== found.project.categoryId &&
    !(await projectCategoryExists(parsed.data.categoryId))
  ) {
    return fail("分类不存在");
  }

  await db
    .update(project)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(project.id, id));
  revalidateProject(id);
  return { ok: true };
}

export async function deleteProject(
  id: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(id).success) return fail("项目不存在");
  const found = await loadProjectForManage(id);
  if (!found.ok) return fail(found.error);

  const [firmwareFiles, imageFiles, attachmentFiles] = await Promise.all([
    db
      .select({ storageKey: firmware.storageKey })
      .from(firmware)
      .where(eq(firmware.projectId, id)),
    db
      .select({ storageKey: projectImage.storageKey })
      .from(projectImage)
      .where(eq(projectImage.projectId, id)),
    db
      .select({ storageKey: projectAttachment.storageKey })
      .from(projectAttachment)
      .where(eq(projectAttachment.projectId, id)),
  ]);
  await db.delete(project).where(eq(project.id, id));
  const deletedObjects = [
    ...firmwareFiles,
    ...imageFiles,
    ...attachmentFiles,
  ].map((f) => f.storageKey);
  deletedObjects.push(projectCoverKey(id));
  await Promise.allSettled(deletedObjects.map((key) => deleteObject(key)));
  revalidateProject(id);
  return { ok: true };
}

function projectCoverKey(projectId: string): string {
  return `covers/${projectId}.webp`;
}

const uploadRequestSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_FIRMWARE_BYTES),
});

export async function requestFirmwareUpload(
  input: unknown,
): Promise<{ ok: true; key: string; uploadUrl: string } | ActionError> {
  const parsed = uploadRequestSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileName } = parsed.data;
  if (!isFirmwareArchiveFileName(fileName)) {
    return fail("只支持 .tar.gz 固件压缩包");
  }
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const quota = await checkStorageQuota(projectId, parsed.data.fileSize);
  if (!quota.ok) return fail(quota.error);

  const key = `firmware/${projectId}/${crypto.randomUUID()}.tar.gz`;
  try {
    const uploadUrl = await presignUpload(key, "application/octet-stream");
    return { ok: true, key, uploadUrl };
  } catch (error) {
    console.error(error);
    return fail("无法生成上传地址");
  }
}

const createFirmwareSchema = firmwareMetaSchema.extend({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_FIRMWARE_BYTES),
  storageKey: z.string().trim().min(1).max(300),
});

export async function createFirmware(
  input: unknown,
): Promise<{ ok: true; id: string } | ActionError> {
  const parsed = createFirmwareSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, storageKey } = parsed.data;
  if (!isFirmwareArchiveFileName(parsed.data.fileName)) {
    return fail("只支持 .tar.gz 固件压缩包");
  }
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);
  if (!storageKey.startsWith(`firmware/${projectId}/`)) {
    return fail("存储路径不合法");
  }
  if (!isFirmwareArchiveFileName(storageKey)) {
    return fail("存储路径不合法");
  }

  const exists = await objectExists(storageKey, parsed.data.fileSize);
  if (!exists) return fail("固件文件未上传完成");

  const [duplicate] = await db
    .select({ id: firmware.id })
    .from(firmware)
    .where(
      and(
        eq(firmware.projectId, projectId),
        eq(firmware.version, parsed.data.version),
      ),
    )
    .limit(1);
  if (duplicate) {
    await cleanupUploadedObject(storageKey);
    return fail("该版本号已存在");
  }

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(storageKey);
    return fail(quota.error);
  }

  let row: { id: string };
  try {
    [row] = await db
      .insert(firmware)
      .values({
        projectId,
        version: parsed.data.version,
        notes: parsed.data.notes,
        fileName: parsed.data.fileName,
        fileSize: parsed.data.fileSize,
        storageKey,
        flashAddress: parsed.data.flashAddress,
      })
      .returning({ id: firmware.id });
  } catch (error) {
    await cleanupUploadedObject(storageKey);
    const e = error as { code?: string; cause?: { code?: string } };
    if (e.code === "23505" || e.cause?.code === "23505") {
      return fail("该版本号已存在");
    }
    throw error;
  }
  await db
    .update(project)
    .set({ updatedAt: new Date() })
    .where(eq(project.id, projectId));
  revalidateProject(projectId);
  return { ok: true, id: row.id };
}

export async function updateFirmware(
  id: string,
  input: unknown,
): Promise<{ ok: true } | ActionError> {
  const parsed = firmwareMetaSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  if (!z.uuid().safeParse(id).success) return fail("固件不存在");

  const [row] = await db
    .select({ id: firmware.id, projectId: firmware.projectId })
    .from(firmware)
    .where(eq(firmware.id, id))
    .limit(1);
  if (!row) return fail("固件不存在");
  const found = await loadProjectForManage(row.projectId);
  if (!found.ok) return fail(found.error);

  await db.update(firmware).set(parsed.data).where(eq(firmware.id, id));
  await db
    .update(project)
    .set({ updatedAt: new Date() })
    .where(eq(project.id, row.projectId));
  revalidateProject(row.projectId);
  return { ok: true };
}

export async function deleteFirmware(
  id: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(id).success) return fail("固件不存在");
  const [row] = await db
    .select({
      id: firmware.id,
      projectId: firmware.projectId,
      storageKey: firmware.storageKey,
    })
    .from(firmware)
    .where(eq(firmware.id, id))
    .limit(1);
  if (!row) return fail("固件不存在");
  const found = await loadProjectForManage(row.projectId);
  if (!found.ok) return fail(found.error);

  await db.delete(firmware).where(eq(firmware.id, id));
  await Promise.allSettled([deleteObject(row.storageKey)]);
  revalidateProject(row.projectId);
  return { ok: true };
}

function imageExtension(fileName: string): string | null {
  const ext = fileName.trim().toLowerCase().split(".").pop() ?? "";
  return IMAGE_MIME_BY_EXTENSION[ext] ? ext : null;
}

const imageUploadRequestSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_GALLERY_IMAGE_BYTES),
});

export async function requestProjectImageUpload(
  input: unknown,
): Promise<
  { ok: true; key: string; uploadUrl: string; contentType: string } | ActionError
> {
  const parsed = imageUploadRequestSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileName, fileSize } = parsed.data;
  const ext = imageExtension(fileName);
  if (!ext) return fail("只支持 JPG / PNG / WebP / GIF / AVIF 图片");
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const existing = await db
    .select({ value: count() })
    .from(projectImage)
    .where(eq(projectImage.projectId, projectId));
  if (Number(existing[0]?.value ?? 0) >= MAX_GALLERY_IMAGES) {
    return fail(`画廊最多 ${MAX_GALLERY_IMAGES} 张图片`);
  }

  const quota = await checkStorageQuota(projectId, fileSize);
  if (!quota.ok) return fail(quota.error);

  const contentType = IMAGE_MIME_BY_EXTENSION[ext];
  const key = `gallery/${projectId}/${crypto.randomUUID()}.${ext}`;
  try {
    const uploadUrl = await presignUpload(key, contentType);
    return { ok: true, key, uploadUrl, contentType };
  } catch (error) {
    console.error(error);
    return fail("无法生成上传地址");
  }
}

const createProjectImageSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_GALLERY_IMAGE_BYTES),
  storageKey: z.string().trim().min(1).max(300),
});

export async function createProjectImage(
  input: unknown,
): Promise<{ ok: true; id: string } | ActionError> {
  const parsed = createProjectImageSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileName, storageKey } = parsed.data;
  const ext = imageExtension(fileName);
  if (!ext) return fail("只支持 JPG / PNG / WebP / GIF / AVIF 图片");
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);
  if (!storageKey.startsWith(`gallery/${projectId}/`)) {
    return fail("存储路径不合法");
  }

  const exists = await objectExists(storageKey, parsed.data.fileSize);
  if (!exists) return fail("图片未上传完成");

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(storageKey);
    return fail(quota.error);
  }

  let row: { id: string };
  try {
    [row] = await db
      .insert(projectImage)
      .values({
        projectId,
        storageKey,
        fileName,
        fileSize: parsed.data.fileSize,
        mimeType: IMAGE_MIME_BY_EXTENSION[ext],
      })
      .returning({ id: projectImage.id });
  } catch (error) {
    await cleanupUploadedObject(storageKey);
    throw error;
  }
  await db
    .update(project)
    .set({ updatedAt: new Date() })
    .where(eq(project.id, projectId));
  revalidateProject(projectId);
  return { ok: true, id: row.id };
}

export async function deleteProjectImage(
  id: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(id).success) return fail("图片不存在");
  const [row] = await db
    .select({
      id: projectImage.id,
      projectId: projectImage.projectId,
      storageKey: projectImage.storageKey,
    })
    .from(projectImage)
    .where(eq(projectImage.id, id))
    .limit(1);
  if (!row) return fail("图片不存在");
  const found = await loadProjectForManage(row.projectId);
  if (!found.ok) return fail(found.error);

  await db.delete(projectImage).where(eq(projectImage.id, id));
  await Promise.allSettled([deleteObject(row.storageKey)]);
  revalidateProject(row.projectId);
  return { ok: true };
}

const coverUploadRequestSchema = z.object({
  projectId: z.uuid(),
  fileSize: z.number().int().positive().max(MAX_PROJECT_COVER_BYTES),
});

/** 为项目封面图片（压缩后的 WebP）签发预签名上传地址。 */
export async function requestProjectCoverUpload(
  input: unknown,
): Promise<{ ok: true; uploadUrl: string; contentType: string } | ActionError> {
  const parsed = coverUploadRequestSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileSize } = parsed.data;
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const quota = await checkStorageQuota(projectId, fileSize);
  if (!quota.ok) return fail(quota.error);

  try {
    const uploadUrl = await presignUpload(projectCoverKey(projectId), "image/webp");
    return { ok: true, uploadUrl, contentType: "image/webp" };
  } catch (error) {
    console.error(error);
    return fail("无法生成上传地址");
  }
}

const setProjectCoverSchema = z.object({
  projectId: z.uuid(),
  fileSize: z.number().int().positive().max(MAX_PROJECT_COVER_BYTES),
});

/** 封面图片上传完成后，仅把访问链接保存到项目。 */
export async function setProjectCover(
  input: unknown,
): Promise<{ ok: true; coverUrl: string } | ActionError> {
  const parsed = setProjectCoverSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileSize } = parsed.data;
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const exists = await objectExists(projectCoverKey(projectId), fileSize);
  if (!exists) return fail("封面图片未上传完成");

  const coverUrl = `/api/cover/${projectId}?v=${Date.now()}`;
  await db
    .update(project)
    .set({ coverUrl, updatedAt: new Date() })
    .where(eq(project.id, projectId));
  revalidateProject(projectId);
  return { ok: true, coverUrl };
}

/** 清除项目封面并删除存储对象。 */
export async function clearProjectCover(
  projectId: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(projectId).success) return fail("项目不存在");
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  await db
    .update(project)
    .set({ coverUrl: null, updatedAt: new Date() })
    .where(eq(project.id, projectId));
  await cleanupUploadedObject(projectCoverKey(projectId));
  revalidateProject(projectId);
  return { ok: true };
}

function attachmentStorageKey(projectId: string, fileName: string): string {
  const base = fileName.trim().split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  const rawExt = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  const ext = /^[a-z0-9]{1,12}$/.test(rawExt) ? `.${rawExt}` : "";
  return `attachments/${projectId}/${crypto.randomUUID()}${ext}`;
}

const attachmentUploadRequestSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
});

export async function requestProjectAttachmentUpload(
  input: unknown,
): Promise<
  { ok: true; key: string; uploadUrl: string; contentType: string } | ActionError
> {
  const parsed = attachmentUploadRequestSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileName, fileSize } = parsed.data;
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);

  const existing = await db
    .select({ value: count() })
    .from(projectAttachment)
    .where(eq(projectAttachment.projectId, projectId));
  if (Number(existing[0]?.value ?? 0) >= MAX_PROJECT_ATTACHMENTS) {
    return fail(`附件最多 ${MAX_PROJECT_ATTACHMENTS} 个`);
  }

  const quota = await checkStorageQuota(projectId, fileSize);
  if (!quota.ok) return fail(quota.error);

  const key = attachmentStorageKey(projectId, fileName);
  const contentType = "application/octet-stream";
  try {
    const uploadUrl = await presignUpload(key, contentType);
    return { ok: true, key, uploadUrl, contentType };
  } catch (error) {
    console.error(error);
    return fail("无法生成上传地址");
  }
}

const createProjectAttachmentSchema = z.object({
  projectId: z.uuid(),
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  storageKey: z.string().trim().min(1).max(300),
});

export async function createProjectAttachment(
  input: unknown,
): Promise<{ ok: true; id: string } | ActionError> {
  const parsed = createProjectAttachmentSchema.safeParse(input);
  if (!parsed.success) return firstError(parsed.error);
  const { projectId, fileName, fileSize, storageKey } = parsed.data;
  const found = await loadProjectForManage(projectId);
  if (!found.ok) return fail(found.error);
  if (!storageKey.startsWith(`attachments/${projectId}/`)) {
    return fail("存储路径不合法");
  }

  const exists = await objectExists(storageKey, fileSize);
  if (!exists) return fail("附件未上传完成");

  const [existing] = await db
    .select({ value: count() })
    .from(projectAttachment)
    .where(eq(projectAttachment.projectId, projectId));
  if (Number(existing?.value ?? 0) >= MAX_PROJECT_ATTACHMENTS) {
    await cleanupUploadedObject(storageKey);
    return fail(`附件最多 ${MAX_PROJECT_ATTACHMENTS} 个`);
  }

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(storageKey);
    return fail(quota.error);
  }

  let row: { id: string };
  try {
    [row] = await db
      .insert(projectAttachment)
      .values({
        projectId,
        storageKey,
        fileName,
        fileSize,
      })
      .returning({ id: projectAttachment.id });
  } catch (error) {
    await cleanupUploadedObject(storageKey);
    throw error;
  }
  await db
    .update(project)
    .set({ updatedAt: new Date() })
    .where(eq(project.id, projectId));
  revalidateProject(projectId);
  return { ok: true, id: row.id };
}

export async function deleteProjectAttachment(
  id: string,
): Promise<{ ok: true } | ActionError> {
  if (!z.uuid().safeParse(id).success) return fail("附件不存在");
  const [row] = await db
    .select({
      id: projectAttachment.id,
      projectId: projectAttachment.projectId,
      storageKey: projectAttachment.storageKey,
    })
    .from(projectAttachment)
    .where(eq(projectAttachment.id, id))
    .limit(1);
  if (!row) return fail("附件不存在");
  const found = await loadProjectForManage(row.projectId);
  if (!found.ok) return fail(found.error);

  await db.delete(projectAttachment).where(eq(projectAttachment.id, id));
  await Promise.allSettled([deleteObject(row.storageKey)]);
  revalidateProject(row.projectId);
  return { ok: true };
}
