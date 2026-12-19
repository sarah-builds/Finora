import React from "react";
import { Link } from "react-router-dom";
import { useTradingData } from "./GeneralContext";
import { money } from "../trading/format";
import QuoteSource from "./QuoteSource";
import "./holdings-orders.css";

function total(holdings, field) {
  return holdings.every((holding) => Number.isSafeInteger(holding[field]))
    ? holdings.reduce((sum, holding) => sum + holding[field], 0) : null;
}

const percent = (value) => Number.isFinite(value) ? value.toFixed(2) + "%" : "—";
const pnlClass = (value) => value == null ? "" : value < 0 ? "loss" : "profit";

export default function Holdings() {
  const { holdings, error, loading, openTrade, refresh } = useTradingData({ holdings: true });
  const invested = total(holdings, "costBasisPaise");
  const value = total(holdings, "currentValuePaise");
  const pnl = total(holdings, "unrealizedPnlPaise");
  const returns = invested > 0 && pnl != null ? pnl / invested * 100 : null;

  return <section className="finora-records">
    <header className="finora-overview-heading">
      <div><span className="finora-eyebrow">Portfolio</span>
        <h1>Holdings ({holdings.length})</h1><p>Review your positions and sell using virtual funds.</p></div>
    </header>
    {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
    {loading && !holdings.length && <p role="status">Loading holdings…</p>}
    {!loading && !holdings.length && !error && <div className="finora-empty-state">
      <p>No holdings yet. Explore stocks to make your first simulated trade.</p>
      <Link className="finora-button finora-button--secondary" to="/watchlist">Explore watchlist</Link>
    </div>}
    {holdings.length > 0 && !error && <>
      <div className="finora-record-summary" aria-label="Holdings summary">
        <div><span>Invested cost</span><strong>{money(invested)}</strong></div>
        <div><span>Market value</span><strong>{money(value)}</strong></div>
        <div><span>Unrealised P&L</span><strong className={pnlClass(pnl)}>{money(pnl)}</strong></div>
        <div><span>Return</span><strong className={pnlClass(returns)}>{percent(returns)}</strong></div>
      </div>
      {value == null && <p role="status">Some quotes are unavailable. Affected values and returns are shown as —.</p>}
      <div className="finora-data-table finora-record-table"><table>
        <caption className="finora-record-caption">Your holdings</caption>
        <thead><tr>
          <th scope="col">Stock</th><th scope="col">Quantity</th><th scope="col">Avg. purchase</th>
          <th scope="col">Current quote</th><th scope="col">Invested cost</th><th scope="col">Market value</th>
          <th scope="col">Unrealised P&L</th><th scope="col">Return</th><th scope="col">Action</th>
        </tr></thead>
        <tbody>{holdings.map((h) => <tr key={h._id}>
          <td data-label="Stock"><b>{h.name}</b><small>{h.symbol || "Unmapped"}</small></td>
          <td data-label="Quantity" className="record-number">{h.qty}</td>
          <td data-label="Avg. purchase" className="record-number">{money(h.costBasisPaise != null ? h.avg * 100 : null)}</td>
          <td data-label="Current quote" className="record-number">{money(h.pricePaise)}{h.quote && <QuoteSource quote={h.quote} />}</td>
          <td data-label="Invested cost" className="record-number">{money(h.costBasisPaise)}</td>
          <td data-label="Market value" className="record-number">{money(h.currentValuePaise)}</td>
          <td data-label="Unrealised P&L" className={"record-number " + pnlClass(h.unrealizedPnlPaise)}>{money(h.unrealizedPnlPaise)}</td>
          <td data-label="Return" className={"record-number " + pnlClass(h.returnPercent)}>{percent(h.returnPercent)}</td>
          <td data-label="Action"><button disabled={h.costBasisPaise == null || !h.quote?.tradeable}
            onClick={() => openTrade(h.symbol, "SELL", h.quote)}>Sell</button></td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
