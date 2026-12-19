import React from "react";
import { Link } from "react-router-dom";
import DemoButton from "./DemoButton";
import "./final-cta.css";

export default function OpenAccount() {
  return <section className="finora-final-cta" aria-labelledby="final-cta-heading">
    <div className="finora-final-cta-inner">
      <div>
        <h2 id="final-cta-heading">Ready to make your first virtual trade?</h2>
        <p>Explore stocks, practise with virtual funds and discover how your portfolio works.</p>
      </div>
      <div className="finora-final-cta-actions">
        <DemoButton label="Try Finora Free" />
        <Link to="/signup">Create a Permanent Account</Link>
      </div>
    </div>
  </section>;
}
