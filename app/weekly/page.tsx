import type { Metadata } from "next";
import Sheet from "./sheet";

export const metadata: Metadata = {
  title: "Forecast from weekly sales · Stockroom",
  description: "Open a weekly sales CSV in your browser and estimate how many units would cover your supplier's lead time. Runs locally in a Web Worker.",
};

const source = "https://github.com/primitivesystemsdev/nextjs-web-worker";

export default function Weekly() {
  return <>
    <a className="skip" href="#sales">Skip to weekly sales</a>
    <header>
      <div className="wrap masthead">
        <a className="identity" href="/" style={{ textDecoration: "none" }}>
          <span className="logo" aria-hidden="true" />Stockroom
        </a>
        <a className="source" href="/">← Sample planner</a>
      </div>
    </header>
    <main className="wrap" id="sales">
      <div className="intro">
        <h1>How much stock <em>do you need?</em></h1>
        <p>Use weekly sales for one product to plan for your next delivery. The calculation runs in this tab. Stockroom never uploads or saves your numbers.</p>
      </div>
      <Sheet />
      <section aria-labelledby="reuse" className="further">
        <h2 id="reuse">Run the same calculation in your app</h2>
        <div className="routes">
          <a href={source + "#use-the-worker-in-another-nextjs-app"}>
            <strong>In a Next.js page ↗</strong>
            <span>Copy the React hook, worker and forecast. Cancel work when the input changes.</span>
          </a>
          <a href="https://github.com/primitivesystemsdev/examples/tree/main/python/stockroom">
            <strong>In a Python process ↗</strong>
            <span>Approve in a terminal or with FastAPI. Finish the saved job on the same machine.</span>
          </a>
          <a href="https://github.com/primitivesystemsdev/typescript-sdk/tree/main/examples/forecast#try-a-csv-of-weekly-totals">
            <strong>In a TypeScript job ↗</strong>
            <span>Compare the local result first. Review the input and cost before sending work to Primitive.</span>
          </a>
        </div>
      </section>
    </main>
    <footer className="wrap">
      <a href="https://primitivesystems.dev/">Primitive Systems</a>
      <a href={source + "/tree/main/app/weekly"}>View the source on GitHub ↗</a>
    </footer>
  </>;
}
