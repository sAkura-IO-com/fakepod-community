import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

export type Session = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export async function requireUser(callbackUrl?: string): Promise<Session> {
  const session = await getSession();
  if (!session) {
    redirect(
      callbackUrl ? `/?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/",
    );
  }
  return session;
}

/** 后台页面：需登录且为管理员，否则退回首页。 */
export async function requireAdmin(callbackUrl?: string): Promise<Session> {
  const session = await requireUser(callbackUrl);
  if (session.user.role !== "admin") redirect("/");
  return session;
}

export function isAdmin(session: Session | null): boolean {
  return session?.user.role === "admin";
}

/** 项目所属人或管理员可管理该项目（含固件版本）。 */
export function canManageProject(
  session: Session | null,
  project: { ownerId: string },
): boolean {
  if (!session) return false;
  return session.user.role === "admin" || session.user.id === project.ownerId;
}
