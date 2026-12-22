import type { ReactNode } from "react";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";

export function LegalPage({
  title,
  effectiveDate,
  children,
}: {
  title: string;
  effectiveDate: string;
  children: ReactNode;
}) {
  return (
    <PageShell>
      <PageHeader title={title} backHref="/" backLabel="返回首页" />

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 p-4 pb-16 sm:p-6 lg:p-8">
        <p className="text-xs text-muted">生效日期：{effectiveDate}</p>
        {children}
      </div>
    </PageShell>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-medium">{title}</h2>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted">
        {children}
      </div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
