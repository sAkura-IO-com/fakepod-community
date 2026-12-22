import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { count, desc, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  firmware,
  project,
  projectAttachment,
  projectCategory,
  projectImage,
  user,
} from "@/db/schema";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { renderMarkdown } from "@/lib/markdown";

/**
 * 公开页面的数据缓存（Cache Components 的 "use cache"）。
 * 30 天兜底 + tag 失效：写操作会 updateTag / revalidateTag(CACHE_TAGS.projects)。
 */

/** 缓存序列化会把 Date 变成字符串，取回时把 *At 字段还原成 Date。 */
function reviveDates<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => reviveDates(item)) as T;
  }
  if (
    value &&
    typeof value === "object" &&
    !(value instanceof Date) &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] =
        key.endsWith("At") && (typeof item === "string" || typeof item === "number")
          ? new Date(item)
          : reviveDates(item);
    }
    return out as T;
  }
  return value;
}

async function loadHomeProjects() {
  "use cache";
  cacheLife("max");
  cacheTag(CACHE_TAGS.projects);

  return db
    .select({
      id: project.id,
      title: project.title,
      summary: project.summary,
      repoUrl: project.repoUrl,
      coverUrl: project.coverUrl,
      categoryName: projectCategory.name,
      ownerName: user.name,
      ownerImage: user.image,
      updatedAt: project.updatedAt,
      firmwareCount: count(firmware.id),
    })
    .from(project)
    .innerJoin(user, eq(user.id, project.ownerId))
    .leftJoin(projectCategory, eq(projectCategory.id, project.categoryId))
    .leftJoin(firmware, eq(firmware.projectId, project.id))
    .groupBy(project.id, user.name, user.image, projectCategory.name)
    .orderBy(desc(project.updatedAt));
}

/** 首页「发现项目」列表。 */
export async function getHomeProjects() {
  return reviveDates(await loadHomeProjects());
}

export type HomeProjectItem = Awaited<ReturnType<typeof getHomeProjects>>[number];

async function loadProjectDetail(id: string) {
  "use cache";
  cacheLife("max");
  cacheTag(CACHE_TAGS.projects, CACHE_TAGS.project(id));

  const [row] = await db
    .select({
      id: project.id,
      title: project.title,
      summary: project.summary,
      readme: project.readme,
      repoUrl: project.repoUrl,
      coverUrl: project.coverUrl,
      categoryId: project.categoryId,
      categoryName: projectCategory.name,
      ownerId: project.ownerId,
      ownerName: user.name,
      ownerImage: user.image,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })
    .from(project)
    .innerJoin(user, eq(user.id, project.ownerId))
    .leftJoin(projectCategory, eq(projectCategory.id, project.categoryId))
    .where(eq(project.id, id))
    .limit(1);
  if (!row) return null;

  const [versions, images, attachments, readmeHtml] = await Promise.all([
    db
      .select()
      .from(firmware)
      .where(eq(firmware.projectId, id))
      .orderBy(desc(firmware.createdAt)),
    db
      .select({
        id: projectImage.id,
        fileName: projectImage.fileName,
      })
      .from(projectImage)
      .where(eq(projectImage.projectId, id))
      .orderBy(projectImage.createdAt),
    db
      .select({
        id: projectAttachment.id,
        fileName: projectAttachment.fileName,
        fileSize: projectAttachment.fileSize,
        createdAt: projectAttachment.createdAt,
      })
      .from(projectAttachment)
      .where(eq(projectAttachment.projectId, id))
      .orderBy(desc(projectAttachment.createdAt)),
    renderMarkdown(row.readme),
  ]);

  return { row, versions, images, attachments, readmeHtml };
}

/** 项目详情：项目信息 + 固件版本 + 画廊 + 附件 + README HTML。 */
export async function getProjectDetail(id: string) {
  const data = await loadProjectDetail(id);
  return data ? reviveDates(data) : null;
}

export type ProjectDetailData = NonNullable<
  Awaited<ReturnType<typeof getProjectDetail>>
>;

async function loadFirmwareDetail(id: string) {
  "use cache";
  cacheLife("max");
  cacheTag(CACHE_TAGS.projects);

  const [row] = await db
    .select({
      id: firmware.id,
      projectId: firmware.projectId,
      projectTitle: project.title,
      projectOwnerId: project.ownerId,
      version: firmware.version,
      notes: firmware.notes,
      fileName: firmware.fileName,
      fileSize: firmware.fileSize,
      flashAddress: firmware.flashAddress,
      createdAt: firmware.createdAt,
    })
    .from(firmware)
    .innerJoin(project, eq(project.id, firmware.projectId))
    .where(eq(firmware.id, id))
    .limit(1);
  if (!row) return null;
  const notesHtml = await renderMarkdown(row.notes);
  return { row, notesHtml };
}

/** 固件详情：版本信息 + 所属项目 + 版本说明 HTML。 */
export async function getFirmwareDetail(id: string) {
  const data = await loadFirmwareDetail(id);
  return data ? reviveDates(data) : null;
}

/** 构建期生成预渲染参数用：全部项目 id。 */
export async function listAllProjectIds(): Promise<string[]> {
  const rows = await db.select({ id: project.id }).from(project);
  return rows.map((row) => row.id);
}

/** 构建期生成预渲染参数用：全部固件 id。 */
export async function listAllFirmwareIds(): Promise<string[]> {
  const rows = await db.select({ id: firmware.id }).from(firmware);
  return rows.map((row) => row.id);
}
