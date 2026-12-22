import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * 对象存储：生产为 Cloudflare R2，本地为 rustfs（R2_ENDPOINT + 路径风格）。
 * 与 ska-web 的 lib/media 同思路，但只服务于固件文件。
 */
type StorageConfig = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  endpoint: string;
  forcePathStyle: boolean;
};

function readConfig(): StorageConfig {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      "存储未配置：缺少 R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET",
    );
  }
  const override = process.env.R2_ENDPOINT?.trim().replace(/\/+$/, "");
  // R2 的自定义域名只适合公网读，不支持 S3 API（ListObjects / 签名上传会 404）；
  // 仅本地开发（rustfs / MinIO 等）使用 R2_ENDPOINT 覆盖，生产固定走账号的 S3 端点。
  const isLocalOverride = Boolean(
    override &&
      /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(
        override,
      ),
  );
  const flag = process.env.R2_FORCE_PATH_STYLE?.trim().toLowerCase();
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    endpoint: isLocalOverride
      ? override!
      : `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: flag === "1" || flag === "true" || flag === "yes",
  };
}

let client: { s3: S3Client; bucket: string } | undefined;

function getClient() {
  if (client) return client;
  const config = readConfig();
  const s3 = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: config.forcePathStyle,
  });
  client = { s3, bucket: config.bucket };
  return client;
}

export async function presignUpload(key: string, contentType: string) {
  const { s3, bucket } = getClient();
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
    { expiresIn: 600 },
  );
}

export async function presignDownload(key: string, fileName: string) {
  const { s3, bucket } = getClient();
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      ResponseContentType: "application/octet-stream",
    }),
    { expiresIn: 300 },
  );
}

export async function objectExists(key: string, size?: number) {
  const { s3, bucket } = getClient();
  try {
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: key }),
    );
    if (size !== undefined && head.ContentLength !== size) return false;
    return true;
  } catch {
    return false;
  }
}

export async function deleteObject(key: string) {
  const { s3, bucket } = getClient();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getObjectStream(key: string) {
  const { s3, bucket } = getClient();
  const result = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  return {
    body: result.Body as ReadableStream<Uint8Array> | undefined,
    contentLength: result.ContentLength,
  };
}

export type StoredObject = {
  key: string;
  size: number;
  lastModified: Date | undefined;
};

/** 列出桶内全部对象（分页拉完，供后台存储库使用）。 */
export async function listObjects(): Promise<StoredObject[]> {
  const { s3, bucket } = getClient();
  const objects: StoredObject[] = [];
  let token: string | undefined;
  do {
    const result = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: token,
        MaxKeys: 1000,
      }),
    );
    for (const item of result.Contents ?? []) {
      if (!item.Key) continue;
      objects.push({
        key: item.Key,
        size: item.Size ?? 0,
        lastModified: item.LastModified,
      });
    }
    token = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

/** 图片等需要内联预览的对象：返回短时有效的 GET 地址。 */
export async function presignInline(key: string) {
  const { s3, bucket } = getClient();
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: 300 },
  );
}

/** 服务端直接写对象（头像等小文件）。 */
export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  const { s3, bucket } = getClient();
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
}
