import React, { useContext, useEffect, useState } from "react";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, ArcElement, BarElement, Tooltip, Legend } from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money } from "../trading/format";
import RiskAnalytics from "./RiskAnalytics";
import "./finance-pages.css";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, ArcElement, BarElement, Tooltip, Legend);
const colors = ["#17466F", "#79AFC3", "#F0A47D", "#16856A", "#61758B", "#9B85BB", "#D65D5D"];
const percent = (value) => Number.isFinite(value) ? value.toFixed(2) + "%" : "—";
const pnlClass = (value) => value == null ? "" : value < 0 ? "loss" : value > 0 ? "profit" : "";
const dayMs = 24 * 60 * 60 * 1000;
const compactRupees = (paise) => "₹" + (Number(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function Performance({ snapshots, status, retry }) {
  const points = snapshots.filter((s) => Number.isSafeInteger(s.totalAssetValuePaise) &&
    typeof s.snapshotDate === "string" && Number.isFinite(Date.parse(s.snapshotDate + "T00:00:00+05:30")))
    .map((s) => ({ x: Date.parse(s.snapshotDate + "T00:00:00+05:30"), y: s.totalAssetValuePaise }))
    .sort((a, b) => a.x - b.x);
  const hasAdjacent = points.some((p, i) => i > 0 && p.x - points[i - 1].x === dayMs);
  const chart = { datasets: [{
    label: "Total account value", data: points, borderColor: "#17466F", backgroundColor: "#17466F",
    showLine: hasAdjacent, pointRadius: 4, tension: 0,
    segment: { borderColor: (ctx) => points[ctx.p1DataIndex].x - points[ctx.p0DataIndex].x === dayMs ? "#17466F" : "transparent" },
  }] };
  return <section className="finora-finance-section finora-performance">
    <div className="finora-finance-heading"><div><h2>Historical performance</h2>
      <p>Recorded account value, including holdings and virtual balance.</p></div></div>
    {status === "loading" ? <p role="status">Loading history…</p> :
      status === "error" ? <p role="alert">Unable to load snapshots. <button onClick={retry}>Retry history</button></p> :
      points.length < 2 ? <p>At least two dates of recorded observations are needed to show performance.</p> :
      <><div className="finora-finance-chart finora-line-chart" role="img" aria-label="Historical total account value chart">
        <Line data={chart} options={{ responsive: true, maintainAspectRatio: false,
          scales: { x: { type: "linear", ticks: { maxTicksLimit: 6,
            callback: (v) => new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) } },
          y: { ticks: { callback: compactRupees } } },
          plugins: { legend: { display: false }, tooltip: { callbacks: {
            title: (items) => items.length ? new Date(items[0].parsed.x).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "",
            label: (item) => money(item.parsed.y),
          } } } }} />
      </div><p className="finora-chart-note">Only recorded dates are shown. Gaps indicate missing observations.</p></>}
    {snapshots.some((s) => s.source === "demo") && <small>Some observations use simulated prices.</small>}
  </section>;
}

function Allocation({ rows, complete }) {
  const chart = { labels: rows.map((r) => r.symbol), datasets: [{
    data: rows.map((r) => r.valuePaise), backgroundColor: rows.map((_, i) => colors[i % colors.length]), borderWidth: 0,
  }] };
  return <section className="finora-finance-section">
    <div className="finora-finance-heading"><div><h2>Asset allocation</h2><p>Share of current holdings by value.</p></div></div>
    {rows.length ? <><div className="finora-allocation-chart" role="img" aria-label="Holdings allocation chart">
      <Doughnut data={chart} options={{ responsive: true, maintainAspectRatio: false, cutout: "68%",
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (item) => money(item.raw) } } } }} />
    </div><ul className="finora-finance-list">{rows.map((r, i) => <li key={r.symbol}>
      <span><i style={{ background: colors[i % colors.length] }} />{r.symbol}</span>
      <strong>{percent(r.percent)}</strong></li>)}</ul></> :
      <p>{complete ? "No holdings to allocate yet." : "Allocation is unavailable until quotes are valid."}</p>}
  </section>;
}

function Rankings({ performers, complete }) {
  const best = (performers?.best || []).filter((r) => Number.isFinite(r.returnPercent));
  const worst = (performers?.worst || []).filter((r) => Number.isFinite(r.returnPercent) && r.returnPercent < 0);
  const comparison = [...new Map([...best, ...worst].map((r) => [r.symbol, r])).values()];
  const chart = { labels: comparison.map((r) => r.symbol), datasets: [{
    label: "Return (%)", data: comparison.map((r) => r.returnPercent),
    backgroundColor: comparison.map((r) => r.returnPercent < 0 ? "#D65D5D" : "#79AFC3"), borderRadius: 4,
  }] };
  return <section className="finora-finance-section">
    <div className="finora-finance-heading"><div><h2>Holding performance</h2><p>Returns on current holdings.</p></div></div>
    {comparison.length > 0 && <div className="finora-finance-chart finora-bar-chart" role="img" aria-label="Holding return percentage bar chart">
      <Bar data={chart} options={{ indexAxis: "y", responsive: true, maintainAspectRatio: false,
        scales: { x: { ticks: { callback: (v) => v + "%" } } },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (item) => percent(item.parsed.x) } } } }} />
    </div>}
    <div className="finora-ranking-grid">{[["Best-performing holdings", best], ["Underperforming holdings", worst]].map(([title, rows]) =>
      <div key={title}><h3>{title}</h3>{rows.length ? <ul className="finora-finance-list">{rows.map((r) => <li key={r.symbol}>
        <span>{r.symbol}</span><strong className={pnlClass(r.returnPercent)}>{percent(r.returnPercent)}</strong>
      </li>)}</ul> : <p>{complete ? "No matching holdings." : "Rankings are unavailable."}</p>}</div>)}</div>
  </section>;
}

export default function PortfolioAnalytics() {
  const { version } = useContext(GeneralContext);
  const [data, setData] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [error, setError] = useState("");
  const [historyStatus, setHistoryStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [historyAttempt, setHistoryAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(""); setData(null); setSnapshots([]); setHistoryStatus("loading");
    api.get("/api/portfolio/overview").then(({ data: overview }) => {
      if (active) setData(overview);
    }).catch(() => { if (active) setError("Unable to load portfolio analytics."); });
    return () => { active = false; };
  }, [version, attempt]);

  useEffect(() => {
    if (!data) return undefined;
    let active = true;
    setHistoryStatus("loading");
    api.get("/api/portfolio/performance").then(({ data: history }) => {
      if (active) { setSnapshots(history.snapshots || []); setHistoryStatus("ready"); }
    }).catch(() => { if (active) { setSnapshots([]); setHistoryStatus("error"); } });
    return () => { active = false; };
  }, [data, historyAttempt]);

  const stats = data && [
    ["Portfolio value", data.portfolioValuePaise], ["Invested cost basis", data.investedCostPaise],
    ["Realised P&L", data.realizedPnlPaise], ["Unrealised P&L", data.unrealizedPnlPaise],
    ["Combined trading P&L", data.combinedPnlPaise],
  ];
  return <section className="finora-finance-page">
    <header className="finora-overview-heading"><div><span className="finora-eyebrow">Portfolio insights</span>
      <h1>Portfolio analytics</h1><p>Understand your simulated portfolio and trading performance.</p></div></header>
    {error && <p role="alert">{error} <button onClick={() => setAttempt((n) => n + 1)}>Retry</button></p>}
    {!data && !error && <p role="status">Loading portfolio analytics…</p>}
    {data && <>
      <p className="finora-data-source">Valuation source · {data.source === "demo" ? "Simulated market data" : data.source === "twelve" ? "Twelve Data" : data.source || "Unavailable"}</p>
      {data.valuationComplete === false && <p role="alert">Some holdings lack a current valid quote. Valuations and rankings are unavailable.</p>}
      <div className="finora-analytics-metrics">{stats.map(([label, amount]) => <div key={label}>
        <span>{label}</span><strong className={label.includes("P&L") ? pnlClass(amount) : ""}>{money(amount)}</strong>
      </div>)}</div>
      <Performance snapshots={snapshots} status={historyStatus} retry={() => setHistoryAttempt((n) => n + 1)} />
      <RiskAnalytics version={version} />
      <div className="finora-analytics-grid">
        <Allocation rows={data.allocation || []} complete={data.valuationComplete !== false} />
        <Rankings performers={data.performers} complete={data.valuationComplete !== false} />
      </div>
    </>}
  </section>;
}

