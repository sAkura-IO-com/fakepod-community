/**
 * 浏览器端直传对象存储（presigned PUT），用 XHR 获取上传进度。
 * fetch 目前无法在浏览器中提供上传进度，因此这里统一封装 XHR。
 */
export class UploadRequestError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "UploadRequestError";
    this.status = status;
  }
}

export function putFileWithProgress(
  uploadUrl: string,
  file: Blob,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", contentType);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return;
      onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new UploadRequestError(`上传失败（${xhr.status}）`, xhr.status));
      }
    };
    xhr.onerror = () => reject(new UploadRequestError("上传失败，请检查网络"));
    xhr.onabort = () => reject(new UploadRequestError("上传已取消"));
    xhr.ontimeout = () => reject(new UploadRequestError("上传超时，请重试"));
    xhr.send(file);
  });
}
