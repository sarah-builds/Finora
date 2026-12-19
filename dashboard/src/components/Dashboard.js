import React from "react";
import { Outlet } from "react-router-dom";
import TopBar from "./TopBar";
import { DashboardNav } from "./Menu";
import { GeneralContextProvider } from "./GeneralContext";

export default function Dashboard() {
  return <GeneralContextProvider>
    <div className="finora-dashboard-app">
      <a className="finora-skip-link" href="#main-content">Skip to content</a>
      <TopBar />
      <div className="finora-dashboard-shell">
        <DashboardNav />
        <main id="main-content" tabIndex={-1} className="finora-dashboard-main"><Outlet /></main>
      </div>
    </div>
  </GeneralContextProvider>;
}
