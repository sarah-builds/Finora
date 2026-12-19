import React from "react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return <main className="finora-content-section">
    <h1>Page not found</h1>
    <p>The page you are looking for does not exist.</p>
    <Link className="finora-button finora-button--primary" to="/">Back to home</Link>
  </main>;
}
