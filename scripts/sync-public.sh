#!/usr/bin/env bash
# 用法：
#   ./scripts/sync-public.sh
#
# 可选环境变量：
#   PUBLIC_URL     公开仓库地址（默认读取本地 remote public）
#   PUBLIC_BRANCH  公开仓库分支名（默认 main）

set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

PUBLIC_URL="${PUBLIC_URL:-$(git remote get-url public 2>/dev/null || true)}"
PUBLIC_URL="${PUBLIC_URL:-https://github.com/sAkura-IO-com/fakepod-community.git}"
PUBLIC_BRANCH="${PUBLIC_BRANCH:-main}"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "提示：工作区有未提交改动，只同步已提交的 HEAD 快照。" >&2
fi

source_sha="$(git rev-parse --short HEAD)"
tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/fakepod-public-XXXXXX")"
trap 'rm -rf "$tmp_dir"' EXIT

# 只导出 Git 跟踪的文件，自动排除 .env、node_modules 等被 .gitignore 忽略的内容
git archive --format=tar HEAD | tar -xf - -C "$tmp_dir"

cd "$tmp_dir"
git init -q -b "$PUBLIC_BRANCH"
git add -A
git commit -q -m "Public snapshot of $source_sha"
git remote add origin "$PUBLIC_URL"
git push -q --force origin "$PUBLIC_BRANCH:refs/heads/$PUBLIC_BRANCH"

echo "已推送 $source_sha 快照到 $PUBLIC_URL（分支 $PUBLIC_BRANCH）"
