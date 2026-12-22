import "server-only";

import rehypeExternalLinks from "rehype-external-links";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

/**
 * 与 ska-web 同一条 unified 管线：GFM 表格 / 任务列表、标题锚点、外链新窗口。
 * 内容来自任意登录用户，因此不启用 rehype-raw，并过一遍 rehype-sanitize
 * 去掉内联脚本、事件属性等危险 HTML。
 */
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeSlug)
  .use(rehypeExternalLinks, {
    target: "_blank",
    rel: ["noopener", "noreferrer"],
  })
  .use(rehypeStringify);

export async function renderMarkdown(source: string): Promise<string> {
  if (!source.trim()) return "";
  const file = await processor.process(source);
  return String(file);
}
