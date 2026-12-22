import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function PageHeader({
  title,
  description,
  backHref,
  backLabel = "返回",
  actions,
}: {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-14 z-30 bg-background/85 px-4 py-3 backdrop-blur-md sm:px-5 lg:top-0">
      <div className="flex min-h-10 items-center justify-between gap-3 md:min-h-9">
        <div className="flex min-w-0 items-center gap-2">
          {backHref ? (
            <Link
              href={backHref}
              aria-label={backLabel}
              className="flex size-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-default"
            >
              <ArrowLeft className="size-5" />
            </Link>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold leading-tight">
              {title}
            </h1>
            {description ? (
              <p className="truncate text-xs text-muted">{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? (
          <div className="flex min-h-10 shrink-0 items-center gap-2 md:min-h-9">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
