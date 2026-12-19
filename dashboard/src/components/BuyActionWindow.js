import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { money, tradeKey } from "../trading/format";
import QuoteSource from "./QuoteSource";
import "./BuyActionWindow.css";

export default function BuyActionWindow({ quote, mode, owned, onClose, onComplete, onRejected }) {
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(null);
  const submitting = useRef(false);
  const input = useRef(null);
  const dialog = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    input.current?.focus();
    const handleKey = (event) => {
      if (event.key === "Escape" && !submitting.current) close.current();
      if (event.key !== "Tab" || !dialog.current) return;
      const controls = [...dialog.current.querySelectorAll("button:not(:disabled), input:not(:disabled), a[href], [tabindex='0']")];
      if (!controls.length) { event.preventDefault(); dialog.current.focus(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.current.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.current.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => { document.removeEventListener("keydown", handleKey); previous?.focus(); };
  }, []);
  const qty = /^\d+$/.test(quantity) ? Number(quantity) : 0;
  const valid = Number.isSafeInteger(qty) && qty > 0 && qty <= 10000 && (mode !== "SELL" || qty <= owned);
  async function submit(event) {
    event.preventDefault();
    if (!valid || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    if (!key.current) key.current = tradeKey();
    try {
      await api.post("/newOrder", { symbol: quote.symbol, qty, mode }, { headers: { "Idempotency-Key": key.current } });
      onComplete();
    } catch (err) {
      if (err.response && err.response.status < 500) {
        setError(err.response.data?.error || "Trade was rejected.");
        if (err.response.status === 422) onRejected?.();
        setUncertain(false);
        key.current = null;
      } else {
        setError("The result could not be confirmed. Retry to check the same order.");
        setUncertain(true);
      }
      setBusy(false);
      submitting.current = false;
    }
  }
  return <div className="finora-trade-overlay">
    <section ref={dialog} tabIndex={-1} className="finora-trade" role="dialog" aria-modal="true" aria-labelledby="trade-title">
      <h2 id="trade-title">{mode === "BUY" ? "Buy" : "Sell"} {quote.name}</h2>
      <p>{quote.symbol} · Simulated market order</p>
      <QuoteSource quote={quote} />
      <form onSubmit={submit}>
        <label htmlFor="trade-qty">Quantity</label>
        <input ref={input} id="trade-qty" type="number" min="1" max={mode === "SELL" ? Math.min(owned, 10000) : 10000}
          step="1" value={quantity} disabled={busy || uncertain}
          onChange={(event) => { setQuantity(event.target.value); key.current = null; setError(""); }} />
        {mode === "SELL" && <p>Available shares {owned}</p>}
        <dl><div><dt>Indicative price</dt><dd>{money(quote.pricePaise)}</dd></div>
          <div><dt>Estimated value</dt><dd>{money(valid ? qty * quote.pricePaise : 0)}</dd></div></dl>
        {!valid && <p role="alert">Enter a whole quantity within the available limit.</p>}
        {error && <p role="alert">{error}</p>}
        {uncertain && <p>Retry safely before placing another order.</p>}
        <div className="finora-trade-actions">
          <button type="submit" className="finora-button finora-button--primary" disabled={!valid || busy}>
            {busy ? "Processing…" : uncertain ? "Check order" : "Confirm " + mode.toLowerCase()}
          </button>
          <button type="button" className="finora-button finora-button--secondary" disabled={busy} onClick={onClose}>Close</button>
        </div>
      </form>
    </section>
  </div>;
}
