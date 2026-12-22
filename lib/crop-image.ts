/**
 * 浏览器侧裁剪：把 react-easy-crop 给出的选区（原图像素坐标）画到 canvas，
 * 导出为最长边不超过 maxEdge 的 WebP 文件。与 lib/image-compress.ts 一样仅在客户端使用。
 */
export type ImageCropArea = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export async function cropImageToFile(
  file: File,
  area: ImageCropArea,
  options: { maxEdge?: number; quality?: number } = {},
): Promise<File> {
  const maxEdge = options.maxEdge ?? 1600;
  const quality = options.quality ?? 0.9;

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const sx = Math.max(0, Math.round(area.x));
    const sy = Math.max(0, Math.round(area.y));
    const sw = Math.max(
      1,
      Math.min(Math.round(area.width), image.naturalWidth - sx),
    );
    const sh = Math.max(
      1,
      Math.min(Math.round(area.height), image.naturalHeight - sy),
    );
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const width = Math.max(1, Math.round(sw * scale));
    const height = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("无法创建画布");
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result ? resolve(result) : reject(new Error("裁剪图片失败")),
        "image/webp",
        quality,
      );
    });

    const base = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${base}.webp`, { type: "image/webp" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
