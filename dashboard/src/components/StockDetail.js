import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from "chart.js";
import { Line } from "react-chartjs-2";
import { api } from "../api";
import { stockHistory } from "../trading/stockHistory";
import { useTradingData } from "./GeneralContext";
import QuoteSource, { marketTime } from "./QuoteSource";
import QuoteChange from "./QuoteChange";
import { money } from "../trading/format";
import "./stock-workspace.css";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);
const periods = ["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"];

export default function StockDetail() {
  const { symbol } = useParams();
  const { watchlist, holdings, version, openTrade, changeWatchlist, loading, error: dataError, refresh } =
    useTradingData({ watchlist: true, holdings: true });
  const [detail, setDetail] = useState(null);
  const [history, setHistory] = useState(null);
  const [period, setPeriod] = useState("1M");
  const [error, setError] = useState("");
  const [chartError, setChartError] = useState(false);
  const [chartAttempt, setChartAttempt] = useState(0);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setDetail(null); setError(""); setActionError("");
    api.get("/api/stocks/" + encodeURIComponent(symbol)).then(({ data }) => { if (active) setDetail(data); })
      .catch(() => { if (active) setError("Unable to load this stock."); });
    return () => { active = false; };
  }, [symbol, version]);
  useEffect(() => {
    let active = true;
    setHistory(null); setChartError(false);
    stockHistory(symbol, period).then((data) => { if (active) setHistory(data); })
      .catch(() => { if (active) setChartError(true); });
    return () => { active = false; };
  }, [symbol, period, chartAttempt]);
  if (error) return <p role="alert">{error} <button onClick={refresh}>Retry</button></p>;
  if (!detail) return <p role="status">Loading stock…</p>;
  const i = detail.instrument, q = detail.quote;
  const saved = watchlist.some((w) => w.symbol === i.symbol);
  const owned = holdings.find((h) => h.symbol === i.symbol)?.qty || 0;
  async function toggle() {
    if (busy) return;
    setBusy(true); setActionError("");
    try { await changeWatchlist(i.symbol, !saved); }
    catch (err) { setActionError(err.response?.data?.error || "Unable to update watchlist."); }
    finally { setBusy(false); }
  }
  const candles = (history?.candles || []).filter((c) => Number.isFinite(c.closePaise) && Number.isFinite(Date.parse(c.timestamp)));
  const chart = { labels: candles.map((c) => new Date(c.timestamp).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })),
    datasets: [{ label: "Close (INR)", data: candles.map((c) => c.closePaise / 100),
      borderColor: "#17466F", backgroundColor: "#79AFC3", pointRadius: candles.length > 30 ? 0 : 3, tension: 0 }] };
  return <div className="finora-stock-workspace finora-stock-detail">
    <Link className="finora-back-link" to="/watchlist">← Back to watchlist</Link>
    <header className="finora-workspace-heading">
      <span className="finora-eyebrow">{i.symbol} · {i.exchange} · {i.currency}</span>
      <h1>{i.companyName}</h1><p>{i.assetType}</p>
    </header>
    <div className="finora-stock-detail-grid">
      <section className="finora-history-panel">
        <div className="finora-workspace-section-heading"><h2>Price history</h2><span>Closing prices</span></div>
        <div className="finora-periods" aria-label="Chart period">
          {periods.map((p) => <button key={p} type="button" aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}
        </div>
        {chartError ? <p role="alert">Price history is unavailable. <button onClick={() => setChartAttempt(chartAttempt + 1)}>Retry</button></p> :
          !history ? <p role="status">Loading price history…</p> : !candles.length ? <p>No candles available for this period.</p> : <>
            <div className="finora-history-chart" role="img" aria-label={i.symbol + " closing price history"}>
              <Line data={chart} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
                scales: { y: { ticks: { callback: (v) => "₹" + Number(v).toLocaleString("en-IN") } } } }} />
            </div>
            <p className="finora-history-source">{history.provider === "demo" ? "Simulated history · " : ""}{history.source || "Source unavailable"} · {history.frequency} · Latest {marketTime(history.latestTimestamp)}</p>
          </>}
      </section>
      <aside className="finora-quote-panel">
        <span className="finora-eyebrow">Available quote</span>
        <strong className="finora-detail-price">{money(q?.pricePaise)}</strong>
        <div><span className="finora-detail-label">Daily change</span><QuoteChange quote={q} /></div>
        <QuoteSource quote={q} />
        {dataError && <p role="alert">{dataError} <button onClick={refresh}>Retry</button></p>}
        <div className="finora-detail-actions">
          <button className="finora-stock-primary" disabled={!q?.tradeable} onClick={() => openTrade(i.symbol, "BUY", q)}>Buy</button>
          <button disabled={!q?.tradeable || !owned || loading} onClick={() => openTrade(i.symbol, "SELL", q)}>Sell</button>
          <button disabled={busy || loading || !!dataError} onClick={toggle}>{saved ? "Remove from watchlist" : "Add to watchlist"}</button>
        </div>
        {owned > 0 && <p className="finora-detail-label">Owned shares · {owned}</p>}
        {actionError && <p role="alert">{actionError}</p>}
        {!q?.tradeable && <p className="finora-detail-label">Trading requires an available, valid quote.</p>}
      </aside>
    </div>
  </div>;
}
