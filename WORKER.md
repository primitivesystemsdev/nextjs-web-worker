# Finish the same forecast after the tab closes

Download a completed browser forecast as `forecast-replay.json`. Keep the download outside the app. Use Node 24.24+ on the 24.x line and [the pinned SDK checkout](https://github.com/primitivesystemsdev/typescript-sdk/tree/ef4d9c70baadb54b241151c04c29f0f914de7ae6). This example needs one computer with private, persistent local storage.

## Prepare the input offline

In Bash or Zsh set the first two paths. Use a fresh folder outside both checkouts.

```sh
APP="/absolute/path/to/next-app"
SDK="/absolute/path/to/typescript-sdk"
REPLAY="$HOME/Downloads/forecast-replay.json"
WORK="$HOME/stock-worker-demo"

mkdir -m 700 "$WORK" &&
node "$APP/scripts/worker-input.mjs" "$REPLAY" "$SDK" "$WORK/input.json" &&
mkdir "$WORK/jobs" &&
cp "$SDK/examples/forecast/jobs/demand.ts" "$WORK/jobs/" &&
cp "$SDK/examples/forecast/request.mts" "$WORK/"
```

Stop if any step fails. The exporter compares every result field with the local engine and writes only the validated forecast input. It leaves the SDK sample unchanged. No queue or job exists yet.

## Set up a local worker

Review the copied calculation and caller. The next command uses npm 11 to download [first-worker 0.28.0](https://www.npmjs.com/package/@primitivesystemsdev/first-worker/v/0.28.0) if needed and initialize the worker in your new folder. No hosted key is required.

```sh
cd "$WORK" &&
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.28.0 --init --from './jobs/demand.ts#forecast'
```

When ready, save the request once. The caller reads your new `input.json` and persists the request in SQLite.

```sh
node request.mts forecast-1
```

## Reopen by ID

Close the terminal. From a fresh terminal use the same directory and ID. Also do this **before any retry** if the reply was lost.

```sh
cd "$HOME/stock-worker-demo" &&
node first-job/worker.mjs confirm forecast-1 < input.json
```

Read the JSON `status`. A conflict can exit with code zero. Stop on conflict, error or missing status and check the original directory, ID, input and code. Keep the queue. Never submit automatically.

Only for `pending`, confirm no worker is still active before starting one attempt. Keep the original `input.json` and job files in place. Both checked commands compare the saved request with those exact inputs.

```sh
node first-job/worker.mjs work-checked forecast-1 < input.json
```

After a successful run, or if confirmation already returned `succeeded`, read the saved result. You can repeat this read after another restart.

```sh
node first-job/worker.mjs result-checked forecast-1 < input.json
```

Compare with `expected` in your original download. The default p90 is 199 units. Use a fresh ID and preserve each request's exact input bytes for future checks.
