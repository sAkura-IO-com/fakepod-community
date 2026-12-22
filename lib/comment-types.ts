/** 评论区正文长度上限，与数据库 check 保持一致。 */
export const PROJECT_COMMENT_MAX_LENGTH = 2000;

/** 一页一级评论条数，服务端首屏与「加载更多」共用。 */
export const PROJECT_COMMENT_ROOT_PAGE_SIZE = 20;

export type ProjectComment = {
  id: string;
  parentId: string | null;
  rootId: string | null;
  authorUserId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  createdAt: Date | string;
};

export type ProjectCommentPage = {
  roots: ProjectComment[];
  replies: ProjectComment[];
  nextCursor: string | null;
  total: number;
};

/** 提交成功后回给前端做乐观插入的形态：createdAt 为 ISO 字符串。 */
export type CreatedProjectComment = {
  id: string;
  parentId: string | null;
  rootId: string | null;
  authorUserId: string;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  createdAt: string;
};
