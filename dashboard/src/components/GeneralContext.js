import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import BuyActionWindow from "./BuyActionWindow";

const GeneralContext = React.createContext(null);
export function GeneralContextProvider({ children }) {
  const [watchlist, setWatchlist] = useState([]);
  const [holdings, setHoldings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [trade, setTrade] = useState(null);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.get("/api/watchlist"), api.get("/allholdings")]).then(([w, h]) => {
      if (active) { setWatchlist(w.data.items); setHoldings(h.data); setError(""); }
    }).catch(() => { if (active) setError("Unable to load your watchlist or holdings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);
  async function changeWatchlist(symbol, add) {
    if (add) await api.post("/api/watchlist", { symbol });
    else await api.delete("/api/watchlist/" + encodeURIComponent(symbol));
    refresh();
  }
  function openTrade(symbol, mode, suppliedQuote) {
    const quote = suppliedQuote || watchlist.find((w) => w.symbol === symbol)?.quote ||
      holdings.find((h) => h.symbol === symbol)?.quote;
    if (quote?.tradeable) setTrade({ symbol, mode, quote });
  }
  const holding = trade && holdings.find((item) => item.symbol === trade.symbol);
  return <GeneralContext.Provider value={{ watchlist, holdings, error, loading, version, refresh, openTrade, changeWatchlist }}>
    {children}
    {trade && <BuyActionWindow key={trade.symbol + trade.mode} quote={trade.quote} mode={trade.mode}
      owned={holding?.qty || 0} onClose={() => setTrade(null)} onRejected={refresh}
      onComplete={() => { setTrade(null); refresh(); }} />}
  </GeneralContext.Provider>;
}
export default GeneralContext;
