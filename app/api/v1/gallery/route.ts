import { NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { project, projectImage } from "@/db/schema";
import { apiError, readJsonObject } from "@/lib/api-route";
import { authenticateProjectToken } from "@/lib/project-token";
import { revalidateProjectContent } from "@/lib/revalidate";
import { deleteObject, objectExists } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  getImageExtension,
  IMAGE_MIME_BY_EXTENSION,
  MAX_GALLERY_IMAGE_BYTES,
  MAX_GALLERY_IMAGES,
} from "@/lib/validation";


const createSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_GALLERY_IMAGE_BYTES),
  storageKey: z.string().trim().min(1).max(300),
});

function cleanupUploadedObject(storageKey: string) {
  return deleteObject(storageKey).catch((error) => {
    console.error(`清理未登记的上传图片失败：${storageKey}`, error);
  });
}

function revalidateGallery(projectId: string) {
  revalidateProjectContent(projectId, "outside");
}

/** 列出项目画廊图片。 */
export async function GET(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const rows = await db
    .select({
      id: projectImage.id,
      fileName: projectImage.fileName,
      fileSize: projectImage.fileSize,
      mimeType: projectImage.mimeType,
      createdAt: projectImage.createdAt,
    })
    .from(projectImage)
    .where(eq(projectImage.projectId, auth.project.id))
    .orderBy(projectImage.createdAt);

  return NextResponse.json({
    images: rows.map((row) => ({
      ...row,
      url: `/api/gallery/${row.id}`,
    })),
  });
}

/** 图片上传完成后登记到项目画廊。 */
export async function POST(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const parsedBody = await readJsonObject(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = createSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return apiError(400, parsed.error.issues[0]?.message ?? "输入不合法");
  }
  const { fileName, fileSize, storageKey } = parsed.data;
  const ext = getImageExtension(fileName);
  if (!ext) {
    return apiError(400, "只支持 JPG / PNG / WebP / GIF / AVIF 图片");
  }

  const projectId = auth.project.id;
  const storageKeyPattern = new RegExp(
    `^gallery/${projectId}/[A-Za-z0-9-]{1,64}\\.${ext}$`,
  );
  if (!storageKeyPattern.test(storageKey)) {
    return apiError(400, "存储路径不合法");
  }

  const exists = await objectExists(storageKey, fileSize);
  if (!exists) return apiError(400, "图片未上传完成");

  const existing = await db
    .select({ value: count() })
    .from(projectImage)
    .where(eq(projectImage.projectId, projectId));
  if (Number(existing[0]?.value ?? 0) >= MAX_GALLERY_IMAGES) {
    await cleanupUploadedObject(storageKey);
    return apiError(413, `画廊最多 ${MAX_GALLERY_IMAGES} 张图片`);
  }

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(storageKey);
    return apiError(413, quota.error);
  }

  try {
    const [row] = await db
      .insert(projectImage)
      .values({
        projectId,
        storageKey,
        fileName,
        fileSize,
        mimeType: IMAGE_MIME_BY_EXTENSION[ext],
      })
      .returning({ id: projectImage.id, fileName: projectImage.fileName });
    await db
      .update(project)
      .set({ updatedAt: new Date() })
      .where(eq(project.id, projectId));
    revalidateGallery(projectId);
    return NextResponse.json(
      {
        ok: true,
        id: row.id,
        fileName: row.fileName,
        url: `/api/gallery/${row.id}`,
      },
      { status: 201 },
    );
  } catch (error) {
    await cleanupUploadedObject(storageKey);
    console.error(error);
    return apiError(500, "登记图片失败");
  }
}

/** 删除项目画廊图片：DELETE /api/v1/gallery?id=<imageId>。 */
export async function DELETE(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!z.uuid().safeParse(id).success) return apiError(404, "图片不存在");

  const whereOwned = and(
    eq(projectImage.id, id),
    eq(projectImage.projectId, auth.project.id),
  );
  const [row] = await db
    .select({ id: projectImage.id, storageKey: projectImage.storageKey })
    .from(projectImage)
    .where(whereOwned)
    .limit(1);
  if (!row) return apiError(404, "图片不存在");

  await db.delete(projectImage).where(whereOwned);
  await deleteObject(row.storageKey).catch((error) => {
    console.error(`删除图片对象失败：${row.storageKey}`, error);
  });
  revalidateGallery(auth.project.id);
  return NextResponse.json({ ok: true });
}
