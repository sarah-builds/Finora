import React, { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money, dateTime } from "../trading/format";
import "./holdings-orders.css";

const filters = ["All", "Buy", "Sell", "Executed"];
const pageSize = 100;
const matches = (order, filter) => filter === "All" ||
  (filter === "Executed" ? order.status === "EXECUTED" : order.mode === filter.toUpperCase());
const side = (mode) => mode === "BUY" ? "Buy" : mode === "SELL" ? "Sell" : mode || "—";

export default function Orders() {
  const { version } = useContext(GeneralContext);
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("All");
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [moreError, setMoreError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    let active = true;
    setStatus("loading"); setOrders([]); setHasMore(false); setMoreError(""); setLoadingMore(false);
    async function load() {
      try {
        let cursor;
        const rows = [];
        let more;
        do {
          const { data } = await api.get("/api/orders", cursor ? { params: { cursor } } : undefined);
          if (!active) return;
          rows.push(...data);
          more = data.length === pageSize;
          const next = data[data.length - 1]?._id;
          if (more && (!next || next === cursor)) throw new Error("Invalid order cursor");
          cursor = next;
          // Filtered views search every page, including older records.
        } while (more && filter !== "All");
        setOrders(rows); setHasMore(more && filter === "All"); setStatus("ready");
      } catch { if (active && generation.current === current) setStatus("error"); }
    }
    load();
    return () => { active = false; };
  }, [version, attempt, filter]);

  async function loadMore() {
    if (loadingMore || !orders.length) return;
    const current = generation.current;
    setLoadingMore(true); setMoreError("");
    try {
      const { data } = await api.get("/api/orders", { params: { cursor: orders[orders.length - 1]._id } });
      if (current !== generation.current) return;
      if (data.length === pageSize && data[data.length - 1]?._id === orders[orders.length - 1]._id) {
        throw new Error("Invalid order cursor");
      }
      setOrders((previous) => [...previous, ...data]);
      setHasMore(data.length === pageSize);
    } catch { if (current === generation.current) setMoreError("Unable to load earlier orders."); }
    finally { if (current === generation.current) setLoadingMore(false); }
  }

  const visible = orders.filter((order) => matches(order, filter));
  return <section className="finora-records">
    <header className="finora-overview-heading"><div><span className="finora-eyebrow">Trading history</span>
      <h1>Orders ({visible.length})</h1><p>Review your simulated order records.</p></div></header>
    <div className="finora-order-filters" role="group" aria-label="Filter orders">
      {filters.map((item) => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}
    </div>
    {status === "loading" && <p role="status">Loading orders…</p>}
    {status === "error" && <p role="alert">Unable to load orders. <button onClick={() => setAttempt((n) => n + 1)}>Retry</button></p>}
    {status === "ready" && !visible.length && <div className="finora-empty-state">
      <p>{filter === "All" ? "No orders yet." : "No orders match this filter."}</p>
      {filter === "All" && <Link className="finora-button finora-button--secondary" to="/watchlist">Explore watchlist</Link>}
    </div>}
    {status === "ready" && visible.length > 0 && <div className="finora-data-table finora-record-table"><table>
      <caption className="finora-record-caption">Order history</caption>
      <thead><tr><th scope="col">Stock</th><th scope="col">Side</th><th scope="col">Quantity</th>
        <th scope="col">Execution price</th><th scope="col">Total amount</th><th scope="col">Status</th>
        <th scope="col">Execution time</th><th scope="col">Realised P&L</th></tr></thead>
      <tbody>{visible.map((o) => <tr key={o._id}>
        <td data-label="Stock"><b>{o.name || o.symbol || "—"}</b>{o.name && <small>{o.symbol || "—"}</small>}</td>
        <td data-label="Side"><span className={"finora-order-side " + (o.mode === "BUY" ? "buy" : o.mode === "SELL" ? "sell" : "")}>{side(o.mode)}</span></td>
        <td data-label="Quantity" className="record-number">{o.qty ?? "—"}</td>
        <td data-label="Execution price" className="record-number">{o.status === "EXECUTED" ? money(o.pricePaise ?? (Number.isFinite(o.price) ? o.price * 100 : null)) : "—"}</td>
        <td data-label="Total amount" className="record-number">{money(o.totalPaise)}</td>
        <td data-label="Status">{o.status || "Not recorded"}{o.rejectionReason && <small>{o.rejectionReason}</small>}</td>
        <td data-label="Execution time">{o.executedAt ? dateTime(o.executedAt) : "—"}
          {!o.executedAt && o.createdAt && <small>Created {dateTime(o.createdAt)}</small>}</td>
        <td data-label="Realised P&L" className={"record-number " + (o.mode === "SELL" && o.status === "EXECUTED" && o.realizedPnlPaise != null ? o.realizedPnlPaise < 0 ? "loss" : "profit" : "")}>
          {o.mode === "SELL" && o.status === "EXECUTED" ? money(o.realizedPnlPaise) : "—"}</td>
      </tr>)}</tbody>
    </table></div>}
    {status === "ready" && hasMore && <button className="finora-button finora-button--secondary finora-load-orders" disabled={loadingMore} onClick={loadMore}>
      {loadingMore ? "Loading…" : "Load earlier orders"}</button>}
    {moreError && <p role="alert">{moreError}</p>}
  </section>;
}

