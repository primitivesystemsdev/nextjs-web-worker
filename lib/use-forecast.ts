"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ForecastInput, ForecastResult } from "./demand";

type State =
  | { status: "idle" | "running" | "canceled" | "error" }
  | { status: "complete"; result: ForecastResult };

export function useForecast() {
  const [state, setState] = useState<State>({ status: "idle" });
  const active = useRef<Worker | null>(null);

  const release = useCallback(() => {
    const worker = active.current;
    active.current = null;
    worker?.terminate();
  }, []);
  useEffect(() => release, [release]);

  function cancel() {
    if (!active.current) return;
    release();
    setState({ status: "canceled" });
  }

  function run(input: ForecastInput) {
    if (active.current) return;
    try {
      const worker = new Worker(new URL("./forecast.worker.ts", import.meta.url), { type: "module" });
      active.current = worker;
      const finish = (next: State) => {
        if (active.current !== worker) return; // Ignore a reply from an earlier attempt.
        release();
        setState(next);
      };
      worker.onerror = worker.onmessageerror = () => finish({ status: "error" });
      worker.onmessage = ({ data }: MessageEvent<ForecastResult | null>) =>
        finish(data ? { status: "complete", result: data } : { status: "error" });
      setState({ status: "running" });
      worker.postMessage(input);
    } catch {
      release();
      setState({ status: "error" });
    }
  }

  return { state, run, cancel };
}
