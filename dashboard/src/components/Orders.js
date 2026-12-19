import React, { useContext, useEffect, useState } from "react";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money, dateTime } from "../trading/format";

export default function Orders() {
  const { version } = useContext(GeneralContext);
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [moreError, setMoreError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  useEffect(() => {
    let active = true;
    setStatus("loading"); setMoreError("");
    api.get("/api/orders").then(({ data }) => { if (active) { setOrders(data); setHasMore(data.length === 100); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [version, attempt]);
  async function loadMore() {
    if (loadingMore || !orders.length) return;
    setLoadingMore(true); setMoreError("");
    try {
      const { data } = await api.get("/api/orders", { params: { cursor: orders[orders.length - 1]._id } });
      setOrders((current) => [...current, ...data]);
      setHasMore(data.length === 100);
    } catch { setMoreError("Unable to load earlier orders."); }
    finally { setLoadingMore(false); }
  }
  if (status === "loading") return <p role="status">Loading orders…</p>;
  if (status === "error") return <p role="alert">Unable to load orders. <button onClick={() => setAttempt(attempt + 1)}>Retry</button></p>;
  return <><h3 className="title">Orders ({orders.length})</h3>
    {!orders.length ? <p>No orders yet. Place a simulated trade from the watchlist.</p> :
    <div className="order-table finora-data-table"><table>
      <thead><tr><th>Stock</th><th>Side</th><th>Quantity</th><th>Price</th><th>Value</th><th>Status</th><th>Time</th><th>Realized P&L</th></tr></thead>
      <tbody>{orders.map((o) => <tr key={o._id}><td>{o.name}<small>{o.symbol}</small></td><td>{o.mode}</td>
        <td>{o.qty}</td><td>{o.pricePaise != null ? money(o.pricePaise) : "₹" + (o.price ?? "—")}</td>
        <td>{o.totalPaise != null ? money(o.totalPaise) : "—"}</td><td>{o.status || "Legacy"}{o.rejectionReason && <small>{o.rejectionReason}</small>}</td>
        <td>{dateTime(o.executedAt || o.createdAt)}</td><td>{o.realizedPnlPaise != null ? money(o.realizedPnlPaise) : "—"}</td>
      </tr>)}</tbody>
    </table></div>}
    {hasMore && <button disabled={loadingMore} onClick={loadMore}>
      {loadingMore ? "Loading…" : "Load earlier orders"}</button>}
    {moreError && <p role="alert">{moreError}</p>}</>;
}
