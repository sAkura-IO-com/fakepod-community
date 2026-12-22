import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  or,
} from "drizzle-orm";

import { db } from "@/db";
import { project, projectComment, user } from "@/db/schema";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  PROJECT_COMMENT_ROOT_PAGE_SIZE,
  type ProjectComment,
  type ProjectCommentPage,
} from "@/lib/comment-types";

/** 一篇文章的话题不在，这里是项目评论：两级扁平楼层，按一级评论游标分页。 */
export type ProjectCommentCursor = { createdAt: Date; id: string };

/** 游标编码成不透明字符串：客户端只负责原样回传。 */
export function encodeProjectCommentCursor(cursor: ProjectCommentCursor): string {
  return `${cursor.createdAt.toISOString()}|${cursor.id}`;
}

export function decodeProjectCommentCursor(
  value: unknown,
): ProjectCommentCursor | null {
  if (typeof value !== "string") return null;
  const [iso, id] = value.split("|");
  if (!iso || !id) return null;
  const createdAt = new Date(iso);
  if (Number.isNaN(createdAt.getTime())) return null;
  return { createdAt, id };
}

/** 公开读白名单：authorImage 来自 leftJoin user，不整行透传。 */
const COMMENT_COLUMNS = {
  id: projectComment.id,
  parentId: projectComment.parentId,
  rootId: projectComment.rootId,
  authorUserId: projectComment.authorUserId,
  authorName: projectComment.authorName,
  body: projectComment.body,
  createdAt: projectComment.createdAt,
  authorImage: user.image,
} as const;

type CommentRow = {
  id: string;
  parentId: string | null;
  rootId: string | null;
  authorUserId: string | null;
  authorName: string;
  body: string;
  createdAt: Date;
  authorImage: string | null;
};

function toProjectComment(row: CommentRow): ProjectComment {
  return {
    id: row.id,
    parentId: row.parentId,
    rootId: row.rootId,
    authorUserId: row.authorUserId,
    authorName: row.authorName,
    authorAvatar: row.authorImage,
    body: row.body,
    createdAt: row.createdAt,
  };
}

/**
 * 两级扁平：先按时间倒序取一批根评论，再把它们下面的全部回复一次取回。
 * 回复不分页——一级评论的讨论串长度可控，多一次查询换掉「展开更多回复」的交互成本。
 */
export async function listProjectComments(
  projectId: string,
  options: { cursor?: ProjectCommentCursor | null; limit?: number } = {},
): Promise<ProjectCommentPage> {
  const limit = options.limit ?? PROJECT_COMMENT_ROOT_PAGE_SIZE;
  const cursor = options.cursor ?? null;

  const roots = await db
    .select(COMMENT_COLUMNS)
    .from(projectComment)
    .leftJoin(user, eq(user.id, projectComment.authorUserId))
    .where(
      and(
        eq(projectComment.projectId, projectId),
        isNull(projectComment.rootId),
        cursor
          ? or(
              lt(projectComment.createdAt, cursor.createdAt),
              and(
                eq(projectComment.createdAt, cursor.createdAt),
                lt(projectComment.id, cursor.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(projectComment.createdAt), desc(projectComment.id))
    .limit(limit + 1);

  const hasMore = roots.length > limit;
  const page = hasMore ? roots.slice(0, limit) : roots;
  const last = page.at(-1);

  const replies = page.length
    ? await db
        .select(COMMENT_COLUMNS)
        .from(projectComment)
        .leftJoin(user, eq(user.id, projectComment.authorUserId))
        .where(
          inArray(
            projectComment.rootId,
            page.map((row) => row.id),
          ),
        )
        .orderBy(asc(projectComment.createdAt), asc(projectComment.id))
    : [];

  const [totals] = await db
    .select({ total: count() })
    .from(projectComment)
    .where(eq(projectComment.projectId, projectId));

  return {
    roots: page.map(toProjectComment),
    replies: replies.map(toProjectComment),
    nextCursor:
      hasMore && last
        ? encodeProjectCommentCursor({ createdAt: last.createdAt, id: last.id })
        : null,
    total: Number(totals?.total ?? 0),
  };
}

/** 缓存序列化会把 Date 变成字符串，取回时把 *At 字段还原成 Date。 */
function reviveDates(value: ProjectCommentPage): ProjectCommentPage {
  const revive = (item: ProjectComment): ProjectComment => ({
    ...item,
    createdAt:
      item.createdAt instanceof Date
        ? item.createdAt
        : new Date(item.createdAt),
  });
  return {
    roots: value.roots.map(revive),
    replies: value.replies.map(revive),
    nextCursor: value.nextCursor,
    total: value.total,
  };
}

async function loadProjectCommentsCached(projectId: string) {
  "use cache";
  cacheLife("max");
  cacheTag(CACHE_TAGS.projectComments(projectId));
  return listProjectComments(projectId);
}

/** 项目详情页评论首屏：走缓存，评论写操作按项目 tag 失效。 */
export async function getProjectComments(
  projectId: string,
): Promise<ProjectCommentPage> {
  return reviveDates(await loadProjectCommentsCached(projectId));
}

export type CreateProjectCommentRecordInput = {
  projectId: string;
  parentId: string | null;
  authorUserId: string;
  authorName: string;
  body: string;
};

/**
 * 写入一条项目评论。回复的 rootId 由服务端按父评论推导（回复的回复也归到根下），
 * 客户端传来的 parentId 只代表「回复谁」。
 */
export async function createProjectCommentRecord(
  input: CreateProjectCommentRecordInput,
): Promise<{
  id: string;
  parentId: string | null;
  rootId: string | null;
  createdAt: Date;
}> {
  let rootId: string | null = null;

  if (input.parentId) {
    const [parent] = await db
      .select({
        id: projectComment.id,
        rootId: projectComment.rootId,
        projectId: projectComment.projectId,
      })
      .from(projectComment)
      .where(eq(projectComment.id, input.parentId))
      .limit(1);
    if (!parent || parent.projectId !== input.projectId) {
      throw new Error("被回复的评论不存在");
    }
    rootId = parent.rootId ?? parent.id;
  }

  const [row] = await db
    .insert(projectComment)
    .values({
      projectId: input.projectId,
      parentId: input.parentId,
      rootId,
      authorUserId: input.authorUserId,
      authorName: input.authorName,
      body: input.body,
    })
    .returning({
      id: projectComment.id,
      parentId: projectComment.parentId,
      rootId: projectComment.rootId,
      createdAt: projectComment.createdAt,
    });

  if (!row) throw new Error("评论写入失败");
  return row;
}

export async function projectExists(id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  return Boolean(row);
}

/** 删除评论前查权限上下文：评论作者、所属项目与项目所有者。 */
export async function loadProjectCommentForDelete(id: string): Promise<{
  id: string;
  projectId: string;
  authorUserId: string | null;
  ownerId: string;
} | null> {
  const [row] = await db
    .select({
      id: projectComment.id,
      projectId: projectComment.projectId,
      authorUserId: projectComment.authorUserId,
      ownerId: project.ownerId,
    })
    .from(projectComment)
    .innerJoin(project, eq(project.id, projectComment.projectId))
    .where(eq(projectComment.id, id))
    .limit(1);
  return row ?? null;
}

export async function deleteProjectCommentRecord(
  id: string,
): Promise<{ projectId: string } | null> {
  const rows = await db
    .delete(projectComment)
    .where(eq(projectComment.id, id))
    .returning({ id: projectComment.id, projectId: projectComment.projectId });
  return rows[0] ? { projectId: rows[0].projectId } : null;
}
