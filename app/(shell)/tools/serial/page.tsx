import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { SerialMonitor } from "@/components/serial-monitor";

export const metadata: Metadata = {
  title: "串口工具",
};

export default function SerialToolPage() {
  return (
    <PageShell>
      <PageHeader
        title="串口工具"
        description="监控串口输出并发送数据"
        backHref="/tools"
        backLabel="返回实用工具"
      />

      <div className="mx-auto flex w-full max-w-5xl flex-col p-4 sm:p-6 lg:p-8">
        <Suspense
          fallback={
            <p className="py-10 text-center text-sm text-muted">
              正在加载串口工具…
            </p>
          }
        >
          <SerialMonitor />
        </Suspense>
      </div>
    </PageShell>
  );
}
