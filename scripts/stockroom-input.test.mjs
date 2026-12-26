import assert from "node:assert/strict";
import test from "node:test";
import { SAMPLE } from "../lib/demo.ts";
import { stockroomInput } from "../lib/stockroom-input.ts";

test("accepts the compact worker export within Stockroom's limits", () => {
  for (const [horizon, seed] of [[1, 0], [10, 7], [12, 4294967295]]) {
    const input = { ...SAMPLE, horizon, seed };
    assert.deepEqual(stockroomInput(JSON.stringify(input) + "\n"), input);
  }
});

test("rejects edited fields, duplicate keys and the full replay before review", () => {
  const invalid = [
    { horizon: 0 }, { horizon: 13 }, { horizon: 1.5 }, { seed: -1 }, { seed: 4294967296 },
    { seed: "7" }, { history: [...SAMPLE.history, 1] }, { trials: 100 }, { owner: "other" },
  ].map(change => JSON.stringify({ ...SAMPLE, ...change }));
  const json = JSON.stringify(SAMPLE);
  for (const bad of [...invalid, SAMPLE, null, "", "x", " ".repeat(257) + json,
    JSON.stringify({ input: SAMPLE, expected: {} }), '{"seed":0,' + json.slice(1)])
    assert.throws(() => stockroomInput(bad), { message: "Paste the unchanged Stockroom worker input." });
});
