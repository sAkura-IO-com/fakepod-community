import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { buttonVariants } from "@heroui/styles";
import { Avatar, Card, Chip } from "@heroui/react";

import {
  ProjectComments,
  ProjectCommentsFallback,
} from "@/components/comments/comment-section";
import { FirmwareActions } from "@/components/firmware-actions";
import { FirmwareUploadModal } from "@/components/firmware-upload-modal";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectAttachments } from "@/components/project-attachments";
import { ProjectGallery } from "@/components/project-gallery";
import { ProjectHeaderActions } from "@/components/project-header-actions";
import { getProjectDetail, listAllProjectIds } from "@/lib/cache";
import { formatBytes, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateStaticParams() {
  const ids = await listAllProjectIds();
  return ids.length > 0
    ? ids.map((id) => ({ id }))
    : [{ id: "__placeholder__" }];
}

export default async function ProjectPage({
  params,
}: PageProps<"/projects/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const detail = await getProjectDetail(id);
  if (!detail) notFound();
  const { row, versions, images, attachments, readmeHtml } = detail;
  const repoUrl = row.repoUrl?.trim() ?? "";

  return (
    <PageShell>
      <PageHeader
        title={row.title}
        backHref="/"
        backLabel="返回项目列表"
        actions={
          <ProjectHeaderActions
            projectId={row.id}
            title={row.title}
            ownerId={row.ownerId}
          />
        }
      />

      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <section className="flex flex-col gap-4 border-b border-separator pb-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl leading-tight font-bold tracking-tight">
              {row.title}
            </h2>
            <Chip size="sm" variant="soft" color="default">
              {versions.length} 个固件
            </Chip>
          </div>
          {row.summary ? (
            <p className="max-w-3xl whitespace-pre-line text-sm leading-6 text-muted">
              {row.summary}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex min-w-0 items-center gap-2 text-[13px] leading-5 text-muted">
              <Avatar size="sm" color="accent" className="size-6 shrink-0">
                {row.ownerImage ? (
                  <Avatar.Image src={row.ownerImage} alt={row.ownerName} />
                ) : null}
                <Avatar.Fallback>
                  {row.ownerName.trim().slice(0, 1).toUpperCase() || "?"}
                </Avatar.Fallback>
              </Avatar>
              <span className="truncate">{row.ownerName}</span>
            </span>
            {row.categoryName ? (
              <span className="max-w-full truncate rounded-full bg-surface-secondary px-3 py-1 text-xs text-muted">
                {row.categoryName}
              </span>
            ) : null}
          </div>
        </section>

        <ProjectGallery
          projectId={row.id}
          ownerId={row.ownerId}
          images={images}
        />

        <section className="flex flex-col gap-3">
          <div className="flex min-h-10 items-center justify-between gap-2 md:min-h-9">
            <h2 className="text-base font-semibold">
              固件版本（{versions.length}）
            </h2>
            <FirmwareUploadModal projectId={row.id} ownerId={row.ownerId} />
          </div>

          {versions.length === 0 ? (
            <p className="text-sm text-muted">暂无固件</p>
          ) : (
            <div className="flex flex-col gap-2">
              {versions.map((item) => (
                <Card
                  key={item.id}
                  className="gap-0 border border-separator bg-surface p-4 shadow-none"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/firmware/${item.id}`}
                        className="font-semibold hover:underline"
                      >
                        {item.version}
                      </Link>
                      <p className="mt-1 truncate text-xs text-muted">
                        {item.fileName} · {formatBytes(item.fileSize)} ·{" "}
                        {item.flashAddress} · {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        <FirmwareActions
                        compact
                        ownerId={row.ownerId}
                        firmware={{
                          id: item.id,
                          version: item.version,
                          notes: item.notes,
                          flashAddress: item.flashAddress,
                        }}
                      />
                      <Link
                        href={`/firmware/${item.id}`}
                        className={cn(
                          buttonVariants({ variant: "primary", size: "md" }),
                          "rounded-full",
                        )}
                      >
                        在线烧录
                      </Link>
                      <a
                        href={`/api/firmware/${item.id}`}
                        className={cn(
                          buttonVariants({ variant: "outline", size: "md" }),
                          "rounded-full",
                        )}
                      >
                        下载
                      </a>
                    
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <ProjectAttachments
          projectId={row.id}
          ownerId={row.ownerId}
          attachments={attachments.map((item) => ({
            ...item,
            createdAt: item.createdAt.toISOString(),
          }))}
        />

        {readmeHtml ? (
          <div
            className="md-body"
            dangerouslySetInnerHTML={{ __html: readmeHtml }}
          />
        ) : null}

        <Suspense fallback={<ProjectCommentsFallback />}>
          <ProjectComments projectId={row.id} ownerId={row.ownerId} />
        </Suspense>

        <aside className="mt-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold">项目信息</h2>
          <dl className="flex flex-col divide-y divide-separator border-y border-separator">
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="shrink-0 text-sm text-muted">更新时间</dt>
              <dd className="min-w-0 text-right text-sm font-medium">
                {formatDate(row.updatedAt)}
              </dd>
            </div>
            {repoUrl ? (
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="shrink-0 text-sm text-muted">代码仓库</dt>
                <dd className="min-w-0 text-right text-sm font-medium">
                  <a
                    href={repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block max-w-full truncate text-accent hover:underline"
                  >
                    {repoUrl.replace(/^https:\/\//, "")}
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
        </aside>
      </div>
    </PageShell>
  );
}
