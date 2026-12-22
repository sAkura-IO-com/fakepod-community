"use client";

import Link from "next/link";
import { buttonVariants } from "@heroui/styles";
import { Plus } from "lucide-react";

import { NewProjectAuthButton } from "@/components/new-project-auth-button";
import { useSessionUser } from "@/lib/session-client";
import { cn } from "@/lib/utils";

/**
 * 空状态里的「创建项目」入口：登录态由客户端会话判断，页面本身可以静态预渲染。
 * 会话加载中按未登录渲染，避免静态 HTML 与登录用户首次渲染不一致。
 */
export function NewProjectCta({
  label = "创建第一个项目",
}: {
  label?: string;
}) {
  const { user } = useSessionUser();

  if (user) {
    return (
      <Link
        href="/projects/new"
        className={cn(
          buttonVariants({ variant: "primary", size: "md" }),
          "rounded-full",
        )}
      >
        <Plus className="size-4" />
        {label}
      </Link>
    );
  }
  return <NewProjectAuthButton label={label} />;
}
