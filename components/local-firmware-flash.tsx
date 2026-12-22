"use client";

import { use, useLayoutEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import { Button, toast } from "@heroui/react";
import { FileCode2, FileUp } from "lucide-react";

import { FirmwareFlashWizard } from "@/components/firmware-flash-wizard";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_FIRMWARE_BYTES = 64 * 1024 * 1024;

function validateFirmwareFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".bin")) {
    return "仅支持 .bin 固件文件";
  }
  if (file.size === 0) {
    return "固件文件为空";
  }
  if (file.size > MAX_FIRMWARE_BYTES) {
    return `固件文件不能超过 ${formatBytes(MAX_FIRMWARE_BYTES)}`;
  }
  return null;
}

export function LocalFirmwareFlash() {
  // 纯客户端工具：文件选择与串口烧录只存在于浏览器，关闭预渲染，仅在浏览器渲染
  use(browser("在线烧录依赖浏览器文件与串口 API，只能在浏览器中运行。"));

  const [file, setFile] = useState<File | null>(null);
  const [selectionId, setSelectionId] = useState(0);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  // Cache Components 用 <Activity> 隐藏离开的页面而非卸载，已选固件会被保留；
  // 离开时重置，回来时回到未选固件的初始状态（向导自身也会在隐藏时断开串口）
  useLayoutEffect(() => {
    return () => {
      dragDepthRef.current = 0;
      setFile(null);
      setDragging(false);
    };
  }, []);

  function acceptFile(candidate: File) {
    const error = validateFirmwareFile(candidate);
    if (error) {
      toast.danger(error);
      return;
    }
    setSelectionId((prev) => prev + 1);
    setFile(candidate);
    setDragging(false);
  }

  function handleChangeFile() {
    if (
      !window.confirm("更换固件会断开当前串口连接，确定要更换吗？")
    ) {
      return;
    }
    setFile(null);
    setDragging(false);
  }

  if (file) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-separator bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-foreground">
              <FileCode2 className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="break-all text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted">
                {formatBytes(file.size)} · 本地文件
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="tertiary"
            onPress={handleChangeFile}
          >
            更换固件
          </Button>
        </div>

        <FirmwareFlashWizard
          key={selectionId}
          file={file}
          onRestart={() => {
            setFile(null);
            setDragging(false);
          }}
        />
      </div>
    );
  }

  return (
    <section
      className={cn(
        "flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors sm:py-12",
        dragging
          ? "border-accent bg-accent-soft/40"
          : "border-separator bg-surface",
      )}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepthRef.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepthRef.current = 0;
        setDragging(false);
        const dropped = event.dataTransfer.files[0];
        if (dropped) acceptFile(dropped);
      }}
    >
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
        <FileUp className="size-7" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-base font-semibold">选择本地固件</h2>
        <p className="max-w-md text-sm text-muted">
          拖拽 .bin 固件到这里，或点击下方按钮选择文件。
        </p>
      </div>
      <Button type="button" onPress={() => inputRef.current?.click()}>
        选择 .bin 文件
      </Button>
      <p className="text-xs leading-relaxed text-muted">
        支持 .bin · 最大 {formatBytes(MAX_FIRMWARE_BYTES)} ·
        文件仅在浏览器本地处理，不会上传到服务器
      </p>
      <input
        ref={inputRef}
        type="file"
        accept=".bin,application/octet-stream"
        className="sr-only"
        aria-label="选择本地固件文件"
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (selected) acceptFile(selected);
        }}
      />
    </section>
  );
}
