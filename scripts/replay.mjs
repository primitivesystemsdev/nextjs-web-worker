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

function checkRecord(record) {
  if (!record || !same(Object.keys(record).sort(), ["expected", "input", "version"])) {
    throw new Error("Expected a forecast replay containing version, input and expected.");
  }
  if (record.version !== version) throw new Error("Expected SDK version " + version);
}

export async function compareReplay(record, sdkRoot) {
  checkRecord(record);
  const dir = resolve(sdkRoot, "examples/forecast");
  const sample = JSON.parse((await pinned(resolve(dir, "input.json"),
    "616f1c7b1f6ebd2169f2bf78d020f6d9b42a117fa4198003f46bf35f0e885833", "input.json")).toString("utf8"));
  const { horizon, seed } = record.input ?? {};
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 12 ||
      !Number.isInteger(seed) || seed < 0 || seed > 4294967295 ||
      !same(record.input, { ...sample, horizon, seed })) {
    throw new Error("Input must match the SDK sample with 1–12 weeks and a valid 32-bit unsigned seed.");
  }
  return compareResult(record, pathToFileURL(resolve(dir, "jobs/demand.ts")));
}

async function compareSupabase(record) {
  checkRecord(record);
  // examples@832a7077 pins input.json (a0d8b3cc) and demand.ts (140efd96).
  // The server uses its own fixed input. Compare the full sample, even if p90 agrees.
  const { SAMPLE } = await import("../lib/demo.ts");
  const digest = createHash("sha256").update(JSON.stringify(SAMPLE)).digest("hex");
  if (digest !== "74a549ee83133b572ab651f7dd09b1c68890a7548f82951902316c727096d4d2")
    throw new Error("The local sample differs from the pinned Supabase recipe.");
  if (!same(record.input, SAMPLE))
    throw new Error("The Supabase recipe uses only the four-week sample with seed 7. " +
      "Keep this replay and see WORKER.md for other settings.");
  return compareResult(record, new URL("../lib/demand.ts", import.meta.url));
}

async function compareResult(record, engine) {
  // Import only a fixed, checked calculation. The replay never selects executable code.
  await pinned(engine, "c0582e3553bf91e02ee147d4c1bbf3b61c1a18d03f76f08b7251fb6485bb4afe", "demand.ts");
  const { forecast } = await import(engine.href);
  const actual = await forecast(record.input);
  if (!same(record.expected, actual)) throw new Error("Result mismatch. Local forecast produced " + JSON.stringify(actual));
  return actual;
}

if (import.meta.main) {
  try {
    const [file, target, ...extra] = process.argv.slice(2);
    if (!file || !target || extra.length)
      throw new Error("Usage: node scripts/replay.mjs forecast-replay.json (/path/to/typescript-sdk | --next-supabase)");
    const text = await readFile(file, "utf8").catch(() => { throw new Error("Cannot read the replay file."); });
    const record = JSON.parse(text);
    if (target === "--next-supabase") {
      const result = await compareSupabase(record);
      console.log(`Matched the Supabase recipe sample offline. The p90 is ${result.p90} units. No request created. See HANDOFF.md.`);
    } else {
      const result = await compareReplay(record, target);
      console.log("Matched the browser forecast.", JSON.stringify(result));
    }
  } catch (error) {
    console.error(error instanceof SyntaxError ? "Invalid replay JSON." : error.message);
    process.exitCode = 1;
  }
}
