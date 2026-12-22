import { count, desc, eq } from "drizzle-orm";
import { Chip } from "@heroui/react";

import { UserActions } from "@/components/admin/user-actions";
import { db } from "@/db";
import { project, user } from "@/db/schema";
import { formatDate } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export default async function AdminUsersPage() {
  const session = await requireAdmin("/admin/users");
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      projectCount: count(project.id),
    })
    .from(user)
    .leftJoin(project, eq(project.ownerId, user.id))
    .groupBy(user.id)
    .orderBy(desc(user.createdAt));

  return (
    <section className="flex flex-col gap-4">
      <p className="text-xs text-muted">{rows.length} 位用户</p>
      <div className="overflow-x-auto rounded-2xl border border-separator bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-separator text-left text-xs text-muted">
              <th className="px-3.5 py-2.5 font-medium">用户名</th>
              <th className="px-3.5 py-2.5 font-medium">邮箱</th>
              <th className="px-3.5 py-2.5 font-medium">角色</th>
              <th className="px-3.5 py-2.5 font-medium">项目</th>
              <th className="px-3.5 py-2.5 font-medium">注册于</th>
              <th className="px-3.5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-separator last:border-0"
              >
                <td className="px-3.5 py-3">
                  <span className="font-medium">{row.name}</span>
                  {row.id === session.user.id ? (
                    <span className="ml-1.5 text-xs text-muted">（我）</span>
                  ) : null}
                </td>
                <td className="px-3.5 py-3 text-muted">{row.email}</td>
                <td className="px-3.5 py-3">
                  <Chip
                    size="sm"
                    variant="soft"
                    color={row.role === "admin" ? "accent" : "default"}
                  >
                    {row.role === "admin" ? "管理员" : "用户"}
                  </Chip>
                </td>
                <td className="px-3.5 py-3 text-muted">{row.projectCount}</td>
                <td className="px-3.5 py-3 text-muted">
                  {formatDate(row.createdAt)}
                </td>
                <td className="px-3.5 py-3">
                  <UserActions
                    user={{
                      id: row.id,
                      name: row.name,
                      email: row.email,
                      role: row.role,
                    }}
                    isSelf={row.id === session.user.id}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
