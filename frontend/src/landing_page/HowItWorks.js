import React from "react";
import DemoButton from "./DemoButton";

export default function HowItWorks() {
  return <main className="container p-5">
    <h1>How paper trading works</h1>
    <ol>
      <li>Try a temporary guest demo with ₹1,00,000 in virtual funds.</li>
      <li>Search stocks, save a watchlist and place simulated buy or sell orders.</li>
      <li>Review holdings, orders and portfolio analytics during your 24-hour session.</li>
    </ol>
    <DemoButton />
  </main>;
}
