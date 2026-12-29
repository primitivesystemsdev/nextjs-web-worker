import { LIMITS, parseForecastInput, type ForecastInput } from "./demand.ts";

const MAX_BYTES = 16384;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Parses private weekly CSV text in memory. Errors name a rule and a line, never the text itself.
export function weeklyInput(csv: string, horizon: number): ForecastInput {
  // UTF-8 never has fewer bytes than the string's length, so most oversized text is never encoded.
  if (csv.length > MAX_BYTES || new TextEncoder().encode(csv).length > MAX_BYTES) {
    throw new RangeError(`CSV must be at most ${MAX_BYTES} bytes`);
  }
  const [header, ...rows] = csv.replace(/^\uFEFF/, "").replace(/\r?\n$/, "").split(/\r?\n/);
  if (header !== "week,units") throw new RangeError("Line 1: header must be exactly week,units");
  if (rows.length > LIMITS.historyMax) throw new RangeError(`CSV must have at most ${LIMITS.historyMax} weeks`);

  let previous: number | undefined;
  const history = rows.map((row, index) => {
    const at = `Line ${index + 2}: `;
    const match = /^(\d{4}-\d{2}-\d{2}),(0|[1-9]\d{0,6})$/.exec(row);
    if (!match || Number(match[2]) > LIMITS.countMax) {
      throw new RangeError(`${at}use YYYY-MM-DD,UNITS with whole units from 0 to ${LIMITS.countMax}, no spaces or leading zeros`);
    }
    const [, date, units] = match;
    const time = Date.parse(date);
    // Some engines roll 02-30 into March, so the date must also survive a round trip.
    if (date.startsWith("0000") || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new RangeError(`${at}week must be a real date from year 0001 to 9999`);
    }
    if (new Date(time).getUTCDay() !== 1) throw new RangeError(`${at}week must be a Monday`);
    if (previous !== undefined && time - previous !== WEEK_MS) {
      throw new RangeError(`${at}week must be 7 days after the previous line`);
    }
    previous = time;
    return Number(units);
  });
  if (history.length < LIMITS.historyMin) throw new RangeError(`CSV must have at least ${LIMITS.historyMin} weeks`);
  return parseForecastInput({ history, horizon, trials: 5000, seed: 7 });
}

// Compare the two generated formats locally. Never import or evaluate the chosen file.
export async function matchesWeeklyJob(file: File, input: ForecastInput): Promise<boolean> {
  if (!file.size || file.size > MAX_BYTES) return false;
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
  const { history, horizon, trials, seed } = input;
  if (file.name.endsWith(".json")) {
    return text === JSON.stringify({ history, horizon, trials, seed }) + "\n";
  }

  // stockroom-weekly v0.2.0 appends one sorted JSON assignment to stockroom/model.py.
  // Check the original source too, so an unrelated Python file with that line cannot match.
  const suffix = `\nINPUT = {"history": [${history.join(", ")}], "horizon": ${horizon}, "seed": ${seed}, "trials": ${trials}}\n`;
  if (file.name !== "model.py" || !text.endsWith(suffix)) return false;
  const source = new TextEncoder().encode(text.slice(0, -suffix.length));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", source));
  const hex = Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
  return hex === "9cd887e60fb47ebb73010a974236019de3ec7c45214c037f4abb48ddfafb1075";
}

// Hold out the last complete period. Match stockroom.backtest's end-aligned
// periods, each with at least four earlier weeks. Never include private data in shell text.
export function weeklyBacktest(input: ForecastInput, sample: boolean) {
  const { history, horizon } = input;
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 12) return null;
  const periods = Math.floor((history.length - LIMITS.historyMin) / horizon);
  if (periods < 1) return null;
  const file = sample ? "stockroom/weeks.csv" : '"$HOME/weekly.csv"';
  return {
    periods,
    training: { ...input, history: history.slice(0, -horizon) },
    sold: history.slice(-horizon).reduce((sum, n) => sum + n, 0),
    prepare: `python3 -EBS -m stockroom.backtest ${file} "$HOME/weekly-check" --horizon ${horizon} &&\n  cd "$HOME/weekly-check" &&\n  python3 -EBS -m backtest status`,
  };
}
