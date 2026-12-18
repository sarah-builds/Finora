import React, { useContext, useEffect, useState } from "react";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money, dateTime } from "../trading/format";

export default function Funds() {
  const { version } = useContext(GeneralContext);
  const [wallet, setWallet] = useState(null);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [moreBusy, setMoreBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    Promise.all([api.get("/api/wallet"), api.get("/api/wallet/transactions")]).then(([w, t]) => {
      if (active) { setWallet(w.data); setRows(t.data.transactions); setCursor(t.data.nextCursor); setLoading(false); }
    }).catch(() => { if (active) { setError("Unable to load your virtual wallet."); setLoading(false); } });
    return () => { active = false; };
  }, [version, attempt]);
  async function more() {
    if (!cursor || moreBusy) return;
    setMoreBusy(true);
    try {
      const { data } = await api.get("/api/wallet/transactions", { params: { cursor } });
      setRows((old) => [...old, ...data.transactions]); setCursor(data.nextCursor); setError("");
    } catch { setError("Unable to load more transactions."); }
    finally { setMoreBusy(false); }
  }
  if (loading) return <p role="status">Loading virtual wallet…</p>;
  return <><h3 className="title">Virtual wallet</h3><p>Simulated INR for paper trading. No real payments or transfers.</p>
    {error && <p role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p>}
    {wallet && <div className="finora-wallet-stats">{[
      ["Available balance", wallet.availableBalancePaise], ["Initial credit", wallet.initialBalancePaise],
      ["Total purchases", wallet.totalBuyPaise], ["Sale proceeds", wallet.totalSellPaise],
    ].map(([label, amount]) => <div className="finora-card" key={label}><span>{label}</span><strong>{money(amount)}</strong></div>)}</div>}
    <h3 className="title">Transaction history</h3>
    {!rows.length ? <p>No transactions yet.</p> : <div className="order-table finora-data-table"><table>
      <thead><tr><th>Type</th><th>Description</th><th>Amount</th><th>Balance after</th><th>Time</th></tr></thead>
      <tbody>{rows.map((t) => <tr key={t._id}><td>{t.type.replaceAll("_", " ")}</td><td>{t.description}</td>
        <td>{t.type === "BUY_DEBIT" ? "−" : "+"}{money(t.amountPaise)}</td><td>{money(t.balanceAfterPaise)}</td>
        <td>{dateTime(t.createdAt)}</td></tr>)}</tbody>
    </table></div>}
    {cursor && <button disabled={moreBusy} onClick={more}>{moreBusy ? "Loading…" : "Load more"}</button>}
  </>;
}
