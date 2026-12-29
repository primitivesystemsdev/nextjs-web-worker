# Stockroom · Next.js Web Worker example

Your next delivery is four weeks away. Will 180 units last?
[Open the weekly planner](https://primitive-stockroom.vercel.app/weekly/) and
select **Run 5,000 trials**. With twelve weeks of sample sales, **199 units**
cover at least 90% of the simulated totals. The gap is **19 units**.
Check incoming deliveries and stock already promised to customers before ordering.

[Use your own sales](#use-your-own-weekly-totals) or [save a sample for later](https://primitive-stockroom.vercel.app/).
The forecast runs in a Web Worker in your tab. No account or API key needed.

Already have an app? [Copy the worker into a page](#use-the-worker-in-another-nextjs-app) or [try the same input on a server](HANDOFF.md).

## Deploy your own copy

Vercel creates a Git repository for you. Review the destination and hosting
costs first. For a GitHub copy without hosting, choose
[Use this template](https://github.com/primitivesystemsdev/nextjs-web-worker/generate) instead.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fprimitivesystemsdev%2Fnextjs-web-worker&demo-title=Weekly%20stock%20planner&demo-url=https%3A%2F%2Fprimitive-stockroom.vercel.app%2Fweekly%2F&demo-description=Open%20the%20planner%20and%20run%205%2C000%20trials%20with%20the%20sample.%20Expect%20199%20units%20for%20four%20weeks%2C%2019%20more%20than%20the%20stock%20on%20hand.)

On your new site, open `/weekly/` and repeat the four-week check above.

## Run it locally

Use Node 24.24+ on 24.x or 26.15.1+ on 26.x and npm 11.
Already made a copy? Open its local clone and skip the next block.
Otherwise, run it from an empty parent directory to get the example directly.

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

## Try the weekly planner in GitHub Codespaces

Sign in and [review the settings](https://codespaces.new/primitivesystemsdev/nextjs-web-worker).
Check who pays and your [quota](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) before selecting **Create codespace**.
Compute and storage can cost money. In the terminal, run

```sh
nvm install 24.24.0 && npm ci --ignore-scripts && npm run build &&
  python3 -m http.server 3000 --bind 127.0.0.1 --directory out
```

In **Ports**, forward 3000 if needed. Keep it **Private** and select **Open in Browser**.
At `/weekly/`, select **Run 5,000 trials**. Expect 199 units, 19 above the sample stock.
Stop the codespace when done. Save changes elsewhere before deleting it to end storage use.

## Use your own weekly totals

In [the weekly planner](https://primitive-stockroom.vercel.app/weekly/) or
[on localhost](http://localhost:3000/weekly/), choose **Open CSV** or paste
weekly sales for one product at one location. Keep the [sample](public/weeks.csv)
`week,units` header. Use 4–520 consecutive Mondays, oldest first, and whole counts up to
1,000,000. The limit is 16 KB of UTF-8. Missing weeks need a real count.
Treating a gap as zero can make the forecast too low.

Have daily sales in Grist? [Export complete weeks](https://github.com/primitivesystemsdev/examples/tree/f84f4bd6271c40208b5cd2d1dab1652314126b98/python/stockroom/grist)
and open `weeks.csv` in the planner. For the Grist sample, set **Lead time** to ten
weeks and enter **180** under **Stock on hand**. Run the forecast to see a
target of 484 units and a gap of 304.

Changing your sales data clears the stock count. Enter your current stock to see
the gap. You can adjust that count without rerunning the forecast. Check for
promotions, seasonal changes and weeks when stock ran out.

This page runs entirely in the tab. The app keeps the CSV out of URLs, browser
storage, replay files and server requests. Choose **Clear** on a shared device.

### Keep a job after you close the tab

Open **Run later with a Python worker**, [download the v0.2.0 ZIP](https://github.com/primitivesystemsdev/examples/releases/tag/stockroom-weekly-v0.2.0)
and verify its checksum. Choose **Terminal** or **FastAPI**. Both can
create a project on macOS or Linux with Python 3.11+, SQLite and no extra
packages.

From the extracted `stockroom-weekly/` folder, run the command the planner
shows for your selection. It uses your lead time. For your own data, save
the same CSV locally first. The command uses a placeholder path.

Before closing the tab, open **Check a job before approval** on HTTPS or
localhost. Compare the new folder’s `first_worker/model.py` with the planner.
For the
[TypeScript worker](https://github.com/primitivesystemsdev/typescript-sdk/blob/761099b2e280fcd4f920b5d93bf57a48d0e9137f/examples/forecast/README.md#prepare-a-weekly-forecast-for-jobs),
choose the `weekly.json` produced by `--prepare`. Use the original generated
files. The check runs locally and compares the ordered counts, lead time,
seed and trials. Dates and stock on hand are outside the job.

If they differ, stop before approval. Save any edits to your CSV and prepare
a fresh folder. Keep existing jobs and their revisions intact. Only the selected
file is checked. This step never approves or starts work.

Review `first_worker/model.py` in the new private folder before approval.

- **Terminal** (`--batch`). [Prepare and approve the job](https://github.com/primitivesystemsdev/examples/blob/618c84e42421a7e0a8815bfcdedcc31ec0c1b388/python/stockroom/README.md#finish-in-another-python-process)
  starting at `revision=`. Version 0.1.0 still works for this path.
- **FastAPI** (`--fastapi`). Follow the [generated README](https://github.com/primitivesystemsdev/examples/blob/618c84e42421a7e0a8815bfcdedcc31ec0c1b388/python/stockroom/FASTAPI.md)
  to approve through the API and stop the server. Only the server needs
  FastAPI and Uvicorn.

Once the job is pending, finish it in a separate process on the same disk.
To resume a job, keep its original folder and revision. For TypeScript,
follow the [Node.js guide](https://github.com/primitivesystemsdev/typescript-sdk/tree/main/examples/forecast#try-a-csv-of-weekly-totals).

### Check the target elsewhere

- [Compare four and ten weeks in Jupyter](https://github.com/primitivesystemsdev/examples/blob/cc6556acb9bb0de03be1a2b27e72344957ab1669/python/stockroom.ipynb).
- [Move the stock and delivery sliders in marimo](https://molab.marimo.io/github/primitivesystemsdev/examples/blob/main/python/stockroom/lead_time.py/wasm).
- [Add the planner to Open Mercato](https://github.com/primitivesystemsdev/mercato-stockroom/tree/v0.1.0). The module covers lead times from one to twelve weeks.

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

The browser stops the worker. On the [sample planner](https://primitive-stockroom.vercel.app/), **Save for later** stores a request on this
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

Want to check how a hosted worker retries a write? [Try the CLI example](https://github.com/primitivesystemsdev/examples/blob/cc6556acb9bb0de03be1a2b27e72344957ab1669/docs/hosted-export.md#try-the-export-without-cloning-the-repo)
with 200 synthetic rows. The hosted step starts a separate trial.

## Test and build

```sh
npm test
npm run typecheck
npm run build
```

The [Next.js configuration](next.config.mjs) exports the site to `out/`.
Serve that directory at the root of an HTTPS site or on localhost.

[MIT license](LICENSE) · [Primitive Systems](https://primitivesystems.dev/)
