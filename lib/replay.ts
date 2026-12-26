import { SAMPLE, type DemoState } from "./demo";
import { forecast } from "./demand";

export const REPLAY_FILENAME = "forecast-replay.json";
const version = "ef4d9c70baadb54b241151c04c29f0f914de7ae6";

// Only call from a user action. The browser's saved result may have been edited.
export async function createReplay(state: DemoState): Promise<string> {
  const { request, result, status } = state;
  if (!request || !result || (status !== "complete" && status !== "error")) {
    throw new Error("Finish a forecast before exporting it.");
  }

  const { history, horizon, trials, seed } = request.input;
  if (!Array.isArray(history) || history.length !== SAMPLE.history.length ||
      !SAMPLE.history.every((value, i) => history[i] === value) || trials !== SAMPLE.trials ||
      !Number.isInteger(horizon) || horizon < 1 || horizon > 12 ||
      !Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    throw new Error("Only the demo sales history and supported settings can be replayed.");
  }

  // Rebuild both objects so no request ID, storage metadata or extra fields leave this tab.
  const input = { history: [...SAMPLE.history], horizon, trials, seed };
  const expected = await forecast(input);
  const fields = ["mean", "p10", "p50", "p90", "horizon", "trials"] as const;
  if (fields.some(key => result[key] !== expected[key])) {
    throw new Error("The saved result disagrees with the sample. Run it again before exporting.");
  }
  return JSON.stringify({ version, input, expected }, null, 2) + "\n";
}
