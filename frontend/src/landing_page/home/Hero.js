import React from "react";
import { Link } from "react-router-dom";
import DemoButton from "../DemoButton";
import "./hero.css";

export default function Hero() {
  return <section className="finora-hero" aria-labelledby="hero-heading">
    <div className="finora-hero-inner">
      <span className="finora-hero-kicker">Paper trading workspace</span>
      <h1 id="hero-heading">Practice investing with Finora</h1>
      <p>Explore stocks and track a virtual portfolio with simulated paper trading.</p>
      <div className="finora-hero-actions"><DemoButton label="Try Paper Trading" />
        <Link className="finora-hero-link" to="/how-it-works">How it works</Link>
      </div>
      <small>Virtual funds only · No real exchange orders</small>
    </div>
  </section>;
}
