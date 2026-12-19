import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "../api";
import BuyActionWindow from "./BuyActionWindow";

const GeneralContext = React.createContext(null);
const idle = { watchlist: "idle", holdings: "idle" };

export function GeneralContextProvider({ children }) {
  const [data, setData] = useState({ watchlist: [], holdings: [] });
  const [dataStatus, setDataStatus] = useState(idle);
  const [version, setVersion] = useState(0);
  const [trade, setTrade] = useState(null);
  const generation = useRef(0);
  const loaded = useRef({});
  const pending = useRef({});

  const refresh = useCallback(() => {
    generation.current += 1;
    setVersion(generation.current);
    setDataStatus(idle);
    window.dispatchEvent(new Event("finora-wallet-changed"));
  }, []);

  const loadData = useCallback((kind) => {
    const current = generation.current;
    if (loaded.current[kind] === current || pending.current[kind] === current) return;
    pending.current[kind] = current;
    setDataStatus((status) => ({ ...status, [kind]: "loading" }));
    const path = kind === "watchlist" ? "/api/watchlist" : "/allholdings";
    api.get(path).then((response) => {
      if (generation.current !== current) return;
      loaded.current[kind] = current;
      setData((value) => ({ ...value, [kind]: kind === "watchlist" ? response.data.items : response.data }));
      setDataStatus((status) => ({ ...status, [kind]: "ready" }));
    }).catch(() => {
      if (generation.current === current) setDataStatus((status) => ({ ...status, [kind]: "error" }));
    }).finally(() => {
      if (pending.current[kind] === current) delete pending.current[kind];
    });
  }, []);

  async function changeWatchlist(symbol, add) {
    if (add) await api.post("/api/watchlist", { symbol });
    else await api.delete("/api/watchlist/" + encodeURIComponent(symbol));
    refresh();
  }
  function openTrade(symbol, mode, suppliedQuote) {
    const quote = suppliedQuote || data.watchlist.find((w) => w.symbol === symbol)?.quote ||
      data.holdings.find((h) => h.symbol === symbol)?.quote;
    if (quote?.tradeable) setTrade({ symbol, mode, quote });
  }
  const holding = trade && data.holdings.find((item) => item.symbol === trade.symbol);
  return <GeneralContext.Provider value={{ ...data, dataStatus, loadData, version, refresh, openTrade, changeWatchlist }}>
    {children}
    {trade && <BuyActionWindow key={trade.symbol + trade.mode} quote={trade.quote} mode={trade.mode}
      owned={holding?.qty || 0} onClose={() => setTrade(null)} onRejected={refresh}
      onComplete={() => { setTrade(null); refresh(); }} />}
  </GeneralContext.Provider>;
}

// Pages request only the data they use. Requests are shared within each refresh generation.
export function useTradingData({ watchlist = false, holdings = false } = {}) {
  const context = useContext(GeneralContext);
  const { loadData, version, dataStatus } = context;
  useEffect(() => {
    if (watchlist) loadData("watchlist");
    if (holdings) loadData("holdings");
  }, [watchlist, holdings, loadData, version]);
  const statuses = [watchlist && dataStatus.watchlist, holdings && dataStatus.holdings].filter(Boolean);
  return { ...context, loading: statuses.some((status) => status === "idle" || status === "loading"),
    error: statuses.includes("error") ? "Unable to load trading data." : "" };
}
export default GeneralContext;
