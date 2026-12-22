import Link from "next/link";
import { Avatar, Card, Chip } from "@heroui/react";
import { Clock, Cpu, UserRound } from "lucide-react";

import { GitHubIcon } from "@/components/github-icon";
import { GiteeIcon } from "@/components/gitee-icon";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ProjectCardItem = {
  id: string;
  title: string;
  summary: string;
  ownerName: string;
  ownerImage?: string | null;
  updatedAt: Date;
  firmwareCount: number;
  repoUrl?: string;
  coverUrl?: string | null;
  categoryName?: string | null;
};

export function ProjectCard({
  item,
  clickable = true,
  variant = "default",
  showCover = true,
}: {
  item: ProjectCardItem;
  clickable?: boolean;
  variant?: "default" | "discover";
  showCover?: boolean;
}) {
  const repoUrl = item.repoUrl?.trim() ?? "";
  if (variant === "discover") {
    const content = (
      <>
        {showCover ? (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-gradient-to-br from-accent/15 via-surface-secondary to-default">
            {item.coverUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.coverUrl}
                  alt={`${item.title} 封面`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />
              </>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="absolute -right-10 -top-20 size-64 rounded-full border border-accent/15"
                />
                <div
                  aria-hidden="true"
                  className="absolute -right-2 -top-12 size-48 rounded-full border border-accent/20"
                />
                <span className="absolute inset-0 flex items-center justify-center text-accent/25">
                  <Cpu className="size-16 stroke-[1.25]" />
                </span>
                <span className="absolute bottom-4 left-5 text-5xl font-semibold tracking-tight text-accent/20">
                  {item.title.trim().slice(0, 1).toUpperCase() || "?"}
                </span>
              </>
            )}
            {item.categoryName ? (
              <span className="absolute left-3 top-3 inline-flex max-w-[80%] items-center gap-1.5 truncate rounded-full border border-white/15 bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur-md">
                <Cpu className="size-3.5 shrink-0" />
                <span className="truncate">{item.categoryName}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="line-clamp-1 text-lg leading-6 font-semibold tracking-tight">
            {item.title}
          </h3>
          <span className="inline-flex min-w-0 items-center gap-2 text-[13px] leading-5 text-muted">
            <Avatar size="sm" color="accent" className="size-6 shrink-0">
              {item.ownerImage ? (
                <Avatar.Image src={item.ownerImage} alt={item.ownerName} />
              ) : null}
              <Avatar.Fallback>
                {item.ownerName.trim().slice(0, 1).toUpperCase() || "?"}
              </Avatar.Fallback>
            </Avatar>
            <span className="truncate">{item.ownerName}</span>
          </span>
        </div>
      </>
    );
    const className =
      "flex min-w-0 flex-col gap-3 rounded-xl p-3 transition-colors hover:bg-surface-secondary";

    return clickable ? (
      <Link
        href={`/projects/${item.id}`}
        aria-label={item.title}
        className={className}
      >
        {content}
      </Link>
    ) : (
      <div className={className}>{content}</div>
    );
  }

  const card = (
    <Card
      className={cn(
        "gap-0 border border-separator bg-surface p-4 shadow-none transition-colors hover:bg-surface-secondary",
        clickable && "group relative",
      )}
    >
      {clickable ? (
        <Link
          href={`/projects/${item.id}`}
          aria-label={item.title}
          className="absolute inset-0 rounded-[inherit]"
        />
      ) : null}
      {showCover && item.coverUrl ? (
        <div className="mb-3 aspect-[4/3] w-full overflow-hidden rounded-xl border border-separator bg-default">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.coverUrl}
            alt={`${item.title} 封面`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>
      ) : null}
      <div className="flex items-start gap-3">
        <div className="shrink-0">
          <Avatar size="lg" color="accent">
            <Avatar.Fallback>
              {item.title.trim().slice(0, 1).toUpperCase() || "?"}
            </Avatar.Fallback>
          </Avatar>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Card.Title className="line-clamp-1 min-h-6 text-base leading-6 font-semibold group-hover:underline">
                {item.title}
              </Card.Title>
              <p className="line-clamp-1 min-h-6 whitespace-pre-line text-sm leading-6 text-muted">
                {item.summary}
              </p>
            </div>
            <Chip size="sm" variant="soft" color="default" className="shrink-0">
              {item.firmwareCount} 个固件
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {item.categoryName ? (
              <span className="inline-flex items-center gap-1">
                <Cpu className="size-3.5" />
                {item.categoryName}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <UserRound className="size-3.5" />
              {item.ownerName}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" />
              更新于 {formatDate(item.updatedAt)}
            </span>
            {repoUrl ? (
              <a
                href={repoUrl}
                target="_blank"
                rel="noreferrer"
                className="relative z-10 inline-flex max-w-full items-center gap-1 transition-colors hover:text-foreground hover:underline"
              >
                {repoUrl.startsWith("https://gitee.com/") ? (
                  <GiteeIcon className="size-3.5 shrink-0" />
                ) : (
                  <GitHubIcon className="size-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {repoUrl.replace(/^https:\/\//, "")}
                </span>
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );

  return card;
}
