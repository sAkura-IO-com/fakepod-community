import type { ReactNode } from "react";

export function PageShell({ children }: { children: ReactNode }) {
  return <main className="flex min-w-0 flex-1 flex-col">{children}</main>;
}
