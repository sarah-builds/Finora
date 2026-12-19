import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import BookmarkBorder from "@mui/icons-material/BookmarkBorder";
import { useTradingData } from "./GeneralContext";
import QuoteSource from "./QuoteSource";
import QuoteChange from "./QuoteChange";
import StockTrend from "./StockTrend";
import { api } from "../api";
import { money } from "../trading/format";
import "./stock-workspace.css";

export default function WatchList() {
  const { search: query, key: locationKey } = useLocation();
  const searchInput = useRef(null);
  const { watchlist, holdings, dataStatus, error, loading, openTrade, refresh, changeWatchlist } =
    useTradingData({ watchlist: true, holdings: true });
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [quotes, setQuotes] = useState({});
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (new URLSearchParams(query).get("search") === "1") searchInput.current?.focus();
  }, [query, locationKey]);
  useEffect(() => {
    const term = search.trim();
    setResults([]); setQuotes({}); setSearchError("");
    if (!term) { setSearching(false); return; }
    let active = true;
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      api.get("/api/stocks", { params: { q: term, limit: 10 }, signal: controller.signal })
        .then(({ data }) => {
          if (!active) return;
          const instruments = data.instruments || [];
          setResults(instruments); setSearching(false);
          if (!instruments.length) return;
          api.get("/api/quotes", { params: { symbols: instruments.map((i) => i.symbol).join(",") }, signal: controller.signal })
            .then(({ data: prices }) => {
              if (active && Array.isArray(prices)) setQuotes(Object.fromEntries(prices.map((q) => [q.symbol, q])));
            }).catch(() => {});
        })
        .catch(() => { if (active) { setSearchError("Search is unavailable or the query is invalid."); setSearching(false); } });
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
  return <div className="finora-stock-workspace">
    <header className="finora-workspace-heading">
      <span className="finora-eyebrow">Stock discovery</span>
      <h1>Personal Watchlist</h1>
      <p>Find stocks and track the quotes that matter to your paper portfolio.</p>
    </header>
    <section className="finora-stock-search-panel">
      <label htmlFor="stock-search">Find a stock</label>
      <div className="finora-stock-search-input">
        <SearchOutlined fontSize="small" aria-hidden="true" />
        <input ref={searchInput} id="stock-search" placeholder="Search by company name or symbol" value={search}
          onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
        {search && <button type="button" onClick={() => { setSearch(""); searchInput.current?.focus(); }}>Clear</button>}
      </div>
      {search.trim() && <div className="finora-stock-suggestions" aria-label="Stock search suggestions">
        {searching ? <p role="status">Searching…</p> : searchError ? <p role="alert">{searchError}</p> :
          !results.length ? <p>No matching stocks.</p> : results.map((i) => <div className="finora-suggestion-row" key={i.symbol}>
            <Link to={"/stocks/" + encodeURIComponent(i.symbol)} onClick={() => setSearch("")}>
              <strong>{i.symbol}</strong><small>{i.companyName}</small>
            </Link>
            <div><strong>{money(quotes[i.symbol]?.pricePaise)}</strong>{quotes[i.symbol] && <>
              <QuoteChange quote={quotes[i.symbol]} /><QuoteSource quote={quotes[i.symbol]} />
            </>}</div>
            <button type="button" disabled={!!busy || dataStatus.watchlist !== "ready"} onClick={() => toggle(i.symbol, !saved.has(i.symbol))}>
              {saved.has(i.symbol) ? "Remove" : "Add"}
            </button>
          </div>)}
      </div>}
    </section>
    {actionError && <p role="alert">{actionError}</p>}
    {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    <section className="finora-saved-panel" aria-labelledby="saved-heading">
      <div className="finora-workspace-section-heading"><h2 id="saved-heading">Saved stocks</h2><span>{watchlist.length} stocks</span></div>
      {loading && !watchlist.length && <p role="status">Loading watchlist…</p>}
      {!loading && !error && !watchlist.length && <div className="finora-stock-empty">
        <BookmarkBorder aria-hidden="true" />
        <h3>Your watchlist is empty</h3><p>Search for a company or symbol to add your first stock.</p>
        <button type="button" onClick={() => searchInput.current?.focus()}>Search stocks</button>
      </div>}
      <ul className="finora-stock-rows">{watchlist.map(({ symbol, instrument: i, quote }) => {
        const owned = holdings.find((h) => h.symbol === symbol)?.qty || 0;
        return <li className="finora-stock-row" key={symbol}>
          <Link className="finora-stock-name" to={"/stocks/" + encodeURIComponent(symbol)}>
            <strong>{symbol}</strong><small>{i?.companyName || symbol}</small>
          </Link>
          <div className="finora-stock-quote"><strong>{money(quote?.pricePaise)}</strong><QuoteChange quote={quote} />
            <QuoteSource quote={quote} /></div>
          <StockTrend symbol={symbol} />
          <div className="finora-stock-row-actions">
            <button className="finora-stock-primary" disabled={!quote?.tradeable} onClick={() => openTrade(symbol, "BUY", quote)}>Buy</button>
            {owned > 0 && <button disabled={!quote?.tradeable} onClick={() => openTrade(symbol, "SELL", quote)}>Sell</button>}
            <button disabled={!!busy || dataStatus.watchlist !== "ready"} onClick={() => toggle(symbol, false)}>Remove</button>
          </div>
        </li>;
      })}</ul>
    </section>
  </div>;
}
