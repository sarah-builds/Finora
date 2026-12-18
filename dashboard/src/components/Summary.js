import React from "react";
import { useAuth } from "../auth/AuthContext";
import PortfolioAnalytics from "./PortfolioAnalytics";
export default function Summary() {
  const { user } = useAuth();
  return <><div className="username"><h6>Hi, {user.name}!</h6><hr className="divider" /></div><PortfolioAnalytics /></>;
}
