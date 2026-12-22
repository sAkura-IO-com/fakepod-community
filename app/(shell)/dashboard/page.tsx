import { Suspense } from "react";
import Link from "next/link";
import { count, desc, eq } from "drizzle-orm";
import { buttonVariants } from "@heroui/styles";
import { Card } from "@heroui/react";
import { FolderKanban, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectCard } from "@/components/project-card";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { firmware, project, projectCategory, user } from "@/db/schema";
import { isAdmin, requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

function DashboardFallback() {
  return (
    <PageShell>
      <PageHeader title="项目" />
      <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </PageShell>
  );
}

async function DashboardContent() {
  const session = await requireUser("/dashboard");
  const admin = isAdmin(session);
  const where = admin ? undefined : eq(project.ownerId, session.user.id);

  const projects = await db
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
    .where(where)
    .groupBy(project.id, user.name, user.image, projectCategory.name)
    .orderBy(desc(project.updatedAt));

  return (
    <PageShell>
      <PageHeader
        title={admin ? "全部项目" : "我的项目"}
        actions={
          <Link
            href="/projects/new"
            className={cn(
              buttonVariants({ variant: "primary", size: "md" }),
              "rounded-full",
            )}
          >
            <Plus className="size-4" />
            新建项目
          </Link>
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-5">
        {projects.length === 0 ? (
          <Card className="items-center gap-3 border border-separator bg-surface p-8 text-center shadow-none">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
              <FolderKanban className="size-6" />
            </span>
            <Card.Header className="items-center gap-1">
              <Card.Title>还没有项目</Card.Title>
            </Card.Header>
            <Card.Footer>
              <Link
                href="/projects/new"
                className={cn(
                  buttonVariants({ variant: "primary", size: "md" }),
                  "rounded-full",
                )}
              >
                新建项目
              </Link>
            </Card.Footer>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((item) => (
              <ProjectCard
                key={item.id}
                item={item}
                variant="discover"
              />
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardContent />
    </Suspense>
  );
}
