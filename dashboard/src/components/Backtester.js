import React, { useEffect, useRef, useState } from "react";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from "chart.js";
import { Line } from "react-chartjs-2";
import { api } from "../api";
import { money } from "../trading/format";
import "./backtester.css";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);
const percent = (value) => Number.isFinite(value) ? value.toFixed(2) + "%" : "Unavailable";
const chartOptions = { responsive: true, maintainAspectRatio: false, animation: false,
  scales: { x: { ticks: { maxTicksLimit: 7 } }, y: { ticks: { callback: (v) => "₹" + Number(v).toLocaleString("en-IN") } } } };
const datasetKey = (d) => d.type === "synthetic" ? `${d.version}:${d.symbol}` : d.id;
function createSubmissionKey() {
  return Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
const date = (timestamp) => timestamp.slice(0, 10);

function RunCharts({ run }) {
  const labels = run.priceSeries.map((p) => date(p.timestamp));
  const trades = new Map(run.trades.map((t) => [t.timestamp, t]));
  const line = (label, data, color) => ({ label, data, borderColor: color, backgroundColor: color, pointRadius: 0, tension: 0 });
  const marker = (side, color, pointStyle) => ({ label: side, showLine: false, pointRadius: 5, pointStyle,
    backgroundColor: color, borderColor: color, data: run.priceSeries.map((p) => {
      const trade = trades.get(p.timestamp);
      return trade?.side === side ? trade.pricePaise / 100 : null;
    }) });
  const price = { labels, datasets: [line("Close", run.priceSeries.map((p) => p.closePaise / 100), "#17466F"),
    line("SMA 20", run.priceSeries.map((p) => p.sma20Paise == null ? null : p.sma20Paise / 100), "#16856A"),
    line("SMA 50", run.priceSeries.map((p) => p.sma50Paise == null ? null : p.sma50Paise / 100), "#9B6D35"),
    marker("BUY", "#16856A", "triangle"), marker("SELL", "#B54A38", "rectRot")] };
  const equity = { labels: run.equityCurve.map((p) => date(p.timestamp)), datasets: [
    line("Equity", run.equityCurve.map((p) => p.equityPaise / 100), "#17466F")] };
  return <>
    <section className="finora-backtest-card"><h2>Equity curve</h2>
      <div className="finora-backtest-chart" role="img" aria-label="Backtest equity curve"><Line data={equity} options={chartOptions} /></div></section>
    <section className="finora-backtest-card"><h2>Price and signals</h2><p>Triangles mark buys and diamonds mark sells at the next open.</p>
      <div className="finora-backtest-chart" role="img" aria-label="Close, moving averages and execution markers"><Line data={price} options={chartOptions} /></div></section>
  </>;
}
function RunResult({ run }) {
  const s = run.summary;
  const metrics = [["Starting capital", money(run.initialCapitalPaise)], ["Final equity", money(s.finalEquityPaise)],
    ["Total return", percent(s.totalReturnPercent)], ["Maximum drawdown", percent(s.maxDrawdownPercent)],
    ["Closed trades", s.closedTrades], ["Winning / losing", `${s.winningTrades} / ${s.losingTrades}`],
    ["Win rate", percent(s.winRatePercent)], ["Realized P&L", money(s.realizedPnlPaise)],
    ["Unrealized P&L", money(s.unrealizedPnlPaise)], ["Available cash", money(s.cashPaise)]];
  return <>
    <section className="finora-backtest-card"><h2>Results</h2>
      <p>{run.dataset.name} · {run.dataset.type === "synthetic" ? "Synthetic history" : "Uploaded CSV"} · {run.dataset.version}</p>
      <p>Long only, whole shares, all available cash, zero brokerage and slippage. Signals use completed closes and fill at the next open. Open positions are marked at the final close. Drawdown uses closing equity.</p>
      <div className="finora-backtest-metrics">{metrics.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <p>{s.openPosition ? `Open position · ${s.openPosition.shares} shares at ${money(s.openPosition.averageEntryPaise)}; marked at ${money(s.openPosition.markPricePaise)}.` : "No open position."}</p>
    </section>
    <RunCharts run={run} />
    <section className="finora-backtest-card"><h2>Trade history</h2>{!run.trades.length ? <p>No trades were executed.</p> :
      <div className="finora-backtest-table"><table><thead><tr><th>Date</th><th>Side</th><th>Shares</th><th>Price</th><th>Realized P&L</th></tr></thead>
        <tbody>{run.trades.map((t) => <tr key={t.timestamp + t.side}><td>{date(t.timestamp)}</td><td>{t.side}</td>
          <td>{t.qty}</td><td>{money(t.pricePaise)}</td><td>{t.realizedPnlPaise == null ? "—" : money(t.realizedPnlPaise)}</td></tr>)}</tbody></table></div>}
    </section>
  </>;
}
export default function Backtester() {
  const [datasets, setDatasets] = useState([]), [selected, setSelected] = useState("");
  const [minimum, setMinimum] = useState(52), [capital, setCapital] = useState("100000");
  const [datasetCursor, setDatasetCursor] = useState(null);
  const [runs, setRuns] = useState([]), [run, setRun] = useState(null);
  const [runCursor, setRunCursor] = useState(null);
  const [runPageError, setRunPageError] = useState("");
  const pendingSubmission = useRef(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [listError, setListError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setListError("");
    api.get("/api/backtests/datasets").then(({ data }) => {
      if (!active) return;
      setDatasets(data.datasets); setMinimum(data.minimumCandles); setDatasetCursor(data.nextCursor || null);
      setSelected(data.datasets.length ? datasetKey(data.datasets[0]) : "");
    }).catch(() => { if (active) setError("Unable to load datasets."); })
      .finally(() => { if (active) setLoading(false); });
    api.get("/api/backtests").then(({ data }) => { if (active) { setRuns(data.runs); setRunCursor(data.nextCursor || null); } })
      .catch(() => { if (active) setListError("Unable to load saved runs."); });
    return () => { active = false; };
  }, [attempt]);
  const dataset = datasets.find((d) => datasetKey(d) === selected);
  async function moreDatasets() {
    if (!datasetCursor || busy) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.get("/api/backtests/datasets", { params: { before: datasetCursor } });
      setDatasets((old) => [...old, ...data.datasets]); setDatasetCursor(data.nextCursor || null);
    } catch { setError("Unable to load more datasets."); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || !dataset) return;
    if (!/^\d+(?:\.\d{1,2})?$/.test(capital) || !Number.isSafeInteger(Math.round(Number(capital) * 100)) ||
        Number(capital) <= 0 || Number(capital) > 10000000000) { setError("Enter a valid positive capital amount with up to two decimals."); return; }
    setBusy(true); setError("");
    try {
      const selection = dataset.type === "synthetic" ? { type: "synthetic", symbol: dataset.symbol, version: dataset.version } : { type: "csv", id: dataset.id };
      const initialCapitalPaise = Math.round(Number(capital) * 100);
      const payload = JSON.stringify({ dataset: selection, initialCapitalPaise });
      if (pendingSubmission.current?.payload !== payload) pendingSubmission.current = { payload, key: createSubmissionKey() };
      const { data } = await api.post("/api/backtests", { dataset: selection, initialCapitalPaise, submissionKey: pendingSubmission.current.key });
      pendingSubmission.current = null;
      setRun(data.run); setRuns((old) => [data.run, ...old.filter((r) => r._id !== data.run._id)]);
    } catch (e) { setError(e.response?.data?.error || "Unable to run backtest."); }
    finally { setBusy(false); }
  }
  async function moreRuns() {
    if (!runCursor || busy) return;
    setBusy(true); setRunPageError("");
    try {
      const { data } = await api.get("/api/backtests", { params: { before: runCursor } });
      setRuns((old) => [...old, ...data.runs.filter((r) => !old.some((existing) => existing._id === r._id))]);
      setRunCursor(data.nextCursor || null);
    } catch { setRunPageError("Unable to load more saved runs."); }
    finally { setBusy(false); }
  }
  async function openRun(id) {
    if (busy) return;
    setBusy(true); setError("");
    try { const { data } = await api.get("/api/backtests/" + id); setRun(data.run); }
    catch { setError("Unable to open the saved run."); }
    finally { setBusy(false); }
  }
  return <main className="finora-backtest"><header className="finora-overview-heading"><div><span className="finora-eyebrow">Strategy workspace</span>
    <h1>Strategy backtester</h1><p>Simulate a long only SMA crossover using historical candles.</p></div></header>
    <section className="finora-backtest-card"><h2>Configure backtest</h2>
      {loading ? <p role="status">Loading datasets…</p> : <form onSubmit={submit} className="finora-backtest-form">
        <label>Dataset<select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <optgroup label="Synthetic history">{datasets.filter((d) => d.type === "synthetic").map((d) => <option key={datasetKey(d)} value={datasetKey(d)}>{d.name} · {d.version}</option>)}</optgroup>
          <optgroup label="Uploaded CSV">{datasets.filter((d) => d.type === "csv").map((d) => <option key={datasetKey(d)} value={datasetKey(d)}>{d.name} · {d.rowCount} rows</option>)}</optgroup>
        </select></label>
        <label>Starting capital (₹)<input value={capital} onChange={(e) => setCapital(e.target.value)} inputMode="decimal" /></label>
        {datasetCursor && <button type="button" disabled={busy} onClick={moreDatasets}>Load more uploaded datasets</button>}
        <p>SMA 20 / 50 · Next open · Zero brokerage and slippage</p>
        {dataset && <p>{dataset.rowCount} observations · {Math.max(0, dataset.rowCount - 50)} after SMA warmup.
          {dataset.rowCount < minimum ? ` At least ${minimum} are required.` : dataset.rowCount < 100 ? " Evaluation period is limited." : ""}</p>}
        <button type="submit" disabled={busy || !dataset || dataset.rowCount < minimum}>{busy ? "Working…" : "Run backtest"}</button>
      </form>}
      {error && <p role="alert">{error} {!datasets.length && <button onClick={() => setAttempt(attempt + 1)}>Retry</button>}</p>}
    </section>
    <section className="finora-backtest-card"><h2>Saved runs</h2>
      {listError ? <p role="alert">{listError} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p> :
        runs.length ? <ul>{runs.map((r) => <li key={r._id}><button disabled={busy} onClick={() => openRun(r._id)}>
          {r.dataset.name} · {new Date(r.createdAt).toLocaleDateString()} · {percent(r.summary.totalReturnPercent)}</button></li>)}</ul> : <p>No saved runs yet.</p>}
      {runPageError && <p role="alert">{runPageError}</p>}
      {runCursor && <button type="button" disabled={busy} onClick={moreRuns}>Load more saved runs</button>}
    </section>
    {run && <RunResult run={run} />}
  </main>;
}
