import { Card } from "@heroui/react";
import { Layers } from "lucide-react";

import { NewProjectCta } from "@/components/new-project-cta";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { ProjectCard } from "@/components/project-card";
import { getHomeProjects } from "@/lib/cache";

export default async function HomePage() {
  const projects = await getHomeProjects();

  return (
    <PageShell>
      <PageHeader title="发现项目" />

      <div className="flex flex-col gap-4 p-4 sm:p-5">
        {projects.length === 0 ? (
          <Card className="items-center gap-3 border border-separator bg-surface p-8 text-center shadow-none">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
              <Layers className="size-6" />
            </span>
            <Card.Header className="items-center gap-1">
              <Card.Title>还没有项目</Card.Title>
            </Card.Header>
            <Card.Footer>
              <NewProjectCta label="创建第一个项目" />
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
