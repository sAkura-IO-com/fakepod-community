import "server-only";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/cache-tags";

export type CacheRefresh = "action" | "outside";

/**
 * 项目 / 固件 / 画廊 / 附件写操作后的统一失效：
 * - revalidatePath 保留原有的路由刷新行为
 * - action：Server Action 里用 updateTag，当前请求立刻读到新内容
 * - outside：Route Handler / 脚本里用 revalidateTag(expire: 0)，不能调用 updateTag
 */
export function revalidateProjectContent(
  projectId: string | undefined,
  context: CacheRefresh,
) {
  revalidatePath("/");
  revalidatePath("/dashboard");
  if (projectId) revalidatePath(`/projects/${projectId}`);
  revalidatePath("/admin/storage");

  if (context === "action") {
    updateTag(CACHE_TAGS.projects);
    revalidateTag(CACHE_TAGS.projects, "max");
    if (projectId) {
      updateTag(CACHE_TAGS.project(projectId));
      revalidateTag(CACHE_TAGS.project(projectId), "max");
    }
    return;
  }

  revalidateTag(CACHE_TAGS.projects, { expire: 0 });
  if (projectId) revalidateTag(CACHE_TAGS.project(projectId), { expire: 0 });
}

/**
 * 评论区写操作后的失效：只清该项目的评论缓存（列表 + 首屏），
 * 项目详情本身（标题、固件等）不受影响，所以不整包清 projects。
 */
export function revalidateProjectComments(
  projectId: string,
  context: CacheRefresh = "action",
): void {
  revalidatePath(`/projects/${projectId}`);
  const tag = CACHE_TAGS.projectComments(projectId);
  if (context === "action") {
    updateTag(tag);
    revalidateTag(tag, "max");
    return;
  }
  revalidateTag(tag, { expire: 0 });
}
