import React, { useContext, useEffect, useState } from "react";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, ArcElement, Tooltip, Legend } from "chart.js";
import { Doughnut, Line } from "react-chartjs-2";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money } from "../trading/format";
import { marketTime } from "./QuoteSource";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, ArcElement, Tooltip, Legend);
const colors = ["#17466F", "#79AFC3", "#F0A47D", "#16856A", "#61758B", "#DCEBFA", "#D65D5D"];
export default function PortfolioAnalytics({ detailed = false }) {
  const { version } = useContext(GeneralContext);
  const [data, setData] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(""); setHistoryError(false); setData(null);
    api.get("/api/portfolio/overview").then(async ({ data: overview }) => {
      if (!active) return;
      setData(overview);
      try {
        const { data: history } = await api.get("/api/portfolio/performance");
        if (active) setSnapshots(history.snapshots);
      } catch { if (active) { setSnapshots([]); setHistoryError(true); } }
    }).catch(() => { if (active) setError("Unable to load portfolio analytics."); });
    return () => { active = false; };
  }, [version, attempt]);
  if (error) return <p role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p>;
  if (!data) return <p role="status">Loading portfolio analytics…</p>;
  const allocation = data.allocation || [];
  const stats = [["Holdings value", data.portfolioValuePaise], ["Invested cost", data.investedCostPaise],
    ["Available funds", data.walletBalancePaise], ["Total assets", data.totalAssetValuePaise],
    ["Unrealized P&L", data.unrealizedPnlPaise], ["Realized P&L", data.realizedPnlPaise],
    ["Combined trading P&L", data.combinedPnlPaise]];
  const performance = { datasets: [{
    label: "Observed total assets (INR)", data: snapshots.map((s) => ({
      x: Date.parse(s.snapshotDate + "T00:00:00+05:30"), y: s.totalAssetValuePaise / 100,
    })),
    borderColor: "#17466F", backgroundColor: "#17466F", showLine: false, pointRadius: 4,
  }] };
  const mix = { labels: allocation.map((a) => a.symbol), datasets: [{
    data: allocation.map((a) => a.valuePaise), backgroundColor: allocation.map((_, n) => colors[n % colors.length]),
  }] };
  const rankings = detailed ? [["Best returns", data.performers.best], ["Worst returns", data.performers.worst],
    ["Highest value", data.performers.highestValue], ["Positive contributors", data.performers.positive],
    ["Negative contributors", data.performers.negative]] : [["Best returns", data.performers.best], ["Worst returns", data.performers.worst]];
  return <div className="finora-analytics">
    <h2>{detailed ? "Portfolio analytics" : "Portfolio overview"}</h2>
    <p>Valuation source · {data.source === "demo" ? "Simulated fixture" : data.source === "twelve" ? "Twelve Data" : data.source || "Unknown"}</p>
    {!data.valuationComplete && <p role="alert">Some holdings lack a current valid quote. Valuations and rankings are unavailable.</p>}
    <div className="finora-stat-grid">{stats.map(([label, value]) => <div className="finora-card" key={label}>
      <span>{label}</span><strong>{money(value)}</strong>
    </div>)}</div>
    <p>Combined return {data.combinedReturnPercent == null ? "—" : data.combinedReturnPercent.toFixed(2) + "%"} of initial virtual balance.</p>
    <section className="finora-panel"><h3>Observed account value</h3>
      {snapshots.some((s) => s.source === "demo") && <p>Some observations use simulated prices.</p>}
      {historyError ? <p role="alert">Unable to load snapshots.</p> : snapshots.length < 2 ?
        <p>At least two dates of recorded observations are needed. Snapshots are collected when you trade or open the overview.</p> :
        <Line data={performance} options={{ responsive: true, scales: { x: { type: "linear",
          ticks: { callback: (value) => new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) } } },
          plugins: { legend: { display: true }, tooltip: { callbacks: {
            title: (items) => items.length ? new Date(items[0].parsed.x).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "",
          } } } }} />}
    </section>
    <section className="finora-panel"><h3>Holdings allocation</h3>
      {allocation.length ? <><div className="finora-chart"><Doughnut data={mix} /></div>
        <ul>{allocation.map((a) => <li key={a.symbol}>{a.symbol} · {a.percent.toFixed(2)}% · {money(a.valuePaise)}</li>)}</ul></> :
        <p>No valid holdings allocation available.</p>}
    </section>
    {rankings.map(([title, rows]) => <section className="finora-panel" key={title}><h3>{title}</h3>
      {rows.length ? <ul>{rows.map((p) => <li key={p.symbol}>{p.symbol} · {money(p.pnlPaise)} · {p.returnPercent?.toFixed(2) ?? "—"}%</li>)}</ul> :
        <p>No valid rankings available.</p>}</section>)}
    {!detailed && <section className="finora-panel"><h3>Recent orders</h3>
      {data.recentOrders.length ? <ul>{data.recentOrders.map((o) => <li key={o._id}>
        {o.mode} {o.symbol || o.name} · {o.qty} · {o.status || "Legacy"} · {marketTime(o.executedAt || o.createdAt)}
      </li>)}</ul> : <p>No orders yet.</p>}
    </section>}
  </div>;
}
