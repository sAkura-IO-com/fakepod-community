import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { CiApiPrompt } from "@/components/ci-api-prompt";
import { CiApiReferencePrompt } from "@/components/ci-api-reference-prompt";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectTokens } from "@/components/project-tokens";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { project, projectToken } from "@/db/schema";
import { canManageProject, requireUser } from "@/lib/session";

function TokensFallback() {
  return (
    <PageShell>
      <div className="flex min-h-[calc(100dvh-11.75rem)] flex-1 flex-col px-4 py-4 sm:px-5 sm:py-5 lg:min-h-0">
        <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-2xl border border-separator bg-surface p-5">
          <Skeleton className="h-8 w-40" />
          <div className="flex flex-wrap gap-3">
            <Skeleton className="h-24 min-w-0 flex-1 basis-[420px]" />
            <Skeleton className="h-24 min-w-0 flex-1 basis-[420px]" />
          </div>
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </PageShell>
  );
}

async function ProjectTokensContent({
  params,
}: Pick<PageProps<"/projects/[id]/tokens">, "params">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const session = await requireUser(`/projects/${id}/tokens`);

  const [row] = await db
    .select({ id: project.id, title: project.title, ownerId: project.ownerId })
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  if (!row) notFound();
  if (!canManageProject(session, row)) redirect(`/projects/${id}`);

  const apiBaseUrl = `${(process.env.BETTER_AUTH_URL ?? "").trim().replace(/\/+$/, "")}/api/v1`;
  const tokens = await db
    .select({
      id: projectToken.id,
      name: projectToken.name,
      tokenPrefix: projectToken.tokenPrefix,
      createdAt: projectToken.createdAt,
      lastUsedAt: projectToken.lastUsedAt,
    })
    .from(projectToken)
    .where(eq(projectToken.projectId, id))
    .orderBy(desc(projectToken.createdAt));

  return (
    <PageShell>
      <PageHeader
        title="CI 令牌"
        description={row.title}
        backHref={`/projects/${row.id}`}
        backLabel="返回项目"
      />
      <div className="flex min-h-[calc(100dvh-11.75rem)] flex-1 flex-col px-4 py-4 sm:px-5 sm:py-5 lg:min-h-0">
        <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-2xl border border-separator bg-surface p-5">
          <p className="text-sm text-muted">
            创建项目级令牌，用于 CI 自动发布固件、管理项目信息、图片与工具附件。
          </p>
          <div className="flex flex-wrap items-stretch gap-3">
            <div className="flex min-w-0 flex-1 basis-[420px] [&>*]:w-full">
              <CiApiPrompt apiBaseUrl={apiBaseUrl} />
            </div>
            <div className="flex min-w-0 flex-1 basis-[420px] [&>*]:w-full">
              <CiApiReferencePrompt apiBaseUrl={apiBaseUrl} />
            </div>
          </div>
          <ProjectTokens
            projectId={row.id}
            tokens={tokens.map((token) => ({
              id: token.id,
              name: token.name,
              tokenPrefix: token.tokenPrefix,
              createdAt: token.createdAt.toISOString(),
              lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
            }))}
          />
        </div>
      </div>
    </PageShell>
  );
}

export default function ProjectTokensPage({
  params,
}: PageProps<"/projects/[id]/tokens">) {
  return (
    <Suspense fallback={<TokensFallback />}>
      <ProjectTokensContent params={params} />
    </Suspense>
  );
}
