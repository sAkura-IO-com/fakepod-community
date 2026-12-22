export type RepositoryProvider = "github" | "gitee";

export type ParsedRepositoryUrl = {
  provider: RepositoryProvider;
  owner: string;
  repo: string;
  url: string;
};

const OWNER_PATTERN: Record<RepositoryProvider, RegExp> = {
  github: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/,
  gitee: /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/,
};
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const HOST_PROVIDER: Record<string, RepositoryProvider> = {
  "github.com": "github",
  "gitee.com": "gitee",
};

/**
 * 解析 https://github.com/owner/repo 或 https://gitee.com/owner/repo
 * （可带 .git / 尾斜杠）形式的链接，并识别仓库所在平台。
 */
export function parseRepositoryUrl(
  input: string,
): ParsedRepositoryUrl | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.search || url.hash) return null;
  const provider = HOST_PROVIDER[url.hostname];
  if (!provider) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) return null;
  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");
  if (!OWNER_PATTERN[provider].test(owner) || !REPO_PATTERN.test(repo)) {
    return null;
  }
  if (repo === "." || repo === "..") return null;
  return {
    provider,
    owner,
    repo,
    url: `https://${url.hostname}/${owner}/${repo}`,
  };
}
