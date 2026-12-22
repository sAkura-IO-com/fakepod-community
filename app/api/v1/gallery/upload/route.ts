import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { projectImage } from "@/db/schema";
import { apiError, readJsonObject } from "@/lib/api-route";
import { authenticateProjectToken } from "@/lib/project-token";
import { presignUpload } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  getImageExtension,
  IMAGE_MIME_BY_EXTENSION,
  MAX_GALLERY_IMAGE_BYTES,
  MAX_GALLERY_IMAGES,
} from "@/lib/validation";


const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_GALLERY_IMAGE_BYTES),
});

/** 为项目画廊图片签发预签名上传地址。 */
export async function POST(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const parsedBody = await readJsonObject(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = uploadRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return apiError(400, parsed.error.issues[0]?.message ?? "输入不合法");
  }
  const { fileName, fileSize } = parsed.data;
  const ext = getImageExtension(fileName);
  if (!ext) {
    return apiError(400, "只支持 JPG / PNG / WebP / GIF / AVIF 图片");
  }

  const existing = await db
    .select({ value: count() })
    .from(projectImage)
    .where(eq(projectImage.projectId, auth.project.id));
  if (Number(existing[0]?.value ?? 0) >= MAX_GALLERY_IMAGES) {
    return apiError(413, `画廊最多 ${MAX_GALLERY_IMAGES} 张图片`);
  }

  const quota = await checkStorageQuota(auth.project.id, fileSize);
  if (!quota.ok) return apiError(413, quota.error);

  const storageKey = `gallery/${auth.project.id}/${crypto.randomUUID()}.${ext}`;
  const contentType = IMAGE_MIME_BY_EXTENSION[ext];
  try {
    const uploadUrl = await presignUpload(storageKey, contentType);
    return NextResponse.json({
      storageKey,
      uploadUrl,
      contentType,
      expiresIn: 600,
    });
  } catch (error) {
    console.error(error);
    return apiError(500, "无法生成上传地址");
  }
}
