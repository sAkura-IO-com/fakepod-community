"use client";

import { useEffect, useRef, useState } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import { Button, Modal, Spinner } from "@heroui/react";
import "react-easy-crop/react-easy-crop.css";

import { cropImageToFile } from "@/lib/crop-image";

/**
 * 4:3 图片裁剪弹窗：基于 react-easy-crop，拖动/缩放选区后导出 WebP 文件。
 * file 为 null 时关闭；取消与关闭都通过 onCancel 通知调用方。
 */
export function ImageCropModal({
  file,
  title = "裁剪图片（4:3）",
  maxEdge = 1600,
  onCancel,
  onConfirm,
}: {
  file: File | null;
  title?: string;
  maxEdge?: number;
  onCancel: () => void;
  onConfirm: (cropped: File) => void;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const areaRef = useRef<Area | null>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    areaRef.current = null;
    setReady(false);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    if (!file) {
      setImageUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function onConfirmPress() {
    if (!file || !areaRef.current || saving) return;
    setSaving(true);
    try {
      const cropped = await cropImageToFile(file, areaRef.current, { maxEdge });
      onConfirm(cropped);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal.Backdrop
      isOpen={file !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onCancel();
      }}
    >
      <Modal.Container placement="center">
        <Modal.Dialog className="sm:max-w-lg">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{title}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <div className="flex flex-col gap-3">
              <div className="relative h-64 w-full overflow-hidden rounded-xl bg-black sm:h-80">
                {imageUrl ? (
                  <Cropper
                    image={imageUrl}
                    crop={crop}
                    zoom={zoom}
                    aspect={4 / 3}
                    minZoom={1}
                    maxZoom={4}
                    showGrid
                    onCropChange={setCrop}
                    onZoomChange={setZoom}
                    onCropComplete={(_area, pixels) => {
                      areaRef.current = pixels;
                      setReady(true);
                    }}
                  />
                ) : null}
              </div>
              <label className="flex items-center gap-3 text-sm text-muted">
                <span className="shrink-0">缩放</span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.01}
                  value={zoom}
                  aria-label="缩放"
                  className="w-full"
                  style={{ accentColor: "var(--accent)" }}
                  onChange={(event) => setZoom(Number(event.target.value))}
                />
              </label>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="tertiary"
              isDisabled={saving}
              onPress={onCancel}
            >
              取消
            </Button>
            <Button
              type="button"
              isDisabled={!ready || saving}
              onPress={() => void onConfirmPress()}
            >
              {saving ? (
                <>
                  <Spinner color="current" size="sm" />
                  处理中…
                </>
              ) : (
                "确定裁剪"
              )}
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
