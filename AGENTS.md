# Working on Stockroom

Run `npm ci --ignore-scripts` with npm 11 and Node 24.24+ on the 24.x line.
Use `npm test`, `npm run typecheck` and `npm run build` before sharing a change.
The build exports a static Next.js app. Keep generated files out of Git.

- [The planner](app/planner.tsx) owns the controls. [The controller](lib/demo.ts) owns the single saved request, worker lifecycle and result. Keep storage errors visible and ignore replies from stopped workers.
- The default four-week simulation with seed 7 returns a median of 185 and a p90 of 199. The chart uses the full distribution. Keep both numbers tied to the same sales history.
- [The replay](lib/replay.ts) includes the public sample, settings, expected result and SDK revision. Keep browser IDs and private data out. If you change the sample or calculation, update the pinned comparison and run the checks in [REPLAY.md](REPLAY.md) and [WORKER.md](WORKER.md).
- [Weekly sales](app/weekly/sheet.tsx) accepts real counts. Keep them in the tab. A changed history or lead time must stop the worker and clear its old answer. Never feed this page into the saved sample controller.
- A Web Worker ends with the tab. For work that must finish later, decide where to persist the request and how to recover it by ID before adding a backend. Keep service credentials out of the static app.
