import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { projectAttachment } from "@/db/schema";
import { apiError, readJsonObject } from "@/lib/api-route";
import { authenticateProjectToken } from "@/lib/project-token";
import { presignUpload } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  getAttachmentExtension,
  MAX_ATTACHMENT_BYTES,
  MAX_PROJECT_ATTACHMENTS,
} from "@/lib/validation";


const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
});

/** 为项目工具附件签发预签名上传地址（任意类型文件，单文件 ≤ 64 MB）。 */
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

  const existing = await db
    .select({ value: count() })
    .from(projectAttachment)
    .where(eq(projectAttachment.projectId, auth.project.id));
  if (Number(existing[0]?.value ?? 0) >= MAX_PROJECT_ATTACHMENTS) {
    return apiError(413, `附件最多 ${MAX_PROJECT_ATTACHMENTS} 个`);
  }

  const quota = await checkStorageQuota(auth.project.id, fileSize);
  if (!quota.ok) return apiError(413, quota.error);

  const ext = getAttachmentExtension(fileName);
  const storageKey = `attachments/${auth.project.id}/${crypto.randomUUID()}${ext}`;
  try {
    const uploadUrl = await presignUpload(
      storageKey,
      "application/octet-stream",
    );
    return NextResponse.json({
      storageKey,
      uploadUrl,
      contentType: "application/octet-stream",
      expiresIn: 600,
    });
  } catch (error) {
    console.error(error);
    return apiError(500, "无法生成上传地址");
  }
}
