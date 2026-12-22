import type { NextConfig } from "next";

const longCache = "public, max-age=31536000, immutable";
const mustRevalidate = "public, max-age=0, must-revalidate";

/**
 * Monaco 里的人工文件（非 hash 名）：不能用长缓存，
 * 否则升级 Monaco 后老用户会一直拿到旧入口。
 */
const MONACO_UNHASHED = [
  "/monaco/vs/loader.js",
  "/monaco/vs/nls.messages-loader.js",
  "/monaco/vs/nls/:path*",
  "/monaco/vs/editor/editor.main.js",
  "/monaco/vs/editor/editor.main.css",
  "/monaco/vs/basic-languages/monaco.contribution.js",
];

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    optimizePackageImports: ["@heroui/react", "@heroui/styles"],
  },
  async headers() {
    return [
      {
        // 带 hash 的 Monaco 运行时文件：长缓存
        source: "/monaco/:path*",
        headers: [{ key: "Cache-Control", value: longCache }],
      },
      // 同 key 的规则后者覆盖前者，这些必须排在 /monaco/:path* 之后
      ...MONACO_UNHASHED.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: mustRevalidate }],
      })),
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: mustRevalidate }],
      },
    ];
  },
};

export default nextConfig;
