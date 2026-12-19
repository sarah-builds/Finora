import React, { useState } from "react";
import { Activity, Check, Plus, Search, TrendingDown, TrendingUp, Wallet, X, Bookmark } from "lucide-react";
import "./product-showcase.css";

const quotes = [
  { symbol: "INFY", company: "Infosys", price: 1542.30, change: 1.24 },
  { symbol: "TCS", company: "Tata Consultancy Services", price: 3864.50, change: -0.68 },
  { symbol: "HDFCBANK", company: "HDFC Bank", price: 1628.75, change: 0.92 },
  { symbol: "RELIANCE", company: "Reliance Industries", price: 2941.10, change: -0.35 },
];
const priceFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
const features = [
  { icon: Bookmark, title: "Smart Watchlists", description: "Keep your favourite stocks organised and track their available market data." },
  { icon: Wallet, title: "Simulated Trading", description: "Practise buying and selling stocks with virtual funds." },
  { icon: Activity, title: "Portfolio Insights", description: "Understand your holdings, returns and investment allocation." },
];

function QuoteChange({ change }) {
  const Direction = change >= 0 ? TrendingUp : TrendingDown;
  return <span className={"finora-preview-change " + (change >= 0 ? "positive" : "negative")}>
    <Direction size={14} aria-hidden="true" /> {change >= 0 ? "+" : ""}{change.toFixed(2)}%
  </span>;
}

export function WatchlistPreview() {
  const [symbols, setSymbols] = useState(["INFY", "TCS"]);
  const [search, setSearch] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const term = search.trim().toLowerCase();
  const results = term ? quotes.filter(({ symbol, company }) =>
    symbol.toLowerCase().includes(term) || company.toLowerCase().includes(term)) : [];
  function add(quote) {
    setSymbols((current) => current.includes(quote.symbol) ? current : [...current, quote.symbol]);
    setSearch("");
    setAnnouncement(quote.symbol + " added to the preview watchlist.");
  }
  function remove(symbol) {
    setSymbols((current) => current.filter((item) => item !== symbol));
    setAnnouncement(symbol + " removed from the preview watchlist.");
  }

  return <div className="finora-preview-panel">
    <div className="finora-preview-window-head">
      <div className="finora-preview-title"><span className="finora-preview-icon"><Bookmark size={19} aria-hidden="true" /></span>
        <div><h3>Personal Watchlist</h3><span>Stock workspace</span></div>
      </div>
      <span className="finora-preview-badge">Demo data</span>
    </div>
    <div className="finora-preview-body">
      <label className="finora-preview-search-label" htmlFor="preview-stock-search">Find a stock</label>
      <div className="finora-preview-search">
        <Search size={18} aria-hidden="true" />
        <input id="preview-stock-search" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Search company or symbol" autoComplete="off" />
        {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={16} aria-hidden="true" /></button>}
      </div>
      {term && <div className="finora-preview-results" aria-label="Search results">
        {results.length ? results.map((quote) => {
          const saved = symbols.includes(quote.symbol);
          return <div className="finora-preview-result" key={quote.symbol}>
            <span><strong>{quote.symbol}</strong><small>{quote.company}</small></span>
            <button type="button" disabled={saved} onClick={() => add(quote)}
              aria-label={saved ? quote.symbol + " already saved" : "Add " + quote.symbol + " to preview watchlist"}>
              {saved ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
              {saved ? "Saved" : "Add"}
            </button>
          </div>;
        }) : <p>No matching demo stocks.</p>}
      </div>}
      <div className="finora-preview-table-heading" aria-hidden="true"><span>Stock</span><span>Price / daily change</span></div>
      {symbols.length ? <ul className="finora-preview-quotes">
        {symbols.map((symbol) => {
          const quote = quotes.find((item) => item.symbol === symbol);
          return <li key={symbol}>
            <div className="finora-preview-company"><strong>{symbol}</strong><span>{quote.company}</span></div>
            <div className="finora-preview-value"><strong>{priceFormat.format(quote.price)}</strong><QuoteChange change={quote.change} /></div>
            <button className="finora-preview-remove" type="button" onClick={() => remove(symbol)}
              aria-label={"Remove " + symbol + " from preview watchlist"}><X size={15} aria-hidden="true" /></button>
          </li>;
        })}
      </ul> : <p className="finora-preview-empty">Search to add a demo stock.</p>}
      <p className="finora-preview-note">Illustrative quotes in INR. Changes stay in this preview.</p>
      <span className="finora-preview-announcement" role="status">{announcement}</span>
    </div>
  </div>;
}

export default function ProductShowcase() {
  return <section className="finora-showcase" aria-labelledby="showcase-heading">
    <div className="finora-showcase-heading">
      <h2 id="showcase-heading">Everything you need to practise investing</h2>
      <p>A simple platform to explore stocks, simulate trades and understand your portfolio.</p>
    </div>
    <div className="finora-showcase-layout">
      <WatchlistPreview />
      <div className="finora-showcase-features">
        {features.map(({ icon: Icon, title, description }, index) => <div className="finora-showcase-feature" key={title}>
          <span className="finora-feature-icon"><Icon size={21} aria-hidden="true" /></span>
          <div><span className="finora-feature-number">0{index + 1}</span><h3>{title}</h3><p>{description}</p></div>
        </div>)}
      </div>
    </div>
  </section>;
}
