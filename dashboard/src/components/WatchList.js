import React, { useContext, useState } from "react";
import GeneralContext from "./GeneralContext";
import { DoughnutChart } from "./DoughnoutChart";
import { money } from "../trading/format";

export default function WatchList() {
  const { quotes, holdings, error, openTrade, refresh } = useContext(GeneralContext);
  const [search, setSearch] = useState("");
  const visible = quotes.filter((quote) => (quote.symbol + " " + quote.name).toLowerCase().includes(search.toLowerCase()));
  const data = { labels: quotes.map((q) => q.symbol), datasets: [{ label: "Demo price",
    data: quotes.map((q) => q.pricePaise / 100), backgroundColor: ["#79AFC3", "#17466F", "#DCEBFA", "#F0A47D"] }] };
  return <div className="watchlist-container">
    <div className="search-container">
      <input aria-label="Search demo stocks" placeholder="Search demo stocks" className="search" value={search} onChange={(e) => setSearch(e.target.value)} />
    </div>
    {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {!quotes.length && !error && <p role="status">Loading quotes…</p>}
    <ul className="list">{visible.map((quote) => {
      const owned = holdings.find((h) => h.symbol === quote.symbol)?.qty || 0;
      return <li key={quote.symbol}><div className="item">
        <span>{quote.symbol}</span><span>{money(quote.pricePaise)}</span>
      </div><div className="finora-watch-actions">
        <button type="button" onClick={() => openTrade(quote.symbol, "BUY")}>Buy</button>
        {owned > 0 && <button type="button" onClick={() => openTrade(quote.symbol, "SELL")}>Sell</button>}
      </div></li>;
    })}</ul>
    {!visible.length && quotes.length > 0 && <p>No matching stocks.</p>}
    {quotes.length > 0 && <DoughnutChart data={data} />}
  </div>;
}
