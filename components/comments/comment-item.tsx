/**
 * 单条项目评论的展示：头像/昵称、项目作者徽章、时间、回复对象、正文，以及回复/删除按钮。
 */

"use client";

import { Avatar } from "@heroui/react";

import type { ProjectComment } from "@/lib/comment-types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CommentItemProps = {
  comment: ProjectComment;
  /** 被回复者昵称，只有回复串里才有 */
  replyToName?: string;
  /** 这条评论是不是项目所有者发的 */
  isProjectOwner?: boolean;
  /** 当前用户是否有权删除这条评论（本人或项目所有者 / 管理员） */
  canDelete?: boolean;
  onReply?: (comment: ProjectComment) => void;
  onDelete?: (comment: ProjectComment) => void;
  className?: string;
};

export function CommentItem({
  comment,
  replyToName,
  isProjectOwner = false,
  canDelete = false,
  onReply,
  onDelete,
  className,
}: CommentItemProps) {
  const initial = comment.authorName.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <article className={cn("flex gap-3 py-3", className)}>
      <Avatar size="sm" color="accent" className="size-7 shrink-0">
        {comment.authorAvatar ? (
          <Avatar.Image src={comment.authorAvatar} alt={comment.authorName} />
        ) : null}
        <Avatar.Fallback>{initial}</Avatar.Fallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-medium">{comment.authorName}</span>
          {isProjectOwner ? (
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] leading-4 text-accent">
              项目作者
            </span>
          ) : null}
          <time
            className="text-xs text-muted"
            dateTime={
              comment.createdAt instanceof Date
                ? comment.createdAt.toISOString()
                : new Date(comment.createdAt).toISOString()
            }
          >
            {formatDateTime(comment.createdAt)}
          </time>
        </header>

        {replyToName ? (
          <p className="mt-0.5 text-xs text-muted">回复 @{replyToName}</p>
        ) : null}

        <p className="mt-1 text-sm leading-6 break-words whitespace-pre-line">
          {comment.body}
        </p>

        {onReply || canDelete ? (
          <div className="mt-1.5 flex items-center gap-3">
            {onReply ? (
              <button
                type="button"
                className="text-xs text-muted transition-colors hover:text-foreground"
                onClick={() => onReply(comment)}
              >
                回复
              </button>
            ) : null}
            {canDelete && onDelete ? (
              <button
                type="button"
                className="text-xs text-muted transition-colors hover:text-danger"
                onClick={() => onDelete(comment)}
              >
                删除
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
