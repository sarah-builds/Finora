import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Dashboard from "./Dashboard";
import Summary from "./Summary";
import Funds from "./Funds";
import Holdings from "./Holdings";
import Orders from "./Orders";
import WatchList from "./WatchList";
import StockDetail from "./StockDetail";
import PortfolioAnalytics from "./PortfolioAnalytics";
import Backtester from "./Backtester";
import PortfolioInsights from "./PortfolioInsights";

export default function Home() {
  return <Routes>
    <Route element={<Dashboard />}>
      <Route index element={<Summary />} />
      <Route path="orders" element={<Orders />} />
      <Route path="holdings" element={<Holdings />} />
      <Route path="positions" element={<Navigate to="/holdings" replace />} />
      <Route path="watchlist" element={<WatchList />} />
      <Route path="funds" element={<Funds />} />
      <Route path="stocks/:symbol" element={<StockDetail />} />
      <Route path="analytics" element={<PortfolioAnalytics detailed />} />
      <Route path="backtester" element={<Backtester />} />
      <Route path="insights" element={<PortfolioInsights />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>;
}
