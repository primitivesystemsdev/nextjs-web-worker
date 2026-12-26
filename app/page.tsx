import Planner from "./planner";

const source = "https://github.com/primitivesystemsdev/nextjs-web-worker";
const sdk = "https://github.com/primitivesystemsdev/typescript-sdk/blob/f88dc185dd1dd84beb772291b99b1b03528a44f7/examples/forecast";

function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3 13 13 3M4 3h9v9" stroke="currentColor" strokeWidth="1.6" />
  </svg>;
}

export default function Home() {
  return <>
    <a className="skip" href="#plan">Skip to planner</a>
    <header>
      <div className="wrap masthead">
        <div className="identity"><span className="logo" aria-hidden="true" />Stockroom</div>
        <a href={source} className="source">View on GitHub <Arrow /></a>
      </div>
    </header>
    <main className="wrap" id="plan">
      <div className="intro">
        <h1>Plan your next <em>restock.</em></h1>
        <p>How long will your stock last? Start with twelve weeks of sample sales or <a href="/weekly/">use your own weekly totals</a>.</p>
      </div>
      <Planner />
      <section aria-labelledby="background" className="further">
        <h2 id="background">What needs to keep running?</h2>
        <div className="routes">
          <a href={source + "/blob/main/lib/forecast.worker.ts"}>
            <strong>While the tab is open <Arrow /></strong>
            <span>See how this Next.js app runs the calculation in a browser worker.</span>
          </a>
          <a href={source + "/blob/main/REPLAY.md"}>
            <strong>After you close the tab <Arrow /></strong>
            <span>Replay the download in Node.js, then hand it to a separate process on one machine.</span>
          </a>
          <a href={sdk + "/shadcn.md"}>
            <strong>After a serverless request <Arrow /></strong>
            <span>Save the request in Postgres and review the price before a Primitive job runs.</span>
          </a>
        </div>
        <p className="note">
          If the worker crashes after saving a file, will a retry save it twice? <a href="https://primitivesystems.dev/try" target="_blank" rel="noreferrer">Try a free hosted CSV export ↗</a>.
          Use 200 synthetic rows and select <strong>Run worker crash</strong>.
          Your sales stay in this tab.
        </p>
      </section>
    </main>
    <footer className="wrap">
      <a href="https://primitivesystems.dev/">Primitive Systems</a>
      <span>Next.js Web Worker example</span>
    </footer>
  </>;
}
