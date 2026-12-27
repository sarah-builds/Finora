import React, { useEffect, useState } from "react";
import { api } from "../api";
import "./finance-pages.css";

const percent = (n) => Number.isFinite(n) ? (n * 100).toFixed(2) + "%" : "Unavailable";
const ratio = (n) => Number.isFinite(n) ? n.toFixed(2) : "Unavailable";

export default function RiskAnalytics({ version }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState(null);
  const [importStatus, setImportStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setData(null); setError("");
    Promise.resolve(api.get("/api/portfolio/risk")).then(({ data: result }) => { if (active) setData(result); })
      .catch(() => { if (active) setError("Unable to load risk analytics."); });
    return () => { active = false; };
  }, [version, attempt]);
  async function importCsv(event) {
    event.preventDefault();
    if (!file || busy) return;
    if (file.size > 256 * 1024) { setImportStatus("CSV exceeds 256 KB."); return; }
    setBusy(true); setImportStatus("");
    try {
      const csv = await file.text();
      const { data: result } = await api.post("/api/datasets?name=" + encodeURIComponent(file.name.slice(0, 80)), csv,
        { headers: { "Content-Type": "text/csv" } });
      setImportStatus(`Imported ${result.rowCount} rows as a separate dataset.`); setFile(null);
    } catch (e) { setImportStatus(e.response?.data?.error || "Unable to import CSV."); }
    finally { setBusy(false); }
  }
  const history = data?.history;
  return <section className="finora-finance-section finora-risk" aria-label="Portfolio risk">
    <div className="finora-finance-heading"><h2>Portfolio risk</h2><p>Risk estimates from recorded account values and simulated holding history.</p></div>
    {error && <p role="alert">{error} <button onClick={() => setAttempt((n) => n + 1)}>Retry</button></p>}
    {!data && !error && <p role="status">Loading risk analytics…</p>}
    {data && <>
      <div className="finora-risk-grid">
        {[["Annualized volatility", percent(history?.volatilityAnnual)], ["Maximum drawdown", percent(history?.maxDrawdown)],
          ["Sharpe ratio", ratio(history?.sharpe)]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      <p>{history?.observationCount || 0} recorded observations{history?.startDate ? ` · ${history.startDate} to ${history.endDate}` : ""}.</p>
      {!!history?.sources?.length && <p>Recorded sources · {history.sources.map((source) => source === "demo" ? "Simulated data" : source).join(", ")}</p>}
      {history?.unavailableReason && <p>{history.unavailableReason}</p>}
      <p>Sharpe assumes a 4% annual risk-free rate. Daily observations use 365 periods per year. Drawdown uses recorded snapshots only and cannot capture declines between them.</p>
      <h3>Top-five holding weights</h3>
      {data.concentration?.topFive?.length ? <ul className="finora-finance-list">{data.concentration.topFive.map((row) =>
        <li key={row.instrumentId || row.symbol}><span>{row.symbol}</span><strong>{percent(row.weight)}</strong></li>)}</ul> : <p>No valid holding allocation available.</p>}
      <p>Concentration index · {ratio(data.concentration?.concentrationIndex)}</p>
      <h3>Holding risk contribution</h3>
      {data.contributions?.available ? <><p>Modeled invested portfolio using synthetic historical prices and current weights. Uninvested cash is excluded. These estimates do not reconstruct historical holdings.</p>
        <p>{data.contributions.observationCount} synthetic observations · {data.contributions.startDate?.slice(0, 10)} to {data.contributions.endDate?.slice(0, 10)}</p>
        <ul className="finora-finance-list">{data.contributions.contributions.map((row) => <li key={row.instrumentId || row.symbol}>
          <span>{row.symbol}</span><strong>{percent(row.fractionOfRisk)}</strong></li>)}</ul></> :
        <p>{data.contributions?.reason || "Aligned history unavailable."}</p>}
    </>}
    <details><summary>Import a separate CSV dataset</summary>
      <form onSubmit={importCsv}><p>Use date,open,high,low,close,volume headers. Maximum 2,000 rows or 256 KB. Prices are in rupees.</p>
        <label>CSV file <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <button type="submit" disabled={!file || busy}>{busy ? "Importing…" : "Import dataset"}</button>
        {importStatus && <p role="status">{importStatus}</p>}
      </form>
    </details>
  </section>;
}
