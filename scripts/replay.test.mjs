import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { SAMPLE } from "../lib/demo.ts";
import { forecast } from "../lib/demand.ts";
import { compareReplay } from "./replay.mjs";

// Resolve only the two extensionless Next.js imports for Node's native TypeScript loader.
const entry = new URL("../lib/replay.ts", import.meta.url);
const hook = registerHooks({
  resolve(name, context, next) {
    const local = context.parentURL === entry.href && ["./demo", "./demand"].includes(name);
    return next(local ? name + ".ts" : name, context);
  },
});
const { createReplay } = await import(entry.href);
hook.deregister();

async function finished(horizon = 4, seed = 7) {
  const input = { ...SAMPLE, horizon, seed };
  return { status: "complete", request: { id: "private-local-id", input }, result: await forecast(input), error: null };
}

test("export only the synthetic fields and deterministic result", async () => {
  const state = await finished();
  state.request.input.note = "unused";
  state.result.other = "unused";
  const json = await createReplay(state);
  const record = JSON.parse(json);
  assert.doesNotMatch(json, /private-local-id|unused/);
  assert.deepEqual(Object.keys(record), ["version", "input", "expected"]);
  assert.deepEqual(record.input, SAMPLE);
  assert.equal(record.expected.p90, 199);
  assert.equal(await createReplay({ ...state, status: "error", error: "storage full" }), json);
});

test("decline unfinished, modified or inconsistent runs", async () => {
  const state = await finished();
  await assert.rejects(createReplay({ ...state, status: "stopped" }), /Finish/);
  await assert.rejects(createReplay({ ...state, result: null }), /Finish/);
  const inputs = [{ history: [1] }, { horizon: 13 }, { trials: 100 }, { seed: -1 }, { seed: 1.5 }];
  for (const change of inputs) {
    const input = { ...state.request.input, ...change };
    await assert.rejects(createReplay({ ...state, request: { input } }), /demo sales/);
  }
  state.result.p50++;
  await assert.rejects(createReplay(state), /disagrees/);
});

const sdkRoot = process.argv[2];
test("compare all six result fields against the pinned SDK", { skip: !sdkRoot }, async () => {
  for (const [weeks, seed] of [[4, 7], [1, 0], [12, 4294967295]]) {
    const state = await finished(weeks, seed);
    const record = JSON.parse(await createReplay(state));
    assert.deepEqual(await compareReplay(record, sdkRoot), state.result);
  }
  const saved = JSON.parse(await createReplay(await finished()));
  await assert.rejects(compareReplay({ ...saved, version: "wrong" }, sdkRoot), /version/);
  await assert.rejects(compareReplay({ ...saved, extra: 1 }, sdkRoot), /Expected a forecast/);
  await assert.rejects(compareReplay({ ...saved, input: { ...saved.input, history: [] } }, sdkRoot), /Input/);
  await assert.rejects(compareReplay({ ...saved, input: { ...saved.input, horizon: 8 } }, sdkRoot), /mismatch/);
  for (const key of Object.keys(saved.expected)) {
    const expected = { ...saved.expected, [key]: saved.expected[key] + 1 };
    await assert.rejects(compareReplay({ ...saved, expected }, sdkRoot), /mismatch/);
  }
});
