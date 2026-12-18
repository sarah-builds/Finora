import React, { useContext } from "react";
import GeneralContext from "./GeneralContext";
import { money } from "../trading/format";
import { VerticalGraph } from "./VerticalGraph";
import QuoteSource from "./QuoteSource";

export default function Holdings() {
  const { holdings, error, loading, openTrade, refresh } = useContext(GeneralContext);
  const complete = holdings.every((h) => h.currentValuePaise != null && h.costBasisPaise != null);
  const data = { labels: holdings.map((h) => h.symbol || h.name), datasets: [{
    label: "Indicative value", data: holdings.map((h) => (h.currentValuePaise || 0) / 100), backgroundColor: "#79AFC3",
  }] };
  return <>
    <h3 className="title">Holdings ({holdings.length})</h3>
    {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {loading && !holdings.length && <p role="status">Loading holdings…</p>}
    {!loading && !holdings.length && !error && <p>No holdings yet. Buy a demo stock from the watchlist to get started.</p>}
    {holdings.length > 0 && <div className="order-table finora-data-table"><table>
      <thead><tr><th>Stock</th><th>Qty.</th><th>Avg. cost</th><th>Indicative price</th><th>Invested</th><th>Value</th><th>Unrealized P&L</th><th>Return</th><th>Action</th></tr></thead>
      <tbody>{holdings.map((h) => <tr key={h._id}>
        <td>{h.name}<small>{h.symbol || "Unmapped"}</small></td><td>{h.qty}</td>
        <td>{money(h.costBasisPaise == null ? null : h.avg * 100)}</td><td>{money(h.pricePaise)}<QuoteSource quote={h.quote} /></td>
        <td>{money(h.costBasisPaise)}</td><td>{money(h.currentValuePaise)}</td>
        <td className={h.unrealizedPnlPaise >= 0 ? "profit" : "loss"}>{money(h.unrealizedPnlPaise)}</td>
        <td>{h.returnPercent == null ? "—" : h.returnPercent.toFixed(2) + "%"}</td><td>
          {h.costBasisPaise != null && h.quote?.tradeable && <button onClick={() => openTrade(h.symbol, "SELL", h.quote)}>Sell</button>}
        </td>
      </tr>)}</tbody>
    </table></div>}
    {holdings.length > 0 && (complete ? <VerticalGraph data={data} /> :
      <p role="alert">Some holdings lack valid quotes. Portfolio totals are unavailable.</p>)}
  </>;
}
