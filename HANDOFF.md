# Move a Stockroom forecast to your Next.js server

Try ten weeks with seed 7. The browser simulates 5,000 futures and gives a p90 of **484 units**. Carry the same counts and settings into an app where the owner can approve the work and check the answer from another device.

## Check the input offline

Download the finished sample. Follow [Prepare the input offline](WORKER.md#prepare-the-input-offline) through `worker-input.mjs` and stop there. Skip the local queue. The exporter compares all six statistics before writing `input.json` outside both projects.

From the Stockroom root, use Node 24.24+ on 24.x to check the [server parser](lib/stockroom-input.ts) and try the export.

```sh
node --test scripts/stockroom-input.test.mjs &&
node --input-type=module - "$WORK/input.json" <<'JS'
import { readFile } from "node:fs/promises";
import { stockroomInput } from "./lib/stockroom-input.ts";
const input = stockroomInput(await readFile(process.argv[2], "utf8"));
console.log(JSON.stringify(input));
JS
```

For ten weeks and seed 7, expect this one line.

```json
{"history":[42,38,51,47,40,55,49,44,53,46,50,41],"horizon":10,"trials":5000,"seed":7}
```

The parser accepts Stockroom's exact public history, 5,000 trials, 1–12 weeks and an unsigned 32-bit seed. Paste the compact line unchanged. Keep the replay file and expected answer local.

## Create a review in your app

Use a separate signed-in Next.js app with the [PostgreSQL store and two routes](https://github.com/primitivesystemsdev/typescript-sdk/blob/4681a9eb45679e01d28cf140cd4a7d45ef0dd099/examples/forecast/next.md). The starter doesn't provision a database, session or active hosted `forecast` version. Copy `lib/stockroom-input.ts` into that app's `lib/`.

Call this helper inside an authenticated, same-origin server handler when the owner asks for a review. Bound the request size before parsing it. Only the pasted line comes from the form. Check current permission and derive `owner` from the session. Keep the app, read-only client, target, budget and display labels in trusted server configuration.

```ts
import { createForecastReview } from "../examples/primitive-forecast/forecast-review.mts";
import { stockroomInput } from "./stockroom-input.ts";

type Review = Parameters<typeof createForecastReview>;
export async function reviewStockroom(
  app: Review[0], read: Review[1], target: Review[2], labels: Review[3],
  owner: string, pasted: unknown,
) {
  if (!owner) throw new Error("Sign in first");
  const input = stockroomInput(pasted);
  return createForecastReview(app, read, target, labels, owner, input);
}
```

Save this as `lib/review-stockroom.mts`. Pass the result of `forecastApp(...)` as `app`. The [review helper](https://github.com/primitivesystemsdev/typescript-sdk/blob/4681a9eb45679e01d28cf140cd4a7d45ef0dd099/examples/forecast/review.md) checks the destination, active version and estimate, then saves a pending request. It starts no run.

## Approve once and reopen

1. Keep the server-issued `id`. Show only that owner the saved `input` as escaped text, destination, version, timeout, attempts, quoted cost, maximum credit and shared cap. Serve the review privately with caching disabled.
2. Only on explicit approval of that exact request, disable the button and send one same-origin `POST /api/forecasts/{id}/approve` with `x-forecast-intent: approve` and no body. A run can consume credit. Recheck the session and permission for that ID and action on every request.
3. Even if the reply disappears, read `GET /api/forecasts/{id}` with the same ID. Never replay the POST. If the state is `submission_unknown`, reconcile the original request before considering fresh work. A missing or expired proposal alone cannot prove that nothing ran.

If you use OpenAPI, [generate client types and simulate a lost approval reply](https://github.com/primitivesystemsdev/typescript-sdk/blob/f88dc185dd1dd84beb772291b99b1b03528a44f7/examples/forecast/openapi.md).

For the ten-week example, the successful owner response is `{"state":"succeeded","p90":484}`. The browser's request ID and expected answer never authorize a run.
