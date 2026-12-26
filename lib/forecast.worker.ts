import { forecast, type ForecastInput } from "./demand";

self.onmessage = async ({ data }: MessageEvent<ForecastInput>) => {
  try {
    self.postMessage(await forecast(data));
  } catch {
    // The controller treats a missing result as a failed attempt.
    self.postMessage(null);
  }
};
