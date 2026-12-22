"use server";

import { z } from "zod";

import {
  PROJECT_COMMENT_MAX_LENGTH,
  PROJECT_COMMENT_ROOT_PAGE_SIZE,
  type CreatedProjectComment,
  type ProjectCommentPage,
} from "@/lib/comment-types";
import {
  createProjectCommentRecord,
  decodeProjectCommentCursor,
  deleteProjectCommentRecord,
  listProjectComments,
  loadProjectCommentForDelete,
  projectExists,
} from "@/lib/project-comments";
import { revalidateProjectComments } from "@/lib/revalidate";
import { canManageProject, getSession } from "@/lib/session";

type ActionError = { ok: false; error: string };

function fail(error: string): ActionError {
  return { ok: false, error };
}

const createCommentSchema = z.object({
  projectId: z.uuid("项目不存在"),
  parentId: z.uuid("被回复的评论不存在").nullable(),
  body: z
    .string()
    .trim()
    .min(1, "评论内容不能为空")
    .max(
      PROJECT_COMMENT_MAX_LENGTH,
      `评论最多 ${PROJECT_COMMENT_MAX_LENGTH} 个字符`,
    ),
});

/** 登录用户发表项目评论（parentId 有值即回复）。 */
export async function createProjectComment(
  input: unknown,
): Promise<{ ok: true; comment: CreatedProjectComment } | ActionError> {
  const session = await getSession();
  if (!session) return fail("请先登录");

  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "输入不合法");
  }
  const { projectId, parentId, body } = parsed.data;

  if (!(await projectExists(projectId))) return fail("项目不存在");

  const authorName = session.user.name?.trim() || "用户";

  try {
    const created = await createProjectCommentRecord({
      projectId,
      parentId,
      authorUserId: session.user.id,
      authorName,
      body,
    });
    revalidateProjectComments(projectId);

    return {
      ok: true,
      comment: {
        id: created.id,
        parentId: created.parentId,
        rootId: created.rootId,
        authorUserId: session.user.id,
        authorName,
        authorAvatar: session.user.image ?? null,
        body,
        createdAt: created.createdAt.toISOString(),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "被回复的评论不存在") return fail(message);
    console.error("[project-comments] create failed:", error);
    return fail("评论提交失败，请稍后再试");
  }
}

/** 加载更多一级评论（连同其下全部回复）。 */
export async function loadMoreProjectComments(
  projectId: string,
  cursor: string | null,
): Promise<ProjectCommentPage | { error: string }> {
  if (!z.uuid().safeParse(projectId).success) return { error: "参数无效" };
  try {
    return await listProjectComments(projectId, {
      cursor: decodeProjectCommentCursor(cursor),
      limit: PROJECT_COMMENT_ROOT_PAGE_SIZE,
    });
  } catch (error) {
    console.error("[project-comments] load more failed:", error);
    return { error: "加载失败，请重试" };
  }
}

/** 删除评论：评论作者本人，或项目所有者 / 管理员。删一级评论会级联删掉整串回复。 */
export async function deleteProjectComment(
  commentId: string,
): Promise<{ ok: true } | ActionError> {
  const session = await getSession();
  if (!session) return fail("请先登录");
  if (!z.uuid().safeParse(commentId).success) return fail("评论不存在");

  const target = await loadProjectCommentForDelete(commentId);
  if (!target) return fail("评论不存在");

  const isAuthor = target.authorUserId === session.user.id;
  const canManage = canManageProject(session, { ownerId: target.ownerId });
  if (!isAuthor && !canManage) return fail("没有权限");

  const deleted = await deleteProjectCommentRecord(commentId);
  if (!deleted) return fail("评论不存在");
  revalidateProjectComments(deleted.projectId);
  return { ok: true };
}
