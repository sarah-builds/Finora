import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from "chart.js";
import { Line } from "react-chartjs-2";
import { useAuth } from "../auth/AuthContext";
import { api, signUpDestination } from "../api";
import { money, dateTime } from "../trading/format";
import { useTradingData } from "./GeneralContext";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);
const colors = ["#17466F", "#79AFC3", "#F0A47D", "#16856A", "#61758B", "#DCEBFA"];

function Performance({ snapshots, error }) {
  const data = {
    labels: (snapshots || []).map((s) => s.snapshotDate),
    datasets: [{ label: "Observed total assets (INR)", data: (snapshots || []).map((s) => s.totalAssetValuePaise / 100),
      borderColor: "#17466F", backgroundColor: "#17466F", showLine: false, pointRadius: 4 }],
  };
  return <section className="finora-overview-panel">
    <h3>Portfolio performance</h3>
    <p>Recorded total asset values over time.</p>
    {error ? <p role="alert">Performance history is unavailable.</p> : snapshots == null ? <p role="status">Loading history…</p> :
      snapshots.length < 2 ? <p>At least two dates of observations are needed to show performance.</p> :
      <div className="finora-overview-chart"><Line data={data} options={{ responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: (v) => "₹" + Number(v).toLocaleString("en-IN") } } } }} /></div>}
    {snapshots?.some((s) => s.source === "demo") && <small>Some observations use simulated prices.</small>}
  </section>;
}

function Allocation({ rows }) {
  return <section className="finora-overview-panel">
    <h3>Asset allocation</h3><p>Share of valued holdings.</p>
    {rows.length ? <>
      <div className="finora-allocation-bar" aria-hidden="true">{rows.map((row, i) =>
        <span key={row.symbol} style={{ flex: row.percent, background: colors[i % colors.length] }} />)}</div>
      <ul className="finora-allocation-list">{rows.map((row, i) => <li key={row.symbol}>
        <span><i style={{ background: colors[i % colors.length] }} />{row.symbol}</span>
        <strong>{row.percent.toFixed(2)}%</strong>
      </li>)}</ul>
    </> : <p>No valid holdings allocation available.</p>}
  </section>;
}

export default function Summary() {
  const { user } = useAuth();
  const { version, watchlist, dataStatus, refresh } = useTradingData({ watchlist: true });
  const [overview, setOverview] = useState(null);
  const [snapshots, setSnapshots] = useState(null);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setOverview(null); setSnapshots(null); setError(""); setHistoryError(false);
    api.get("/api/portfolio/overview").then(async ({ data }) => {
      if (!active) return;
      setOverview(data);
      try {
        const response = await api.get("/api/portfolio/performance");
        if (active) setSnapshots(response.data.snapshots || []);
      } catch { if (active) setHistoryError(true); }
    }).catch(() => { if (active) setError("Unable to load portfolio overview."); });
    return () => { active = false; };
  }, [version, attempt]);

  const metrics = overview && [
    ["Total portfolio value", overview.totalAssetValuePaise, "Holdings + virtual balance"],
    ["Invested amount", overview.investedCostPaise, "Cost of current holdings"],
    ["Available virtual balance", overview.walletBalancePaise, "Ready for paper trades"],
    ["Overall trading P&L", overview.combinedPnlPaise, "Realised + unrealised"],
  ];
  const holdings = [...(overview?.positions || [])].filter((p) => p.valid && Number.isFinite(p.marketValuePaise))
    .sort((a, b) => b.marketValuePaise - a.marketValuePaise).slice(0, 5);
  return <div className="finora-overview">
    <header className="finora-overview-heading">
      <div><span className="finora-eyebrow">Portfolio overview</span>
        <h1>Hi, {user.isGuest ? "Guest" : user.name}</h1>
        <p>{user.isGuest ? "Your temporary demo workspace." : "Your paper-trading workspace."}</p>
      </div>
      <span className="finora-mode-badge">{user.isGuest ? "Guest Demo" : "Registered account"}</span>
    </header>
    {user.isGuest && <p className="finora-overview-guest">Guest session expires {dateTime(user.expiresAt)}. History is temporary.{" "}
      <a href={signUpDestination()}>Create a permanent account</a></p>}
    {error && <p role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p>}
    {!overview && !error && <p role="status">Loading portfolio overview…</p>}
    {overview && <>
      <p className="finora-data-source">Valuations · {overview.source === "demo" ? "Simulated market data" : overview.source === "twelve" ? "Twelve Data" : overview.source || "Source unavailable"}</p>
      {overview.valuationComplete === false && <p role="alert">Some holdings lack valid quotes. Valuations may be unavailable.</p>}
      <div className="finora-overview-metrics">{metrics.map(([label, value, note]) =>
        <div key={label}><span>{label}</span><strong>{money(value)}</strong><small>{note}</small></div>)}</div>
      <div className="finora-overview-charts">
        <Performance snapshots={snapshots} error={historyError} />
        <Allocation rows={overview.allocation || []} />
      </div>
      <div className="finora-overview-lower">
        <section className="finora-overview-panel">
          <div className="finora-panel-heading"><h3>Top holdings</h3><Link to="/holdings">View holdings</Link></div>
          {holdings.length ? <ul className="finora-overview-list">{holdings.map((h) => <li key={h.symbol}>
            <Link to={"/stocks/" + encodeURIComponent(h.symbol)}>{h.symbol}<small>{h.name}</small></Link>
            <strong>{money(h.marketValuePaise)}</strong>
          </li>)}</ul> : <p>{overview.valuationComplete === false ? "Holdings values are unavailable." : "No holdings yet."}</p>}
        </section>
        <section className="finora-overview-panel">
          <div className="finora-panel-heading"><h3>Recent orders</h3><Link to="/orders">View orders</Link></div>
          {overview.recentOrders?.length ? <ul className="finora-overview-list">{overview.recentOrders.map((o) => <li key={o._id}>
            <span>{o.mode} {o.symbol || o.name}<small>{dateTime(o.executedAt || o.createdAt)}</small></span>
            <strong>{o.status || "Legacy"}</strong>
          </li>)}</ul> : <p>No orders yet.</p>}
        </section>
      </div>
    </>}
    <section className="finora-overview-panel finora-overview-watch">
      <div className="finora-panel-heading"><h3>Watchlist preview</h3><Link to="/watchlist">Open watchlist</Link></div>
      {dataStatus.watchlist === "error" ? <p role="alert">Unable to load watchlist. <button onClick={refresh}>Retry</button></p> :
        dataStatus.watchlist !== "ready" ? <p role="status">Loading watchlist…</p> :
        watchlist.length ? <ul className="finora-overview-list">{watchlist.slice(0, 4).map((w) => <li key={w.symbol}>
          <Link to={"/stocks/" + encodeURIComponent(w.symbol)}>{w.symbol}<small>{w.instrument?.companyName}</small></Link>
          <strong>{money(w.quote?.pricePaise)}<small>{w.quote?.provider === "demo" ? "Simulated" : w.quote?.source || "Unavailable"}</small></strong>
        </li>)}</ul> : <p>No stocks saved. <Link to="/watchlist?search=1">Find a stock</Link></p>}
    </section>
  </div>;
}
