import React from "react";
import { Link } from "react-router-dom";

export default function SupportPage() {
  return <main className="finora-content-section">
    <h1>Finora help</h1>
    <h2>Getting started</h2>
    <p>Use the demo to explore the dashboard with a temporary guest session, or sign in to your account.</p>
    <p><Link to="/how-it-works">Read how paper trading works</Link> · <Link to="/login">Sign in</Link></p>
    <h2>Guest sessions</h2>
    <p>Guest portfolios are temporary and expire after 24 hours. Creating an account does not transfer guest activity.</p>
  </main>;
}
