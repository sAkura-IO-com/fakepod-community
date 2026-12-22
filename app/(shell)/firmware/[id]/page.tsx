import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cpu } from "lucide-react";

import { FirmwareActions } from "@/components/firmware-actions";
import { FirmwarePeelActions } from "@/components/firmware-peel-actions";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { getFirmwareDetail, listAllFirmwareIds } from "@/lib/cache";
import { formatBytes, formatDate } from "@/lib/format";

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

export async function generateStaticParams() {
  const ids = await listAllFirmwareIds();
  return ids.length > 0
    ? ids.map((id) => ({ id }))
    : [{ id: "__placeholder__" }];
}

export default async function FirmwarePage({
  params,
}: PageProps<"/firmware/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const detail = await getFirmwareDetail(id);
  if (!detail) notFound();
  const { row, notesHtml } = detail;

  return (
    <PageShell>
      <PageHeader
        title={`固件 ${row.version}`}
        backHref={`/projects/${row.projectId}`}
        backLabel="返回项目"
        actions={
          <FirmwareActions
            ownerId={row.projectOwnerId}
            firmware={{
              id: row.id,
              version: row.version,
              notes: row.notes,
              flashAddress: row.flashAddress,
            }}
            redirectTo={`/projects/${row.projectId}`}
          />
        }
      />

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6 lg:gap-8 lg:p-8">
        <section className="flex flex-col gap-6 border-b border-separator pb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-8">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground sm:size-16">
              <Cpu className="size-7 sm:size-8" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wider text-muted uppercase">
                固件版本
              </p>
              <h2 className="mt-1 break-words text-3xl font-bold tracking-tight sm:text-4xl">
                {row.version}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <Link
                  href={`/projects/${row.projectId}`}
                  className="font-medium text-accent hover:underline"
                >
                  {row.projectTitle}
                </Link>
                <span aria-hidden="true">·</span>
                <span className="min-w-0 break-all">{row.fileName}</span>
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 flex-col gap-6 sm:flex-row sm:items-center">
            <FirmwarePeelActions firmwareId={row.id} />
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <main className="order-2 flex min-w-0 flex-col gap-4 lg:order-1">
            <h2 className="text-base font-semibold">版本说明</h2>
            {notesHtml ? (
              <div
                className="md-body"
                dangerouslySetInnerHTML={{ __html: notesHtml }}
              />
            ) : (
              <p className="rounded-2xl border border-dashed border-separator px-6 py-10 text-center text-sm text-muted">
                暂无版本说明
              </p>
            )}
          </main>

          <aside className="order-1 flex flex-col gap-3 lg:sticky lg:top-24 lg:order-2">
            <h2 className="text-base font-semibold">固件详情</h2>
            <dl className="flex flex-col divide-y divide-separator border-y border-separator">
              <DetailRow label="所属项目">
                <Link
                  href={`/projects/${row.projectId}`}
                  className="text-accent hover:underline"
                >
                  {row.projectTitle}
                </Link>
              </DetailRow>
              <DetailRow label="版本">{row.version}</DetailRow>
              <DetailRow label="文件名">
                <span className="break-all">{row.fileName}</span>
              </DetailRow>
              <DetailRow label="文件大小">
                {formatBytes(row.fileSize)}
              </DetailRow>
              <DetailRow label="烧录地址">
                <code className="rounded-md bg-default px-1.5 py-0.5 font-mono text-xs">
                  {row.flashAddress}
                </code>
              </DetailRow>
              <DetailRow label="发布时间">
                {formatDate(row.createdAt)}
              </DetailRow>
            </dl>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
