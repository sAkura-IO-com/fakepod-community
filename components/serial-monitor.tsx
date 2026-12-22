"use client";

import {
  Fragment,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { browser } from "react-dom";
import {
  Button,
  Input,
  Label,
  ListBox,
  Select,
  Spinner,
  toast,
} from "@heroui/react";
import {
  Check,
  CircleAlert,
  Pause,
  Play,
  Send,
  Terminal,
  Trash2,
  Usb,
} from "lucide-react";

import { formatBytes } from "@/lib/format";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { cn } from "@/lib/utils";
import {
  describeSerialError,
  describeSerialPort,
  isWebSerialSupported,
} from "@/lib/web-serial";

const BAUD_RATES = [
  { value: "9600", label: "9600" },
  { value: "19200", label: "19200" },
  { value: "38400", label: "38400" },
  { value: "57600", label: "57600" },
  { value: "115200", label: "115200 · 常用" },
  { value: "230400", label: "230400" },
  { value: "460800", label: "460800 · 高速" },
  { value: "921600", label: "921600 · 超高速" },
  { value: "2000000", label: "2000000 · 最大" },
] as const;

const DEFAULT_BAUD_RATE = "115200";

const LINE_ENDINGS = [
  { value: "lf", label: "\\n（LF）" },
  { value: "crlf", label: "\\r\\n（CRLF）" },
  { value: "none", label: "无" },
] as const;

type LineEnding = (typeof LINE_ENDINGS)[number]["value"];

const MAX_BUFFER_BYTES = 256 * 1024;
const MAX_BUFFER_ENTRIES = 2000;

type LogEntry = {
  id: number;
  time: number;
  direction: "rx" | "tx";
  text: string;
  bytes: Uint8Array;
};

function trimEntries(entries: LogEntry[]): LogEntry[] {
  let totalBytes = 0;
  let keepFrom = entries.length;
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    const nextTotal = totalBytes + entry.bytes.byteLength;
    if (nextTotal > MAX_BUFFER_BYTES || entries.length - index > MAX_BUFFER_ENTRIES) {
      break;
    }
    totalBytes = nextTotal;
    keepFrom = index;
  }
  if (keepFrom === entries.length && entries.length > 0) {
    keepFrom = entries.length - 1;
  }
  return keepFrom > 0 ? entries.slice(keepFrom) : entries;
}

function formatTime(timestamp: number) {
  const date = new Date(timestamp);
  const pad = (value: number, length = 2) =>
    String(value).padStart(length, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function formatHex(bytes: Uint8Array) {
  let result = "";
  for (let index = 0; index < bytes.length; index += 1) {
    if (index > 0) result += " ";
    result += bytes[index].toString(16).padStart(2, "0").toUpperCase();
  }
  return result;
}

type SerialStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "closing"
  | "failed";

export function SerialMonitor() {
  // 纯客户端工具：Web Serial 只存在于浏览器，关闭预渲染，仅在浏览器渲染
  use(browser("串口工具依赖浏览器 Web Serial API，只能在浏览器中运行。"));

  const [port, setPort] = useState<SerialPort | null>(null);
  const [portInfo, setPortInfo] = useState<string | null>(null);
  const [baudRate, setBaudRate] = useState<string>(DEFAULT_BAUD_RATE);
  const [status, setStatus] = useState<SerialStatus>("idle");
  const connected = status === "connected";
  const busy = status === "connecting" || status === "closing";
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [receivedBytes, setReceivedBytes] = useState(0);
  const [mode, setMode] = useState<"text" | "hex">("text");
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [paused, setPaused] = useState(false);
  const [sendText, setSendText] = useState("");
  const [lineEnding, setLineEnding] = useState<LineEnding>("lf");
  const [sending, setSending] = useState(false);

  const logRef = useRef<HTMLPreElement>(null);
  const portRef = useRef<SerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(
    null,
  );
  const readPromiseRef = useRef<Promise<void> | null>(null);
  const sessionRef = useRef(0);
  const pausedRef = useRef(false);
  const sendingRef = useRef(false);
  const pendingRef = useRef<LogEntry[]>([]);
  const nextIdRef = useRef(1);
  const receivedBytesRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const flushScheduledRef = useRef(false);
  const disposedRef = useRef(false);

  useUnsavedChanges(connected, "串口仍处于连接状态，确定离开吗？");

  function flushPending() {
    const incoming = pendingRef.current;
    pendingRef.current = [];
    if (incoming.length > 0) {
      setEntries((prev) => trimEntries([...prev, ...incoming]));
    }
    setReceivedBytes(receivedBytesRef.current);
  }

  function scheduleFlush() {
    if (pausedRef.current || flushScheduledRef.current) return;
    flushScheduledRef.current = true;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      flushScheduledRef.current = false;
      if (pausedRef.current) return;
      flushPending();
    });
  }

  function queueEntry(entry: LogEntry) {
    pendingRef.current.push(entry);
    if (pausedRef.current) {
      pendingRef.current = trimEntries(pendingRef.current);
      return;
    }
    scheduleFlush();
  }

  function handleTogglePause() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (!next) scheduleFlush();
  }

  function handleClear() {
    pendingRef.current = [];
    receivedBytesRef.current = 0;
    setEntries([]);
    setReceivedBytes(0);
  }

  async function terminateSession(
    targetPort: SerialPort,
    message: string | null,
    isError: boolean,
  ) {
    sessionRef.current += 1;
    const reader = readerRef.current;
    readerRef.current = null;
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // 流已关闭
      }
      try {
        reader.releaseLock();
      } catch {
        // 锁已释放
      }
    }
    if (portRef.current === targetPort) portRef.current = null;
    try {
      await targetPort.close();
    } catch {
      // 端口可能已断开
    }
    setStatus(isError ? "failed" : "idle");
    if (pausedRef.current) {
      pausedRef.current = false;
      setPaused(false);
    }
    scheduleFlush();
    if (message) {
      setError(message);
      if (isError) toast.danger(message);
    }
  }

  function startReadLoop(
    targetPort: SerialPort,
    reader: ReadableStreamDefaultReader<Uint8Array>,
    session: number,
  ) {
    const decoder = new TextDecoder();
    const promise = (async () => {
      let failure: string | null = null;
      try {
        while (session === sessionRef.current) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;

          const bytes = value.slice();
          const text = decoder.decode(bytes, { stream: true });
          receivedBytesRef.current += bytes.byteLength;
          queueEntry({
            id: nextIdRef.current++,
            time: Date.now(),
            direction: "rx",
            text,
            bytes,
          });
        }
      } catch (readError) {
        if (session === sessionRef.current) {
          failure = describeSerialError(readError, "读取串口数据失败");
        }
      } finally {
        if (session === sessionRef.current) {
          await terminateSession(targetPort, failure, Boolean(failure));
        }
      }
    })();
    readPromiseRef.current = promise;
    void promise
      .finally(() => {
        if (readPromiseRef.current === promise) {
          readPromiseRef.current = null;
        }
      })
      .catch(() => {});
  }

  async function handleSelectPort() {
    if (!isWebSerialSupported()) {
      toast.danger("当前浏览器不支持 Web Serial，请使用桌面版 Chrome / Edge");
      return;
    }
    if (connected || busy) return;
    let selected: SerialPort;
    try {
      selected = await navigator.serial.requestPort();
    } catch (requestError) {
      if (
        requestError instanceof DOMException &&
        requestError.name === "NotFoundError"
      ) {
        return;
      }
      console.error(requestError);
      toast.danger(describeSerialError(requestError, "选择串口失败"));
      setStatus("failed");
      return;
    }
    setPort(selected);
    setPortInfo(describeSerialPort(selected));
    setError(null);
    await handleOpen(selected);
  }

  async function handleOpen(targetPortOverride?: SerialPort) {
    const targetPort = targetPortOverride ?? port;
    if (!targetPort) {
      toast.danger("请先选择串口");
      return;
    }
    if (!isWebSerialSupported()) {
      toast.danger("当前浏览器不支持 Web Serial，请使用桌面版 Chrome / Edge");
      return;
    }
    if (connected || busy) return;

    setStatus("connecting");
    setError(null);
    try {
      await targetPort.open({ baudRate: Number(baudRate) });
    } catch (openError) {
      console.error(openError);
      const message = describeSerialError(openError, "打开串口失败");
      setError(message);
      toast.danger(message);
      setStatus("failed");
      return;
    }

    if (disposedRef.current) {
      try {
        await targetPort.close();
      } catch {
        // 忽略关闭失败
      }
      return;
    }

    // Chrome 打开串口时会把 DTR / RTS 置为有效；先释放 RTS 再释放 DTR，
    // 避免中途经过复位电平，同时让关闭端口时不再触发设备复位。
    try {
      await targetPort.setSignals({ requestToSend: false });
      await targetPort.setSignals({ dataTerminalReady: false });
    } catch {
      // 平台不支持信号控制时忽略
    }

    if (disposedRef.current) {
      try {
        await targetPort.close();
      } catch {
        // 忽略关闭失败
      }
      return;
    }

    const readable = targetPort.readable;
    if (!readable) {
      try {
        await targetPort.close();
      } catch {
        // 忽略关闭失败
      }
      const message = "串口不可读";
      setError(message);
      toast.danger(message);
      setStatus("failed");
      return;
    }

    let reader: ReadableStreamDefaultReader<Uint8Array>;
    try {
      reader = readable.getReader();
    } catch (readerError) {
      console.error(readerError);
      try {
        await targetPort.close();
      } catch {
        // 忽略关闭失败
      }
      const message = describeSerialError(readerError, "无法读取串口数据");
      setError(message);
      toast.danger(message);
      setStatus("failed");
      return;
    }

    const session = sessionRef.current + 1;
    sessionRef.current = session;
    portRef.current = targetPort;
    readerRef.current = reader;
    setStatus("connected");
    startReadLoop(targetPort, reader, session);
  }

  async function handleDisconnect() {
    if (busy) return;
    setStatus("closing");
    sessionRef.current += 1;

    const targetPort = portRef.current ?? port;
    portRef.current = null;
    const reader = readerRef.current;
    readerRef.current = null;

    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // 读取可能已结束
      }
    }
    if (readPromiseRef.current) {
      try {
        await readPromiseRef.current;
      } catch {
        // 读取循环已捕获异常
      }
    }
    if (reader) {
      try {
        reader.releaseLock();
      } catch {
        // 锁已释放
      }
    }
    if (targetPort) {
      try {
        await targetPort.close();
      } catch (closeError) {
        console.error(closeError);
      }
    }

    setStatus("idle");
    setError(null);
    if (pausedRef.current) {
      pausedRef.current = false;
      setPaused(false);
    }
    scheduleFlush();
  }

  async function handleSend() {
    const targetPort = portRef.current;
    if (!connected || !targetPort || sendingRef.current) return;

    const suffix =
      lineEnding === "crlf" ? "\r\n" : lineEnding === "lf" ? "\n" : "";
    const payload = `${sendText}${suffix}`;
    if (payload.length === 0) return;

    const bytes = new TextEncoder().encode(payload);
    sendingRef.current = true;
    setSending(true);
    try {
      const writable = targetPort.writable;
      if (!writable) throw new Error("串口当前不可写");
      const writer = writable.getWriter();
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
      queueEntry({
        id: nextIdRef.current++,
        time: Date.now(),
        direction: "tx",
        text: payload,
        bytes,
      });
      setSendText("");
    } catch (sendError) {
      console.error(sendError);
      toast.danger(describeSerialError(sendError, "发送数据失败"));
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  // Cache Components 用 <Activity> 隐藏离开的页面而非卸载，状态会被保留；
  // 而下方的 cleanup 已在隐藏时关闭串口。回来时必须重置为全新状态，
  // 否则界面会显示“已连接”但串口实际已断开。
  useLayoutEffect(() => {
    return () => {
      pendingRef.current = [];
      receivedBytesRef.current = 0;
      nextIdRef.current = 1;
      pausedRef.current = false;
      sendingRef.current = false;
      setPort(null);
      setPortInfo(null);
      setBaudRate(DEFAULT_BAUD_RATE);
      setStatus("idle");
      setError(null);
      setEntries([]);
      setReceivedBytes(0);
      setMode("text");
      setShowTimestamps(false);
      setAutoScroll(true);
      setPaused(false);
      setSendText("");
      setLineEnding("lf");
      setSending(false);
    };
  }, []);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      sessionRef.current += 1;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      const reader = readerRef.current;
      const targetPort = portRef.current;
      const readPromise = readPromiseRef.current;
      readerRef.current = null;
      portRef.current = null;
      void (async () => {
        if (reader) {
          try {
            await reader.cancel();
          } catch {
            // 读取可能已结束
          }
        }
        if (readPromise) {
          try {
            await readPromise;
          } catch {
            // 读取循环已捕获异常
          }
        }
        if (reader) {
          try {
            reader.releaseLock();
          } catch {
            // 锁已释放
          }
        }
        if (targetPort) {
          try {
            await targetPort.close();
          } catch {
            // 端口可能已断开
          }
        }
      })();
    };
  }, []);

  useEffect(() => {
    if (!autoScroll || paused) return;
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [entries, autoScroll, paused, mode, showTimestamps]);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section className="flex flex-col gap-4 rounded-2xl    p-4 sm:p-5">
      

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>串口设备&nbsp;&nbsp;&nbsp;

                 {status === "connecting" ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Spinner color="current" size="sm" />
              正在连接串口…
            </span>
          ) : status === "failed" ? (
            <span className="text-sm text-danger">
              连接失败，点击按钮重新选择串口
            </span>
          ) : status === "connected" ? (
            <span className="text-sm text-muted">串口已连接</span>
          ) : status === "closing" ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Spinner color="current" size="sm" />
              正在关闭串口…
            </span>
          ): null}
            </Label>
            
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={
                  status === "failed"
                    ? "danger"
                    : status === "connected"
                      ? "secondary"
                      : "primary"
                }
                isDisabled={status === "closing"}
                onPress={connected ? handleDisconnect : handleSelectPort}
              >
                {status === "connecting" ? (
                  <>
                    <Spinner color="current" size="sm" />
                    连接中
                  </>
                ) : status === "closing" ? (
                  <>
                    <Spinner color="current" size="sm" />
                    关闭中…
                  </>
                ) : status === "connected" ? (
                  "关闭串口"
                ) : status === "failed" ? (
                  <>
                    <CircleAlert className="size-4" />
                    连接失败
                  </>
                ) : (
                  "选择串口"
                )}
              </Button>
              {port && (connected || status === "failed") ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted">
                  {connected ? (
                    <Check className="size-4 shrink-0 text-success" />
                  ) : (
                    <CircleAlert className="size-4 shrink-0 text-danger" />
                  )}
                  <span className="truncate">{portInfo}</span>
                </span>
              ) : null}
            </div>
          </div>

          <Select
            className="w-full"
            value={baudRate}
            onChange={(value) =>
              setBaudRate(String(value ?? DEFAULT_BAUD_RATE))
            }
            placeholder="选择波特率"
            isDisabled={connected || busy}
          >
            <Label>波特率</Label>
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
        </div>

    
        {error ? (
          <p className="inline-flex items-center gap-1.5 text-sm text-danger">
            <CircleAlert className="size-4 shrink-0" />
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">串口输出</h2>
              <p className="text-xs text-muted">
                已接收 {formatBytes(receivedBytes)} ·{" "}
                {paused
                  ? "已暂停显示"
                  : connected
                    ? "接收中"
                    : status === "connecting"
                      ? "连接中…"
                      : status === "closing"
                        ? "正在关闭…"
                        : status === "failed"
                          ? "连接失败"
                          : "未连接"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "text" ? "secondary" : "tertiary"}
              aria-pressed={mode === "text"}
              onPress={() => setMode("text")}
            >
              文本
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "hex" ? "secondary" : "tertiary"}
              aria-pressed={mode === "hex"}
              onPress={() => setMode("hex")}
            >
              HEX
            </Button>
            <Button
              type="button"
              size="sm"
              variant={showTimestamps ? "secondary" : "tertiary"}
              aria-pressed={showTimestamps}
              onPress={() => setShowTimestamps((prev) => !prev)}
            >
              时间戳
            </Button>
            <Button
              type="button"
              size="sm"
              variant={autoScroll ? "secondary" : "tertiary"}
              aria-pressed={autoScroll}
              onPress={() => setAutoScroll((prev) => !prev)}
            >
              自动滚动
            </Button>
            <Button
              type="button"
              size="sm"
              variant={paused ? "secondary" : "tertiary"}
              aria-pressed={paused}
              isDisabled={!connected || busy}
              onPress={handleTogglePause}
            >
              {paused ? (
                <Play className="size-3.5" />
              ) : (
                <Pause className="size-3.5" />
              )}
              {paused ? "继续" : "暂停"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="tertiary"
              onPress={handleClear}
            >
              <Trash2 className="size-3.5" />
              清空
            </Button>
          </div>
        </div>

        <pre
          ref={logRef}
          className="h-[50vh] max-h-[560px] min-h-72 overflow-auto rounded-xl border border-separator bg-default p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground"
        >
          {entries.length === 0 ? (
            <span className="text-muted">
              暂无数据，选择串口后接收到的输出会显示在这里。
            </span>
          ) : (
            entries.map((entry) => {
              if (mode === "text" && entry.direction === "rx" && !entry.text) {
                return null;
              }
              const content =
                mode === "hex"
                  ? `${formatHex(entry.bytes)} `
                  : entry.text;
              return (
                <Fragment key={entry.id}>
                  {showTimestamps ? (
                    <span className="text-muted">
                      [{formatTime(entry.time)}]{" "}
                    </span>
                  ) : null}
                  {entry.direction === "tx" ? (
                    <span className="text-accent">→ {content}</span>
                  ) : (
                    <span>{content}</span>
                  )}
                </Fragment>
              );
            })
          )}
        </pre>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Label htmlFor="serial-send-input">发送内容</Label>
            <Input
              id="serial-send-input"
              value={sendText}
              disabled={!connected || busy}
              placeholder="输入要发送的内容"
              autoComplete="off"
              onChange={(event) => setSendText(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void handleSend();
                }
              }}
            />
          </div>

          <Select
            className="w-full sm:w-40"
            value={lineEnding}
            onChange={(value) =>
              setLineEnding(
                String(value ?? "lf") === "crlf"
                  ? "crlf"
                  : String(value ?? "lf") === "none"
                    ? "none"
                    : "lf",
              )
            }
            placeholder="选择行尾"
            isDisabled={!connected || busy || sending}
          >
            <Label>行尾</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {LINE_ENDINGS.map((item) => (
                  <ListBox.Item
                    key={item.value}
                    id={item.value}
                    textValue={item.label}
                  >
                    {item.label}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>

          <Button
            type="button"
            isDisabled={!connected || busy || sending || sendText.length === 0}
            onPress={handleSend}
          >
            {sending ? (
              <>
                <Spinner color="current" size="sm" />
                发送中…
              </>
            ) : (
              <>
                <Send className="size-4" />
                发送
              </>
            )}
          </Button>
        </div>
      </section>

    </div>
  );
}
