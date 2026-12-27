import React, { useState } from "react";
import { api } from "../api";
import { money } from "../trading/format";
import "./portfolio-insights.css";

const suggestions = ["What is my current portfolio value?", "Which stock has the highest allocation?",
  "How much realized profit have I made?", "Is my portfolio concentrated?", "What changed in my portfolio recently?"];

function formatMetric({ value, unit }) {
  if (unit === "paise") return money(value);
  if (unit === "fraction") return (value * 100).toFixed(2) + "%";
  if (unit === "index" || unit === "ratio") return value.toFixed(4);
  return String(value);
}
const sourceLabel = (source) => source === "demo" || source === "synthetic" ? "Simulated market data" : source;

export default function PortfolioInsights() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(text) {
    const next = text.trim();
    if (busy) return;
    if (!next) { setError("Enter a question first."); return; }
    setError(""); setBusy(true); setQuestion("");
    try {
      const { data } = await api.post("/api/portfolio/insights", { question: next });
      setMessages((old) => [...old, { question: next, result: data }].slice(-12));
    } catch {
      setError("Unable to load portfolio insights. Please try again."); setQuestion(next);
    } finally { setBusy(false); }
  }

  return <section className="finora-insights">
    <header className="finora-overview-heading"><div><span className="finora-eyebrow">Portfolio workspace</span>
      <h1>Insights Assistant</h1><p>Ask about your recorded portfolio and trading data.</p></div></header>
    <div className="finora-insights-panel">
      <p className="finora-insights-note">Answers use calculations from your account. Demo market prices are simulated. This assistant supports a limited set of questions.</p>
      <div className="finora-insights-suggestions" aria-label="Suggested questions">{suggestions.map((s) =>
        <button type="button" key={s} disabled={busy} onClick={() => ask(s)}>{s}</button>)}</div>
      <div className="finora-insights-messages" aria-live="polite">
        {messages.map(({ question: q, result }, i) => <article className="finora-insights-message" key={i}>
          <p className="finora-insights-question"><strong>You</strong> · {q}</p>
          <p><strong>Assistant</strong> · {result.answer}</p>
          {!!result.metrics?.length && <dl className="finora-insights-metrics">{result.metrics.map((m, j) =>
            <div key={j}><dt>{m.label}</dt><dd>{formatMetric(m)}</dd></div>)}</dl>}
          {result.observationPeriod?.start && <p className="finora-insights-note">Observed period · {result.observationPeriod.start.slice(0, 10)} to {result.observationPeriod.end.slice(0, 10)}</p>}
          {result.dataSource?.portfolio && <p className="finora-insights-note">Source · {result.dataSource.portfolio === "demo" ? "Simulated prices and account records" : result.dataSource.portfolio}</p>}
          {!!result.dataSource?.history && (Array.isArray(result.dataSource.history) ? result.dataSource.history : [result.dataSource.history]).filter(Boolean).length > 0 &&
            <p className="finora-insights-note">Historical source · {(Array.isArray(result.dataSource.history) ? result.dataSource.history : [result.dataSource.history]).filter(Boolean).map(sourceLabel).join(", ")}</p>}
          {result.limitations?.map((l) => <p className="finora-insights-note" key={l}>{l}</p>)}
        </article>)}
        {busy && <p role="status">Calculating insights…</p>}
      </div>
      {error && <p role="alert">{error}</p>}
      <form className="finora-insights-form" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
        <label htmlFor="insights-question">Your question</label>
        <input id="insights-question" maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about your portfolio" />
        <button type="submit" disabled={busy}>{busy ? "Calculating…" : "Ask assistant"}</button>
      </form>
    </div>
  </section>;
}
