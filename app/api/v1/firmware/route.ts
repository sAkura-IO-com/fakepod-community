import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { firmware, project } from "@/db/schema";
import { authenticateProjectToken } from "@/lib/project-token";
import { revalidateProjectContent } from "@/lib/revalidate";
import { deleteObject, objectExists } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  firmwareMetaSchema,
  isFirmwareArchiveFileName,
} from "@/lib/validation";


const createFirmwareSchema = firmwareMetaSchema.extend({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive(),
  storageKey: z.string().trim().min(1).max(300),
});

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e.code === "23505" || e.cause?.code === "23505";
}

async function cleanupUploadedObject(storageKey: string) {
  try {
    await deleteObject(storageKey);
  } catch (error) {
    console.error(`清理未登记的上传对象失败：${storageKey}`, error);
  }
}

/** 第二步：固件上传完成后登记版本（同上一步同一项目令牌）。 */
export async function POST(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求体必须是 JSON 对象" },
      { status: 400 },
    );
  }
  const parsed = createFirmwareSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "输入不合法" },
      { status: 400 },
    );
  }
  const data = parsed.data;
  if (!isFirmwareArchiveFileName(data.fileName)) {
    return NextResponse.json(
      { error: "只支持 .tar.gz 固件压缩包" },
      { status: 400 },
    );
  }

  const projectId = auth.project.id;
  const storageKeyPattern = new RegExp(
    `^firmware/${projectId}/[A-Za-z0-9-]{1,64}\\.tar\\.gz$`,
  );
  if (!storageKeyPattern.test(data.storageKey)) {
    return NextResponse.json(
      { error: "存储路径不合法" },
      { status: 400 },
    );
  }

  const exists = await objectExists(data.storageKey, data.fileSize);
  if (!exists) {
    return NextResponse.json(
      { error: "固件文件未上传完成" },
      { status: 400 },
    );
  }

  const [duplicate] = await db
    .select({ id: firmware.id })
    .from(firmware)
    .where(and(eq(firmware.projectId, projectId), eq(firmware.version, data.version)))
    .limit(1);
  if (duplicate) {
    await cleanupUploadedObject(data.storageKey);
    return NextResponse.json({ error: "该版本号已存在" }, { status: 409 });
  }

  const quota = await checkStorageQuota(projectId, 0);
  if (!quota.ok) {
    await cleanupUploadedObject(data.storageKey);
    return NextResponse.json({ error: quota.error }, { status: 413 });
  }

  try {
    const [row] = await db
      .insert(firmware)
      .values({
        projectId,
        version: data.version,
        notes: data.notes,
        fileName: data.fileName,
        fileSize: data.fileSize,
        storageKey: data.storageKey,
        flashAddress: data.flashAddress,
      })
      .returning({ id: firmware.id, version: firmware.version });
    await db
      .update(project)
      .set({ updatedAt: new Date() })
      .where(eq(project.id, projectId));
    revalidateProjectContent(projectId, "outside");
    return NextResponse.json(
      { ok: true, id: row.id, version: row.version },
      { status: 201 },
    );
  } catch (error) {
    await cleanupUploadedObject(data.storageKey);
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "该版本号已存在" }, { status: 409 });
    }
    console.error(error);
    return NextResponse.json({ error: "发布失败" }, { status: 500 });
  }
}
