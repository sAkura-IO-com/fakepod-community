import "server-only";

import { formatBytes } from "@/lib/format";
import { listObjects, type StoredObject } from "@/lib/storage";
import type { StorageQuotaSnapshot } from "@/lib/storage-quota-types";

/** 本项目在 R2 上的总预算，默认 2GB，可通过环境变量覆盖。 */
const DEFAULT_TOTAL_QUOTA_BYTES = 2 * 1024 * 1024 * 1024;
/** 单个项目默认上限 300MB。 */
const DEFAULT_PROJECT_QUOTA_BYTES = 300 * 1024 * 1024;

function readQuotaEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    console.warn(`环境变量 ${name} 无效，使用默认配额 ${fallback}`);
    return fallback;
  }
  return value;
}

export function getStorageQuotaConfig() {
  return {
    totalQuotaBytes: readQuotaEnv(
      "R2_STORAGE_QUOTA_BYTES",
      DEFAULT_TOTAL_QUOTA_BYTES,
    ),
    projectQuotaBytes: readQuotaEnv(
      "R2_PROJECT_QUOTA_BYTES",
      DEFAULT_PROJECT_QUOTA_BYTES,
    ),
  };
}

function sumProjectBytes(objects: StoredObject[], projectId: string): number {
  const projectPrefixes = [
    `firmware/${projectId}/`,
    `gallery/${projectId}/`,
    `covers/${projectId}.webp`,
    `attachments/${projectId}/`,
  ];
  return objects.reduce((sum, object) => {
    if (projectPrefixes.some((prefix) => object.key.startsWith(prefix))) {
      return sum + object.size;
    }
    return sum;
  }, 0);
}

export function computeStorageQuotaSnapshot(
  objects: StoredObject[],
  projectId?: string,
): StorageQuotaSnapshot {
  const { totalQuotaBytes, projectQuotaBytes } = getStorageQuotaConfig();
  const totalUsedBytes = objects.reduce((sum, object) => sum + object.size, 0);
  const projectUsedBytes = projectId
    ? sumProjectBytes(objects, projectId)
    : 0;
  return {
    totalQuotaBytes,
    totalUsedBytes,
    totalRemainingBytes: Math.max(0, totalQuotaBytes - totalUsedBytes),
    projectQuotaBytes,
    projectUsedBytes,
    projectRemainingBytes: Math.max(0, projectQuotaBytes - projectUsedBytes),
  };
}

export async function loadStorageQuotaSnapshot(
  projectId?: string,
): Promise<StorageQuotaSnapshot> {
  const objects = await listObjects();
  return computeStorageQuotaSnapshot(objects, projectId);
}

type QuotaCheckResult =
  | { ok: true; snapshot: StorageQuotaSnapshot }
  | { ok: false; error: string };

function quotaError(
  label: string,
  usedBytes: number,
  quotaBytes: number,
  additionalBytes: number,
): string {
  const need =
    additionalBytes > 0 ? `，本次需要 ${formatBytes(additionalBytes)}` : "";
  return `${label}存储空间不足：已用 ${formatBytes(usedBytes)} / ${formatBytes(
    quotaBytes,
  )}（剩余 ${formatBytes(Math.max(0, quotaBytes - usedBytes))}）${need}`;
}

/** 上传前 / 登记前检查平台总配额与项目配额；projectId 为 null 时只检查平台总配额。 */
export async function checkStorageQuota(
  projectId: string | null,
  additionalBytes: number,
): Promise<QuotaCheckResult> {
  let snapshot: StorageQuotaSnapshot;
  try {
    snapshot = await loadStorageQuotaSnapshot(projectId ?? undefined);
  } catch (error) {
    console.error("读取对象存储用量失败:", error);
    return { ok: false, error: "无法读取存储用量，请稍后重试" };
  }
  if (snapshot.totalUsedBytes + additionalBytes > snapshot.totalQuotaBytes) {
    return {
      ok: false,
      error: quotaError(
        "平台",
        snapshot.totalUsedBytes,
        snapshot.totalQuotaBytes,
        additionalBytes,
      ),
    };
  }
  if (
    projectId &&
    snapshot.projectUsedBytes + additionalBytes >
      snapshot.projectQuotaBytes
  ) {
    return {
      ok: false,
      error: quotaError(
        "项目",
        snapshot.projectUsedBytes,
        snapshot.projectQuotaBytes,
        additionalBytes,
      ),
    };
  }
  return { ok: true, snapshot };
}
