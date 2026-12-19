import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import Funds from "./Funds";
import Holdings from "./Holdings";

import Orders from "./Orders";
import Summary from "./Summary";
import WatchList from "./WatchList";
import StockDetail from "./StockDetail";
import PortfolioAnalytics from "./PortfolioAnalytics";
import { GeneralContextProvider } from "./GeneralContext";

const Dashboard = () => {
  return (
    <GeneralContextProvider>
    <div className="dashboard-container">
      <div className="content">
        <Routes>
          <Route exact path="/" element={<Summary />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/holdings" element={<Holdings />} />
          <Route path="/positions" element={<Navigate to="/holdings" replace />} />
          <Route path="/watchlist" element={<div className="finora-watchlist-page"><WatchList /></div>} />
          <Route path="/funds" element={<Funds />} />
          <Route path="/stocks/:symbol" element={<StockDetail />} />
          <Route path="/analytics" element={<PortfolioAnalytics detailed />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
    </GeneralContextProvider>
  );
};

export default Dashboard;
