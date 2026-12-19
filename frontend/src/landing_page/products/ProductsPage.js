import React from "react";
import DemoButton from "../DemoButton";

export default function ProductsPage() {
  return <main className="finora-content-section">
    <h1>Finora features</h1>
    <h2>Stock search and watchlists</h2>
    <p>Find stocks and save them to a personal watchlist.</p>
    <h2>Paper trading</h2>
    <p>Place simulated buy and sell orders using a virtual wallet.</p>
    <h2>Portfolio tracking</h2>
    <p>Review holdings, order history, wallet transactions and portfolio analytics.</p>
    <DemoButton />
  </main>;
}
