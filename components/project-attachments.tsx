"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonVariants } from "@heroui/styles";
import {
  AlertDialog,
  Button,
  Label,
  ProgressBar,
  Spinner,
  toast,
} from "@heroui/react";
import { Trash2 } from "lucide-react";

import {
  createProjectAttachment,
  deleteProjectAttachment,
  requestProjectAttachmentUpload,
} from "@/lib/actions/projects";
import { formatBytes, formatDate } from "@/lib/format";
import type { StorageQuotaSnapshot } from "@/lib/storage-quota-types";
import { useCanManageProject } from "@/lib/session-client";
import { putFileWithProgress, UploadRequestError } from "@/lib/upload-client";
import { cn } from "@/lib/utils";

export type ProjectAttachmentItem = {
  id: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
};

type AttachmentUploadProgress = {
  current: number;
  total: number;
  percent: number;
  name: string;
};

export function ProjectAttachments({
  projectId,
  ownerId,
  attachments,
  quota = null,
}: {
  projectId: string;
  ownerId: string;
  attachments: ProjectAttachmentItem[];
  quota?: StorageQuotaSnapshot | null;
}) {
  const router = useRouter();
  const canManage = useCanManageProject(ownerId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] =
    useState<AttachmentUploadProgress | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<ProjectAttachmentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function onFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploading(true);
    let uploaded = 0;
    try {
      for (const [index, file] of files.entries()) {
        setProgress({
          current: index + 1,
          total: files.length,
          percent: 0,
          name: file.name,
        });
        const request = await requestProjectAttachmentUpload({
          projectId,
          fileName: file.name,
          fileSize: file.size,
        });
        if (!request.ok) {
          toast.danger(request.error);
          continue;
        }
        await putFileWithProgress(
          request.uploadUrl,
          file,
          request.contentType,
          (percent) =>
            setProgress((prev) => (prev ? { ...prev, percent } : prev)),
        );
        const created = await createProjectAttachment({
          projectId,
          fileName: file.name,
          fileSize: file.size,
          storageKey: request.key,
        });
        if (!created.ok) {
          toast.danger(created.error);
          continue;
        }
        uploaded += 1;
      }
      if (uploaded > 0) {
        toast.success("已上传附件");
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
      const result = await deleteProjectAttachment(deleteTarget.id);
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

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-10 items-center justify-between gap-2 md:min-h-9">
        <h2 className="text-base font-semibold">
          工具附件（{attachments.length}）
        </h2>
        {canManage ? (
          <>
            <input
              ref={inputRef}
              type="file"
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
                "上传附件"
              )}
            </Button>
          </>
        ) : null}
      </div>

      {quota ? (
        <p
          className={
            quota.totalRemainingBytes <= 0 || quota.projectRemainingBytes <= 0
              ? "text-xs text-danger"
              : "text-xs text-muted"
          }
        >
          存储空间：平台剩余 {formatBytes(quota.totalRemainingBytes)} ·
          本项目剩余 {formatBytes(quota.projectRemainingBytes)}
        </p>
      ) : null}

      {progress ? (
        <ProgressBar
          aria-label="附件上传进度"
          value={Math.round(
            ((progress.current - 1 + progress.percent / 100) /
              progress.total) *
              100,
          )}
          color="accent"
          size="md"
        >
          <Label>
            正在上传附件（{progress.current}/{progress.total}）
            {progress.name}…
          </Label>
          <ProgressBar.Output />
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
      ) : null}

      {attachments.length === 0 ? (
        <p className="text-sm text-muted">暂无附件</p>
      ) : (
        <div className="flex flex-col gap-2">
          {attachments.map((item) => (
            <div
              key={item.id}
              className="flex min-h-[78px] flex-col gap-3 rounded-3xl border border-separator bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-medium"
                  title={item.fileName}
                >
                  {item.fileName}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {formatBytes(item.fileSize)} · {formatDate(item.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {canManage ? (
                  <Button
                    type="button"
                    variant="tertiary"
                    size="md"
                    isIconOnly
                    aria-label="删除附件"
                    onPress={() => setDeleteTarget(item)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
                <a
                  href={`/api/attachment/${item.id}`}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "md" }),
                    "rounded-full",
                  )}
                >
                  下载
                </a>
                
              </div>
            </div>
          ))}
        </div>
      )}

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
              <AlertDialog.Heading>删除附件</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="break-all">将删除附件 {deleteTarget?.fileName}。</p>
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
