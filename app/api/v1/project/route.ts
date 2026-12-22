import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { project, projectCategory } from "@/db/schema";
import { apiError, readJsonObject } from "@/lib/api-route";
import { findOrCreateProjectCategory } from "@/lib/categories";
import { authenticateProjectToken } from "@/lib/project-token";
import { revalidateProjectContent } from "@/lib/revalidate";
import { categoryNameSchema, projectInputSchema } from "@/lib/validation";


function projectPayload(row: {
  id: string;
  title: string;
  summary: string;
  readme: string;
  repoUrl: string;
  categoryId: string | null;
  categoryName: string | null;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    readme: row.readme,
    repoUrl: row.repoUrl,
    category:
      row.categoryId && row.categoryName
        ? { id: row.categoryId, name: row.categoryName }
        : null,
    updatedAt: row.updatedAt,
  };
}

/** 校验项目令牌，返回令牌所属项目（含硬件分类）。 */
export async function GET(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  return NextResponse.json({ project: projectPayload(auth.project) });
}

/**
 * 更新项目信息：支持 title / summary / readme / repoUrl / category 任意子集。
 * category 传分类名称：已存在则复用，不存在则新建社区分类；传 null 或空字符串清空。
 */
export async function PATCH(request: Request) {
  const auth = await authenticateProjectToken(request);
  if (!auth.ok) return apiError(auth.status, auth.error);

  const parsedBody = await readJsonObject(request);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.body;

  const fields = ["title", "summary", "readme", "repoUrl", "category"] as const;
  if (!fields.some((field) => body[field] !== undefined)) {
    return apiError(
      400,
      "没有要更新的字段（title / summary / readme / repoUrl / category）",
    );
  }

  let categoryId = auth.project.categoryId;
  if (body.category !== undefined) {
    if (body.category === null) {
      categoryId = null;
    } else if (typeof body.category === "string") {
      if (body.category.trim() === "") {
        categoryId = null;
      } else {
        const parsedCategory = categoryNameSchema.safeParse(body.category);
        if (!parsedCategory.success) {
          return apiError(
            400,
            parsedCategory.error.issues[0]?.message ?? "分类名称不合法",
          );
        }
        const resolved = await findOrCreateProjectCategory(
          parsedCategory.data,
          null,
        );
        categoryId = resolved.category.id;
      }
    } else {
      return apiError(400, "category 必须是分类名称字符串，或 null 表示清空");
    }
  }

  const merged = {
    title: body.title === undefined ? auth.project.title : body.title,
    summary: body.summary === undefined ? auth.project.summary : body.summary,
    readme: body.readme === undefined ? auth.project.readme : body.readme,
    repoUrl: body.repoUrl === undefined ? auth.project.repoUrl : body.repoUrl,
    categoryId,
  };
  const parsed = projectInputSchema.safeParse(merged);
  if (!parsed.success) {
    return apiError(400, parsed.error.issues[0]?.message ?? "输入不合法");
  }

  const [updated] = await db
    .update(project)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(project.id, auth.project.id))
    .returning({ id: project.id });
  if (!updated) return apiError(404, "项目不存在");

  const [fresh] = await db
    .select({
      id: project.id,
      title: project.title,
      summary: project.summary,
      readme: project.readme,
      repoUrl: project.repoUrl,
      categoryId: project.categoryId,
      categoryName: projectCategory.name,
      updatedAt: project.updatedAt,
    })
    .from(project)
    .leftJoin(projectCategory, eq(projectCategory.id, project.categoryId))
    .where(eq(project.id, updated.id))
    .limit(1);
  if (!fresh) return apiError(404, "项目不存在");

  revalidateProjectContent(auth.project.id, "outside");
  return NextResponse.json({ ok: true, project: projectPayload(fresh) });
}
