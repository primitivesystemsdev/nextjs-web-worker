import type { ForecastInput, ForecastResult } from "./demand";

// One public, synthetic example per browser profile. Use one tab at a time.
// This record is editable, best-effort local state. Never put customer data in it.
const KEY = "primitive:weekly-stock:v1";
export const SAMPLE: ForecastInput = {
  "history": [42, 38, 51, 47, 40, 55, 49, 44, 53, 46, 50, 41],
  "horizon": 4,
  "trials": 5000,
  "seed": 7
};
Object.freeze(SAMPLE.history);
Object.freeze(SAMPLE);

type SavedRequest = { id: string; input: ForecastInput };
export type DemoState = {
  status: "idle" | "pending" | "running" | "stopped" | "complete" | "error";
  request: SavedRequest | null;
  result: ForecastResult | null;
  error: string | null;
};
export const EMPTY_DEMO: DemoState = Object.freeze({
  status: "idle", request: null, result: null, error: null,
});

type Options = {
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  createWorker?: () => Worker;
};

function requestFor(id: string, horizon: number, seed: number): SavedRequest {
  if (typeof id !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(id) ||
      !Number.isInteger(horizon) || horizon < 1 || horizon > 12 ||
      !Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError();
  return { id, input: Object.freeze({ ...SAMPLE, horizon, seed }) };
}

function checkResult(value: unknown, input: ForecastInput): ForecastResult {
  if (!value || typeof value !== "object") throw new TypeError();
  const { mean, p10, p50, p90, horizon, trials } = value as ForecastResult;
  const min = Math.min(...input.history) * input.horizon;
  const max = Math.max(...input.history) * input.horizon;
  if (horizon !== input.horizon || trials !== input.trials ||
      !Number.isFinite(mean) || mean < min || mean > max ||
      ![p10, p50, p90].every(Number.isInteger) ||
      !(min <= p10 && p10 <= p50 && p50 <= p90 && p90 <= max)) throw new TypeError();
  return { mean, p10, p50, p90, horizon, trials };
}

function failure(error: string, request: SavedRequest | null = null, result: ForecastResult | null = null): DemoState {
  return { status: "error", request, result, error };
}

export function createDemo(onChange: (state: DemoState) => void, options: Options = {}) {
  const storage = () => options.storage ?? window.localStorage;
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let state = restore();

  function restore(): DemoState {
    let raw;
    try {
      raw = storage().getItem(KEY);
    } catch {
      return failure("Browser storage is unavailable. Allow site storage to save this demo.");
    }
    if (raw === null) return EMPTY_DEMO;
    try {
      const { id, horizon, seed, status, result } = JSON.parse(raw);
      const request = requestFor(id, horizon, seed);
      if (status === "complete") return { status, request, result: checkResult(result, request.input), error: null };
      if (status === "pending" || status === "stopped") return { ...EMPTY_DEMO, status, request };
    } catch {
      // Corrupt or obsolete local records are never sent to a worker.
    }
    return failure("The saved demo is unreadable. Clear it and save a fresh sample.");
  }

  function update(next: DemoState) {
    state = next;
    onChange(next);
  }

  function persist(request: SavedRequest, status: "pending" | "stopped" | "complete", result?: ForecastResult) {
    const { id, input: { horizon, seed } } = request;
    storage().setItem(KEY, JSON.stringify({ id, horizon, seed, status, result }));
  }

  function release() {
    clearTimeout(timer);
    timer = undefined;
    const active = worker;
    worker = undefined;
    active?.terminate();
  }

  function save(horizon = SAMPLE.horizon, seed = SAMPLE.seed) {
    if (disposed || worker) return false;
    let request;
    try {
      request = requestFor(crypto.randomUUID(), horizon, seed);
    } catch (error) {
      update(failure(error instanceof RangeError
        ? "Use whole weeks from 1 to 12 and a whole seed from 0 to 4294967295."
        : "Open the demo over HTTPS or localhost to create a request ID."));
      return false;
    }
    try {
      persist(request, "pending");
    } catch {
      update(failure("Could not save the request. Allow site storage and check available space.",
        state.request, state.result));
      return false;
    }
    update({ ...EMPTY_DEMO, status: "pending", request });
    return true;
  }

  function run() {
    const { request, result } = state;
    if (disposed || worker || !request || result) return;
    try {
      // If this tab vanishes, nothing is running. A later visit must explicitly restart.
      persist(request, "stopped");
    } catch {
      update(failure("Could not save this run. Check browser storage before retrying.", request));
      return;
    }
    const failed = (message = "The worker stopped unexpectedly. Retry the same saved forecast.") => {
      release();
      update(failure(message, request));
    };
    try {
      const active = options.createWorker?.() ??
        new Worker(new URL("./forecast.worker.ts", import.meta.url), { type: "module" });
      worker = active;
      // Bound loading and calculation together, as in the weekly planner.
      timer = setTimeout(() => {
        if (worker === active) failed("No reply after 15 seconds. The worker stopped. You can run the saved forecast again.");
      }, 15_000);
      active.onerror = active.onmessageerror = () => { if (worker === active) failed(); };
      active.onmessage = event => {
        if (worker !== active) return;
        release();
        let answer;
        try {
          answer = checkResult(event.data, request.input);
        } catch {
          failed();
          return;
        }
        try {
          persist(request, "complete", answer);
        } catch {
          update(failure("Result available in this tab only. Storage could not save it.", request, answer));
          return;
        }
        update({ status: "complete", request, result: answer, error: null });
      };
      active.postMessage(request.input);
    } catch {
      failed();
      return;
    }
    update({ ...EMPTY_DEMO, status: "running", request });
  }

  return {
    getState: () => state,
    save,
    run,
    stop() {
      if (!worker) return;
      release();
      update({ ...state, status: "stopped" });
    },
    clear() {
      if (disposed) return;
      release();
      try {
        storage().removeItem(KEY);
      } catch {
        update(failure("Could not clear browser storage. The previous request may still be saved."));
        return;
      }
      update(EMPTY_DEMO);
    },
    dispose() {
      disposed = true;
      release();
    },
  };
}
