import "server-only";

import {
  parseRepositoryUrl,
  type ParsedRepositoryUrl,
} from "@/lib/repo-url";

const MAX_README_CHARS = 120_000;

export type RepositoryInfo = {
  repoUrl: string;
  title: string;
  summary: string;
  readme: string;
};

export type RepositoryInfoError = { ok: false; error: string };

function githubHeaders(accept: string): HeadersInit {
  const token = process.env.GITHUB_TOKEN?.trim();
  return {
    Accept: accept,
    "User-Agent": "fakepod-s31",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function giteeHeaders(): HeadersInit {
  return {
    Accept: "application/json",
    "User-Agent": "fakepod-s31",
  };
}

function giteeApiUrl(path: string): string {
  const url = new URL(`https://gitee.com/api/v5${path}`);
  const token = process.env.GITEE_TOKEN?.trim();
  if (token) url.searchParams.set("access_token", token);
  return url.toString();
}

function truncateReadme(text: string): string {
  return text.length > MAX_README_CHARS
    ? `${text.slice(0, MAX_README_CHARS)}\n\n> README 过长，已截断。`
    : text;
}

/**
 * 通过 GitHub REST API 读取仓库名称、简介与 README。
 * API 地址固定为 api.github.com，用户输入只用于拼 owner/repo，不构成 SSRF。
 */
async function fetchGitHubRepositoryInfo(
  parsed: ParsedRepositoryUrl,
): Promise<{ ok: true; data: RepositoryInfo } | RepositoryInfoError> {
  const { owner, repo } = parsed;
  const base = `https://api.github.com/repos/${owner}/${repo}`;

  let repoResponse: Response;
  try {
    repoResponse = await fetch(base, {
      headers: githubHeaders("application/vnd.github+json"),
      cache: "no-store",
    });
  } catch {
    return { ok: false, error: "无法连接 GitHub，请稍后重试" };
  }
  if (repoResponse.status === 404) {
    return { ok: false, error: "仓库不存在，或当前 GitHub 密钥无权访问该仓库" };
  }
  if (repoResponse.status === 401 || repoResponse.status === 403) {
    const remaining = repoResponse.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      return { ok: false, error: "GitHub API 请求额度已用完，请稍后再试" };
    }
    return { ok: false, error: "GitHub 拒绝了请求，请检查 GITHUB_TOKEN 配置" };
  }
  if (!repoResponse.ok) {
    return {
      ok: false,
      error: `获取仓库信息失败（GitHub ${repoResponse.status}）`,
    };
  }

  const repoData = (await repoResponse.json().catch(() => null)) as {
    name?: unknown;
    description?: unknown;
    full_name?: unknown;
  } | null;
  if (!repoData) return { ok: false, error: "GitHub 返回了无法解析的数据" };

  const repoName =
    typeof repoData.name === "string" && repoData.name.trim() !== ""
      ? repoData.name.trim()
      : repo;
  const title = repoName.slice(0, 80);
  const summary =
    typeof repoData.description === "string"
      ? repoData.description.trim().slice(0, 500)
      : "";

  let readme = "";
  try {
    const readmeResponse = await fetch(`${base}/readme`, {
      headers: githubHeaders("application/vnd.github.raw+json"),
      cache: "no-store",
    });
    if (readmeResponse.ok) {
      readme = truncateReadme(await readmeResponse.text());
    }
  } catch {
    // README 获取失败不影响仓库名称与简介
  }

  return {
    ok: true,
    data: {
      repoUrl: parsed.url,
      title,
      summary,
      readme,
    },
  };
}

/**
 * 通过 Gitee OpenAPI v5 读取仓库名称、简介与 README。
 * API 地址固定为 gitee.com，用户输入只用于拼 owner/repo，不构成 SSRF。
 */
async function fetchGiteeRepositoryInfo(
  parsed: ParsedRepositoryUrl,
): Promise<{ ok: true; data: RepositoryInfo } | RepositoryInfoError> {
  const { owner, repo } = parsed;
  const base = giteeApiUrl(`/repos/${owner}/${repo}`);

  let repoResponse: Response;
  try {
    repoResponse = await fetch(base, {
      headers: giteeHeaders(),
      cache: "no-store",
    });
  } catch {
    return { ok: false, error: "无法连接 Gitee，请稍后重试" };
  }
  if (repoResponse.status === 404) {
    return { ok: false, error: "仓库不存在，或当前 Gitee 密钥无权访问该仓库" };
  }
  if (repoResponse.status === 401 || repoResponse.status === 403) {
    return { ok: false, error: "Gitee 拒绝了请求，请检查 GITEE_TOKEN 配置" };
  }
  if (!repoResponse.ok) {
    return {
      ok: false,
      error: `获取仓库信息失败（Gitee ${repoResponse.status}）`,
    };
  }

  const repoData = (await repoResponse.json().catch(() => null)) as {
    name?: unknown;
    description?: unknown;
    full_name?: unknown;
  } | null;
  if (!repoData) return { ok: false, error: "Gitee 返回了无法解析的数据" };

  const repoName =
    typeof repoData.name === "string" && repoData.name.trim() !== ""
      ? repoData.name.trim()
      : repo;
  const title = repoName.slice(0, 80);
  const summary =
    typeof repoData.description === "string"
      ? repoData.description.trim().slice(0, 500)
      : "";

  let readme = "";
  try {
    const readmeResponse = await fetch(`${base}/readme`, {
      headers: giteeHeaders(),
      cache: "no-store",
    });
    if (readmeResponse.ok) {
      const readmeData = (await readmeResponse.json().catch(() => null)) as {
        content?: unknown;
        encoding?: unknown;
      } | null;
      if (readmeData && typeof readmeData.content === "string") {
        const raw =
          readmeData.encoding === "base64"
            ? Buffer.from(readmeData.content, "base64").toString("utf8")
            : readmeData.content;
        readme = truncateReadme(raw);
      }
    }
  } catch {
    // README 获取失败不影响仓库名称与简介
  }

  return {
    ok: true,
    data: {
      repoUrl: parsed.url,
      title,
      summary,
      readme,
    },
  };
}

/**
 * 根据仓库链接自动识别 GitHub / Gitee，读取仓库名称、简介与 README。
 */
export async function fetchRepositoryInfo(
  input: string,
): Promise<{ ok: true; data: RepositoryInfo } | RepositoryInfoError> {
  const parsed = parseRepositoryUrl(input);
  if (!parsed) {
    return {
      ok: false,
      error:
        "请输入有效的 GitHub 或 Gitee 仓库链接，如 https://github.com/owner/repo 或 https://gitee.com/owner/repo",
    };
  }
  return parsed.provider === "github"
    ? fetchGitHubRepositoryInfo(parsed)
    : fetchGiteeRepositoryInfo(parsed);
}
