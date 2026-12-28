export interface DebouncedRealtimeController {
  scheduleDebounced: () => void;
  triggerImmediate: () => void;
  finishFetch: () => void;
  cancel: () => void;
  dispose: () => void;
  getState: () => {
    isFetching: boolean;
    hasPendingRefresh: boolean;
    hasActiveTimer: boolean;
    disposed: boolean;
  };
}

/**
 * Creates a leak-free debounced + immediate refresh coordinator for Socket.IO dashboards.
 * - High-frequency events coalesce within `debounceMs` into a single fetch.
 * - Immediate events (e.g. payments) cancel pending debounce timers and execute immediately.
 * - Events arriving while an async fetch is in flight queue exactly ONE follow-up refresh
 *   so the final backend state is never dropped or stale.
 */
export function createDebouncedRealtimeController(
  onRefresh: () => void | Promise<void>,
  debounceMs = 700
): DebouncedRealtimeController {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let isFetching = false;
  let hasPendingRefresh = false;
  let disposed = false;

  const execute = () => {
    if (disposed) return;
    if (isFetching) {
      hasPendingRefresh = true;
      return;
    }
    isFetching = true;
    try {
      const maybePromise = onRefresh();
      if (maybePromise && typeof (maybePromise as Promise<void>).finally === 'function') {
        void (maybePromise as Promise<void>).finally(() => {
          finishFetch();
        });
      }
    } catch {
      finishFetch();
    }
  };

  const finishFetch = () => {
    isFetching = false;
    if (disposed) {
      hasPendingRefresh = false;
      return;
    }
    if (hasPendingRefresh) {
      hasPendingRefresh = false;
      execute();
    }
  };

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const scheduleDebounced = () => {
    if (disposed) return;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      execute();
    }, debounceMs);
  };

  const triggerImmediate = () => {
    if (disposed) return;
    cancel();
    execute();
  };

  const dispose = () => {
    disposed = true;
    hasPendingRefresh = false;
    cancel();
  };

  return {
    scheduleDebounced,
    triggerImmediate,
    finishFetch,
    cancel,
    dispose,
    getState: () => ({
      isFetching,
      hasPendingRefresh,
      hasActiveTimer: timer !== null,
      disposed,
    }),
  };
}
