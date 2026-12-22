import { NextResponse } from "next/server";
import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { project, projectAttachment } from "@/db/schema";
import { apiError, readJsonObject } from "@/lib/api-route";
import { authenticateProjectToken } from "@/lib/project-token";
import { revalidateProjectContent } from "@/lib/revalidate";
import { deleteObject, objectExists } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_PROJECT_ATTACHMENTS,
} from "@/lib/validation";


const createSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  storageKey: z.string().trim().min(1).max(300),
});

function cleanupUploadedObject(storageKey: string) {
  return deleteObject(storageKey).catch((error) => {
    console.error(`清理未登记的上传附件失败：${storageKey}`, error);
  });
}

function revalidateAttachments(projectId: string) {
  revalidateProjectContent(projectId, "outside");
}

/** 列出项目工具附件。 */
export async function GET(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const rows = await db
    .select({
      id: projectAttachment.id,
      fileName: projectAttachment.fileName,
      fileSize: projectAttachment.fileSize,
      createdAt: projectAttachment.createdAt,
    })
    .from(projectAttachment)
    .where(eq(projectAttachment.projectId, auth.project.id))
    .orderBy(desc(projectAttachment.createdAt));

  return NextResponse.json({
    attachments: rows.map((row) => ({
      ...row,
      downloadUrl: `/api/attachment/${row.id}`,
    })),
  });
}

/** 附件上传完成后登记到项目。 */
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

  const projectId = auth.project.id;
  const storageKeyPattern = new RegExp(
    `^attachments/${projectId}/[A-Za-z0-9-]{1,64}(\\.[a-z0-9]{1,12})?$`,
  );
  if (!storageKeyPattern.test(storageKey)) {
    return apiError(400, "存储路径不合法");
  }

  const exists = await objectExists(storageKey, fileSize);
  if (!exists) return apiError(400, "附件未上传完成");

  const existing = await db
    .select({ value: count() })
    .from(projectAttachment)
    .where(eq(projectAttachment.projectId, projectId));
  if (Number(existing[0]?.value ?? 0) >= MAX_PROJECT_ATTACHMENTS) {
    await cleanupUploadedObject(storageKey);
    return apiError(413, `附件最多 ${MAX_PROJECT_ATTACHMENTS} 个`);
  }

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(storageKey);
    return apiError(413, quota.error);
  }

  try {
    const [row] = await db
      .insert(projectAttachment)
      .values({ projectId, storageKey, fileName, fileSize })
      .returning({
        id: projectAttachment.id,
        fileName: projectAttachment.fileName,
      });
    await db
      .update(project)
      .set({ updatedAt: new Date() })
      .where(eq(project.id, projectId));
    revalidateAttachments(projectId);
    return NextResponse.json(
      {
        ok: true,
        id: row.id,
        fileName: row.fileName,
        downloadUrl: `/api/attachment/${row.id}`,
      },
      { status: 201 },
    );
  } catch (error) {
    await cleanupUploadedObject(storageKey);
    console.error(error);
    return apiError(500, "登记附件失败");
  }
}

/** 删除项目工具附件：DELETE /api/v1/attachments?id=<attachmentId>。 */
export async function DELETE(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!z.uuid().safeParse(id).success) return apiError(404, "附件不存在");

  const whereOwned = and(
    eq(projectAttachment.id, id),
    eq(projectAttachment.projectId, auth.project.id),
  );
  const [row] = await db
    .select({
      id: projectAttachment.id,
      storageKey: projectAttachment.storageKey,
    })
    .from(projectAttachment)
    .where(whereOwned)
    .limit(1);
  if (!row) return apiError(404, "附件不存在");

  await db.delete(projectAttachment).where(whereOwned);
  await deleteObject(row.storageKey).catch((error) => {
    console.error(`删除附件对象失败：${row.storageKey}`, error);
  });
  revalidateAttachments(auth.project.id);
  return NextResponse.json({ ok: true });
}
