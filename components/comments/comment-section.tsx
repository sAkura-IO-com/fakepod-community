/**
 * 项目详情页评论区入口（服务端）：读取首屏评论并交给评论串渲染。
 * 首屏走 `"use cache"` + 按项目 tag 失效，写操作后立刻更新。
 */

import { getProjectComments } from "@/lib/project-comments";

import { CommentThread } from "./comment-thread";

export type ProjectCommentsProps = {
  projectId: string;
  ownerId: string;
};

export async function ProjectComments({ projectId, ownerId }: ProjectCommentsProps) {
  const initial = await getProjectComments(projectId);

  return (
    <section
      id="comments"
      aria-label="评论"
      className="flex flex-col border-t border-separator pt-5"
    >
      <CommentThread projectId={projectId} ownerId={ownerId} initial={initial} />
    </section>
  );
}

export function ProjectCommentsFallback() {
  return (
    <section
      aria-hidden
      className="flex flex-col gap-3 border-t border-separator pt-5"
    >
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold">评论</h2>
      </div>
      <p className="text-sm text-muted">评论加载中…</p>
    </section>
  );
}
