"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ForecastInput, ForecastResult } from "./demand";

type State =
  | { status: "idle" | "running" | "canceled" | "error" }
  | { status: "complete"; result: ForecastResult };

type Job = { worker: Worker; timer: ReturnType<typeof setTimeout> };

const DEADLINE_MS = 15_000; // Covers loading the worker and running the forecast.
const IDLE: State = { status: "idle" }; // Shared so repeated resets don't re-render.

// Reads the input up front so later edits can't change what counts as a valid reply.
function resultCheck({ history, horizon, trials }: ForecastInput) {
  const low = Math.max(0, horizon * Math.min(...history));
  const high = horizon * Math.max(...history);
  return (r: ForecastResult | null): r is ForecastResult =>
    r != null &&
    r.horizon === horizon &&
    r.trials === trials &&
    [r.p10, r.p50, r.p90].every(Number.isSafeInteger) &&
    low <= r.p10 && r.p10 <= r.p50 && r.p50 <= r.p90 && r.p90 <= high &&
    Number.isFinite(r.mean) && low <= r.mean && r.mean <= high;
}

export function useForecast() {
  const [state, setState] = useState<State>(IDLE);
  const active = useRef<Job | null>(null);

  const release = useCallback(() => {
    const job = active.current;
    if (!job) return;
    active.current = null;
    clearTimeout(job.timer);
    job.worker.onmessage = job.worker.onerror = job.worker.onmessageerror = null;
    job.worker.terminate();
  }, []);

  const reset = useCallback(() => {
    release();
    setState(IDLE);
  }, [release]);
  // Also resets state, which can outlive its effects in Strict Mode and hidden routes.
  useEffect(() => reset, [reset]);

  const cancel = useCallback(() => {
    if (!active.current) return;
    release();
    setState({ status: "canceled" });
  }, [release]);

  const run = useCallback((input: ForecastInput) => {
    if (active.current) return;
    try {
      const isValid = resultCheck(input);
      const worker = new Worker(new URL("./forecast.worker.ts", import.meta.url), { type: "module" });
      const finish = (next: State) => {
        if (active.current !== job) return; // Ignore a reply from an earlier attempt.
        release();
        setState(next);
      };
      const job: Job = { worker, timer: setTimeout(() => finish({ status: "error" }), DEADLINE_MS) };
      active.current = job;
      worker.onerror = worker.onmessageerror = () => finish({ status: "error" });
      worker.onmessage = ({ data }: MessageEvent<ForecastResult | null>) =>
        finish(isValid(data) ? { status: "complete", result: data } : { status: "error" });
      setState({ status: "running" });
      worker.postMessage(input);
    } catch {
      release();
      setState({ status: "error" });
    }
  }, [release]);

  return { state, run, cancel, reset };
}
