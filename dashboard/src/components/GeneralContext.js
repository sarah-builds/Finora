import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import BuyActionWindow from "./BuyActionWindow";

const GeneralContext = React.createContext(null);
export function GeneralContextProvider({ children }) {
  const [quotes, setQuotes] = useState([]);
  const [holdings, setHoldings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [trade, setTrade] = useState(null);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.get("/api/quotes"), api.get("/allholdings")]).then(([q, h]) => {
      if (active) { setQuotes(q.data); setHoldings(h.data); setError(""); }
    }).catch(() => { if (active) setError("Unable to load demo quotes or holdings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);
  const openTrade = (symbol, mode) => setTrade({ symbol, mode });
  const quote = trade && quotes.find((item) => item.symbol === trade.symbol);
  const holding = trade && holdings.find((item) => item.symbol === trade.symbol);
  return <GeneralContext.Provider value={{ quotes, holdings, error, loading, version, refresh, openTrade }}>
    {children}
    {trade && quote && <BuyActionWindow key={trade.symbol + trade.mode} quote={quote} mode={trade.mode}
      owned={holding?.qty || 0} onClose={() => setTrade(null)} onRejected={refresh}
      onComplete={() => { setTrade(null); refresh(); }} />}
  </GeneralContext.Provider>;
}
export default GeneralContext;
