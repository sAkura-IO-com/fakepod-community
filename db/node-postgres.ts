import { drizzle } from "drizzle-orm/node-postgres";

import * as schema from "./schema";

/**
 * 仅在 `DRIZZLE_DRIVER=node-postgres` 时由 db/index.ts 动态加载，
 * 走常规 TCP 的 pg 连接池（本地开发 / 非 Neon 环境）。
 */
export function createNodePostgresDb(url: string) {
  return drizzle(url, { schema });
}
