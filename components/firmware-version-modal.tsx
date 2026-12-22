"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  Button,
  Input,
  Label,
  Modal,
  ProgressBar,
  Spinner,
  toast,
} from "@heroui/react";

import { MarkdownEditor } from "@/components/markdown-editor-lazy";
import { compressFirmwareFile } from "@/lib/firmware-archive";
import {
  createFirmware,
  requestFirmwareUpload,
  updateFirmware,
} from "@/lib/actions/projects";
import { formatBytes } from "@/lib/format";
import type { StorageQuotaSnapshot } from "@/lib/storage-quota-types";
import { putFileWithProgress, UploadRequestError } from "@/lib/upload-client";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";

type FirmwareModalBaseProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type FirmwareModalProps =
  | (FirmwareModalBaseProps & {
      mode: "create";
      projectId: string;
      quota?: StorageQuotaSnapshot | null;
    })
  | (FirmwareModalBaseProps & {
      mode: "edit";
      firmware: {
        id: string;
        version: string;
        notes: string;
        flashAddress: string;
      };
    });

export function FirmwareVersionModal(props: FirmwareModalProps) {
  const { open, onOpenChange, mode } = props;
  const isCreate = mode === "create";
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fieldId = useId();

  const initial =
    mode === "edit"
      ? {
          version: props.firmware.version,
          flashAddress: props.firmware.flashAddress,
          notes: props.firmware.notes,
        }
      : { version: "", flashAddress: "0x0", notes: "" };

  const [version, setVersion] = useState(initial.version);
  const [flashAddress, setFlashAddress] = useState(initial.flashAddress);
  const [notes, setNotes] = useState(initial.notes);
  const [fileSelected, setFileSelected] = useState(false);
  const [pending, setPending] = useState(false);
  const [uploadStage, setUploadStage] = useState<
    "compressing" | "uploading" | null
  >(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const baseline =
    mode === "edit"
      ? {
          version: props.firmware.version,
          flashAddress: props.firmware.flashAddress,
          notes: props.firmware.notes,
        }
      : { version: "", flashAddress: "0x0", notes: "" };
  const dirty =
    open &&
    (version !== baseline.version ||
      flashAddress !== baseline.flashAddress ||
      notes !== baseline.notes ||
      (isCreate && fileSelected));
  useUnsavedChanges(dirty);

  function resetFields() {
    setVersion(baseline.version);
    setFlashAddress(baseline.flashAddress);
    setNotes(baseline.notes);
    setFileSelected(false);
    setUploadStage(null);
    setUploadProgress(0);
    if (isCreate) formRef.current?.reset();
  }

  useEffect(() => {
    if (!open) return;
    setVersion(baseline.version);
    setFlashAddress(baseline.flashAddress);
    setNotes(baseline.notes);
    setFileSelected(false);
    setUploadStage(null);
    setUploadProgress(0);
    if (isCreate) formRef.current?.reset();
  }, [
    open,
    isCreate,
    baseline.version,
    baseline.flashAddress,
    baseline.notes,
  ]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isCreate) {
      const form = new FormData(event.currentTarget);
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        toast.danger("请选择固件文件");
        return;
      }
      if (!file.name.toLowerCase().endsWith(".bin")) {
        toast.danger("只支持 .bin 固件");
        return;
      }
      const meta = {
        projectId: props.projectId,
        version,
        notes,
        flashAddress,
      };

      setPending(true);
      setUploadStage("compressing");
      setUploadProgress(0);
      try {
        const compressed = await compressFirmwareFile(file);
        setUploadStage("uploading");
        setUploadProgress(0);
        const upload = await requestFirmwareUpload({
          projectId: props.projectId,
          fileName: compressed.name,
          fileSize: compressed.size,
        });
        if (!upload.ok) {
          toast.danger(upload.error);
          return;
        }
        await putFileWithProgress(
          upload.uploadUrl,
          compressed,
          "application/octet-stream",
          setUploadProgress,
        );
        const created = await createFirmware({
          ...meta,
          fileName: compressed.name,
          fileSize: compressed.size,
          storageKey: upload.key,
        });
        if (!created.ok) {
          toast.danger(created.error);
          return;
        }
        toast.success("已发布新版本");
        resetFields();
        router.refresh();
        onOpenChange(false);
      } catch (error) {
        console.error(error);
        toast.danger(
          error instanceof UploadRequestError
            ? error.message
            : "上传失败，请重试",
        );
      } finally {
        setPending(false);
        setUploadStage(null);
      }
      return;
    }

    setPending(true);
    try {
      const result = await updateFirmware(props.firmware.id, {
        version,
        notes,
        flashAddress,
      });
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已保存");
      onOpenChange(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
      <Modal.Container size="lg">
        <Modal.Dialog className="sm:max-w-2xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{isCreate ? "上传新版本" : "编辑版本"}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <form
              ref={formRef}
              onSubmit={onSubmit}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${fieldId}-version`}>版本</Label>
                <Input
                  id={`${fieldId}-version`}
                  name="version"
                  placeholder={isCreate ? "如 v1.0.0" : undefined}
                  required
                  maxLength={40}
                  value={version}
                  onChange={(event) => setVersion(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${fieldId}-flashAddress`}>烧录地址</Label>
                <Input
                  id={`${fieldId}-flashAddress`}
                  name="flashAddress"
                  required
                  pattern="0x[0-9a-fA-F]{1,8}"
                  value={flashAddress}
                  onChange={(event) => setFlashAddress(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>版本介绍（Markdown）</Label>
                <MarkdownEditor
                  value={notes}
                  onChange={setNotes}
                  allowSplit={false}
                  editorClassName="h-80 min-h-80"
                />
              </div>
              {isCreate ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${fieldId}-file`}>
                    固件文件（.bin，将自动压缩为 tar.gz）
                  </Label>
                  <Input
                    id={`${fieldId}-file`}
                    name="file"
                    type="file"
                    accept=".bin"
                    required
                    onChange={(event) =>
                      setFileSelected((event.target.files?.length ?? 0) > 0)
                    }
                  />
                  {mode === "create" && props.quota ? (
                    <p
                      className={
                        props.quota.totalRemainingBytes <= 0 ||
                        props.quota.projectRemainingBytes <= 0
                          ? "text-xs text-danger"
                          : "text-xs text-muted"
                      }
                    >
                      存储空间：平台剩余{" "}
                      {formatBytes(props.quota.totalRemainingBytes)} · 本项目剩余{" "}
                      {formatBytes(props.quota.projectRemainingBytes)}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {isCreate && pending ? (
                <ProgressBar
                  aria-label="固件上传进度"
                  value={uploadProgress}
                  color="accent"
                  size="md"
                  isIndeterminate={uploadStage === "compressing"}
                >
                  <Label>
                    {uploadStage === "compressing"
                      ? "正在压缩固件…"
                      : "正在上传压缩包…"}
                  </Label>
                  <ProgressBar.Output />
                  <ProgressBar.Track>
                    <ProgressBar.Fill />
                  </ProgressBar.Track>
                </ProgressBar>
              ) : null}
              <div className="mt-1 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="tertiary"
                  onPress={() => onOpenChange(false)}
                  isDisabled={pending}
                >
                  取消
                </Button>
                <Button type="submit" isDisabled={pending}>
                  {pending ? (
                    <>
                      <Spinner color="current" size="sm" />
                      {isCreate ? "上传中…" : "保存中…"}
                    </>
                  ) : isCreate ? (
                    "发布版本"
                  ) : (
                    "保存"
                  )}
                </Button>
              </div>
            </form>
          </Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
