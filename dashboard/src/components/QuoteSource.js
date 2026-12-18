import React from "react";
export function marketTime(value) {
  return value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST" : "No timestamp";
}
export default function QuoteSource({ quote }) {
  return <small className="finora-quote-source">
    {quote?.source || "Unavailable"} · {quote?.freshness || "unavailable"} · {marketTime(quote?.timestamp)}
  </small>;
}
