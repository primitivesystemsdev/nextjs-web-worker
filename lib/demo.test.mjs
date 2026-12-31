import test from "node:test";
import assert from "node:assert/strict";
import { forecast } from "./demand.ts";
import { createDemo, EMPTY_DEMO, SAMPLE } from "./demo.ts";

function fixture() {
  const records = new Map();
  const workers = [];
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  };
  const saved = () => JSON.parse([...records.values()][0] ?? "null");
  function open(options = {}, onChange = () => {}) {
    return createDemo(onChange, {
      storage,
      createWorker() {
        const worker = {
          savedAtLaunch: saved(),
          postMessage(input) { this.input = structuredClone(input); },
          terminate() { this.stopped = true; },
          reply(data) { this.onmessage({ data }); },
        };
        workers.push(worker);
        return worker;
      },
      ...options,
    });
  }
  return { open, storage, saved, records, workers };
}

test("save, reload pending, run, reload complete without starting again", async () => {
  const { open, workers, records } = fixture();
  const first = open();
  assert.deepEqual(first.getState(), EMPTY_DEMO);
  first.run();
  assert.equal(first.save(), true);
  const { request } = first.getState();
  assert.deepEqual(request.input, SAMPLE);
  first.dispose();
  const phases = [];
  const next = open({}, state => phases.push(state.status));
  assert.equal(next.getState().status, "pending");
  assert.equal(workers.length, 0);
  next.run();
  next.run();
  assert.equal(next.save(3, 0), false);
  const [worker] = workers;
  assert.equal(worker.savedAtLaunch.id, request.id);
  assert.deepEqual(worker.input, SAMPLE);
  const result = await forecast(worker.input);
  assert.equal(result.p90, 199);
  worker.reply(result);
  assert.equal(worker.stopped, true);
  assert.deepEqual(phases, ["running", "complete"]);
  const again = open();
  assert.deepEqual(again.getState(), { status: "complete", request, result, error: null });
  again.run();
  assert.equal(workers.length, 1);
  assert.equal(records.size, 1);
  again.clear();
  assert.deepEqual(open().getState(), EMPTY_DEMO);
});

test("stop and tab closure preserve ID and inputs for explicit restart", async () => {
  const { open, workers } = fixture();
  const demo = open();
  demo.save(12, 4294967295);
  const { request } = demo.getState();
  demo.run();
  demo.stop();
  assert.equal(workers[0].stopped, true);
  assert.equal(demo.getState().status, "stopped");
  demo.run();
  demo.dispose();
  assert.equal(workers[1].stopped, true);
  const reopened = open();
  assert.equal(workers.length, 2);
  assert.equal(reopened.getState().status, "stopped");
  assert.deepEqual(reopened.getState().request, request);
  reopened.run();
  assert.deepEqual(workers[2].input, request.input);
  assert.equal(workers[2].savedAtLaunch.id, request.id);
  const result = await forecast(request.input);
  workers[0].reply(result);
  workers[1].reply(result);
  assert.equal(reopened.getState().status, "running");
  workers[2].reply(result);
  assert.deepEqual(reopened.getState().result, result);
});

test("a silent worker stops and the saved request waits for an explicit retry", async t => {
  const result = await forecast(SAMPLE);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { open, saved, workers } = fixture();
  const demo = open();
  demo.save();
  const { request } = demo.getState();
  demo.run();
  t.mock.timers.tick(14_999);
  assert.equal(demo.getState().status, "running");
  t.mock.timers.tick(1);
  assert.equal(workers[0].stopped, true);
  assert.equal(demo.getState().status, "error");
  assert.match(demo.getState().error, /15 seconds/);
  demo.dispose();

  const reopened = open();
  assert.equal(reopened.getState().status, "stopped");
  assert.deepEqual(reopened.getState().request, request);
  assert.equal(workers.length, 1);
  reopened.run();
  workers[0].reply(result);
  assert.equal(saved().status, "stopped");
  workers[1].reply(result);
  t.mock.timers.tick(15_000);
  assert.deepEqual(reopened.getState(), { status: "complete", request, result, error: null });
});

test("clear and replacement ignore a late reply or error", async () => {
  const { open, workers, records } = fixture();
  const demo = open();
  demo.save();
  demo.run();
  const old = workers[0];
  const late = await forecast(old.input);
  demo.clear();
  old.reply(late);
  assert.equal(old.stopped, true);
  assert.equal(records.size, 0);
  assert.deepEqual(demo.getState(), EMPTY_DEMO);
  demo.save(1, 0);
  demo.run();
  old.onerror();
  old.reply(late);
  assert.equal(demo.getState().status, "running");
  const [current] = records.values();
  assert.equal(JSON.parse(current).horizon, 1);
  assert.equal(records.size, 1);
  demo.dispose();
});

test("invalid input and malformed saved state never launch work", () => {
  const { open, workers, records } = fixture();
  const demo = open();
  for (const pair of [[0, 1], [13, 1], [2.5, 1], [1, -1], [1, 4294967296], [1, NaN]]) {
    assert.equal(demo.save(...pair), false);
    demo.run();
    assert.equal(demo.getState().status, "error");
  }
  demo.save();
  const key = records.keys().next().value;
  records.set(key, "broken");
  const broken = open();
  assert.equal(broken.getState().status, "error");
  broken.run();
  assert.equal(workers.length, 0);
});

test("denied storage, quota and clearing failures are visible", async () => {
  const { open, storage, workers } = fixture();
  const denied = () => { throw new Error("unavailable"); };
  const blocked = open({ storage: { getItem: denied, setItem: denied, removeItem: denied } });
  assert.equal(blocked.getState().status, "error");
  assert.equal(blocked.save(), false);
  blocked.run();
  blocked.clear();
  assert.match(blocked.getState().error, /clear/);
  const demo = open();
  demo.save();
  const set = storage.setItem;
  storage.setItem = denied;
  demo.run();
  assert.equal(workers.length, 0);
  assert.equal(demo.getState().status, "error");
  storage.setItem = set;
  demo.run();
  storage.setItem = denied;
  workers[0].reply(await forecast(workers[0].input));
  assert.equal(demo.getState().status, "error");
  assert.equal(demo.getState().result.p90, 199);
  const saved = demo.getState().request;
  assert.equal(demo.save(10), false);
  assert.deepEqual(demo.getState().request, saved);
  assert.equal(demo.getState().result.p90, 199);
  assert.equal(open().getState().status, "stopped");
});

test("worker failures terminate the attempt and allow retry with the same ID", () => {
  const { open, workers } = fixture();
  const demo = open();
  demo.save();
  const { id } = demo.getState().request;
  demo.run();
  workers[0].onmessageerror();
  assert.equal(demo.getState().status, "error");
  assert.equal(workers[0].stopped, true);
  demo.run();
  workers[1].reply({ p90: 199 });
  assert.equal(demo.getState().status, "error");
  assert.equal(demo.getState().request.id, id);
  const unavailable = open({ createWorker() { throw new Error("No worker"); } });
  unavailable.run();
  assert.equal(unavailable.getState().status, "error");
  assert.equal(unavailable.getState().request.id, id);
});
