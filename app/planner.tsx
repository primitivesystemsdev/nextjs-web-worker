"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createDemo, EMPTY_DEMO, SAMPLE, type DemoState } from "@/lib/demo";
import { forecastDistribution, type DemandDistribution } from "@/lib/distribution";
import { createReplay, REPLAY_FILENAME } from "@/lib/replay";

const history = SAMPLE.history;
const low = Math.min(...history);
const high = Math.max(...history);
const initialStock = 190;
const pad = (n: number) => String(n).padStart(2, "0");

function percent(n: number) {
  if (n > 0 && n < 0.001) return "<0.1%";
  if (n < 1 && n > 0.999) return ">99.9%";
  return (n * 100).toFixed(1).replace(/\.0$/, "") + "%";
}

function Chart({ data }: { data: DemandDistribution }) {
  const { bars, stock, stockoutProbability, p90 } = data;
  const max = Math.max(...bars.map(bar => bar.covered + bar.short));
  const start = bars[0].from;
  const end = bars[bars.length - 1].to;
  const marker = (stock - start + 0.5) / (end - start + 1);
  return (
    <figure aria-label="Probability of total demand">
      <figcaption>
        <span className="risk">{percent(stockoutProbability)}</span>
        <span>chance of <br />running out</span>
      </figcaption>
      <div className="plot" aria-hidden="true">
        {bars.map(bar => (
          <div className="bar" key={bar.from} style={{ flexGrow: bar.to - bar.from + 1 }}>
            <span className="short" style={{ height: 100 * bar.short / max + "%" }} />
            <span className="covered" style={{ height: 100 * bar.covered / max + "%" }} />
          </div>
        ))}
        <div className="marker" style={{ left: 100 * marker + "%" }}>
          <span>{stock}</span>
        </div>
      </div>
      <div className="axis" aria-hidden="true"><span>{start}</span><span>Total demand in units</span><span>{end}</span></div>
      <p className="legend"><span>In stock</span><span>Shortfall</span></p>
      <p className="guidance">
        <strong>{p90} units</strong> cover at least 90% of the possible sales totals in this model.{" "}
        {stock < p90 ? `You need ${p90 - stock} more to reach that level.` : "Your stock covers that level."}
      </p>
      <details>
        <summary>How the chart works</summary>
        <p>{data.note} The chart counts every possible combination, weighting each week equally. Taller bars mean more ways to reach that total. The striped area counts sales above your stock.</p>
        <table>
          <caption>Chance of each sales range</caption>
          <thead><tr><th scope="col">Units</th><th scope="col">Covered</th><th scope="col">Short</th></tr></thead>
          <tbody>{bars.map(bar => <tr key={bar.from}>
            <th scope="row">{bar.from === bar.to ? bar.from : bar.from + "–" + bar.to}</th>
            <td>{percent(bar.covered)}</td><td>{percent(bar.short)}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

function Sales() {
  return <details className="sales">
    <summary>12 weeks of sales</summary>
    <p>Synthetic units sold, oldest first.</p>
    <ol>{history.map((units, i) => <li key={i}><small>W{pad(i + 1)}</small> {units}</li>)}</ol>
  </details>;
}

export default function Planner() {
  const [weeks, setWeeks] = useState(SAMPLE.horizon);
  const [stockPerWeek, setStockPerWeek] = useState(initialStock / SAMPLE.horizon);
  const stock = Math.round(stockPerWeek * weeks);
  const setStock = (units: number) => setStockPerWeek(units / weeks);
  const [state, setState] = useState<DemoState>(EMPTY_DEMO);
  const [ready, setReady] = useState(false);
  const [exportError, setExportError] = useState("");
  const controller = useRef<ReturnType<typeof createDemo> | null>(null);

  useEffect(() => {
    const demo = createDemo(setState);
    controller.current = demo;
    const saved = demo.getState();
    if (saved.request) setWeeks(saved.request.input.horizon);
    setState(saved);
    setReady(true);
    return () => { controller.current = null; demo.dispose(); };
  }, []);

  const data = useMemo(() => forecastDistribution({ history, horizon: weeks, stock }), [weeks, stock]);
  const { status, request, result, error } = state;
  const running = status === "running";
  const samePlan = request?.input.horizon === weeks;
  const finished = samePlan && result;
  const saved = request && !samePlan;
  const duration = (value: number) => value + (value === 1 ? " week" : " weeks");

  function changeWeeks(horizon: number) {
    setWeeks(horizon);
    setExportError("");
  }

  function start() {
    setExportError("");
    const demo = controller.current;
    if (demo && (samePlan || demo.save(weeks))) demo.run();
  }

  function clear() {
    setExportError("");
    controller.current?.clear();
  }

  async function download() {
    const demo = controller.current;
    if (!demo) return;
    setExportError("");
    try {
      const snapshot = demo.getState();
      const json = await createReplay(snapshot);
      if (controller.current !== demo || demo.getState() !== snapshot) return;
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = REPLAY_FILENAME;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError("Could not export this result. Clear it and run the sample again.");
    }
  }

  return <div className="planner">
    <section className="explorer" aria-labelledby="explore">
      <div className="row">
        <h2 id="explore">Stock coverage</h2>
        <label className="period">For
          <select aria-label="Forecast period" value={weeks} disabled={!ready || running}
            onChange={event => changeWeeks(Number(event.target.value))}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{duration(i + 1)}</option>)}
          </select>
        </label>
      </div>
      <Chart data={data} />
      <div className="supply">
        <div className="row">
          <label htmlFor="stock">Stock on hand</label>
          <output htmlFor="stock">{stock} units</output>
        </div>
        <input type="range" id="stock" value={stock} min={low * weeks} max={high * weeks}
          aria-valuetext={stock + " units"} disabled={!ready}
          onChange={event => setStock(Number(event.target.value))} />
        <button className="link-button" disabled={!ready || stock === data.p90}
          onClick={() => setStock(data.p90)}>{stock === data.p90 ? "Set to 90% coverage" : "Set stock for 90% coverage"}</button>
      </div>
    </section>
    <section className="ticket" aria-labelledby="simulation">
      <div className="row ticket-top">
        <span className="kicker"><span className="dot" />Web Worker</span>
        <svg width="36" height="24" viewBox="0 0 36 24" fill="none" aria-hidden="true">
          <path d="M2 20h5V9H2zM11 20h5V4h-5zM20 20h5V1h-5zM29 20h5V12h-5z" fill="currentColor" />
        </svg>
      </div>
      <h2 id="simulation">Run a forecast</h2>
      <p className="description">Simulate 5,000 possible futures. The worker samples past sales, so its answer can differ slightly from the chart.</p>
      <div className="spec">
        <Sales />
        <div className="row"><span>Forecast period</span><strong>{duration(weeks)}</strong></div>
      </div>
      <div className="outcome" role="status" aria-atomic="true">
        {error && <p>{error}</p>}
        {exportError && <p>{exportError}</p>}
        {finished ? <>
          <p className="kicker">90th percentile</p>
          <strong className="units">{finished.p90} <span>units</span></strong>
          <p>Low (p10) {finished.p10} · Median {finished.p50} · Mean {finished.mean}</p>
        </> : running ? <p>Running on this device…</p>
          : saved ? <p>Your saved {request.input.horizon}-week forecast will be replaced when you save or run this plan.</p>
          : status === "pending" ? <p>Saved. You can close this tab now and run it when you return.</p>
          : status === "stopped" ? <p>The worker stopped. Run this request again from the beginning.</p>
          : !error && <p>Find the stock level that would cover 9 in 10 simulated outcomes.</p>}
      </div>
      <div className="actions">
        {running ? <button className="primary" onClick={() => controller.current?.stop()}>Stop worker</button>
          : finished ? <button className="primary" onClick={download}>Download replay <span aria-hidden="true">↓</span></button>
          : <button className="primary" disabled={!ready} onClick={start}>
            {samePlan ? "Run saved forecast" : "Run 5,000 trials"} <span aria-hidden="true">→</span>
          </button>}
        {!running && <div className="secondary">
          {saved && <button onClick={() => changeWeeks(request.input.horizon)}>Show saved forecast</button>}
          {!samePlan && <button disabled={!ready} onClick={() => controller.current?.save(weeks)}>Save for later</button>}
          {!saved && (request || error) && <button onClick={clear}>Clear sample</button>}
        </div>}
      </div>
      <p className="note">Closing the tab stops the worker. This browser saves one forecast. The stock slider resets on reload. Use one tab at a time.</p>
      <noscript>Enable JavaScript to run the worker.</noscript>
    </section>
  </div>;
}
