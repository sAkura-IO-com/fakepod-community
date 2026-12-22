"use client";

import { useSession } from "@/lib/auth-client";

export type SessionUserInfo = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isAdmin: boolean;
};

export function useSessionUser(): {
  user: SessionUserInfo | null;
  isPending: boolean;
} {
  const { data, isPending } = useSession();
  const user = data
    ? {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        image: data.user.image ?? null,
        isAdmin: (data.user as { role?: string | null }).role === "admin",
      }
    : null;
  return { user, isPending };
}

/** 客户端版的 canManageProject 判断（管理员或项目所有者）。 */
export function useCanManageProject(ownerId: string): boolean {
  const { user } = useSessionUser();
  return Boolean(user && (user.isAdmin || user.id === ownerId));
}
