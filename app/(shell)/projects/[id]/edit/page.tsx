import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { DeleteProjectButton } from "@/components/delete-project-button";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectForm } from "@/components/project-form";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { project } from "@/db/schema";
import { listProjectCategories } from "@/lib/categories";
import { canManageProject, requireUser } from "@/lib/session";

function EditProjectFallback() {
  return (
    <PageShell>
      <div className="flex flex-col px-4 py-4 sm:px-5 sm:py-5 lg:min-h-[calc(100dvh-11.75rem)] lg:flex-1">
        <div className="flex flex-col rounded-2xl border border-separator bg-surface p-5 lg:min-h-0 lg:flex-1">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="min-h-40 w-full flex-1" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
      </div>
    </PageShell>
  );
}

async function EditProjectContent({
  params,
}: Pick<PageProps<"/projects/[id]/edit">, "params">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const session = await requireUser(`/projects/${id}/edit`);

  const [row] = await db
    .select()
    .from(project)
    .where(eq(project.id, id))
    .limit(1);
  if (!row) notFound();
  if (!canManageProject(session, row)) redirect(`/projects/${id}`);
  const categories = await listProjectCategories();

  return (
    <PageShell>
      <PageHeader
        title="编辑项目"
        description={row.title}
        backHref={`/projects/${row.id}`}
        backLabel="返回项目"
      />
      <div className="flex flex-col px-4 py-4 sm:px-5 sm:py-5 lg:min-h-[calc(100dvh-11.75rem)] lg:flex-1">
        <div className="flex flex-col rounded-2xl border border-separator bg-surface p-5 lg:min-h-0 lg:flex-1">
          <ProjectForm
            categories={categories}
            project={{
              id: row.id,
              title: row.title,
              summary: row.summary,
              readme: row.readme,
              repoUrl: row.repoUrl,
              coverUrl: row.coverUrl,
              categoryId: row.categoryId,
            }}
            deleteButton={
              <DeleteProjectButton
                projectId={row.id}
                title={row.title}
                size="md"
              />
            }
            fillHeight
          />
        </div>
      </div>
    </PageShell>
  );
}

export default function EditProjectPage({
  params,
}: PageProps<"/projects/[id]/edit">) {
  return (
    <Suspense fallback={<EditProjectFallback />}>
      <EditProjectContent params={params} />
    </Suspense>
  );
}
