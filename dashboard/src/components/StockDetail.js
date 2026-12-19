import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Line } from "react-chartjs-2";
import { api } from "../api";
import { useTradingData } from "./GeneralContext";
import QuoteSource from "./QuoteSource";
import { money } from "../trading/format";

const historyCache = new Map();
function candles(symbol, period) {
  const key = symbol + ":" + period;
  const cached = historyCache.get(key);
  if (cached && Date.now() - cached.at < 60000) return cached.promise;
  const promise = api.get("/api/stocks/" + encodeURIComponent(symbol) + "/candles", { params: { period } })
    .then((r) => r.data).catch((e) => { historyCache.delete(key); throw e; });
  historyCache.set(key, { at: Date.now(), promise });
  return promise;
}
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
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setDetail(null); setError("");
    api.get("/api/stocks/" + encodeURIComponent(symbol)).then(({ data }) => { if (active) setDetail(data); })
      .catch(() => { if (active) setError("Unable to load this stock."); });
    return () => { active = false; };
  }, [symbol, version]);
  useEffect(() => {
    let active = true;
    setHistory(null); setChartError(false);
    candles(symbol, period).then((data) => { if (active) setHistory(data); })
      .catch(() => { if (active) setChartError(true); });
    return () => { active = false; };
  }, [symbol, period]);
  if (error) return <p role="alert">{error}</p>;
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
  const chart = history && { labels: history.candles.map((c) => new Date(c.timestamp).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })),
    datasets: [{ label: "Daily close (INR)", data: history.candles.map((c) => c.closePaise / 100),
      borderColor: "#17466F", backgroundColor: "#79AFC3", pointRadius: 3 }] };
  return <div className="finora-stock-detail">
    <h2>{i.companyName}</h2><p>{i.symbol} · {i.exchange} · {i.assetType} · {i.currency}</p>
    <h3>{money(q?.pricePaise)}</h3>
    <p>{q?.changePercent == null ? "Daily change unavailable" : "Daily change " + money(q.changePaise) + " · " + q.changePercent.toFixed(2) + "%"}</p>
    <QuoteSource quote={q} />
    {dataError && <p role="alert">{dataError} <button onClick={refresh}>Retry</button></p>}
    <div className="finora-watch-actions">
      <button disabled={busy || loading || !!dataError} onClick={toggle}>{saved ? "Remove from watchlist" : "Add to watchlist"}</button>
      <button disabled={!q?.tradeable} onClick={() => openTrade(i.symbol, "BUY", q)}>Buy</button>
      {owned > 0 && <button disabled={!q?.tradeable} onClick={() => openTrade(i.symbol, "SELL", q)}>Sell</button>}
    </div>
    {actionError && <p role="alert">{actionError}</p>}
    <section className="finora-panel"><h3>Price history</h3>
      <div className="finora-watch-actions">{periods.map((p) => <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}</div>
      {chartError ? <p role="alert">Price history is unavailable.</p> : !history ? <p role="status">Loading candles…</p> :
        !history.candles.length ? <p>No candles available for this period.</p> : <>
          <p>{history.source} · {history.frequency} · Latest {history.latestTimestamp ? new Date(history.latestTimestamp).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</p>
          <Line data={chart} options={{ responsive: true }} />
        </>}
    </section>
  </div>;
}
