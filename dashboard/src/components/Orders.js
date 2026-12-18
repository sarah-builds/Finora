import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    let active = true;
    api.get("/api/orders").then(({ data }) => { if (active) { setOrders(data); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, []);
  if (status === "loading") return <p role="status">Loading orders…</p>;
  if (status === "error") return <p role="alert">Unable to load orders. Please refresh to try again.</p>;
  if (!orders.length) return <div className="orders"><div className="no-orders">
    <p>You haven't placed any orders yet.</p><Link to="/" className="btn">Get started</Link>
  </div></div>;
  return <><h3 className="title">Orders ({orders.length})</h3><div className="order-table"><table>
    <thead><tr><th>Instrument</th><th>Side</th><th>Quantity</th><th>Price</th></tr></thead>
    <tbody>{orders.map((order) => <tr key={order._id}><td>{order.name}</td><td>{order.mode}</td><td>{order.qty}</td><td>{order.price}</td></tr>)}</tbody>
  </table></div></>;
}
