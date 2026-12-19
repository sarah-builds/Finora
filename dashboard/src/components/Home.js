import React from "react";

import Dashboard from "./Dashboard";
import TopBar from "./TopBar";
import { useAuth } from "../auth/AuthContext";
import { signUpDestination } from "../api";
import { DashboardNav } from "./Menu";

const Home = () => {
  const { user } = useAuth();
  return (
    <div className="finora-dashboard-app">
      <TopBar />
      {user.isGuest && <section className="finora-guest-banner">
        Guest Demo · Expires {new Date(user.expiresAt).toLocaleString()}.
        Your portfolio and history are temporary and will not transfer to a new account.{" "}
        <a href={signUpDestination()}>Create a permanent account</a>
      </section>}
      <div className="finora-dashboard-shell">
        <DashboardNav />
        <Dashboard />
      </div>
    </div>
  );
};

export default Home;
