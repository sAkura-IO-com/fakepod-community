import { z } from "zod";

import { parseRepositoryUrl } from "@/lib/repo-url";

/** 分类名归一化：去首尾空白并把连续空白压成单个空格。 */
export function normalizeCategoryName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** 分类名去重键：忽略大小写。 */
export function categoryNameKey(name: string): string {
  return normalizeCategoryName(name).toLowerCase();
}

export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, "请输入分类名称")
  .max(30, "分类名称最多 30 个字符")
  .transform(normalizeCategoryName);

export const projectInputSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(80, "标题最多 80 个字符"),
  categoryId: z.uuid("分类不存在").nullable(),
  summary: z.string().trim(),
  readme: z.string().trim(),
  repoUrl: z
    .string()
    .trim()
    .max(300, "仓库链接最多 300 个字符")
    .refine(
      (value) => value === "" || parseRepositoryUrl(value) !== null,
      "请输入有效的 GitHub 或 Gitee 仓库链接，如 https://github.com/owner/repo",
    )
    .transform((value) => {
      const parsed = parseRepositoryUrl(value);
      return parsed ? parsed.url : "";
    }),
});

export const firmwareMetaSchema = z.object({
  version: z.string().trim().min(1, "版本不能为空").max(40, "版本最多 40 个字符"),
  notes: z.string().trim(),
  flashAddress: z
    .string()
    .trim()
    .regex(/^0x[0-9a-fA-F]{1,8}$/, "烧录地址格式如 0x0"),
});

export const MAX_FIRMWARE_BYTES = 64 * 1024 * 1024;
export const MAX_GALLERY_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_GALLERY_IMAGES = 10;
export const MAX_PROJECT_COVER_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 64 * 1024 * 1024;
export const MAX_PROJECT_ATTACHMENTS = 20;

/** 新上传的固件统一为自动压缩后的 .tar.gz（兼容历史已存在的 .bin 数据）。 */
export function isFirmwareArchiveFileName(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith(".tar.gz");
}

export const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

export function getImageExtension(fileName: string): string | null {
  const ext = fileName.trim().toLowerCase().split(".").pop() ?? "";
  return IMAGE_MIME_BY_EXTENSION[ext] ? ext : null;
}

/** 附件保留原文件扩展名（仅允许短的字母数字扩展名），没有扩展名也允许。 */
export function getAttachmentExtension(fileName: string): string {
  const base = fileName.trim().split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  const rawExt = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,12}$/.test(rawExt) ? `.${rawExt}` : "";
}

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type FirmwareMetaInput = z.infer<typeof firmwareMetaSchema>;
