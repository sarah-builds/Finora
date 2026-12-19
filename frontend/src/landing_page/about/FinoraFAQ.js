import React, { useEffect } from "react";
import { ChevronDown } from "lucide-react";
import "./about-faq.css";

const questions = [
  ["Is Finora real-money trading?", "No. All trades use simulated money."],
  ["Do I need to create an account?", "No. Visitors can try guest paper trading."],
  ["How much virtual money do I receive?", "New wallets start with ₹1,00,000 in virtual funds."],
  ["How long does a guest session last?", "Guest sessions last 24 hours. Guest history is temporary and is not automatically transferred to a permanent account."],
  ["Are the stock prices live?", "The application identifies the actual market-data source. Demo-mode values are simulated and should not be represented as live exchange prices."],
  ["Can I track my portfolio?", "Yes. Finora provides holdings, orders, wallet history and portfolio analytics."],
  ["Does Finora provide investment advice?", "No. It is an educational paper-trading environment, not an investment-advisory service."],
];

export default function FinoraFAQ() {
  useEffect(() => {
    if (window.location.hash === "#faq") document.getElementById("faq")?.scrollIntoView?.();
  }, []);
  return <section id="faq" className="finora-faq" aria-labelledby="faq-heading">
    <div className="finora-faq-intro">
      <h2 id="faq-heading">Frequently asked questions</h2>
    </div>
    <div className="finora-faq-list">
      {questions.map(([question, answer]) => <details key={question}>
        <summary><span>{question}</span><ChevronDown size={19} aria-hidden="true" /></summary>
        <p>{answer}</p>
      </details>)}
    </div>
  </section>;
}
