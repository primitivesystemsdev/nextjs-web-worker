// For a server-side review in another app. Accept only worker-input.mjs's compact sample.
// Keep the public counts here so this file can be copied on its own.
export function stockroomInput(text: unknown): { history: number[]; horizon: number; trials: number; seed: number } {
  if (typeof text === "string" && text.length <= 256) {
    try {
      const { horizon, seed } = JSON.parse(text);
      const input = {
        history: [42, 38, 51, 47, 40, 55, 49, 44, 53, 46, 50, 41],
        horizon, trials: 5000, seed,
      };
      if (Number.isInteger(horizon) && horizon >= 1 && horizon <= 12 &&
          Number.isInteger(seed) && seed >= 0 && seed <= 4294967295 &&
          text.trim() === JSON.stringify(input)) return input;
    } catch {
      // Keep the pasted text out of errors.
    }
  }
  throw new TypeError("Paste the unchanged Stockroom worker input.");
}
