"use client";

import { PromptCard } from "@/components/prompt-card";

function buildReferencePrompt(apiBaseUrl: string) {
  return `以下是 FAKE POD NANO 项目级 API 的接口用法速查。

## 基础信息
- API 根地址：${apiBaseUrl}
- 认证：所有请求（PUT uploadUrl 除外）都携带请求头 \`Authorization: Bearer <项目令牌>\`，令牌可从环境变量 \`FAKEPOD_TOKEN\` 读取。
- JSON 请求使用 \`Content-Type: application/json\`。
- 上传类接口均为三步：请求上传地址 → PUT 文件到 uploadUrl（Content-Type: application/octet-stream，无需 Authorization）→ 调用登记接口。uploadUrl 有效期 10 分钟。

## 项目信息
GET ${apiBaseUrl}/project
返回：{ project: { id, title, summary, readme, repoUrl, category, updatedAt } }，category 为 { id, name } 或 null。

PATCH ${apiBaseUrl}/project
请求体可只提供要修改的字段：{ "title"?: "...", "summary"?: "...", "readme"?: "...", "repoUrl"?: "...", "category"?: "..." }
限制：title 1-80 字；summary、readme 为字符串（readme 支持 Markdown）；repoUrl 为 GitHub/Gitee 仓库链接，传空字符串可清空；category 为社区共享的硬件分类名称（1-30 字），已存在则复用、不存在则自动创建，传 null 或空字符串可清空分类。
成功：返回 { ok: true, project: {...} }。

## 固件
POST ${apiBaseUrl}/firmware/upload
请求体：{ fileName, fileSize }，fileName 必须以 .tar.gz 结尾，fileSize ≤ 67108864（64 MB）。
返回：{ storageKey, uploadUrl, contentType, expiresIn }

POST ${apiBaseUrl}/firmware
请求体：{ version, notes, flashAddress, fileName, fileSize, storageKey }
限制：version 1-40 字且同项目唯一，重复返回 409；notes 支持 Markdown；flashAddress 形如 0x0。
成功：返回 201 及 { ok: true, id, version }。

## 项目图片（画廊）
GET ${apiBaseUrl}/gallery
返回：{ images: [{ id, fileName, fileSize, mimeType, createdAt, url }] }，url 为站内相对路径（/api/gallery/<id>）。

POST ${apiBaseUrl}/gallery/upload
请求体：{ fileName, fileSize }；支持 jpg/jpeg/png/webp/gif/avif，单张 ≤ 10485760（10 MB），每个项目最多 10 张。
返回：{ storageKey, uploadUrl, contentType, expiresIn }

POST ${apiBaseUrl}/gallery
请求体：{ fileName, fileSize, storageKey }
成功：返回 201 及 { ok: true, id, fileName, url }。

DELETE ${apiBaseUrl}/gallery?id=<图片 id>
成功：返回 { ok: true }。

## 工具附件
GET ${apiBaseUrl}/attachments
返回：{ attachments: [{ id, fileName, fileSize, createdAt, downloadUrl }] }

POST ${apiBaseUrl}/attachments/upload
请求体：{ fileName, fileSize }；任意类型文件，单文件 ≤ 67108864（64 MB），每个项目最多 20 个。
返回：{ storageKey, uploadUrl, contentType, expiresIn }

POST ${apiBaseUrl}/attachments
请求体：{ fileName, fileSize, storageKey }
成功：返回 201 及 { ok: true, id, fileName, downloadUrl }。

DELETE ${apiBaseUrl}/attachments?id=<附件 id>
成功：返回 { ok: true }。

## 错误码
- 400：参数不合法或文件未上传完成；401：令牌缺失、无效或已撤销；404：资源不存在；409：固件版本号重复；413：存储配额或数量超限；500：服务端错误。`;
}

export function CiApiReferencePrompt({ apiBaseUrl }: { apiBaseUrl: string }) {
  return (
    <PromptCard
      title="API 用法提示词"
      prompt={buildReferencePrompt(apiBaseUrl)}
    />
  );
}
