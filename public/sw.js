/* eslint-disable no-undef */
/**
 * 轻量 Service Worker：缓存带 hash 的静态资源与公开页面/RSC 导航数据，
 * 让重复访问和站内前进/后退不重新等服务器。仅生产环境由 components/pwa-register.tsx 注册。
 *
 * 关键认知：客户端导航不请求 HTML 文档，只请求 RSC 数据（?_rsc=，头 RSC: 1）。
 * 因此除文档外还要缓存 RSC 响应；用户真实到访页面时后台补缓存 HTML，
 * 断网后冷启动也能打开。所有涉及登录态与写操作的路径一律绕过，绝不缓存。
 */

const VERSION = "v1";
const STATIC_CACHE = `fakepod-static-${VERSION}`;
const PAGES_CACHE = `fakepod-pages-${VERSION}`;

/** 页面缓存条目上限，超出按插入顺序（最旧的先）淘汰 */
const PAGES_MAX_ENTRIES = 80;

/** 需要登录态或写操作的路径：一律不缓存、不拦截。 */
function isPrivatePath(path) {
  if (path.startsWith("/api/")) return true;
  if (path === "/sw.js") return true;
  if (path === "/login") return true;
  if (path.startsWith("/admin")) return true;
  if (path.startsWith("/dashboard")) return true;
  if (path.startsWith("/profile")) return true;
  if (path.startsWith("/account-link")) return true;
  if (path === "/projects/new") return true;
  if (/^\/projects\/[^/]+\/(edit|tokens)(\/|$)/.test(path)) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/monaco/")
  );
}

function shouldBypass(url, request) {
  if (request.method !== "GET") return true;
  if (request.headers.has("range")) return true;
  if (url.origin !== self.location.origin) return true;
  if (isPrivatePath(url.pathname)) return true;
  return false;
}

/** Next.js 的 RSC 导航数据请求。 */
function isRscRequest(url, request) {
  return url.searchParams.has("_rsc") || request.headers.get("RSC") === "1";
}

function isCacheable(response) {
  return response.status === 200;
}

async function trimPagesCache() {
  const cache = await caches.open(PAGES_CACHE);
  const keys = await cache.keys();
  if (keys.length <= PAGES_MAX_ENTRIES) return;
  await Promise.all(
    keys
      .slice(0, keys.length - PAGES_MAX_ENTRIES)
      .map((key) => cache.delete(key)),
  );
}

/** 网络优先：成功则更新缓存，失败回退缓存。 */
async function networkFirst(request, cacheName, cacheKey, trim = false) {
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      const copy = response.clone();
      caches
        .open(cacheName)
        .then((cache) => cache.put(cacheKey, copy))
        .then(() => (trim ? trimPagesCache() : undefined));
    }
    return response;
  } catch {
    const cached = await caches
      .open(cacheName)
      .then((cache) => cache.match(cacheKey));
    return cached ?? Response.error();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== PAGES_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (shouldBypass(url, request)) return;

  // 1. 带 hash 的静态资源：缓存优先
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (isCacheable(response)) {
          cache.put(request, response.clone());
        }
        return response;
      }),
    );
    return;
  }

  // 2. 页面文档（冷启动 / 刷新 / 直接打开）：网络优先，离线回退按路径匹配
  if (request.mode === "navigate") {
    const pageKey = url.origin + url.pathname;
    event.respondWith(
      networkFirst(request, PAGES_CACHE, pageKey, true),
    );
    return;
  }

  // 3. RSC 导航数据：网络优先 + 缓存回退；完整加载时后台补缓存对应 HTML 文档
  if (isRscRequest(url, request)) {
    const rscKey = request.url;
    const isPrefetch = request.headers.get("Next-Router-Prefetch") === "1";
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (isCacheable(response)) {
            const copy = response.clone();
            caches
              .open(PAGES_CACHE)
              .then((cache) => cache.put(rscKey, copy))
              .then(() => trimPagesCache());
            if (!isPrefetch) {
              const docUrl = url.origin + url.pathname;
              fetch(docUrl)
                .then((doc) => {
                  if (isCacheable(doc)) {
                    return caches
                      .open(PAGES_CACHE)
                      .then((cache) => cache.put(docUrl, doc))
                      .then(() => trimPagesCache());
                  }
                })
                .catch(() => {});
            }
          }
          return response;
        } catch {
          const cached = await caches
            .open(PAGES_CACHE)
            .then((cache) => cache.match(rscKey));
          return cached ?? Response.error();
        }
      })(),
    );
    return;
  }
});
