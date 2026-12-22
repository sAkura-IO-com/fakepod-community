import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectForm } from "@/components/project-form";
import { Skeleton } from "@/components/ui/skeleton";
import { listProjectCategories } from "@/lib/categories";
import { requireUser } from "@/lib/session";

async function NewProjectGate() {
  await requireUser("/projects/new");
  const categories = await listProjectCategories();
  return (
    <div className="p-4 sm:p-5">
      <div className="rounded-2xl border border-separator bg-surface p-5">
        <ProjectForm categories={categories} />
      </div>
    </div>
  );
}

function NewProjectFallback() {
  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-separator bg-surface p-5">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-10 w-24 rounded-full" />
      </div>
    </div>
  );
}

export default function NewProjectPage() {
  return (
    <PageShell>
      <PageHeader title="新建项目" backHref="/" backLabel="返回首页" />
      <Suspense fallback={<NewProjectFallback />}>
        <NewProjectGate />
      </Suspense>
    </PageShell>
  );
}
