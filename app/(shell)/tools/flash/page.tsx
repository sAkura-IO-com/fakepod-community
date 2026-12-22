import type { Metadata } from "next";
import { Suspense } from "react";

import { LocalFirmwareFlash } from "@/components/local-firmware-flash";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "在线烧录",
};

export default function FlashToolPage() {
  return (
    <PageShell>
      <PageHeader
        title="在线烧录"
        description="选择本地 .bin 固件烧录设备"
        backHref="/tools"
        backLabel="返回实用工具"
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col p-4 sm:p-6 lg:p-8">
        <Suspense
          fallback={
            <p className="py-10 text-center text-sm text-muted">
              正在加载烧录工具…
            </p>
          }
        >
          <LocalFirmwareFlash />
        </Suspense>
      </div>
    </PageShell>
  );
}
