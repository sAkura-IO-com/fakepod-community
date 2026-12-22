import { notFound } from "next/navigation";
import { z } from "zod";

import { FirmwareFlashWizard } from "@/components/firmware-flash-wizard";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { getFirmwareDetail, listAllFirmwareIds } from "@/lib/cache";

export async function generateStaticParams() {
  const ids = await listAllFirmwareIds();
  return ids.length > 0
    ? ids.map((id) => ({ id }))
    : [{ id: "__placeholder__" }];
}

export default async function FirmwareFlashPage({
  params,
}: PageProps<"/firmware/[id]/flash">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const detail = await getFirmwareDetail(id);
  if (!detail) notFound();
  const { row } = detail;

  return (
    <PageShell>
      <PageHeader
        title="在线烧录"
        description={`固件 ${row.version}`}
        backHref={`/firmware/${row.id}`}
        backLabel="返回固件详情"
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col p-4 sm:p-6 lg:p-8">
        <FirmwareFlashWizard
          item={{
            id: row.id,
            version: row.version,
            fileName: row.fileName,
            fileSize: row.fileSize,
            flashAddress: row.flashAddress,
          }}
        />
      </div>
    </PageShell>
  );
}
