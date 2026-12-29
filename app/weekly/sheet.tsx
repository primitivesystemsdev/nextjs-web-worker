"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForecast } from "@/lib/use-forecast";
import type { ForecastInput } from "@/lib/demand";
import { matchesWeeklyJob, weeklyBacktest, weeklyInput } from "@/lib/weekly-input";
import styles from "./sheet.module.css";

const format = new Intl.NumberFormat("en-US");
const period = (n: number) => n === 1 ? "1 week" : n + " weeks";
const MAX_BYTES = 16_384;
const tooLarge = "Choose up to 16 KB of weekly totals.";
const example = `week,units
2026-01-05,42
2026-01-12,38
2026-01-19,51
2026-01-26,47
2026-02-02,40
2026-02-09,55
2026-02-16,49
2026-02-23,44
2026-03-02,53
2026-03-09,46
2026-03-16,50
2026-03-23,41`;

const workerGuide = "https://github.com/primitivesystemsdev/examples/blob/618c84e42421a7e0a8815bfcdedcc31ec0c1b388/python/stockroom";
const pythonDownload = "https://github.com/primitivesystemsdev/examples/releases/tag/stockroom-weekly-v0.2.0";

function LocalWorker({ horizon, sample }: { horizon: number; sample: boolean }) {
  const [api, setApi] = useState(false);
  // Only the validated lead time enters the command. Never interpolate an uploaded filename or CSV.
  const file = sample ? "stockroom/weeks.csv" : '"$HOME/weekly.csv"';
  const name = api
    ? (sample ? "stockroom-api-sample" : "stockroom-api")
    : (sample ? "stockroom-sample" : "stockroom-batch");
  const folder = `"$HOME/${name}"`;
  const command = `python3 -EBS -m stockroom ${file} --horizon ${horizon} ${api ? "--fastapi" : "--batch"} ${folder} &&\n  cd ${folder}`;
  return <details className={styles.batch}>
    <summary>Run later with a Python worker</summary>
    <p>On macOS or Linux with Python 3.11+ and SQLite, <a href={pythonDownload} target="_blank" rel="noreferrer">download and verify the v0.2.0 ZIP ↗</a>.
      Open the extracted <code>stockroom-weekly</code> folder in a terminal.</p>
    <div className={styles.settings}>
      <label>Approve the job in
        <select value={api ? "api" : "terminal"} onChange={e => setApi(e.currentTarget.value === "api")}>
          <option value="terminal">Terminal</option>
          <option value="api">FastAPI</option>
        </select>
      </label>
    </div>
    {api && <p>Use v0.2.0 for this option. Only the server needs FastAPI and Uvicorn.</p>}
    {!sample && <p>Save your weekly totals as <code>weekly.csv</code> in your home folder or change the path below.
      The command reads the file on disk. Save any edits you made here first.</p>}
    <pre aria-live="polite"><code>{command}</code></pre>
    <p>This creates a private folder. Compare the job below before approval. Review <code>first_worker/model.py</code>, then {api
      ? <>follow <a href={workerGuide + "/FASTAPI.md"} target="_blank" rel="noreferrer">the server and worker steps ↗</a> in the new folder’s <code>README.md</code>.</>
      : <>start the <a href={workerGuide + "/README.md#finish-in-another-python-process"} target="_blank" rel="noreferrer">approval and worker steps ↗</a> at <code>revision=</code>.</>}
    </p>
    <p>Use a fresh folder for a new job. To resume one, keep its original folder and revision.</p>
  </details>;
}

const backtestZip = "https://github.com/primitivesystemsdev/examples/releases/tag/stockroom-weekly-v0.3.0";
const backtestGuide = "https://github.com/primitivesystemsdev/examples/blob/3efd6baa65a026eea960f92b468a4e959df2a2d8/python/stockroom-weekly.md#would-the-forecast-have-covered-last-weeks-sales";

function Backtest({ input, sample, worker }: {
  input: ForecastInput; sample: boolean; worker: ReturnType<typeof useForecast>;
}) {
  const plan = weeklyBacktest(input, sample);
  const { state, run, cancel } = worker;
  const running = state.status === "running";
  const last = input.horizon === 1 ? "last week" : "the last " + period(input.horizon);
  const difference = plan && state.status === "complete" ? state.result.p90 - plan.sold : null;

  return <section id="backtest" className={styles.past} aria-labelledby="past-title">
    <div className="row">
      <h3 id="past-title">Past sales check</h3>
      {plan && <button type="button" className="link-button"
        onClick={() => running ? cancel() : run(plan.training)}>
        {running ? "Cancel check" : "Test " + last}
      </button>}
    </div>
    {!plan ? <p>{input.horizon > 12
      ? "The backtest supports lead times of 1–12 weeks."
      : `Use at least ${4 + input.horizon} complete weeks so the forecast has four earlier weeks to draw from.`}</p>
      : <>
        <div role="status" aria-atomic="true">
          {state.status === "complete" && difference !== null
            ? <p className={styles.score}>
              <span>90th percentile <strong>{format.format(state.result.p90)}</strong></span>
              <span>Sold <strong>{format.format(plan.sold)}</strong></span>
              <strong className={difference < 0 ? styles.warning : undefined}>
                {difference === 0 ? "Exact match" : format.format(Math.abs(difference)) + (difference > 0 ? " to spare" : " short")}
              </strong>
            </p>
            : <p>{running ? "Calculating from earlier weeks…" : state.status === "error"
              ? "Couldn’t check this period. Try again." : state.status === "canceled"
              ? "Check canceled." : `Use only the first ${period(plan.training.history.length)} to predict sales for ${last}.`}</p>}
        </div>
        <details className={styles.batch}>
          <summary>{plan.periods === 1 ? "Test this period" : `Backtest ${plan.periods} periods`} with Python</summary>
          <p>Each {input.horizon}-week forecast uses only earlier sales. The worker saves each result so you can close the terminal, resume later and try extra stock.</p>
          {sample && input.horizon === 1 && <p>The sample targets covered 7 of 8 weeks. Four extra units would have covered February 9 too. Future sales can differ.</p>}
          <p>Already started? Run <code>python3 -EBS -m backtest status</code> in the original folder first.</p>
          <p>For a new check on macOS or Linux with Python 3.11+ and SQLite, <a href={backtestZip} target="_blank" rel="noreferrer">download and verify the v0.3.0 ZIP ↗</a>.
            Start in the extracted <code>stockroom-weekly</code> folder. This saves a private copy of your sales history.</p>
          {!sample && <p>Save your edits to <code>weekly.csv</code> in your home folder first. Python reads that file on disk.</p>}
          <pre aria-live="polite"><code>{plan.prepare}</code></pre>
          <p>Expect {plan.periods} unapproved {plan.periods === 1 ? "period" : "periods"}. Review <code>history.json</code> and <code>backtest/</code> in the new private folder.
            Continue at <a href={backtestGuide} target="_blank" rel="noreferrer">the approval step ↗</a>. The guide uses eight one-week periods.</p>
        </details>
      </>}
  </section>;
}

function CheckJob({ input }: { input: ForecastInput }) {
  const picker = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [check, setCheck] = useState<{ input: ForecastInput; note: string }>();

  async function compare(file: File) {
    const stamp = ++revision.current;
    setCheck({ input, note: "Comparing…" });
    let note: string;
    try {
      note = await matchesWeeklyJob(file, input)
        ? "The selected file matches the counts, lead time, seed and trials. Review the job before approving."
        : "No match. Stop before approval. Check the CSV and lead time, then prepare a fresh copy.";
    } catch {
      note = "Couldn’t verify the file. Check the original file on HTTPS or localhost before approval.";
    }
    if (stamp === revision.current) setCheck({ input, note });
  }

  return <details className={styles.batch}>
    <summary>Check a job before approval</summary>
    <p>Edits here can differ from the file on disk. Choose the new Python project’s <code>first_worker/model.py</code> or
      the <a href="https://github.com/primitivesystemsdev/typescript-sdk/blob/761099b2e280fcd4f920b5d93bf57a48d0e9137f/examples/forecast/README.md#prepare-a-weekly-forecast-for-jobs"
        target="_blank" rel="noreferrer">TypeScript worker’s <code>weekly.json</code> ↗</a>.
      This tab reads the file locally. Dates and stock on hand stay out of the calculation.</p>
    <input hidden type="file" ref={picker} accept=".py,.json" aria-label="Choose prepared job file"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void compare(file);
      }} />
    <div className="secondary">
      <button type="button" onClick={() => picker.current?.click()}>Compare job file</button>
    </div>
    <p role="status">{check?.input === input ? check.note : ""}</p>
  </details>;
}

function History({ counts }: { counts: number[] }) {
  const recent = counts.slice(-16);
  const peak = Math.max(1, ...recent);
  return (
    <figure className={styles.history}>
      <div className={styles.bars} aria-hidden="true">
        {recent.map((n, i) =>
          <span key={i} style={{ height: n === 0 ? 0 : Math.max(2, n / peak * 100) + "%" }} />
        )}
      </div>
      <figcaption className={styles.caption}>
        <span>Last {period(recent.length)}</span>
        <strong>{format.format(recent.reduce((a, b) => a + b, 0))} units sold</strong>
      </figcaption>
    </figure>
  );
}

export default function Sheet() {
  const { state, run, cancel, reset: resetForecast } = useForecast();
  const past = useForecast();
  const resetPast = past.reset;
  const reset = useCallback(() => {
    resetForecast();
    resetPast();
  }, [resetForecast, resetPast]);
  const [csv, setCsv] = useState(example);
  const [weeks, setWeeks] = useState(4);
  const [stock, setStock] = useState("180");
  const [issue, setIssue] = useState("");
  const [reading, setReading] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const revision = useRef(0);

  useEffect(() => {
    const clear = () => {
      revision.current++;
      setCsv("");
      setStock("");
      setIssue("");
      setReading(false);
      reset();
    };
    window.addEventListener("pagehide", clear);
    return () => {
      revision.current++;
      window.removeEventListener("pagehide", clear);
    };
  }, [reset]);

  function replace(text: string, message = "") {
    revision.current++;
    reset();
    setStock("");
    setReading(false);
    setIssue(text.length > MAX_BYTES ? tooLarge : message);
    setCsv(text.length > MAX_BYTES ? "" : text);
  }

  async function openFile(upload: File) {
    replace("");
    if (upload.size > MAX_BYTES) return setIssue(tooLarge);
    const stamp = revision.current;
    setReading(true);
    try {
      const bytes = await upload.arrayBuffer();
      if (stamp !== revision.current) return;
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      if (text) replace(text);
      else replace("", "This CSV is empty.");
    } catch {
      if (stamp === revision.current) replace("", "Couldn’t read this file. Choose a UTF-8 CSV.");
    }
  }

  const parsed = useMemo(() => {
    if (!csv) return {};
    try {
      return { input: weeklyInput(csv, weeks) };
    } catch (err) {
      return { error: err instanceof RangeError ? err.message : "Check the dates and weekly counts." };
    }
  }, [csv, weeks]);
  const sample = csv.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n").replace(/\n$/, "") === example;
  const problem = issue || parsed.error;
  const available = /^(0|[1-9]\d{0,8})$/.test(stock) ? Number(stock) : null;
  const result = state.status === "complete" && parsed.input ? state.result : null;
  const gap = available !== null && result ? Math.max(0, result.p90 - available) : null;
  const running = state.status === "running";

  return <div className={"planner " + styles.sheet}>
    <section className="explorer" aria-labelledby="weekly">
      <div className="row">
        <h2 id="weekly">Weekly sales</h2>
        <div className={styles.tools}>
          <input hidden type="file" ref={file} accept=".csv,text/csv" aria-label="Choose weekly CSV"
            onChange={event => {
              const upload = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (upload) void openFile(upload);
            }} />
          <button className={styles.open} type="button" onClick={() => file.current?.click()}>Open CSV</button>
          <button className="link-button" type="button"
            onClick={() => { replace(""); editor.current?.focus(); }}>Clear</button>
        </div>
      </div>
      <p className={styles.hint} id="csv-rules">
        Paste 4–520 complete weeks, oldest first. Use consecutive Monday dates and whole units.
        Enter 0 only for a week with no sales. <a href="/weeks.csv" download>Sample CSV ↓</a>
      </p>
      <p className={styles.hint}>
        Daily sales in Grist? <a href="https://github.com/primitivesystemsdev/examples/tree/f84f4bd6271c40208b5cd2d1dab1652314126b98/python/stockroom/grist"
          target="_blank" rel="noreferrer">Export weekly totals ↗</a>
      </p>
      <label className={styles.label} htmlFor="weekly-data">Date and units sold</label>
      <textarea id="weekly-data" ref={editor} rows={7} autoComplete="off" spellCheck={false}
        autoCapitalize="off" value={csv} aria-invalid={Boolean(problem)}
        aria-describedby="csv-rules csv-message" placeholder={"week,units\n2026-01-05,42\n2026-01-12,38"}
        onChange={e => replace(e.currentTarget.value)} />
      <div className={styles.summary}>
        <span id="csv-message" role="status" className={problem ? styles.warning : ""}>
          {problem || (reading ? "Reading file…" : parsed.input
            ? period(parsed.input.history.length) + (csv === example ? " of sample sales" : " ready")
            : "Include the week,units header.")}
        </span>
        <button className="link-button" type="button" onClick={() => {
          replace(example); setWeeks(4); setStock("180");
        }}>Use sample</button>
      </div>
      {parsed.input && <History counts={parsed.input.history} />}
      {parsed.input && <Backtest input={parsed.input} sample={sample} worker={past} />}
    </section>
    <section className="ticket" aria-labelledby="target">
      <div className="kicker ticket-top"><span className="dot" />In this tab</div>
      <h2 id="target">Stock target</h2>
      <p className="description">How long until your next delivery?</p>
      <div className={"spec " + styles.settings}>
        <label>Lead time
          <select value={weeks} onChange={e => { reset(); setWeeks(Number(e.currentTarget.value)); }}>
            {Array.from({ length: 52 }, (_, i) => <option key={i} value={i + 1}>{period(i + 1)}</option>)}
          </select>
        </label>
        <label>Stock on hand
          <input type="text" inputMode="numeric" autoComplete="off" value={stock} placeholder="Optional"
            aria-invalid={stock !== "" && available === null} aria-describedby="stock-message"
            onChange={e => setStock(e.currentTarget.value)} />
        </label>
        <span id="stock-message">{stock !== "" && available === null && "Use a whole number from 0 to 999,999,999."}</span>
      </div>
      <div role="status" className="outcome" aria-atomic="true">
        {result ? <>
          <p className="kicker">90th percentile · {period(weeks)}</p>
          <strong className={"units " + styles.total}>{format.format(result.p90)} <span>units</span></strong>
          {stock === "" && <p>Enter stock on hand to see the gap.</p>}
          {gap !== null && <p>{gap > 0 ? format.format(gap) + " more to reach this level." : "Your stock covers this level."}</p>}
          <p>Median {format.format(result.p50)} · 10th percentile {format.format(result.p10)}</p>
        </> : <p>{running ? "Sampling weekly sales…" : state.status === "error"
          ? "The worker couldn’t return a forecast. Try again." : state.status === "canceled"
          ? "Forecast canceled." : "Find the stock level that covers at least 90% of simulated demand."}</p>}
      </div>
      <div className="actions">
        <button type="button" className="primary" disabled={!running && (!parsed.input || reading)}
          onClick={() => { if (running) cancel(); else if (parsed.input) run(parsed.input); }}>
          {running ? "Cancel forecast" : result ? "Run again" : "Run 5,000 trials"}
          <span aria-hidden="true">{running ? "×" : "→"}</span>
        </button>
      </div>
      <p className="note">Seed 7 repeats the same draws. Each week is sampled independently. Seasonal changes, promotions and sales lost to stockouts can skew the estimate.</p>
      {gap !== null && <p className="note">Before ordering, check incoming deliveries and units already promised to customers.</p>}
      {parsed.input && <LocalWorker horizon={parsed.input.horizon} sample={sample} />}
      {parsed.input && <CheckJob input={parsed.input} />}
    </section>
  </div>;
}
