# Compare the same forecast outside the browser

Finish a sample forecast and download `forecast-replay.json`. This file contains only the synthetic sales counts, settings, six expected statistics and SDK revision. It excludes browser identifiers. Anyone can edit the file, so a match checks reproducibility only.

Considering a server with Supabase Auth? [Check the four-week sample without an SDK checkout](HANDOFF.md#compare-the-supabase-sample-offline). For other settings, keep your download and continue below.

Use Node 24.24+ and a local checkout of [the pinned TypeScript SDK](https://github.com/primitivesystemsdev/typescript-sdk/tree/ef4d9c70baadb54b241151c04c29f0f914de7ae6). Keep the download outside the project. From the app directory run the following command, replacing the final path with your checkout.

```sh
node scripts/replay.mjs "$HOME/Downloads/forecast-replay.json" "/path/to/typescript-sdk"
```

The command checks the SDK's original sample and engine bytes, runs the calculation in a fresh Node process and compares every result field. No installs, project, key or network access are needed. The four-week default gives a p90 of 199 units. A mismatch exits with status 1.

Try another forecast period and repeat. Once the answer agrees in both places, the `input` object is the payload a separate worker would need. Keep the calculation independent of the tab and store the result against a request ID in your app.

To test the exporter and comparison together, run `node scripts/replay.test.mjs "/path/to/typescript-sdk"`.

[Finish the same forecast in a persistent local worker](WORKER.md). This uses a fresh directory and leaves your SDK checkout alone.
