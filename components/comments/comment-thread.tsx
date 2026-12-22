/**
 * 项目评论区客户端交互：一级评论 / 回复分串（两级扁平）、乐观插入、
 * 加载更多、回复弹窗与删除确认。
 */

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  AlertDialog,
  Avatar,
  Button,
  Modal,
  Spinner,
  TextArea,
  toast,
} from "@heroui/react";
import { MessageCircle } from "lucide-react";

import { useAuthDialog } from "@/components/auth-dialog";
import {
  createProjectComment,
  deleteProjectComment,
  loadMoreProjectComments,
} from "@/lib/actions/comments";
import {
  PROJECT_COMMENT_MAX_LENGTH,
  type ProjectComment,
  type ProjectCommentPage,
} from "@/lib/comment-types";
import { useCanManageProject, useSessionUser } from "@/lib/session-client";
import { cn } from "@/lib/utils";

import { CommentItem } from "./comment-item";

export type CommentThreadProps = {
  projectId: string;
  /** 项目所有者 id：用于「项目作者」徽章与删除权限 */
  ownerId: string;
  initial: ProjectCommentPage;
};

function timeOf(comment: ProjectComment): number {
  return comment.createdAt instanceof Date
    ? comment.createdAt.getTime()
    : new Date(comment.createdAt).getTime();
}

function pushReply(map: Map<string, ProjectComment[]>, comment: ProjectComment) {
  const list = map.get(comment.rootId ?? "");
  if (list) list.push(comment);
  else map.set(comment.rootId ?? "", [comment]);
}

export function CommentThread({ projectId, ownerId, initial }: CommentThreadProps) {
  const router = useRouter();
  const { openAuth } = useAuthDialog();
  const { user, isPending } = useSessionUser();
  const canManage = useCanManageProject(ownerId);

  const [page, setPage] = useState(initial);
  // 服务端重新渲染后（评论写操作会 revalidate）以服务端为准
  const [snapshot, setSnapshot] = useState(initial);
  if (snapshot !== initial) {
    setSnapshot(initial);
    setPage(initial);
  }

  /** 本地刚提交、服务端这一份还没回来的评论 */
  const [locals, setLocals] = useState<ProjectComment[]>([]);
  const [replyTarget, setReplyTarget] = useState<ProjectComment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectComment | null>(null);
  const [body, setBody] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { roots, replies, nextCursor, total } = page;

  const rootItems = useMemo<ProjectComment[]>(() => {
    const serverIds = new Set(roots.map((row) => row.id));
    const merged = [
      ...locals.filter(
        (item) => !item.parentId && !serverIds.has(item.id),
      ),
      ...roots,
    ];
    return merged.sort(
      (a, b) => timeOf(b) - timeOf(a) || b.id.localeCompare(a.id),
    );
  }, [roots, locals]);

  const replyMap = useMemo(() => {
    const serverIds = new Set(replies.map((row) => row.id));
    const map = new Map<string, ProjectComment[]>();
    for (const item of replies) {
      if (item.rootId) pushReply(map, item);
    }
    for (const item of locals) {
      if (!item.rootId || serverIds.has(item.id)) continue;
      pushReply(map, item);
    }
    for (const list of map.values()) {
      list.sort((a, b) => timeOf(a) - timeOf(b) || a.id.localeCompare(b.id));
    }
    return map;
  }, [replies, locals]);

  /** 「回复 @xx」要把 parentId 翻成昵称，本地刚提交的那条也算进来 */
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of roots) map.set(item.id, item.authorName);
    for (const item of replies) map.set(item.id, item.authorName);
    for (const item of locals) map.set(item.id, item.authorName);
    return map;
  }, [roots, replies, locals]);

  const localOnlyCount = useMemo(() => {
    const serverIds = new Set([
      ...roots.map((row) => row.id),
      ...replies.map((row) => row.id),
    ]);
    return locals.filter((item) => !serverIds.has(item.id)).length;
  }, [roots, replies, locals]);

  const canDelete = useCallback(
    (comment: ProjectComment) =>
      canManage ||
      Boolean(user && comment.authorUserId && comment.authorUserId === user.id),
    [canManage, user],
  );

  const handleSubmitted = useCallback(
    (comment: ProjectComment) => {
      setLocals((prev) => {
        if (prev.some((item) => item.id === comment.id)) return prev;
        return [...prev, comment];
      });
    },
    [],
  );

  async function submitRoot(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || submitting) return;
    if (!user) {
      openAuth({ mode: "login" });
      return;
    }
    setSubmitting(true);
    try {
      const result = await createProjectComment({
        projectId,
        parentId: null,
        body: text,
      });
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      handleSubmitted({
        ...result.comment,
        createdAt: new Date(result.comment.createdAt),
      });
      setBody("");
      router.refresh();
    } catch {
      toast.danger("评论提交失败，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!replyTarget || !replyBody.trim() || replySubmitting) return;
    setReplySubmitting(true);
    try {
      const result = await createProjectComment({
        projectId,
        parentId: replyTarget.id,
        body: replyBody.trim(),
      });
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      handleSubmitted({
        ...result.comment,
        createdAt: new Date(result.comment.createdAt),
      });
      setReplyBody("");
      setReplyTarget(null);
      router.refresh();
    } catch {
      toast.danger("回复提交失败，请稍后再试");
    } finally {
      setReplySubmitting(false);
    }
  }

  async function onDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteProjectComment(deleteTarget.id);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      const removedId = deleteTarget.id;
      // 数据库 FK cascade：被删评论的所有后代（任意层级）会一起消失
      const allItems = [...page.roots, ...page.replies, ...locals];
      const removedIds = new Set<string>([removedId]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const item of allItems) {
          if (!removedIds.has(item.id) && item.parentId && removedIds.has(item.parentId)) {
            removedIds.add(item.id);
            grew = true;
          }
        }
      }
      setPage((prev) => ({
        roots: prev.roots.filter((item) => !removedIds.has(item.id)),
        replies: prev.replies.filter((item) => !removedIds.has(item.id)),
        nextCursor: prev.nextCursor,
        total: Math.max(0, prev.total - removedIds.size),
      }));
      setLocals((prev) => prev.filter((item) => !removedIds.has(item.id)));
      setDeleteTarget(null);
      toast.success("已删除");
      router.refresh();
    } catch {
      toast.danger("删除失败，请稍后再试");
    } finally {
      setDeleting(false);
    }
  }

  async function handleLoadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const next = await loadMoreProjectComments(projectId, nextCursor);
      if ("error" in next) {
        setError(next.error);
        return;
      }
      setPage((prev) => ({
        roots: [...prev.roots, ...next.roots],
        replies: [...prev.replies, ...next.replies],
        nextCursor: next.nextCursor,
        total: next.total,
      }));
    } catch {
      setError("加载失败，请重试");
    } finally {
      setLoadingMore(false);
    }
  }

  function openReply(target: ProjectComment) {
    if (!user) {
      openAuth({ mode: "login" });
      return;
    }
    setReplyBody("");
    setReplyTarget(target);
  }

  function closeReply() {
    setReplyTarget(null);
    setReplyBody("");
  }

  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-center gap-2">
        <MessageCircle className="size-4 text-muted" />
        <h2 className="text-base font-semibold">评论</h2>
        <span className="text-xs text-muted">
          {total + localOnlyCount > 0 ? `${total + localOnlyCount} 条` : ""}
        </span>
      </header>

      {user ? (
        <form onSubmit={submitRoot} className="flex gap-3">
          <Avatar size="sm" color="accent" className="mt-0.5 size-7 shrink-0">
            {user.image ? (
              <Avatar.Image src={user.image} alt={user.name} />
            ) : null}
            <Avatar.Fallback>
              {user.name.trim().slice(0, 1).toUpperCase() || "?"}
            </Avatar.Fallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <TextArea
              className="resize-none"
              aria-label="评论内容"
              rows={3}
              maxLength={PROJECT_COMMENT_MAX_LENGTH}
              placeholder="写下你的评论…"
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">
                {body.length}/{PROJECT_COMMENT_MAX_LENGTH}
              </span>
              <Button
                type="submit"
                size="sm"
                isDisabled={submitting || !body.trim()}
              >
                {submitting ? (
                  <>
                    <Spinner color="current" size="sm" />
                    发布中…
                  </>
                ) : (
                  "发表评论"
                )}
              </Button>
            </div>
          </div>
        </form>
      ) : !isPending ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-separator py-3">
          <p className="text-sm text-muted">登录后可以发表评论</p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onPress={() => openAuth({ mode: "login" })}
          >
            登录
          </Button>
        </div>
      ) : null}

      {rootItems.length === 0 ? (
        <p className="py-4 text-sm text-muted">还没有评论，来聊两句？</p>
      ) : (
        <ol className="flex flex-col">
          {rootItems.map((comment) => {
            const thread = replyMap.get(comment.id) ?? [];
            return (
              <li key={comment.id}>
                <CommentItem
                  comment={comment}
                  isProjectOwner={Boolean(
                    comment.authorUserId &&
                      comment.authorUserId === ownerId,
                  )}
                  canDelete={canDelete(comment)}
                  onReply={openReply}
                  onDelete={setDeleteTarget}
                />
                {thread.length > 0 ? (
                  <ol className="ml-10 border-l border-separator pl-3 sm:ml-10">
                    {thread.map((reply) => (
                      <li
                        key={reply.id}
                        className={cn(
                          "[&_article]:py-2.5",
                          "border-t border-separator/70 first:border-t-0",
                        )}
                      >
                        <CommentItem
                          comment={reply}
                          replyToName={
                            reply.parentId
                              ? names.get(reply.parentId)
                              : undefined
                          }
                          isProjectOwner={Boolean(
                            reply.authorUserId &&
                              reply.authorUserId === ownerId,
                          )}
                          canDelete={canDelete(reply)}
                          onReply={openReply}
                          onDelete={setDeleteTarget}
                        />
                      </li>
                    ))}
                  </ol>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {nextCursor ? (
        <div className="flex justify-center">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isDisabled={loadingMore}
            onPress={() => void handleLoadMore()}
          >
            {loadingMore ? (
              <>
                <Spinner color="current" size="sm" />
                加载中…
              </>
            ) : (
              "加载更多评论"
            )}
          </Button>
        </div>
      ) : null}

      <Modal.Backdrop
        isOpen={Boolean(replyTarget)}
        onOpenChange={(open) => {
          if (!open) closeReply();
        }}
      >
        <Modal.Container placement="center">
          <Modal.Dialog className="sm:max-w-lg">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>
                {replyTarget
                  ? `回复 ${replyTarget.authorName}`
                  : "回复评论"}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              {replyTarget ? (
                <form onSubmit={submitReply} className="flex flex-col gap-3">
                  <div className="border-l-2 border-separator pl-3">
                    <CommentItem
                      comment={replyTarget}
                      isProjectOwner={Boolean(
                        replyTarget.authorUserId &&
                          replyTarget.authorUserId === ownerId,
                      )}
                    />
                  </div>
                  <TextArea
                    className="resize-none"
                    aria-label="回复内容"
                    rows={3}
                    maxLength={PROJECT_COMMENT_MAX_LENGTH}
                    placeholder={`回复 @${replyTarget.authorName}…`}
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.target.value)}
                    autoFocus
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">
                      {replyBody.length}/{PROJECT_COMMENT_MAX_LENGTH}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="tertiary"
                        size="sm"
                        isDisabled={replySubmitting}
                        onPress={closeReply}
                      >
                        取消
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        isDisabled={replySubmitting || !replyBody.trim()}
                      >
                        {replySubmitting ? (
                          <>
                            <Spinner color="current" size="sm" />
                            回复中…
                          </>
                        ) : (
                          "回复"
                        )}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : null}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <AlertDialog.Backdrop
        isOpen={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除评论</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>
                {deleteTarget?.parentId
                  ? "将删除这条回复。"
                  : "将删除这条评论及其下所有回复。"}
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                type="button"
                variant="tertiary"
                isDisabled={deleting}
                onPress={() => setDeleteTarget(null)}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                isDisabled={deleting}
                onPress={onDelete}
              >
                {deleting ? (
                  <>
                    <Spinner color="current" size="sm" />
                    删除中…
                  </>
                ) : (
                  "删除"
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </div>
  );
}
