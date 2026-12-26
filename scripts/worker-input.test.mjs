import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const sdk = process.argv[2] && resolve(process.argv[2]);
const sample = {
  version: "ef4d9c70baadb54b241151c04c29f0f914de7ae6",
  input: { history: [42, 38, 51, 47, 40, 55, 49, 44, 53, 46, 50, 41], horizon: 10, trials: 5000, seed: 9 },
  expected: { horizon: 10, trials: 5000, mean: 462.96, p10: 441, p50: 463, p90: 484 },
};

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "worker input-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const app = join(dir, "app");
  const scripts = join(app, "scripts");
  await mkdir(scripts, { recursive: true });
  for (const file of ["worker-input.mjs", "replay.mjs"])
    await copyFile(new URL("./" + file, import.meta.url), join(scripts, file));
  const input = join(dir, "browser replay.json");
  const output = join(dir, "input.json");
  function run(exit, pattern, target = output) {
    const result = spawnSync(process.execPath, [join(scripts, "worker-input.mjs"), input, sdk ?? app, target],
      { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, exit, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, pattern);
  }
  return { input, output, app, dir, run };
}

test("missing and malformed downloads leave no file", async t => {
  const { input, dir, run } = await fixture(t);
  run(1, /Cannot read/);
  await writeFile(input, "{");
  run(1, /Invalid replay JSON/);
  assert.deepEqual((await readdir(dir)).sort(), ["app", "browser replay.json"]);
});

test("changed replay is rejected before writing", { skip: !sdk }, async t => {
  const { input, output, run } = await fixture(t);
  await writeFile(input, JSON.stringify({ ...sample, expected: { ...sample.expected, p90: 485 } }));
  run(1, /Result mismatch/);
  await writeFile(input, JSON.stringify({ ...sample, input: { ...sample.input, history: [1] } }));
  run(1, /Input must match/);
  await assert.rejects(stat(output), { code: "ENOENT" });
});

test("write only the checked input once, outside both checkouts", { skip: !sdk }, async t => {
  const { input, output, app, dir, run } = await fixture(t);
  await writeFile(input, JSON.stringify(sample));
  run(0, /^$/);
  const expected = JSON.stringify(sample.input) + "\n";
  assert.equal(await readFile(output, "utf8"), expected);
  if (process.platform !== "win32") assert.equal((await stat(output)).mode & 0o777, 0o600);
  await writeFile(output, "keep these bytes");
  run(1, /already exists/);
  assert.equal(await readFile(output, "utf8"), "keep these bytes");
  run(1, /outside the app/, join(app, "new.json"));
  run(1, /outside the app/, join(sdk, "examples/forecast/input.json"));
  if (process.platform !== "win32") {
    const alias = join(dir, "alias");
    await symlink(app, alias, "dir");
    run(1, /outside the app/, join(alias, "new.json"));
    const link = join(dir, "link.json");
    await symlink(output, link);
    run(1, /already exists/, link);
    assert.equal(await readFile(output, "utf8"), "keep these bytes");
  }
});
