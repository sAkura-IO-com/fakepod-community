"use server";

import { renderMarkdown } from "@/lib/markdown";
import { getSession } from "@/lib/session";

const MAX_PREVIEW_CHARS = 100_000;

/** 编辑器实时预览：只对已登录用户开放，并限制输入长度避免匿名放大请求。 */
export async function renderMarkdownPreviewAction(
  source: string,
): Promise<string> {
  const session = await getSession();
  if (!session) return "";
  if (typeof source !== "string" || source.length > MAX_PREVIEW_CHARS) {
    return "";
  }
  return renderMarkdown(source);
}
