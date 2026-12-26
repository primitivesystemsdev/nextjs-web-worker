// Exact demand distribution for the model that demand.ts samples: each future week is an
// independent, equally likely draw from the 12 past weeks. Pure, with no I/O or randomness.

import { LIMITS } from "./demand.ts";

export type DistributionInput = {
  history: readonly number[]; // exactly 12 weekly counts, in any order
  horizon: number; // weeks ahead, 1 to 12
  stock: number; // units available for the whole horizon
};

// Demand from `from` to `to` inclusive. Bar height is covered + short; stack the two parts.
export type DemandBar = {
  from: number;
  to: number;
  covered: number; // probability that demand is in this bar and at most stock
  short: number; // probability that demand is in this bar and above stock
};

export type DemandDistribution = {
  horizon: number;
  stock: number;
  mean: number; // unrounded
  p10: number;
  p50: number;
  p90: number;
  stockoutProbability: number; // P(demand > stock), from 0 to 1
  bars: DemandBar[]; // contiguous and ascending; the last bar may span fewer totals
  note: string; // show this next to the numbers
};

export const WEEKS = 12;
export const MAX_HORIZON = 12;
export const MAX_TOTALS = 50_000; // widest range of total demand to store
export const MAX_BARS = 30;

const NOTE =
  "Assumes each future week is an independent random draw from the 12 past weeks. " +
  "Real demand can fall outside that pattern, so this is a model estimate.";

export function forecastDistribution({ history, horizon, stock }: DistributionInput): DemandDistribution {
  if (!Array.isArray(history) || history.length !== WEEKS) {
    throw new RangeError(`history must hold exactly ${WEEKS} weekly counts`);
  }
  for (const count of history) checkInt("history count", count, LIMITS.countMax);
  checkInt("horizon", horizon, MAX_HORIZON, 1);
  checkInt("stock", stock, Number.MAX_SAFE_INTEGER);

  const low = Math.min(...history);
  const span = Math.max(...history) - low;
  if (span * horizon + 1 > MAX_TOTALS) {
    throw new RangeError(`demand range is too wide: (highest - lowest) * horizon must be below ${MAX_TOTALS}`);
  }

  // ways[i] counts the equally likely paths whose total is lowest + i. There are at most
  // 12 ** 12 paths, so every count, and 100 times it, is an exact integer in a double.
  const ways = countWays(history, low, span, horizon);
  const paths = ways.reduce((sum, n) => sum + n, 0);
  const lowest = low * horizon;

  const bars: DemandBar[] = [];
  const barWidth = Math.ceil(ways.length / MAX_BARS);
  let shortWays = 0;
  for (let start = 0; start < ways.length; start += barWidth) {
    const end = Math.min(start + barWidth, ways.length);
    let covered = 0;
    let short = 0;
    for (let i = start; i < end; i++) {
      if (lowest + i > stock) short += ways[i];
      else covered += ways[i];
    }
    shortWays += short;
    bars.push({ from: lowest + start, to: lowest + end - 1, covered: covered / paths, short: short / paths });
  }

  return {
    horizon,
    stock,
    mean: (history.reduce((sum, count) => sum + count, 0) * horizon) / WEEKS,
    p10: lowest + rankIndex(ways, paths, 10),
    p50: lowest + rankIndex(ways, paths, 50),
    p90: lowest + rankIndex(ways, paths, 90),
    stockoutProbability: shortWays / paths,
    bars,
    note: NOTE,
  };
}

// Convolve one week at a time, storing only totals between the lowest and highest possible.
function countWays(history: readonly number[], low: number, span: number, horizon: number): Float64Array {
  const week = new Map<number, number>(); // offset from low -> number of past weeks
  for (const count of history) week.set(count - low, (week.get(count - low) ?? 0) + 1);

  let ways = new Float64Array([1]);
  for (let h = 0; h < horizon; h++) {
    const next = new Float64Array(ways.length + span);
    for (const [offset, weeks] of week) {
      for (let i = 0; i < ways.length; i++) next[i + offset] += ways[i] * weeks;
    }
    ways = next;
  }
  return ways;
}

// Nearest rank: the first total whose cumulative share reaches p percent.
function rankIndex(ways: Float64Array, paths: number, p: number): number {
  let index = 0;
  let cumulative = ways[0];
  while (cumulative * 100 < paths * p) cumulative += ways[++index];
  return index;
}

function checkInt(label: string, value: unknown, max: number, min = 0): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} must be an integer from ${min} to ${max}`);
  }
}
