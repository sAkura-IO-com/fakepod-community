"use client";

/**
 * 用于全站生产环境注册 Service Worker（public/sw.js），避免干扰开发热更新。
 * 涉及页面：全站布局
 */

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }
    const register = () => {
      void navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.warn("Service Worker 注册失败:", error);
      });
    };
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
