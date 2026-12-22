"use client";

import Link from "next/link";
import { buttonVariants } from "@heroui/styles";
import { KeyRound, Pencil } from "lucide-react";

import { DeleteProjectButton } from "@/components/delete-project-button";
import { useCanManageProject } from "@/lib/session-client";
import { cn } from "@/lib/utils";

/** 项目详情页头部管理入口，按客户端会话判断，页面外壳保持静态。 */
export function ProjectHeaderActions({
  projectId,
  title,
  ownerId,
}: {
  projectId: string;
  title: string;
  ownerId: string;
}) {
  const canManage = useCanManageProject(ownerId);
  if (!canManage) return null;

  return (
    <>
      <Link
        href={`/projects/${projectId}/tokens`}
        className={cn(
          buttonVariants({ variant: "outline", size: "md" }),
          "rounded-full",
        )}
      >
        <KeyRound className="size-3.5" />
        CI 令牌
      </Link>
      <Link
        href={`/projects/${projectId}/edit`}
        className={cn(
          buttonVariants({ variant: "outline", size: "md" }),
          "rounded-full",
        )}
      >
        <Pencil className="size-3.5" />
        编辑
      </Link>
      <DeleteProjectButton projectId={projectId} title={title} size="md" />
    </>
  );
}
