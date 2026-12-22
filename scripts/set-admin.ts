import { eq } from "drizzle-orm";

import { db } from "../db";
import { user } from "../db/schema";

const email = process.argv[2];
if (!email) {
  console.error("用法: bun --env-file=.env scripts/set-admin.ts <email> [admin|user]");
  process.exit(1);
}
const role = process.argv[3] === "user" ? "user" : "admin";

const updated = await db
  .update(user)
  .set({ role })
  .where(eq(user.email, email))
  .returning({ id: user.id, email: user.email, role: user.role });

if (updated.length === 0) {
  console.error(`找不到用户 ${email}`);
  process.exit(1);
}
console.log(`${updated[0].email} → ${updated[0].role}`);
