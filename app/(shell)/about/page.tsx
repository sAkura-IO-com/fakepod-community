import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "关于平台",
};

const externalLinks = [
  {
    href: "https://space.bilibili.com/18598545",
    label: "B 站主页：萨那兰的黄昏",
  },
  {
    href: "https://www.bilibili.com/video/BV1FKMQzSEvY/",
    label: "项目介绍视频",
  },
  {
    href: "https://oshwhub.com/planevina/fakepodnano-lossless-audioplayer",
    label: "开源硬件主页（嘉立创）",
  },
] as const;

export default function AboutPage() {
  return (
    <PageShell>
      <PageHeader title="关于平台" backHref="/" backLabel="返回首页" />

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 p-4 sm:p-6 lg:p-8">
        <section className="flex flex-col gap-4">
          <h2 className="font-medium">FakePodNano 硬件</h2>

          <p className="text-sm leading-relaxed text-muted">
            开源成品播放器硬件，由 B 站 UP 主「萨那兰的黄昏」设计。
          </p>

          <ul className="divide-y divide-separator border-y border-separator">
            {externalLinks.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-baseline justify-between gap-4 py-3 text-sm transition-colors hover:text-accent"
                >
                  <span className="min-w-0 truncate">{item.label}</span>
                  <span aria-hidden="true" className="shrink-0 text-muted">
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <p className="text-xs leading-relaxed text-muted">
            FakePodNano 的硬件设计、名称及相关内容的版权归原作者「萨那兰的黄昏」所有。
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-medium">关于本平台</h2>
  <p className="text-sm leading-relaxed text-muted">
            本平台由第三方爱好者「
            <a
              href="https://space.bilibili.com/358071887"
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline-offset-4 hover:underline"
            >
              sAkura-IO
            </a>
            」创立，用于 FakePodNano 固件共享。
          </p>
  <p className="text-sm leading-relaxed text-muted">
            值得注意的是，本平台也是一个开源项目！

          </p>
          <ul className="divide-y divide-separator border-y border-separator">
            <li>
              <a
                href="https://github.com/sAkura-IO-com/fakepod-community"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-baseline justify-between gap-4 py-3 text-sm transition-colors hover:text-accent"
              >
                <span className="min-w-0 truncate">
                开源地址  github.com/sAkura-IO-com/fakepod-community
                </span>
                <span aria-hidden="true" className="shrink-0 text-muted">
                  ↗
                </span>
              </a>
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-medium">条款与隐私</h2>

          <ul className="divide-y divide-separator border-y border-separator">
            {[
              { href: "/terms", label: "服务条款" },
              { href: "/privacy", label: "隐私政策" },
            ].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex items-baseline justify-between gap-4 py-3 text-sm transition-colors hover:text-accent"
                >
                  <span className="min-w-0 truncate">{item.label}</span>
                  <span aria-hidden="true" className="shrink-0 text-muted">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="text-xs leading-relaxed text-muted">
            注册或使用本平台即表示你已阅读并同意上述条款与隐私政策。
          </p>
        </section>

      </div>
    </PageShell>
  );
}
