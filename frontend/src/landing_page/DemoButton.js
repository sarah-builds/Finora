import React from "react";
import { useDemoEntry } from "../guest";

export default function DemoButton({ label = "Try Demo", onStart }) {
  const { start, busy, error } = useDemoEntry();
  return <span className="finora-demo-action">
    <button type="button" className="finora-site-cta" disabled={busy} onClick={() => { onStart?.(); void start(); }}>
      {busy ? "Opening demo…" : label}
    </button>
    {error && <span role="alert">{error}</span>}
  </span>;
}
