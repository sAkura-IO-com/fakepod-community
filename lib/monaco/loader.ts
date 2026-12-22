import { loader } from "@monaco-editor/react";

// 自托管 monaco 静态资源（scripts/copy-monaco.ts 在 postinstall 生成），不依赖 CDN；
// vs/nls 指定简体中文语言包（public/monaco/vs/nls/lang/zh-cn.js）
loader.config({
  paths: { vs: "/monaco/vs" },
  "vs/nls": { availableLanguages: { "*": "zh-cn" } },
});

export function preloadMonaco(): void {
  void loader.init().catch((error) => {
    if (error?.type !== "cancelation") {
      console.error("Monaco preload error:", error);
    }
  });
}
