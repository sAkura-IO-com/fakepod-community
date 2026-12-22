import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";

import * as schema from "./schema";

/**
 * Drizzle Postgres 客户端（双连接器）。
 * 默认 Neon serverless（Vercel 部署）；只有 `DRIZZLE_DRIVER=node-postgres`
 * 时才动态加载 `pg` 连接池（本地 pgsql）。
 * 需配置 `DATABASE_URL`（Neon 建议带 `?sslmode=require`）。
 */
const databaseUrl =
  process.env.DATABASE_URL ??
  // 占位，保证未加载 env 时也能通过 typecheck；实际查询需真实 URL
  "postgres://user:***@localhost:5432/fakepod_s31";

async function openDatabase() {
  if (process.env.DRIZZLE_DRIVER === "node-postgres") {
    const { createNodePostgresDb } = await import("./node-postgres");
    return createNodePostgresDb(databaseUrl);
  }
  return drizzleNeon(databaseUrl, { schema });
}

export const db = await openDatabase();
