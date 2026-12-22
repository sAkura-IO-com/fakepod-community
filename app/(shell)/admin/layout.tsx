import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/session";

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin("/admin/users");
  return <>{children}</>;
}

function AdminFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PageShell>
      <PageHeader title="后台" />
      <div className="p-4 sm:p-5">
        <Suspense fallback={<AdminFallback />}>
          <AdminGate>
            <Suspense fallback={<AdminFallback />}>{children}</Suspense>
          </AdminGate>
        </Suspense>
      </div>
    </PageShell>
  );
}
