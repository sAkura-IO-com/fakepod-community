import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "实用工具",
};

const tools = [
  {
    href: "/tools/flash",
    title: "在线烧录",
    description: "选择本地 .bin 固件烧录",
  },
  {
    href: "/tools/serial",
    title: "串口工具",
    description: "查看串口输出、发送数据",
  },
  {
    href: "https://pressf5.run/?p=280",
    title: "官方说明书",
    description: "pressf5.run",
  },
  {
    href: "https://pressf5.run/esp-flash/",
    title: "官方在线烧录",
    description: "pressf5.run",
  },
  {
    href: "https://gitee.com/osptek/devkit-fake_pod_nano_pro",
    title: "鱼鹰光电仓库",
    description: "gitee.com",
  },
] as const;

function ToolRow({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  const className =
    "flex flex-col gap-1 py-4 transition-colors hover:text-accent sm:flex-row sm:items-baseline sm:justify-between sm:gap-4";
  const content = (
    <>
      <span className="min-w-0 font-medium sm:shrink-0">{title}</span>
      <span className="flex min-w-0 items-baseline gap-3 text-sm text-muted sm:justify-end">
        <span className="min-w-0 truncate">{description}</span>
        <span aria-hidden="true">→</span>
      </span>
    </>
  );

  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className={className}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

export default function ToolsPage() {
  return (
    <PageShell>
      <PageHeader title="实用工具" />

      <div className="mx-auto flex w-full max-w-4xl flex-col p-4 sm:p-6 lg:p-8">
        <ul className="divide-y divide-separator border-y border-separator">
          {tools.map((tool) => (
            <li key={tool.href}>
              <ToolRow
                href={tool.href}
                title={tool.title}
                description={tool.description}
              />
            </li>
          ))}
        </ul>

     
      </div>
    </PageShell>
  );
}
