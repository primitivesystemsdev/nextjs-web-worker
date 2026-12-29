import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesWeeklyJob, weeklyInput } from "./weekly-input.ts";

const FOUR = ["2025-01-06,0", "2025-01-13,12", "2025-01-20,7", "2025-01-27,1000000"];
const FOUR_COUNTS = [0, 12, 7, 1000000];
const csv = (rows: string[], newline = "\n") => ["week,units", ...rows].join(newline);
const replaceRow = (index: number, row: string) => csv(FOUR.with(index, row));
const weeks = (start: string, count: number) =>
  Array.from({ length: count }, (_, i) => new Date(Date.parse(start) + i * 7 * 86400000).toISOString().slice(0, 10) + ",5");
const rejects = (text: string, message: RegExp) =>
  assert.throws(() => weeklyInput(text, 4), { name: "RangeError", message });

test("parses four known weeks", () => {
  assert.deepEqual(weeklyInput(csv(FOUR), 4), { history: FOUR_COUNTS, horizon: 4, trials: 5000, seed: 7 });
});

test("parses ten known weeks across a leap day", () => {
  const text = `week,units
2024-01-01,42
2024-01-08,38
2024-01-15,51
2024-01-22,47
2024-01-29,40
2024-02-05,55
2024-02-12,49
2024-02-19,44
2024-02-26,53
2024-03-04,46
`;
  assert.deepEqual(weeklyInput(text, 6), {
    history: [42, 38, 51, 47, 40, 55, 49, 44, 53, 46], horizon: 6, trials: 5000, seed: 7,
  });
});

test("accepts one BOM, LF or CRLF, and one final newline", () => {
  for (const bom of ["", "\uFEFF"]) {
    for (const newline of ["\n", "\r\n"]) {
      for (const end of ["", newline]) {
        assert.deepEqual(weeklyInput(bom + csv(FOUR, newline) + end, 4).history, FOUR_COUNTS);
      }
    }
  }
  rejects("\uFEFF\uFEFF" + csv(FOUR), /^Line 1:/);
  rejects(csv(FOUR) + "\n\n", /^Line 6:/);
  rejects(csv(FOUR) + "\r", /^Line 5:/);
  rejects(csv(FOUR, "\r"), /^Line 1:/);
});

test("requires the exact header", () => {
  for (const header of ["", "Week,units", "week, units", "week,units ", "week,units,note", '"week","units"']) {
    rejects([header, ...FOUR].join("\n"), /^Line 1:/);
  }
});

test("rejects malformed rows and units", () => {
  const units = ["", "-1", "+1", "1.5", "1e3", "01", "00", " 1", "1 ", '"1"', "1,2", "1000001", "10000000", "١"];
  const rows = ["", "2025-01-13", "2025-1-13,5", " 2025-01-13,5", "2025/01/13,5", "12025-01-13,5"];
  for (const row of [...units.map((value) => "2025-01-13," + value), ...rows]) {
    rejects(replaceRow(1, row), /^Line 3: use YYYY-MM-DD,UNITS/);
  }
});

test("rejects impossible dates and other weekdays", () => {
  for (const date of ["2025-02-30", "2025-13-01", "2025-00-06", "2025-01-00", "2025-01-32", "2023-02-29", "1900-02-29", "0000-01-03"]) {
    rejects(replaceRow(1, date + ",5"), /^Line 3: week must be a real date/);
  }
  for (const date of ["2025-01-12", "2025-01-14", "2000-02-29"]) {
    rejects(replaceRow(1, date + ",5"), /^Line 3: week must be a Monday/);
  }
});

test("rejects gaps, duplicates and reversed weeks", () => {
  for (const date of ["2025-01-20", "2025-01-06", "2024-12-30"]) {
    rejects(replaceRow(1, date + ",5"), /^Line 3: week must be 7 days after/);
  }
});

test("handles century rules and the first and last years", () => {
  const rows = [
    ["1900-02-19,5", "1900-02-26,5", "1900-03-05,5", "1900-03-12,5"],
    ["2000-02-21,5", "2000-02-28,5", "2000-03-06,5", "2000-03-13,5"],
    ["0001-01-01,5", "0001-01-08,5", "0001-01-15,5", "0001-01-22,5"],
    ["9999-12-06,5", "9999-12-13,5", "9999-12-20,5", "9999-12-27,5"],
  ];
  for (const four of rows) assert.deepEqual(weeklyInput(csv(four), 4).history, [5, 5, 5, 5]);
});

test("limits weeks and horizon", () => {
  rejects("week,units\n", /at least 4 weeks/);
  rejects(csv(weeks("2015-01-05", 3)), /at least 4 weeks/);
  assert.equal(weeklyInput(csv(weeks("2015-01-05", 520)), 4).history.length, 520);
  rejects(csv(weeks("2015-01-05", 521)), /at most 520 weeks/);
  for (const horizon of [1, 104]) assert.equal(weeklyInput(csv(FOUR), horizon).horizon, horizon);
  for (const horizon of [0, 105, 1.5, NaN]) assert.throws(() => weeklyInput(csv(FOUR), horizon), RangeError);
});

test("limits UTF-8 bytes and skips encoding when the length is already too long", (t) => {
  // No valid CSV is this long, so text at the limit passes the size check and fails on its header.
  rejects("x".repeat(16384), /^Line 1:/);
  rejects("é".repeat(8192), /^Line 1:/);
  rejects("é".repeat(8193), /at most 16384 bytes/);
  const encode = t.mock.method(TextEncoder.prototype, "encode");
  rejects("x".repeat(16385), /at most 16384 bytes/);
  assert.equal(encode.mock.callCount(), 0);
});

test("errors never contain the input", () => {
  const secret = "PRIVATE-8675309";
  const cases: [text: string, value: string][] = [
    [secret + "\n" + csv(FOUR), secret],
    [replaceRow(1, secret), secret],
    [replaceRow(1, "2025-01-13," + secret), secret],
    [replaceRow(1, "2025-01-13,8675309"), "8675309"],
    [replaceRow(1, "2025-02-30,5"), "2025-02-30"],
    [replaceRow(1, "2025-01-14,5"), "2025-01-14"],
    [replaceRow(1, "2025-01-20,5"), "2025-01-20"],
    [secret.repeat(2000), secret],
  ];
  for (const [text, value] of cases) {
    assert.throws(() => weeklyInput(text, 4), (error) => {
      assert.ok(error instanceof RangeError);
      assert.ok(!error.message.includes(value));
      assert.equal(error.cause, undefined);
      return true;
    });
  }
});

test("compares the prepared job with this sheet, including order and settings", async () => {
  const input = weeklyInput(csv(FOUR), 4);
  const content = '{"history":[0,12,7,1000000],"horizon":4,"trials":5000,"seed":7}\n';
  const file = new File([content], "weekly.json");
  assert.equal(await matchesWeeklyJob(file, input), true);
  for (const change of [{ history: [0, 7, 12, 1000000] }, { horizon: 10 }, { seed: 8 }, { trials: 100 }]) {
    assert.equal(await matchesWeeklyJob(file, { ...input, ...change }), false);
  }
  const tampered = 'print("unexpected")\n\nINPUT = {"history": [0, 12, 7, 1000000], "horizon": 4, "seed": 7, "trials": 5000}\n';
  assert.equal(await matchesWeeklyJob(new File([tampered], "model.py"), input), false);
  assert.equal(await matchesWeeklyJob(new File([content + content], "weekly.json"), input), false);
  assert.equal(await matchesWeeklyJob(new File(["x".repeat(16385)], "weekly.json"), input), false);
});
