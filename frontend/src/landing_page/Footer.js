import React from "react";
import { Link } from "react-router-dom";
import { useDemoEntry } from "../guest";
import { dashboardDestination } from "../navigation";
import "./site-footer.css";

export default function Footer() {
  const { start, busy, error } = useDemoEntry();
  return <footer className="finora-site-footer">
    <div className="finora-site-footer-inner">
      <div className="finora-footer-top">
        <Link className="finora-footer-brand" to="/" aria-label="Finora home">
          <img src="/media/images/finora-logo.svg" alt="Finora" />
        </Link>
        <nav className="finora-footer-columns" aria-label="Footer navigation">
          <div><h2>Product</h2>
            <Link to="/product">Overview</Link>
            <a href={dashboardDestination("/watchlist")}>Watchlist</a>
            <Link to="/how-it-works">Paper Trading</Link>
            <a href={dashboardDestination("/analytics")}>Portfolio Analytics</a>
          </div>
          <div><h2>Company</h2>
            <Link to="/about">About Finora</Link>
            <Link to="/how-it-works">How It Works</Link>
          </div>
          <div><h2>Account</h2>
            <Link to="/login">Login</Link>
            <Link to="/signup">Create Account</Link>
            <button type="button" disabled={busy} onClick={() => void start()}>{busy ? "Opening demo…" : "Try Demo"}</button>
            {error && <span role="alert">{error}</span>}
          </div>
          <div><h2>Support</h2>
            <a href="/about#faq">Help / FAQ</a>
          </div>
        </nav>
      </div>
      <p className="finora-footer-disclosure">Finora is a simulated paper-trading platform. All transactions use virtual funds. No real stock exchange orders or payments are placed. Demo prices may differ from actual market prices. Finora does not provide investment advice.</p>
    </div>
  </footer>;
}
