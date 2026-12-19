import React, { useEffect, useRef, useState } from "react";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement } from "chart.js";
import { Line } from "react-chartjs-2";
import { stockHistory } from "../trading/stockHistory";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement);

export default function StockTrend({ symbol }) {
  const container = useRef(null);
  const [visible, setVisible] = useState(false);
  const [history, setHistory] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) { setVisible(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "100px" });
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setHistory(null); setFailed(false);
    stockHistory(symbol, "1W").then((data) => { if (active) setHistory(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [symbol, visible]);
  const closes = (history?.candles || []).filter((c) => Number.isFinite(c.closePaise));
  const chart = { labels: closes.map((c) => c.timestamp), datasets: [{
    data: closes.map((c) => c.closePaise / 100), borderColor: "#17466F", borderWidth: 2, pointRadius: 0, tension: 0,
  }] };
  return <div className="finora-stock-trend" ref={container}>
    {failed || (history && closes.length < 2) ? <small>Trend unavailable</small> :
      !history ? <small>{visible ? "Loading trend…" : "1W trend"}</small> : <>
        <div className="finora-sparkline" role="img" aria-label={symbol + " one-week closing price trend" + (history.provider === "demo" ? ", simulated" : "")}>
          <Line data={chart} options={{ responsive: true, maintainAspectRatio: false, animation: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: { x: { display: false }, y: { display: false } } }} />
        </div>
        <small>{history.provider === "demo" ? "1W · Simulated" : "1W · " + (history.source || "Recorded")}</small>
      </>}
  </div>;
}
