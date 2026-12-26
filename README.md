# Stockroom · Next.js Web Worker example

[Try the stock planner](https://primitive-stockroom.vercel.app/) · [Use this template](https://github.com/primitivesystemsdev/nextjs-web-worker/generate)

How many units would cover nine out of ten possible months? Pick a forecast
period and run 5,000 trials in a browser worker. Close the tab, come back
and reopen the last result. The sample uses twelve weeks of synthetic
sales. You can try it without an account or an API key.

[Plan from your own weekly totals](#use-your-own-weekly-totals) or [download the sample CSV](public/weeks.csv).

Already have an app? [Copy the worker into a page](#use-the-worker-in-another-nextjs-app) or [try the same input on a server](HANDOFF.md).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fprimitivesystemsdev%2Fnextjs-web-worker)

## Run it locally

Use Node 24.24+ on 24.x or 26.15.1+ on 26.x and npm 11.
From an empty parent directory, download the template and enter it.
Skip this block if you've already cloned it.

```sh
npx --workspaces=false --yes --ignore-scripts create-next-app@16.5.2 stockroom \
  --example https://github.com/primitivesystemsdev/nextjs-web-worker \
  --skip-install --disable-git --use-npm --yes &&
  cd stockroom
```

Install the locked dependencies and start the development server.

```sh
npm ci --ignore-scripts
npm run dev
```

Open [localhost:3000](http://localhost:3000). Leave the period at four weeks
and select **Run 5,000 trials**. The median is 185 units. A stock level of
199 units covers at least 90% of the simulated totals. Change the stock
slider to see the risk of running out.

The [chart](lib/distribution.ts) counts all possible sequences of sampled
weeks. The [worker](lib/forecast.worker.ts) draws a reproducible sample,
so its percentiles can differ slightly. Both treat past weeks as independent
and ignore trends and seasonality.

## Use your own weekly totals

Open [the weekly planner](http://localhost:3000/weekly/) on the development server.
Choose **Open CSV** or paste weekly sales for one product. Keep the `week,units`
header. Use 4–520 consecutive Mondays, oldest first, and whole counts up to
1,000,000. The limit is 16 KB of UTF-8. Missing weeks need a real count.
Treating a gap as zero can make the forecast too low.

Select the lead time in weeks. With the [sample](public/weeks.csv), four weeks
and 180 units on hand, expect a target of 199 and a gap of 19. Ten weeks gives
a target of 484. Stock on hand changes the gap. It doesn't change the forecast.
The model draws past weeks independently. Check for promotions, seasons and
weeks when stock ran out before you rely on it.

This page runs entirely in the tab. The app keeps the CSV out of URLs, browser
storage, replay files and server requests. Choose **Clear** on a shared device.
To keep a calculation going after you close the tab, start from the same CSV
in [Python](https://github.com/primitivesystemsdev/examples/tree/main/python/stockroom)
or [Node.js](https://github.com/primitivesystemsdev/typescript-sdk/tree/main/examples/forecast#try-a-csv-of-weekly-totals).
Use a private directory for your own data.

## Use the worker in another Next.js app

You can skip the planner. In an existing TypeScript App Router project,
create a new route such as `app/forecast/` (or `src/app/forecast/`). Copy
[use-forecast.ts](lib/use-forecast.ts), [forecast.worker.ts](lib/forecast.worker.ts)
and [demand.ts](lib/demand.ts) into that folder. Keep them together so
Next.js can bundle the worker. Add this `page.tsx` alongside them.

```tsx
"use client";

import { useForecast } from "./use-forecast";

const input = {
  history: [42, 38, 51, 47, 40, 55, 49, 44, 53, 46, 50, 41],
  horizon: 4, trials: 5000, seed: 7,
};

export default function ForecastPage() {
  const { state, run, cancel } = useForecast();
  return (
    <main>
      {state.status === "running" ? (
        <button onClick={cancel}>Cancel</button>
      ) : (
        <button onClick={() => run(input)}>{state.status === "idle" ? "Run" : "Run again"}</button>
      )}
      <p role="status">
        {state.status === "complete" ? `${state.result.p90} units cover at least 90% of trials.` : state.status}
      </p>
    </main>
  );
}
```

Open `/forecast` and click **Run**. Expect 199 units. Each hook runs one
worker at a time. Canceling or leaving the page stops it. **Run again**
starts from scratch with the same input. Call `reset()` when the input changes. A worker that hasn't replied within 15 seconds stops and sets `error`. Nothing goes into browser storage.
To try another series, replace `history` with at least four weekly counts
and check the [input limits](lib/demand.ts).

## What happens if I close the tab?

The browser stops the worker. **Save for later** stores a request on this
device. On return, **Run saved forecast** starts the calculation from the
beginning. A completed result reopens without another run. Keep one tab
open at a time. Browser storage holds one sample and the slider resets on
reload.

| What you need | Where to start |
| --- | --- |
| Keep the page responsive | See how the [controller](lib/demo.ts) starts, stops and replaces a worker for the [planner](app/planner.tsx). |
| Check a result in a second process | Select **Download replay** and [compare all six fields in Node.js](REPLAY.md). |
| Finish a request after the tab closes | [Hand the input to a SQLite worker](WORKER.md) on a machine with persistent storage. |
| Finish after a serverless request ends | [Bring the same input to a Next.js server](HANDOFF.md), save it in PostgreSQL and let its owner review the cost before approving a Primitive job. |

The deployed demo is static. It saves the sample in this browser and never
submits a hosted job. Only the built-in sample supports saving and downloading a replay.

## Test and build

```sh
npm test
npm run typecheck
npm run build
```

The [Next.js configuration](next.config.mjs) exports the site to `out/`.
Serve that directory at the root of an HTTPS site or on localhost.

[MIT license](LICENSE) · [Primitive Systems](https://primitivesystems.dev/)
