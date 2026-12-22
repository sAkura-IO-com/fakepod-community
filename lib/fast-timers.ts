// Chrome throttles setTimeout in minimized/background tabs (1s minimum, and down to
// once per minute after several minutes hidden). Some libraries — notably
// esptool-js — poll serial reads and perform reset delays with setTimeout, which
// makes flashing crawl or stall while the window is minimized. While the wrapped
// task runs, route short timers through MessageChannel tasks, which are not
// subject to background timer throttling.

type TimerCallback = (...args: unknown[]) => void;

type FastTimer = {
  due: number;
  callback: TimerCallback;
  args: unknown[];
};

const FAST_TIMER_ID_START = 0x40000000;

export async function withFastTimers<T>(task: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") return task();

  const originalSetTimeout = window.setTimeout;
  const originalClearTimeout = window.clearTimeout;
  const nativeSetTimeout = originalSetTimeout.bind(window);
  const nativeClearTimeout = originalClearTimeout.bind(window);

  const timers = new Map<number, FastTimer>();
  let nextId = FAST_TIMER_ID_START;
  let tickScheduled = false;

  const channel = new MessageChannel();

  const scheduleTick = () => {
    if (tickScheduled || timers.size === 0) return;
    tickScheduled = true;
    channel.port2.postMessage(null);
  };

  const runDueTimers = () => {
    tickScheduled = false;
    const now = performance.now();
    for (const [id, timer] of timers) {
      if (timer.due > now) continue;
      timers.delete(id);
      try {
        timer.callback.apply(window, timer.args);
      } catch (error) {
        // Match native timer behavior: exceptions surface as uncaught errors
        // without breaking the remaining timers.
        nativeSetTimeout(() => {
          throw error;
        }, 0);
      }
    }
    scheduleTick();
  };

  channel.port1.onmessage = runDueTimers;

  const patchedSetTimeout = ((
    handler: TimerHandler,
    timeout?: number,
    ...args: unknown[]
  ) => {
    if (typeof handler !== "function") {
      return nativeSetTimeout(handler, timeout);
    }
    const id = nextId++;
    const delay = Number(timeout) || 0;
    timers.set(id, {
      due: performance.now() + Math.max(0, delay),
      callback: handler as TimerCallback,
      args,
    });
    scheduleTick();
    return id;
  }) as typeof window.setTimeout;

  const patchedClearTimeout = ((id?: number) => {
    if (id !== undefined && timers.delete(id)) return;
    nativeClearTimeout(id);
  }) as typeof window.clearTimeout;

  window.setTimeout = patchedSetTimeout;
  window.clearTimeout = patchedClearTimeout;

  try {
    return await task();
  } finally {
    window.setTimeout = originalSetTimeout;
    window.clearTimeout = originalClearTimeout;

    const now = performance.now();
    for (const timer of timers.values()) {
      nativeSetTimeout(
        timer.callback,
        Math.max(0, timer.due - now),
        ...timer.args,
      );
    }
    timers.clear();
    channel.port1.onmessage = null;
    channel.port1.close();
    channel.port2.close();
  }
}
