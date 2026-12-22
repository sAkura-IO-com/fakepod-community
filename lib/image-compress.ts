/**
 * 浏览器侧图片压缩：上传前将栅格图片按最长边缩小并重编码为 WebP（quality 0.9）。
 * 压缩始终启用，不提供关闭开关。参考 ska-web 的 lib/media/compress.ts。
 * GIF（动画）与 SVG（矢量）原样上传，避免丢失动画或矢量信息。
 */
/** 页面/画廊展示宽度对应的最长边上限，控制 R2 占用。 */
const MAX_EDGE = 1280;
/** 与浏览器 canvas `toBlob` 的 WebP quality 对齐。 */
const WEBP_QUALITY = 0.82;

/** 不做栅格化处理的格式。 */
const PASSTHROUGH_TYPES = new Set(["image/gif", "image/svg+xml"]);

export type PreparedImageUpload = {
  file: File;
  width: number | null;
  height: number | null;
};

export type PrepareImageUploadOptions = {
  /** 最长边像素上限；默认 1280。 */
  maxEdge?: number;
  /** 先中心裁剪成正方形再缩放；默认不裁剪。 */
  squareCrop?: boolean;
  /** WebP 编码质量；默认 0.82。 */
  quality?: number;
  /** 即使压缩后体积更大也强制输出 WebP；默认 false。 */
  forceReencode?: boolean;
};

async function loadBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file);
  }
  // 兜底：老浏览器用 <img> 解码
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    return (await createImageBitmap(canvas)) as ImageBitmap;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function toWebpBitmap(
  bitmap: ImageBitmap,
  width: number,
  height: number,
  quality: number,
  source?: { sx: number; sy: number; sw: number; sh: number },
): Promise<Blob> {
  const draw = (
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  ) => {
    if (source) {
      ctx.drawImage(
        bitmap,
        source.sx,
        source.sy,
        source.sw,
        source.sh,
        0,
        0,
        width,
        height,
      );
    } else {
      ctx.drawImage(bitmap, 0, 0, width, height);
    }
  };
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx);
    return canvas.convertToBlob({ type: "image/webp", quality });
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob 失败"))),
      "image/webp",
      quality,
    );
  });
}

async function probeBitmapDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await loadBitmap(file);
    const dims = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dims;
  } catch {
    return null;
  }
}

/** 上传前处理：返回压缩后的 WebP 文件与像素尺寸；无法压缩时保留原文件。 
 * 默认最长边 1280px、WebP quality 0.82。
 */
export async function prepareImageUpload(
  file: File,
  options: PrepareImageUploadOptions = {},
): Promise<PreparedImageUpload> {
  const maxEdge = options.maxEdge ?? MAX_EDGE;
  const squareCrop = options.squareCrop ?? false;
  const quality = options.quality ?? WEBP_QUALITY;
  const forceReencode = options.forceReencode ?? false;

  if (!file.type.startsWith("image/")) {
    return { file, width: null, height: null };
  }

  if (PASSTHROUGH_TYPES.has(file.type)) {
    const dims = await probeBitmapDimensions(file);
    return {
      file,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
    };
  }

  try {
    const bitmap = await loadBitmap(file);
    const natural = { width: bitmap.width, height: bitmap.height };
    const side = squareCrop
      ? Math.min(bitmap.width, bitmap.height)
      : Math.max(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxEdge / side);
    const source = squareCrop
      ? {
          sx: (bitmap.width - side) / 2,
          sy: (bitmap.height - side) / 2,
          sw: side,
          sh: side,
        }
      : undefined;
    const width = Math.round((squareCrop ? side : bitmap.width) * scale);
    const height = Math.round((squareCrop ? side : bitmap.height) * scale);

    const blob = await toWebpBitmap(bitmap, width, height, quality, source);
    bitmap.close();

    // 压缩收益为负（罕见的小图）则保留原文件；裁剪模式必须落地裁剪结果
    if (!squareCrop && !forceReencode && blob.size >= file.size) {
      return { file, width: natural.width, height: natural.height };
    }

    const name = `${file.name.replace(/\.[^.]+$/, "")}.webp`;
    return {
      file: new File([blob], name, { type: "image/webp" }),
      width,
      height,
    };
  } catch (error) {
    console.warn("图片压缩失败，使用原文件上传:", error);
    return { file, width: null, height: null };
  }
}
