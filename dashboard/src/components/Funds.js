import React, { useContext, useEffect, useRef, useState } from "react";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money, dateTime } from "../trading/format";
import "./finance-pages.css";

const types = {
  INITIAL_CREDIT: { label: "Initial credit", direction: "credit" },
  BUY_DEBIT: { label: "Buy debit", direction: "debit" },
  SELL_CREDIT: { label: "Sell credit", direction: "credit" },
};

export default function Funds() {
  const { version } = useContext(GeneralContext);
  const [wallet, setWallet] = useState(null);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [walletStatus, setWalletStatus] = useState("loading");
  const [historyStatus, setHistoryStatus] = useState("loading");
  const [walletAttempt, setWalletAttempt] = useState(0);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [moreStatus, setMoreStatus] = useState("idle");
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    setWalletStatus("loading");
    api.get("/api/wallet").then(({ data }) => {
      if (active) { setWallet(data); setWalletStatus("ready"); }
    }).catch(() => { if (active) setWalletStatus("error"); });
    return () => { active = false; };
  }, [version, walletAttempt]);

  useEffect(() => {
    let active = true;
    generation.current += 1;
    setHistoryStatus("loading"); setMoreStatus("idle"); setRows([]); setCursor(null);
    api.get("/api/wallet/transactions").then(({ data }) => {
      if (active) { setRows(data.transactions); setCursor(data.nextCursor); setHistoryStatus("ready"); }
    }).catch(() => { if (active) setHistoryStatus("error"); });
    return () => { active = false; generation.current += 1; };
  }, [version, historyAttempt]);

  async function more() {
    if (!cursor || moreStatus === "loading") return;
    const current = generation.current;
    setMoreStatus("loading");
    try {
      const { data } = await api.get("/api/wallet/transactions", { params: { cursor } });
      if (current !== generation.current) return;
      if (data.nextCursor === cursor) throw new Error("Invalid transaction cursor");
      setRows((old) => [...old, ...data.transactions]); setCursor(data.nextCursor); setMoreStatus("idle");
    } catch { if (current === generation.current) setMoreStatus("error"); }
  }

  return <section className="finora-finance-page">
    <header className="finora-overview-heading"><div><span className="finora-eyebrow">Virtual funds</span>
      <h1>Virtual wallet</h1><p>Track the simulated funds used for your paper trades.</p></div></header>
    {walletStatus === "loading" && <p role="status">Loading virtual balance…</p>}
    {walletStatus === "error" && <p role="alert">Unable to load your virtual wallet. <button onClick={() => setWalletAttempt((n) => n + 1)}>Retry balance</button></p>}
    {walletStatus === "ready" && <div className="finora-wallet-overview">
      <div className="finora-wallet-balance"><span>Available virtual balance</span>
        <strong>{money(wallet.availableBalancePaise)}</strong><small>For simulated trades only</small></div>
      <div className="finora-wallet-totals">
        {[["Initial virtual credit", wallet.initialBalancePaise], ["Total buy debits", wallet.totalBuyPaise],
          ["Total sell credits", wallet.totalSellPaise]].map(([label, amount]) =>
          <div key={label}><span>{label}</span><strong>{money(amount)}</strong></div>)}
      </div>
    </div>}
    <section className="finora-finance-section">
      <div className="finora-finance-heading"><div><h2>Transaction history</h2><p>Virtual wallet credits and debits, newest first.</p></div></div>
      {historyStatus === "loading" && <p role="status">Loading transactions…</p>}
      {historyStatus === "error" && <p role="alert">Unable to load transactions. <button onClick={() => setHistoryAttempt((n) => n + 1)}>Retry history</button></p>}
      {historyStatus === "ready" && !rows.length && <p className="finora-empty-state">No wallet transactions recorded yet.</p>}
      {historyStatus === "ready" && rows.length > 0 && <div className="finora-data-table finora-wallet-table"><table>
        <caption className="finora-finance-caption">Wallet transactions</caption>
        <thead><tr><th scope="col">Type</th><th scope="col">Description</th><th scope="col">Amount</th><th scope="col">Balance after</th><th scope="col">Time</th></tr></thead>
        <tbody>{rows.map((row) => {
          const type = types[row.type];
          return <tr key={row._id}>
            <td data-label="Type"><span className={"finora-ledger-type " + (type?.direction || "")}>{type?.label || row.type || "Unknown"}</span></td>
            <td data-label="Description">{row.description || "—"}</td>
            <td data-label="Amount" className={"finora-ledger-amount " + (type?.direction || "")}>
              {type?.direction === "debit" ? "−" : type?.direction === "credit" ? "+" : ""}{money(row.amountPaise)}</td>
            <td data-label="Balance after" className="finora-ledger-amount">{money(row.balanceAfterPaise)}</td>
            <td data-label="Time">{dateTime(row.createdAt)}</td>
          </tr>;
        })}</tbody>
      </table></div>}
      {historyStatus === "ready" && cursor && <button className="finora-button finora-button--secondary finora-finance-more"
        disabled={moreStatus === "loading"} onClick={more}>{moreStatus === "loading" ? "Loading…" : "Load earlier transactions"}</button>}
      {moreStatus === "error" && <p role="alert">Unable to load earlier transactions. Try again.</p>}
    </section>
  </section>;
}
