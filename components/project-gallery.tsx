"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertDialog,
  Button,
  Label,
  ProgressBar,
  Spinner,
  toast,
} from "@heroui/react";
import { Trash2 } from "lucide-react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

import { ImageCropModal } from "@/components/image-crop-modal";
import {
  createProjectImage,
  deleteProjectImage,
  requestProjectImageUpload,
} from "@/lib/actions/projects";
import { prepareImageUpload } from "@/lib/image-compress";
import { useCanManageProject } from "@/lib/session-client";
import type { StorageQuotaSnapshot } from "@/lib/storage-quota-types";
import { putFileWithProgress, UploadRequestError } from "@/lib/upload-client";

type GalleryUploadProgress = {
  current: number;
  total: number;
  stage: "cropping" | "compressing" | "uploading";
  percent: number;
  name: string;
};

const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "avif"];

export type GalleryImage = {
  id: string;
  fileName: string;
};

export function ProjectGallery({
  projectId,
  ownerId,
  images,
  quota = null,
}: {
  projectId: string;
  ownerId: string;
  images: GalleryImage[];
  quota?: StorageQuotaSnapshot | null;
}) {
  const router = useRouter();
  const canManage = useCanManageProject(ownerId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<GalleryUploadProgress | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryImage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const cropResolveRef = useRef<((file: File | null) => void) | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(-1);

  /** 打开 4:3 裁剪弹窗，等待用户确认；取消返回 null。 */
  function askCrop(file: File): Promise<File | null> {
    return new Promise((resolve) => {
      cropResolveRef.current = resolve;
      setCropFile(file);
    });
  }

  function settleCrop(result: File | null) {
    const resolve = cropResolveRef.current;
    cropResolveRef.current = null;
    setCropFile(null);
    resolve?.(result);
  }

  async function onFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploading(true);
    let uploaded = 0;
    try {
      for (const [index, file] of files.entries()) {
        const ext = file.name.toLowerCase().split(".").pop() ?? "";
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
          toast.danger(`${file.name}：只支持 JPG / PNG / WebP / GIF / AVIF 图片`);
          continue;
        }

        setProgress({
          current: index + 1,
          total: files.length,
          stage: "cropping",
          percent: 0,
          name: file.name,
        });
        const cropped = await askCrop(file);
        if (!cropped) continue;

        setProgress((prev) =>
          prev
            ? { ...prev, stage: "compressing", percent: 0, name: cropped.name }
            : prev,
        );
        const prepared = await prepareImageUpload(cropped);
        const uploadFile = prepared.file;
        const request = await requestProjectImageUpload({
          projectId,
          fileName: uploadFile.name,
          fileSize: uploadFile.size,
        });
        if (!request.ok) {
          toast.danger(request.error);
          continue;
        }
        setProgress((prev) =>
          prev ? { ...prev, stage: "uploading", percent: 0 } : prev,
        );
        await putFileWithProgress(
          request.uploadUrl,
          uploadFile,
          request.contentType,
          (percent) =>
            setProgress((prev) => (prev ? { ...prev, percent } : prev)),
        );
        const created = await createProjectImage({
          projectId,
          fileName: uploadFile.name,
          fileSize: uploadFile.size,
          storageKey: request.key,
        });
        if (!created.ok) {
          toast.danger(created.error);
          continue;
        }
        uploaded += 1;
      }
      if (uploaded > 0) {
        toast.success("已上传图片");
        router.refresh();
      }
    } catch (error) {
      console.error(error);
      toast.danger(
        error instanceof UploadRequestError
          ? error.message
          : "上传失败，请重试",
      );
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  async function onDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await deleteProjectImage(deleteTarget.id);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已删除");
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  const slides = images.map((image) => ({
    src: `/api/gallery/${image.id}`,
    alt: image.fileName,
  }));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-10 items-center justify-between gap-2 md:min-h-9">
        <h2 className="text-base font-semibold">画廊</h2>
        {canManage ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              multiple
              className="hidden"
              onChange={onFilesSelected}
            />
            <Button
              type="button"
              variant="secondary"
              isDisabled={uploading}
              onPress={() => inputRef.current?.click()}
            >
              {uploading ? (
                <>
                  <Spinner color="current" size="sm" />
                  上传中…
                </>
              ) : (
                "上传图片"
              )}
            </Button>
          </>
        ) : null}
      </div>

      {progress ? (
        <ProgressBar
          aria-label="图片上传进度"
          value={Math.round(
            ((progress.current - 1 + progress.percent / 100) /
              progress.total) *
              100,
          )}
          color="accent"
          size="md"
          isIndeterminate={
            progress.stage === "cropping" || progress.stage === "compressing"
          }
        >
          <Label>
            {progress.stage === "cropping"
              ? `正在裁剪（${progress.current}/${progress.total}）${progress.name}…`
              : progress.stage === "compressing"
                ? `正在压缩（${progress.current}/${progress.total}）${progress.name}…`
                : `正在上传（${progress.current}/${progress.total}）${progress.name}…`}
          </Label>
          <ProgressBar.Output />
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
      ) : null}

      {images.length === 0 ? (
        <p className="text-sm text-muted">暂无图片</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {images.map((image, index) => (
            <div
              key={image.id}
              className="group relative aspect-[4/3] w-64 shrink-0 overflow-hidden rounded-xl border border-separator bg-default sm:w-80"
            >
              <button
                type="button"
                aria-label={`查看图片 ${image.fileName}`}
                className="h-full w-full cursor-zoom-in"
                onClick={() => setLightboxIndex(index)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/gallery/${image.id}`}
                  alt={image.fileName}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>
              {canManage ? (
                <Button
                  type="button"
                  variant="danger-soft"
                  isIconOnly
                  aria-label="删除图片"
                  className="absolute right-2 top-2"
                  onPress={() => setDeleteTarget(image)}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <ImageCropModal
        file={cropFile}
        title="裁剪画廊图片（4:3）"
        maxEdge={1600}
        onCancel={() => settleCrop(null)}
        onConfirm={(cropped) => settleCrop(cropped)}
      />

      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex >= 0 ? lightboxIndex : 0}
        close={() => setLightboxIndex(-1)}
        slides={slides}
        plugins={[Zoom]}
        zoom={{ maxZoomPixelRatio: 3 }}
        styles={{ container: { backgroundColor: "rgba(0, 0, 0, 0.92)" } }}
      />

      <AlertDialog.Backdrop
        isOpen={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除图片</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>将删除图片 {deleteTarget?.fileName}。</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                type="button"
                variant="tertiary"
                isDisabled={deleting}
                onPress={() => setDeleteTarget(null)}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                isDisabled={deleting}
                onPress={onDelete}
              >
                {deleting ? (
                  <>
                    <Spinner color="current" size="sm" />
                    删除中…
                  </>
                ) : (
                  "删除"
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </section>
  );
}
