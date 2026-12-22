import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { buttonVariants } from "@heroui/styles";

import { StorageCleanupButton } from "@/components/admin/storage-cleanup-button";
import { StorageDeleteButton } from "@/components/admin/storage-delete-button";
import { db } from "@/db";
import { firmware, project, projectAttachment, projectImage } from "@/db/schema";
import { formatBytes, formatDate } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { listObjects, presignInline } from "@/lib/storage";
import { computeStorageQuotaSnapshot } from "@/lib/storage-quota";
import { cn } from "@/lib/utils";

const IMAGE_PATTERN = /\.(png|jpe?g|webp|gif|svg|avif)$/i;

const TABS = [
  { value: "all", label: "全部" },
  { value: "firmware", label: "固件文件" },
  { value: "image", label: "照片" },
] as const;

type TabValue = (typeof TABS)[number]["value"];

export default async function AdminStoragePage({
  searchParams,
}: PageProps<"/admin/storage">) {
  await requireAdmin("/admin/storage");
  const { tab } = await searchParams;
  const active: TabValue =
    tab === "firmware" || tab === "image" ? tab : "all";

  const [objects, rows, imageRows, attachmentRows, coverRows] =
    await Promise.all([
      listObjects(),
      db
        .select({
          id: firmware.id,
          projectId: firmware.projectId,
          projectTitle: project.title,
          version: firmware.version,
          storageKey: firmware.storageKey,
        })
        .from(firmware)
        .innerJoin(project, eq(project.id, firmware.projectId)),
      db
        .select({
          projectId: projectImage.projectId,
          projectTitle: project.title,
          storageKey: projectImage.storageKey,
        })
        .from(projectImage)
        .innerJoin(project, eq(project.id, projectImage.projectId)),
      db
        .select({
          id: projectAttachment.id,
          projectId: projectAttachment.projectId,
          projectTitle: project.title,
          fileName: projectAttachment.fileName,
          storageKey: projectAttachment.storageKey,
        })
        .from(projectAttachment)
        .innerJoin(project, eq(project.id, projectAttachment.projectId)),
      db
        .select({
          projectId: project.id,
          projectTitle: project.title,
        })
        .from(project)
        .where(sql`${project.coverUrl} is not null`),
    ]);
  const firmwareByKey = new Map(rows.map((row) => [row.storageKey, row]));
  const galleryByKey = new Map(
    imageRows.map((row) => [row.storageKey, row]),
  );
  const attachmentByKey = new Map(
    attachmentRows.map((row) => [row.storageKey, row]),
  );
  const coverByKey = new Map(
    coverRows.map((row) => [
      `covers/${row.projectId}.webp`,
      { projectId: row.projectId, projectTitle: row.projectTitle },
    ]),
  );

  const filtered = objects
    .filter((object) => {
      if (active === "all") return true;
      const isImage = IMAGE_PATTERN.test(object.key);
      return active === "image" ? isImage : !isImage;
    })
    .sort(
      (a, b) =>
        (b.lastModified?.getTime() ?? 0) - (a.lastModified?.getTime() ?? 0),
    );

  const previewUrls = new Map<string, string>();
  await Promise.all(
    filtered
      .filter((object) => IMAGE_PATTERN.test(object.key))
      .map(async (object) => {
        previewUrls.set(object.key, await presignInline(object.key));
      }),
  );

  const totalBytes = objects.reduce((sum, object) => sum + object.size, 0);
  const quota = computeStorageQuotaSnapshot(objects);
  const usedPercent = Math.min(
    100,
    Math.round((quota.totalUsedBytes / quota.totalQuotaBytes) * 100),
  );
  const nearLimit = usedPercent >= 80;
  const critical = usedPercent >= 95;

  const linkedKeys = new Set([
    ...firmwareByKey.keys(),
    ...galleryByKey.keys(),
    ...attachmentByKey.keys(),
    ...coverByKey.keys(),
  ]);
  const orphanObjects = objects.filter(
    (object) =>
      (object.key.startsWith("firmware/") ||
        object.key.startsWith("gallery/") ||
        object.key.startsWith("covers/") ||
        object.key.startsWith("attachments/")) &&
      !linkedKeys.has(object.key),
  );
  const orphanBytes = orphanObjects.reduce(
    (sum, object) => sum + object.size,
    0,
  );

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-2xl border border-separator bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">存储用量</p>
          <p className="text-xs text-muted">
            {objects.length} 个对象 · 已用 {formatBytes(totalBytes)} /{" "}
            {formatBytes(quota.totalQuotaBytes)} · 剩余{" "}
            {formatBytes(quota.totalRemainingBytes)}
          </p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-default">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              nearLimit ? "bg-danger" : "bg-accent",
            )}
            style={{ width: `${usedPercent}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={cn(
              "text-xs",
              nearLimit ? "text-danger" : "text-muted",
            )}
          >
            已使用 {usedPercent}% · 单项目配额{" "}
            {formatBytes(quota.projectQuotaBytes)}
            {critical
              ? "，存储空间即将耗尽，请尽快清理旧固件、图片或附件"
              : nearLimit
                ? "，接近配额上限，请清理旧固件、图片或附件"
                : ""}
          </p>
          <StorageCleanupButton
            orphanCount={orphanObjects.length}
            orphanBytes={orphanBytes}
          />
        </div>
      </div>

      <nav className="flex w-fit items-center gap-1 rounded-full bg-default p-1">
        {TABS.map((item) => (
          <Link
            key={item.value}
            href={
              item.value === "all"
                ? "/admin/storage"
                : `/admin/storage?tab=${item.value}`
            }
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium transition-colors",
              active === item.value
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted">暂无对象</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-separator bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-separator text-left text-xs text-muted">
                <th className="px-3.5 py-2.5 font-medium">对象</th>
                <th className="px-3.5 py-2.5 font-medium">大小</th>
                <th className="px-3.5 py-2.5 font-medium">更新时间</th>
                <th className="px-3.5 py-2.5 font-medium">关联</th>
                <th className="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((object) => {
                const linked = firmwareByKey.get(object.key);
                const gallery = galleryByKey.get(object.key);
                const cover = coverByKey.get(object.key);
                const attachment = attachmentByKey.get(object.key);
                const preview = previewUrls.get(object.key);
                return (
                  <tr
                    key={object.key}
                    className="border-b border-separator last:border-0"
                  >
                    <td className="px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        {preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={preview}
                            alt=""
                            className="size-10 rounded-lg border border-separator object-cover"
                          />
                        ) : null}
                        <span
                          className="max-w-xs truncate font-mono text-xs"
                          title={object.key}
                        >
                          {object.key}
                        </span>
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-muted">
                      {formatBytes(object.size)}
                    </td>
                    <td className="px-3.5 py-3 text-muted">
                      {object.lastModified
                        ? formatDate(object.lastModified)
                        : "-"}
                    </td>
                    <td className="px-3.5 py-3">
                      {linked ? (
                        <Link
                          href={`/firmware/${linked.id}`}
                          className="text-accent hover:underline"
                        >
                          {linked.projectTitle} · {linked.version}
                        </Link>
                      ) : gallery ? (
                        <Link
                          href={`/projects/${gallery.projectId}`}
                          className="text-accent hover:underline"
                        >
                          {gallery.projectTitle}
                        </Link>
                      ) : cover ? (
                        <Link
                          href={`/projects/${cover.projectId}`}
                          className="text-accent hover:underline"
                        >
                          {cover.projectTitle} · 封面
                        </Link>
                      ) : attachment ? (
                        <Link
                          href={`/projects/${attachment.projectId}`}
                          className="text-accent hover:underline"
                        >
                          {attachment.projectTitle} · {attachment.fileName}
                        </Link>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="flex justify-end gap-1">
                        {linked ? (
                          <a
                            href={`/api/firmware/${linked.id}`}
                            className={cn(
                              buttonVariants({
                                variant: "tertiary",
                                size: "md",
                              }),
                            )}
                          >
                            下载
                          </a>
                        ) : attachment ? (
                          <a
                            href={`/api/attachment/${attachment.id}`}
                            className={cn(
                              buttonVariants({
                                variant: "tertiary",
                                size: "md",
                              }),
                            )}
                          >
                            下载
                          </a>
                        ) : null}
                        <StorageDeleteButton objectKey={object.key} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
