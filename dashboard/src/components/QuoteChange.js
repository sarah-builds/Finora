import React from "react";
import { money } from "../trading/format";

export default function QuoteChange({ quote }) {
  const percent = quote?.changePercent;
  if (!Number.isFinite(percent)) return <span className="finora-quote-change">Daily change unavailable</span>;
  const direction = percent > 0 ? "positive" : percent < 0 ? "negative" : "neutral";
  return <span className={"finora-quote-change " + direction} role="group" aria-label="Daily price change">
    {quote.changePaise != null && <span>{quote.changePaise > 0 ? "+" : ""}{money(quote.changePaise)}</span>}
    <span>({percent > 0 ? "+" : ""}{percent.toFixed(2)}%)</span>
  </span>;
}
