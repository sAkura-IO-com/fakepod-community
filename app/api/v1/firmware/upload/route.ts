import { NextResponse } from "next/server";
import { z } from "zod";

import { authenticateProjectToken } from "@/lib/project-token";
import { presignUpload } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";
import {
  isFirmwareArchiveFileName,
  MAX_FIRMWARE_BYTES,
} from "@/lib/validation";


const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  fileSize: z.number().int().positive().max(MAX_FIRMWARE_BYTES),
});

/** 第一步：为当前项目的 CI 令牌签发固件上传地址。 */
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
  const parsed = uploadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "输入不合法" },
      { status: 400 },
    );
  }
  const { fileName, fileSize } = parsed.data;
  if (!isFirmwareArchiveFileName(fileName)) {
    return NextResponse.json(
      { error: "只支持 .tar.gz 固件压缩包" },
      { status: 400 },
    );
  }

  const quota = await checkStorageQuota(auth.project.id, fileSize);
  if (!quota.ok) {
    return NextResponse.json({ error: quota.error }, { status: 413 });
  }

  const storageKey = `firmware/${auth.project.id}/${crypto.randomUUID()}.tar.gz`;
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
    return NextResponse.json(
      { error: "无法生成上传地址" },
      { status: 500 },
    );
  }
}
