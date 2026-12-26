import assert from "node:assert/strict";
import { test } from "node:test";
import { forecastDistribution, MAX_BARS, MAX_TOTALS } from "./distribution.ts";
import { SAMPLE as sample } from "./demo.ts";
import { forecast } from "./demand.ts";

const { history } = sample;
const repeat = (count: number, times: number): number[] => Array(times).fill(count);
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

function near(actual: number, expected: number, tolerance = 1e-12): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
}

test("two weeks of a fair 0 or 1 give 1/4, 1/2, 1/4", () => {
  const { note, ...result } = forecastDistribution({ history: [...repeat(0, 6), ...repeat(1, 6)], horizon: 2, stock: 1 });
  assert.deepEqual(result, {
    horizon: 2,
    stock: 1,
    mean: 1,
    p10: 0,
    p50: 1,
    p90: 2,
    stockoutProbability: 0.25,
    bars: [
      { from: 0, to: 0, covered: 0.25, short: 0 },
      { from: 1, to: 1, covered: 0.5, short: 0 },
      { from: 2, to: 2, covered: 0, short: 0.25 },
    ],
  });
  assert.match(note, /Real demand can fall outside/);
});

test("tied counts are weighted, and stock equal to demand is not a stockout", () => {
  // One week: 0 with 3/4, 5 with 1/4. Two weeks: 0, 5, 10 with 9/16, 6/16, 1/16.
  const at = (stock: number) => forecastDistribution({ history: [...repeat(0, 9), ...repeat(5, 3)], horizon: 2, stock });
  const result = at(5);
  assert.deepEqual([result.mean, result.p10, result.p50, result.p90], [2.5, 0, 0, 5]);
  assert.deepEqual(
    result.bars.filter((bar) => bar.covered + bar.short > 0).map((bar) => [bar.from, bar.covered, bar.short]),
    [[0, 0.5625, 0], [5, 0.375, 0], [10, 0, 0.0625]],
  );
  assert.equal(at(4).stockoutProbability, 0.4375);
  assert.equal(at(5).stockoutProbability, 0.0625);
  assert.equal(at(9).stockoutProbability, 0.0625);
  assert.equal(at(10).stockoutProbability, 0);
});

test("one week uses nearest rank on the history itself, in any order", () => {
  const counts = Array.from({ length: 12 }, (_, i) => i + 1);
  const result = forecastDistribution({ history: counts, horizon: 1, stock: 11 });
  assert.deepEqual([result.mean, result.p10, result.p50, result.p90], [6.5, 2, 6, 11]);
  assert.equal(result.stockoutProbability, 1 / 12);
  assert.deepEqual(forecastDistribution({ history: counts.toReversed(), horizon: 1, stock: 11 }), result);
});

test("matches direct enumeration of all 1,728 three-week paths", () => {
  const totals = history.flatMap((a) => history.flatMap((b) => history.map((c) => a + b + c))).sort((a, b) => a - b);
  const share = (matches: (total: number) => boolean) => totals.filter(matches).length / totals.length;
  const rank = (p: number) => totals[Math.ceil((p * totals.length) / 100) - 1];
  for (const stock of [113, 114, 139, 150, 164, 165]) {
    const result = forecastDistribution({ history, horizon: 3, stock });
    assert.deepEqual([result.p10, result.p50, result.p90], [rank(10), rank(50), rank(90)]);
    near(result.mean, sum(totals) / totals.length);
    assert.equal(result.stockoutProbability, share((total) => total > stock));
    for (const { from, to, covered, short } of result.bars) {
      assert.equal(covered, share((total) => total >= from && total <= to && total <= stock));
      assert.equal(short, share((total) => total >= from && total <= to && total > stock));
    }
  }
});

test("constant and zero histories collapse to one bar", () => {
  for (const count of [0, 7, 1_000_000]) {
    const total = count * 12;
    const result = forecastDistribution({ history: repeat(count, 12), horizon: 12, stock: total });
    assert.deepEqual([result.mean, result.p10, result.p50, result.p90], repeat(total, 4));
    assert.equal(result.stockoutProbability, 0);
    assert.deepEqual(result.bars, [{ from: total, to: total, covered: 1, short: 0 }]);
  }
  assert.equal(forecastDistribution({ history: repeat(7, 12), horizon: 12, stock: 83 }).stockoutProbability, 1);
});

test("a single path out of 12 ** 12 is not lost to rounding", () => {
  const result = forecastDistribution({ history: [...repeat(0, 11), 1], horizon: 12, stock: 11 });
  assert.equal(result.stockoutProbability, 1 / 8_916_100_448_256);
});

test("bars, percentiles and stockout agree at every horizon", () => {
  const low = Math.min(...history);
  const high = Math.max(...history);
  for (let horizon = 1; horizon <= 12; horizon++) {
    let previous = 1;
    for (let stock = low * horizon - 1; stock <= high * horizon; stock++) {
      const result = forecastDistribution({ history, horizon, stock });
      const { bars, stockoutProbability } = result;
      assert.ok(bars.length <= MAX_BARS);
      assert.equal(bars[0].from, low * horizon);
      assert.equal(bars[bars.length - 1].to, high * horizon);
      bars.forEach((bar, i) => {
        if (i > 0) assert.equal(bar.from, bars[i - 1].to + 1);
        if (bar.to <= stock) assert.equal(bar.short, 0);
        if (bar.from > stock) assert.equal(bar.covered, 0);
      });
      near(sum(bars.map((bar) => bar.covered + bar.short)), 1);
      near(sum(bars.map((bar) => bar.short)), stockoutProbability);
      assert.ok(stockoutProbability <= previous);
      previous = stockoutProbability;
      assert.ok(result.p10 <= result.p50 && result.p50 <= result.p90);
      assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
    }
    assert.equal(previous, 0);
  }
});

test("the mean matches the bars when each bar holds one total", () => {
  const { bars, mean } = forecastDistribution({ history: [0, 0, 1, 1, 1, 2, 2, 0, 1, 2, 2, 1], horizon: 12, stock: 13 });
  assert.equal(bars.length, 25);
  assert.equal(mean, 13);
  near(sum(bars.map((bar) => bar.from * (bar.covered + bar.short))), mean, 1e-10);
});

test("rejects invalid values", () => {
  const valid = { history, horizon: 4, stock: 190 };
  const rejects = (change: object) =>
    assert.throws(() => forecastDistribution({ ...valid, ...change } as never), RangeError, JSON.stringify(change));
  for (const bad of [undefined, null, "12", {}, [], history.slice(1), [...history, 1], Array(12)]) rejects({ history: bad });
  for (const bad of [-1, 1.5, NaN, Infinity, "4", null, 1_000_001]) rejects({ history: [...history.slice(1), bad] });
  for (const bad of [0, 13, -1, 1.5, NaN, "4", undefined]) rejects({ horizon: bad });
  for (const bad of [-1, 0.5, NaN, Infinity, "190", undefined]) rejects({ stock: bad });
});

test("limits the stored range, not the size of the counts", () => {
  const run = (low: number, high: number, horizon: number) =>
    forecastDistribution({ history: [...repeat(low, 11), high], horizon, stock: 0 });
  assert.ok(run(0, MAX_TOTALS - 1, 1).bars.length <= MAX_BARS);
  assert.throws(() => run(0, MAX_TOTALS, 1), /too wide/);
  assert.equal(run(900_000, 910_000, 4).bars[0].from, 3_600_000);
  assert.throws(() => run(900_000, 910_000, 5), /too wide/);
  assert.throws(() => run(0, 1_000_000, 12), /too wide/);
});

test("agrees with the seeded simulation", async () => {
  for (const horizon of [1, 4, 12]) {
    const simulated = await forecast({ ...sample, horizon, trials: 20_000 });
    const exact = forecastDistribution({ history, horizon, stock: simulated.p90 });
    near(simulated.mean, exact.mean, 1);
    near(simulated.p10, exact.p10, 2);
    near(simulated.p50, exact.p50, 2);
    near(simulated.p90, exact.p90, 2);
    // About 10% of futures should exceed the simulated p90, allowing for sampling noise and ties.
    assert.ok(exact.stockoutProbability <= 0.11);
    assert.ok(forecastDistribution({ history, horizon, stock: simulated.p90 - 1 }).stockoutProbability >= 0.09);
  }
});
