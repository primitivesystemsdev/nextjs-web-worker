import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual as same } from "node:util";

const version = "ef4d9c70baadb54b241151c04c29f0f914de7ae6";

async function pinned(file, digest, name) {
  const bytes = await readFile(file).catch(() => { throw new Error("Missing SDK file " + name); });
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new Error(name + " differs from SDK " + version + ". Use an unchanged checkout.");
  }
  return bytes;
}

export async function compareReplay(record, sdkRoot) {
  if (!record || !same(Object.keys(record).sort(), ["expected", "input", "version"])) {
    throw new Error("Expected a forecast replay containing version, input and expected.");
  }
  if (record.version !== version) throw new Error("Expected SDK version " + version);
  const dir = resolve(sdkRoot, "examples/forecast");
  const sample = JSON.parse((await pinned(resolve(dir, "input.json"),
    "616f1c7b1f6ebd2169f2bf78d020f6d9b42a117fa4198003f46bf35f0e885833", "input.json")).toString("utf8"));
  const { horizon, seed } = record.input ?? {};
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 12 ||
      !Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
      !same(record.input, { ...sample, horizon, seed })) {
    throw new Error("Input must match the SDK sample with 1–12 weeks and a valid 32-bit unsigned seed.");
  }

  // Only the fixed, checked SDK path is imported. The JSON never selects executable code.
  const engine = resolve(dir, "jobs/demand.ts");
  await pinned(engine, "c0582e3553bf91e02ee147d4c1bbf3b61c1a18d03f76f08b7251fb6485bb4afe", "demand.ts");
  const { forecast } = await import(pathToFileURL(engine).href);
  const actual = await forecast(record.input);
  if (!same(record.expected, actual)) throw new Error("Result mismatch. Local forecast produced " + JSON.stringify(actual));
  return actual;
}

if (import.meta.main) {
  try {
    const [file, sdkRoot] = process.argv.slice(2);
    if (!file || !sdkRoot) throw new Error("Usage: node scripts/replay.mjs forecast-replay.json /path/to/typescript-sdk");
    const text = await readFile(file, "utf8").catch(() => { throw new Error("Cannot read the replay file."); });
    const result = await compareReplay(JSON.parse(text), sdkRoot);
    console.log("Matched the browser forecast.", JSON.stringify(result));
  } catch (error) {
    console.error(error instanceof SyntaxError ? "Invalid replay JSON." : error.message);
    process.exitCode = 1;
  }
}
