"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ESPLoader, Transport } from "esptool-js";
import { buttonVariants } from "@heroui/styles";
import {
  Button,
  Input,
  Label,
  ListBox,
  ProgressBar,
  Select,
  Spinner,
  toast,
} from "@heroui/react";
import { Check, CircleAlert, CircleCheck } from "lucide-react";

import { formatBytes } from "@/lib/format";
import { decompressFirmwareArchive } from "@/lib/firmware-archive";
import { withFastTimers } from "@/lib/fast-timers";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { cn } from "@/lib/utils";
import { describeSerialPort, isWebSerialSupported } from "@/lib/web-serial";

export type FlashWizardFirmware = {
  id: string;
  version: string;
  fileName: string;
  fileSize: number;
  flashAddress: string;
};

type FirmwareFlashWizardProps =
  | {
      item: FlashWizardFirmware;
      file?: never;
      onRestart?: never;
    }
  | {
      item?: never;
      file: File;
      onRestart?: () => void;
    };

const BAUD_RATES = [
  { value: "115200", label: "115200 · 标准" },
  { value: "460800", label: "460800 · 高速" },
  { value: "921600", label: "921600 · 超高速" },
] as const;

const DEFAULT_BAUD_RATE = "921600";
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{1,8}$/;

const STEPS = [
  { id: 1, label: "连接串口" },
  { id: 2, label: "设备信息" },
  { id: 3, label: "开始烧录" },
  { id: 4, label: "烧录完成" },
] as const;

type Step = (typeof STEPS)[number]["id"];

type DeviceInfo = {
  port: string;
  chip: string;
  flashSize?: string;
};

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

export function FirmwareFlashWizard(props: FirmwareFlashWizardProps) {
  const remoteItem = "item" in props ? props.item : null;
  const localFile = "file" in props ? props.file : null;
  const onRestart = "file" in props ? props.onRestart : undefined;
  const firmware = remoteItem
    ? {
        version: remoteItem.version as string | null,
        fileName: remoteItem.fileName,
        fileSize: remoteItem.fileSize,
      }
    : {
        version: null as string | null,
        fileName: localFile?.name ?? "",
        fileSize: localFile?.size ?? 0,
      };

  const [step, setStep] = useState<Step>(1);
  const [port, setPort] = useState<SerialPort | null>(null);
  const [portInfo, setPortInfo] = useState<string | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [baudRate, setBaudRate] = useState<string>(DEFAULT_BAUD_RATE);
  const [address, setAddress] = useState(remoteItem?.flashAddress ?? "0x0");
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);

  const transportRef = useRef<Transport | null>(null);
  const loaderRef = useRef<ESPLoader | null>(null);
  const connectedBaudRef = useRef<string | null>(null);

  useUnsavedChanges(busy, "正在烧录固件，确定离开吗？");

  function pushLog(line: string) {
    setLogs((prev) => [...prev.slice(-300), line]);
    requestAnimationFrame(() => {
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    });
  }

  async function disconnectDevice() {
    const transport = transportRef.current;
    transportRef.current = null;
    loaderRef.current = null;
    connectedBaudRef.current = null;
    if (transport) {
      try {
        await withFastTimers(() => transport.disconnect());
      } catch {
        // 端口已关闭时忽略
      }
    }
  }

  useEffect(() => {
    return () => {
      const transport = transportRef.current;
      transportRef.current = null;
      loaderRef.current = null;
      void transport?.disconnect().catch(() => {});
    };
  }, []);

  async function selectPort() {
    if (!isWebSerialSupported()) {
      toast.danger("当前浏览器不支持 Web Serial，请使用桌面版 Chrome / Edge");
      return;
    }
    try {
      const selected = await navigator.serial.requestPort();
      await disconnectDevice();
      setPort(selected);
      setPortInfo(describeSerialPort(selected));
      setDeviceInfo(null);
      setError(null);
    } catch (requestError) {
      if (
        requestError instanceof DOMException &&
        requestError.name === "NotFoundError"
      ) {
        return;
      }
      console.error(requestError);
      toast.danger("选择串口失败");
    }
  }

  async function connectAndDetect(selectedPort: SerialPort, baud: string) {
    setConnecting(true);
    setError(null);
    try {
      await disconnectDevice();
      // esptool-js 体积大，等用户真的连接串口时再按需加载
      const [{ ESPLoader, Transport }, { FixedHardReset }] = await Promise.all([
        import("esptool-js"),
        import("@/lib/esptool-reset"),
      ]);
      const transport = new Transport(selectedPort, true);
      transportRef.current = transport;
      const loader = new ESPLoader({
        transport,
        baudrate: Number(baud),
        romBaudrate: 115200,
        resetConstructors: {
          hardReset: (transport, usingUsbOtg) =>
            new FixedHardReset(transport, usingUsbOtg),
        },
        terminal: {
          clean: () => setLogs([]),
          writeLine: pushLog,
          write: pushLog,
        },
      });
      loaderRef.current = loader;
      pushLog("连接设备…");
      const chip = await withFastTimers(() => loader.main());
      connectedBaudRef.current = baud;
      let flashSize: string | undefined;
      try {
        flashSize = await withFastTimers(() => loader.detectFlashSize());
      } catch {
        // 部分芯片无法读取 flash size，不影响烧录
      }
      setDeviceInfo({
        port: transport.getInfo() || portInfo || "串口设备",
        chip,
        flashSize,
      });
      return true;
    } catch (connectError) {
      console.error(connectError);
      const message =
        connectError instanceof Error ? connectError.message : "连接设备失败";
      setError(message);
      toast.danger(message);
      await disconnectDevice();
      return false;
    } finally {
      setConnecting(false);
    }
  }

  async function handleNextFromPort() {
    if (!port) return;
    const ok = await connectAndDetect(port, DEFAULT_BAUD_RATE);
    if (ok) setStep(2);
  }

  async function handleBackToStep1() {
    if (busy) return;
    await disconnectDevice();
    setStep(1);
    setDeviceInfo(null);
    setError(null);
    setProgress(0);
    setLogs([]);
  }

  async function handleStartFlash() {
    const trimmedAddress = address.trim();
    if (!ADDRESS_PATTERN.test(trimmedAddress)) {
      toast.danger("烧录地址格式如 0x0");
      return;
    }
    if (!port) {
      toast.danger("请先选择串口");
      setStep(1);
      return;
    }

    let loader = loaderRef.current;
    if (!loader || connectedBaudRef.current !== baudRate) {
      const ok = await connectAndDetect(port, baudRate);
      if (!ok) return;
      loader = loaderRef.current;
      if (!loader) return;
    }

    setError(null);
    setProgress(0);
    setLogs([]);
    setStep(3);
    setBusy(true);

    try {
      let data: Uint8Array;
      if (localFile) {
        pushLog(`读取本地固件 ${localFile.name}…`);
        data = new Uint8Array(await localFile.arrayBuffer());
      } else {
        if (!remoteItem) throw new Error("缺少固件信息");
        pushLog("读取固件…");
        const response = await fetch(`/api/firmware/${remoteItem.id}`);
        if (!response.ok) throw new Error("固件下载失败");
        data = decompressFirmwareArchive(
          new Uint8Array(await response.arrayBuffer()),
        );
      }

      pushLog(`开始烧录（${baudRate} baud，地址 ${trimmedAddress}）…`);
      await withFastTimers(() =>
        loader.writeFlash({
          fileArray: [
            { data, address: Number.parseInt(trimmedAddress, 16) },
          ],
          flashMode: "keep",
          flashFreq: "keep",
          flashSize: "keep",
          eraseAll: false,
          compress: true,
          reportProgress: (_index, written, total) => {
            if (total > 0) setProgress(Math.round((written / total) * 100));
          },
        }),
      );
      pushLog("烧录完成，正在重启设备…");
      await withFastTimers(() => loader.after("hard_reset"));
      setProgress(100);
      await disconnectDevice();
      setStep(4);
      toast.success("烧录完成");
    } catch (flashError) {
      console.error(flashError);
      const message = flashError instanceof Error ? flashError.message : "烧录失败";
      pushLog(`错误：${message}`);
      setError(message);
      toast.danger(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <ol className="flex w-full items-center gap-2 overflow-x-auto pb-1 sm:gap-3">
        {STEPS.map((entry, index) => {
          const active = step === entry.id;
          const done = step > entry.id;
          return (
            <li
              key={entry.id}
              className={cn(
                "flex min-w-0 items-center gap-2",
                index < STEPS.length - 1 && "flex-1",
              )}
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium sm:size-8",
                  done
                    ? "border-accent bg-accent text-accent-foreground"
                    : active
                      ? "border-accent text-accent"
                      : "border-separator text-muted",
                )}
              >
                {done ? <Check className="size-4" /> : entry.id}
              </span>
              <span
                className={cn(
                  "shrink-0 whitespace-nowrap text-sm",
                  active || done
                    ? "font-medium text-foreground"
                    : "text-muted",
                )}
              >
                {entry.label}
              </span>
              {index < STEPS.length - 1 ? (
                <span
                  className={cn(
                    "h-px min-w-3 flex-1",
                    done ? "bg-accent" : "bg-separator",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      {step === 1 ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold">选择串口设备</h2>
            <p className="text-sm text-muted">
              使用数据线连接设备后，选择对应的串口并继续。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              isDisabled={connecting}
              onPress={selectPort}
            >
              {port ? "重新选择串口" : "选择串口"}
            </Button>
            {port ? (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Check className="size-4 text-success" />
                {portInfo}
              </span>
            ) : null}
          </div>
          {error ? (
            <p className="text-sm text-danger">{error}</p>
          ) : null}
          <div className="flex justify-end border-t border-separator pt-5">
            <Button
              type="button"
              isDisabled={!port || connecting}
              onPress={handleNextFromPort}
            >
              {connecting ? (
                <>
                  <Spinner color="current" size="sm" />
                  连接中…
                </>
              ) : (
                "下一步"
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold">确认烧录信息</h2>
            <p className="text-sm text-muted">
              检查设备与固件信息，按需调整烧录参数后开始烧录。
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">串口设备</h3>
              <dl className="flex flex-col divide-y divide-separator border-y border-separator">
                <InfoRow label="串口">
                  <span className="break-words">
                    {deviceInfo?.port || portInfo}
                  </span>
                </InfoRow>
                <InfoRow label="芯片">{deviceInfo?.chip}</InfoRow>
                {deviceInfo?.flashSize ? (
                  <InfoRow label="闪存">{deviceInfo.flashSize}</InfoRow>
                ) : null}
              </dl>
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">固件</h3>
              <dl className="flex flex-col divide-y divide-separator border-y border-separator">
                {firmware.version ? (
                  <InfoRow label="版本">{firmware.version}</InfoRow>
                ) : (
                  <InfoRow label="来源">本地文件</InfoRow>
                )}
                <InfoRow label="文件">
                  <span className="break-all">{firmware.fileName}</span>
                </InfoRow>
                <InfoRow label="大小">
                  {formatBytes(firmware.fileSize)}
                </InfoRow>
              </dl>
            </section>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              className="w-full"
              value={baudRate}
              onChange={(value) =>
                setBaudRate(String(value ?? DEFAULT_BAUD_RATE))
              }
              placeholder="选择波特率"
            >
              <Label>烧录波特率</Label>
              <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
              </Select.Trigger>
              <Select.Popover>
                <ListBox>
                  {BAUD_RATES.map((rate) => (
                    <ListBox.Item
                      key={rate.value}
                      id={rate.value}
                      textValue={rate.label}
                    >
                      {rate.label}
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="flash-address">烧录地址</Label>
              <Input
                id="flash-address"
                name="flashAddress"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
              />
            </div>
          </div>

          {error ? <p className="text-sm text-danger">{error}</p> : null}

          <div className="flex items-center justify-between gap-2 border-t border-separator pt-5">
            <Button
              type="button"
              variant="tertiary"
              isDisabled={connecting}
              onPress={handleBackToStep1}
            >
              上一步
            </Button>
            <Button
              type="button"
              isDisabled={connecting || !deviceInfo}
              onPress={handleStartFlash}
            >
              {connecting ? (
                <>
                  <Spinner color="current" size="sm" />
                  连接中…
                </>
              ) : (
                "开始烧录"
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold">正在烧录</h2>
            <p className="text-sm text-muted">
              请保持设备连接，等待烧录完成并自动重启。
            </p>
          </div>
          <ProgressBar
            aria-label="烧录进度"
            value={progress}
            color="accent"
            size="md"
          >
            <Label>烧录进度</Label>
            <ProgressBar.Output />
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
          <pre
            ref={logRef}
            className="max-h-80 min-h-48 overflow-auto rounded-xl border border-separator bg-default p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground"
          >
            {logs.join("\n") || "等待烧录…"}
          </pre>
          {error ? (
            <div className="flex flex-col items-start gap-3">
              <p className="inline-flex items-center gap-1.5 text-sm text-danger">
                <CircleAlert className="size-4 shrink-0" />
                {error}
              </p>
              <Button
                type="button"
                variant="secondary"
                onPress={handleBackToStep1}
              >
                重新连接
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 4 ? (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
            <CircleCheck className="size-8" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">烧录完成</h2>
            <p className="text-sm text-muted">
              {firmware.version
                ? `固件 ${firmware.version}`
                : `固件 ${firmware.fileName}`}{" "}
              · 设备已重启
            </p>
          </div>
          {remoteItem ? (
            <Link
              href={`/firmware/${remoteItem.id}`}
              className={cn(
                buttonVariants({ variant: "primary", size: "md" }),
                "rounded-full",
              )}
            >
              返回固件详情
            </Link>
          ) : onRestart ? (
            <Button
              type="button"
              className="rounded-full px-5"
              onPress={onRestart}
            >
              选择其他固件
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
