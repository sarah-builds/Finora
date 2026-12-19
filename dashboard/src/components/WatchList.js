import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTradingData } from "./GeneralContext";
import QuoteSource from "./QuoteSource";
import { api } from "../api";
import { money } from "../trading/format";

export default function WatchList() {
  const { watchlist, holdings, error, loading, openTrade, refresh, changeWatchlist } =
    useTradingData({ watchlist: true, holdings: true });
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    const term = search.trim();
    if (!term) { setResults([]); setSearchError(""); setSearching(false); return; }
    let active = true;
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      api.get("/api/stocks", { params: { q: term, limit: 10 }, signal: controller.signal })
        .then(({ data }) => { if (active) { setResults(data.instruments); setSearchError(""); } })
        .catch(() => { if (active) { setResults([]); setSearchError("Search is unavailable or the query is invalid."); } })
        .finally(() => { if (active) setSearching(false); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [search]);
  async function toggle(symbol, add) {
    if (busy) return;
    setBusy(symbol); setActionError("");
    try { await changeWatchlist(symbol, add); }
    catch (err) { setActionError(err.response?.data?.error || "Unable to update watchlist."); }
    finally { setBusy(""); }
  }
  const saved = new Set(watchlist.map((w) => w.symbol));
  return <section className="watchlist-container finora-watchlist">
    <h2>Personal Watchlist</h2>
    <label htmlFor="stock-search">Find a stock</label>
    <input id="stock-search" className="finora-search" placeholder="Company or symbol" value={search} onChange={(e) => setSearch(e.target.value)} />
    {actionError && <p role="alert">{actionError}</p>}
    {search.trim() && <div className="finora-search-results">
      {searching ? <p role="status">Searching…</p> : searchError ? <p role="alert">{searchError}</p> :
        !results.length ? <p>No matching stocks.</p> : results.map((i) => <div key={i.symbol}>
          <Link to={"/stocks/" + encodeURIComponent(i.symbol)} onClick={() => setSearch("")}>{i.companyName} · {i.symbol}</Link>
          <button disabled={!!busy} onClick={() => toggle(i.symbol, !saved.has(i.symbol))}>{saved.has(i.symbol) ? "Remove" : "Add"}</button>
        </div>)}
    </div>}
    {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {loading && !watchlist.length && <p role="status">Loading watchlist…</p>}
    {!loading && !error && !watchlist.length && <p>Your watchlist is empty. Search to add a stock.</p>}
    <ul className="finora-watch-items">{watchlist.map(({ symbol, instrument: i, quote }) => {
      const owned = holdings.find((h) => h.symbol === symbol)?.qty || 0;
      return <li key={symbol}>
        <Link to={"/stocks/" + encodeURIComponent(symbol)}>{symbol} · {i?.companyName}</Link>
        <strong>{money(quote?.pricePaise)}</strong>
        <span>{quote?.changePercent == null ? "Change unavailable" : money(quote.changePaise) + " · " + quote.changePercent.toFixed(2) + "%"}</span>
        <QuoteSource quote={quote} />
        <div className="finora-watch-actions">
          <button disabled={!quote?.tradeable} onClick={() => openTrade(symbol, "BUY", quote)}>Buy</button>
          {owned > 0 && <button disabled={!quote?.tradeable} onClick={() => openTrade(symbol, "SELL", quote)}>Sell</button>}
          <button disabled={!!busy} onClick={() => toggle(symbol, false)}>Remove</button>
        </div>
      </li>;
    })}</ul>
  </section>;
}
