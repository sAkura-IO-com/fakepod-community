# FAKE POD NANO 社区

FAKE POD NANO 的固件分享与在线烧录站点。

- Next.js 16 / React 19 / Tailwind v4 / HeroUI v3
- 认证：better-auth（邮箱 + 密码），角色 `user` / `admin`
- 数据库：PostgreSQL（本地 docker，生产 Neon）+ drizzle
- 存储：S3 兼容对象存储（本地 rustfs，生产 Cloudflare R2）
- 在线烧录：Web Serial + esptool-js（仅 Chrome / Edge，需 HTTPS）

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/f4d5e3ae-24f1-44ff-8499-4192c4b99d6b" />

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/7cd190cb-9662-4c07-89c6-f88f90e14387" />

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/6afe1d9f-7b6e-4a59-93f5-14cd0365a48a" />

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/fa536e7a-4eee-41ce-a250-61cc327212d4" />

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/28259e01-6956-43d8-92a1-06675facaedd" />

<img width="1732" height="1305" alt="image" src="https://github.com/user-attachments/assets/0e6529d3-c723-49cf-bf6a-1e6144ae0697" />


## 功能

- 注册 / 登录：邮箱密码、邮箱验证码、魔法链接、通行密钥（Passkey）、GitHub / Gitee OAuth
- 个人资料页（/profile）：头像上传、昵称、邮箱更换（验证码确认）、GitHub / Gitee 绑定、通行密钥管理、设置/修改密码
- 项目：标题、简介、README；拥有者可增删改查
- 固件版本：版本号、版本介绍、烧录地址、`.bin` 文件；可下载
- README 与版本介绍用 Monaco 编辑器写 Markdown，带实时预览；项目页与固件页渲染 Markdown
- 三栏布局（左导航 / 中间内容 / 右侧辅助栏），支持浅色与深色模式，移动端底部导航
- 游客：查看项目、下载固件、在固件详情页在线烧录
- 管理员：与普通用户同一界面，可管理所有项目与版本
- 后台（仅管理员，左侧导航「用户管理」「存储库」）：用户管理、存储库（固件文件与照片）

## 本地开发

依赖：bun、postgres（`127.0.0.1:5432`）、rustfs（`http://127.0.0.1:9000`）、portless。

```bash
cp .env.example .env   # 填入数据库、R2、BETTER_AUTH_SECRET
bun install            # postinstall 会把 monaco 运行时拷到 public/monaco
bun run db:generate    # 仅模型变更时
bun run db:migrate
bun run dev            # https://fakepod-s31.localhost
```

本地 rustfs 需要给桶配置 CORS（浏览器直传固件用）：

```ts
// 一次性脚本，AllowedOrigins 按站点 origin 收紧
await s3.send(new PutBucketCorsCommand({
  Bucket: "fakepod-s31",
  CORSConfiguration: { CORSRules: [{
    AllowedOrigins: ["https://fakepod-s31.localhost"],
    AllowedMethods: ["GET", "PUT", "HEAD"],
    AllowedHeaders: ["*"],
    ExposeHeaders: ["ETag"],
  }] },
}));
```

生产 R2 桶同样需要上述 CORS 规则（Origin 换成正式域名），否则浏览器直传会失败。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | Postgres 连接串（Neon 建议带 `?sslmode=require`） |
| `DRIZZLE_DRIVER` | 本地填 `node-postgres`（pg 连接池）；不填则走 Neon serverless 连接器 |
| `BETTER_AUTH_SECRET` | better-auth 密钥 |
| `RESEND_API_KEY` / `EMAIL_FROM` | 发送验证码与魔法链接；本地留空时内容打印到 dev 日志 |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth；留空则不显示 GitHub 登录与绑定（回调地址 `${BETTER_AUTH_URL}/api/auth/callback/github`） |
| `GITEE_CLIENT_ID` / `GITEE_CLIENT_SECRET` | Gitee OAuth；留空则不显示 Gitee 登录与绑定（回调地址 `${BETTER_AUTH_URL}/api/auth/callback/gitee`） |
| `GITHUB_TOKEN` | GitHub 仓库信息拉取（可选，建议填 classic PAT 只读 public_repo）；留空时仅能读取公开仓库 |
| `GITEE_TOKEN` | Gitee 仓库信息拉取（可选，个人访问令牌）；留空时仅能读取公开仓库 |
| `BETTER_AUTH_URL` | 站点公开地址 |
| `R2_ACCOUNT_ID` | Cloudflare 账号 ID（本地可填 `local`） |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | 对象存储密钥 |
| `R2_BUCKET` | 桶名 |
| `R2_ENDPOINT` | 兼容 S3 端点（本地 rustfs；R2 留空） |
| `R2_FORCE_PATH_STYLE` | 本地 rustfs 设为 `1` |

## CI 发布（GitHub Actions）

项目拥有者或管理员可在「项目 → CI 令牌」(`/projects/<项目 id>/tokens`) 创建项目级令牌。令牌只能操作所属项目的固件、项目信息、画廊图片与工具附件；明文只在创建时展示一次，服务端只存 SHA-256 哈希；撤销后立即失效。每个项目最多 20 个令牌。

接口（`Authorization: Bearer <令牌>`）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/project` | 返回令牌所属项目（含 readme、repoUrl、category），可用于自检令牌 |
| PATCH | `/api/v1/project` | 请求体可传 `title` / `summary` / `readme` / `repoUrl` / `category` 任意子集，更新项目信息；`category` 传社区硬件分类名（不存在则新建），传 `null` 或空字符串清空 |
| GET | `/api/v1/gallery` | 列出项目画廊图片 |
| POST | `/api/v1/gallery/upload` | 请求体 `{ fileName, fileSize }`，返回 `{ storageKey, uploadUrl, contentType, expiresIn }`（图片 ≤ 10 MB，最多 10 张） |
| POST | `/api/v1/gallery` | 请求体 `{ fileName, fileSize, storageKey }`，登记图片 |
| DELETE | `/api/v1/gallery?id=<图片 id>` | 删除画廊图片 |
| GET | `/api/v1/attachments` | 列出项目工具附件 |
| POST | `/api/v1/attachments/upload` | 请求体 `{ fileName, fileSize }`，返回 `{ storageKey, uploadUrl, contentType, expiresIn }`（任意文件 ≤ 64 MB，最多 20 个） |
| POST | `/api/v1/attachments` | 请求体 `{ fileName, fileSize, storageKey }`，登记工具附件 |
| DELETE | `/api/v1/attachments?id=<附件 id>` | 删除工具附件 |
| POST | `/api/v1/firmware/upload` | 请求体 `{ fileName, fileSize }`（`.tar.gz`，≤ 64 MB），返回 `{ storageKey, uploadUrl }` |
| POST | `/api/v1/firmware` | 请求体 `{ version, notes, flashAddress, fileName, fileSize, storageKey }`，登记固件版本；同项目版本号重复返回 409 |

上传类接口都需要先用上传地址接口获取 `uploadUrl`，再以 `PUT` 直传文件到对象存储（`Content-Type: application/octet-stream`，无需 Authorization），最后调用登记接口。

```yaml
name: Publish firmware

on:
  release:
    types: [published]

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      # 换成项目自己的构建步骤，产出 firmware.bin
      - run: |
          echo "build firmware -> firmware.bin"
          tar -czf firmware.bin.tar.gz firmware.bin

      - name: Upload to FAKE POD NANO
        env:
          FAKEPOD_URL: https://fakepod-s31.vercel.app
          FAKEPOD_TOKEN: ${{ secrets.FAKEPOD_TOKEN }}
          FILE: firmware.bin.tar.gz
          VERSION: ${{ github.event.release.tag_name }}
          RELEASE_URL: ${{ github.event.release.html_url }}
        run: |
          set -euo pipefail
          api="$FAKEPOD_URL/api/v1"
          size=$(stat -c%s "$FILE")

          upload=$(curl -fsS -X POST "$api/firmware/upload" \
            -H "Authorization: Bearer $FAKEPOD_TOKEN" \
            -H "Content-Type: application/json" \
            -d "$(jq -n --arg fileName "$FILE" --argjson fileSize "$size" \
              '{fileName: $fileName, fileSize: $fileSize}')")
          upload_url=$(jq -r .uploadUrl <<<"$upload")
          storage_key=$(jq -r .storageKey <<<"$upload")

          curl -fsS -X PUT "$upload_url" \
            -H "Content-Type: application/octet-stream" \
            --data-binary @"$FILE"

          jq -n --arg version "$VERSION" \
            --arg notes "自动发布：$RELEASE_URL" \
            --arg fileName "$FILE" \
            --arg storageKey "$storage_key" \
            --argjson fileSize "$size" \
            '{version: $version, notes: $notes, flashAddress: "0x0", fileName: $fileName, fileSize: $fileSize, storageKey: $storageKey}' \
            | curl -fsS -X POST "$api/firmware" \
                -H "Authorization: Bearer $FAKEPOD_TOKEN" \
                -H "Content-Type: application/json" \
                -d @-
```

## 管理员

```bash
bun run admin:set <email>          # 设为 admin
bun run admin:set <email> user     # 取消
```

## 部署

- Vercel 部署 Next.js；Neon 提供 `DATABASE_URL`；R2 提供桶与密钥。
- 首次部署后执行 `bun run db:migrate`（用生产 `DATABASE_URL`）。
- 线上部署脚本：`bun run build` 通过即可。
