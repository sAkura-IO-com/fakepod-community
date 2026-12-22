"use server";

import { headers } from "next/headers";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { revalidateProjectContent } from "@/lib/revalidate";
import { putObject } from "@/lib/storage";
import { checkStorageQuota } from "@/lib/storage-quota";

export async function setAccountPassword(newPassword: string) {
  if (newPassword.length < 8) {
    return { error: "密码至少 8 位" };
  }

  try {
    await auth.api.setPassword({
      body: { newPassword },
      headers: await headers(),
    });
    return { ok: true as const };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "设置密码失败，请稍后重试";
    return { error: message };
  }
}

export async function updateProfileName(name: string) {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 40) {
    return { error: "昵称长度需为 1-40 个字符" };
  }
  const session = await getSession();
  if (!session) return { error: "请先登录" };

  await db
    .update(user)
    .set({ name: trimmed, updatedAt: new Date() })
    .where(eq(user.id, session.user.id));
  revalidateProjectContent(undefined, "action");
  return { ok: true as const };
}

export async function uploadAvatar(dataUrl: string) {
  const session = await getSession();
  if (!session) return { error: "请先登录" };

  const match = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return { error: "图片格式不支持" };
  const bytes = Buffer.from(match[1], "base64");
  if (bytes.byteLength > 512 * 1024) return { error: "图片过大" };

  const quota = await checkStorageQuota(null, bytes.byteLength);
  if (!quota.ok) return { error: quota.error };

  const key = `avatars/${session.user.id}.webp`;
  await putObject(key, bytes, "image/webp");
  await db
    .update(user)
    .set({
      image: `/api/avatar/${session.user.id}?v=${Date.now()}`,
      updatedAt: new Date(),
    })
    .where(eq(user.id, session.user.id));
  revalidateProjectContent(undefined, "action");
  return { ok: true as const };
}
