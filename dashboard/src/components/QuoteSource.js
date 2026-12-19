import React from "react";
export function marketTime(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST" : "No timestamp";
}
export default function QuoteSource({ quote }) {
  const simulated = quote?.provider === "demo" || quote?.freshness === "simulated";
  return <small className="finora-quote-source">
    {simulated ? "Simulated data · " : ""}{quote?.source || "Unavailable"} · {marketTime(quote?.timestamp)}
  </small>;
}
