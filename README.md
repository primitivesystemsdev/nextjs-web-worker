# Stockroom · Next.js Web Worker example

[Try the stock planner](https://primitive-stockroom.vercel.app/) · [Use this template](https://github.com/primitivesystemsdev/nextjs-web-worker/generate)

How many units would cover nine out of ten possible months? Pick a forecast
period and run 5,000 trials in a browser worker. Close the tab, come back
and reopen the last result. The sample uses twelve weeks of synthetic
sales. You can try it without an account or an API key.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fprimitivesystemsdev%2Fnextjs-web-worker)

## Run it locally

Use Node 24.24+ on 24.x or 26.15.1+ on 26.x and npm 11.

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
| Finish after a serverless request ends | [Keep the request in PostgreSQL](https://github.com/primitivesystemsdev/typescript-sdk/blob/ef4d9c70baadb54b241151c04c29f0f914de7ae6/examples/forecast/shadcn.md) and review a Primitive job before approving it. This needs a separate server. |

The deployed demo is static. It saves the sample in this browser and never
submits a hosted job. It accepts only the built-in sales history.

## Test and build

```sh
npm test
npm run typecheck
npm run build
```

The [Next.js configuration](next.config.mjs) exports the site to `out/`.
Serve that directory at the root of an HTTPS site or on localhost.

[MIT license](LICENSE) · [Primitive Systems](https://primitivesystems.dev/)
