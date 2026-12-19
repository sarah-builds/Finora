import React from "react";
import { Link } from "react-router-dom";
import DemoButton from "../DemoButton";

export default function Hero() {
  return <section className="finora-content-section">
    <h1>Practice investing with Finora</h1>
    <p>Explore stocks and track a virtual portfolio with simulated paper trading.</p>
    <div><DemoButton label="Try Paper Trading" />{" "}<Link to="/how-it-works">How it works</Link></div>
  </section>;
}
