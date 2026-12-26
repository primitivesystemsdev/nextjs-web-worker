import { readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { compareReplay } from "./replay.mjs";

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 3 || args.some(value => !value))
    throw new Error("Usage: node scripts/worker-input.mjs REPLAY.json SDK_ROOT WORKFILE.json");
  const [replay, sdk, output] = args;
  const text = await readFile(replay, "utf8").catch(() => { throw new Error("Cannot read the replay file."); });
  const record = JSON.parse(text);
  await compareReplay(record, sdk);

  // Resolve parent links before checking the destination. Never replace a file or a symlink.
  const folder = await realpath(dirname(resolve(output)));
  for (const root of [await realpath(new URL("../", import.meta.url)), await realpath(sdk)]) {
    if (folder === root || folder.startsWith(root + sep))
      throw new Error("Choose a worker folder outside the app and SDK checkouts.");
  }
  if (!output.endsWith(".json")) throw new Error("Choose a fresh .json file.");
  const { history, horizon, trials, seed } = record.input;
  const data = JSON.stringify({ history, horizon, trials, seed }) + "\n";
  await writeFile(join(folder, basename(output)), data, { flag: "wx", mode: 0o600 });
}

main().catch(error => {
  if (error instanceof SyntaxError) console.error("Invalid replay JSON.");
  else if (error.code === "EEXIST") console.error("The worker input already exists. Keep it unchanged.");
  else if (error.code) console.error("Could not prepare worker input:", error.code);
  else console.error(error.message);
  process.exitCode = 1;
});
