import React, { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import BookmarkBorder from "@mui/icons-material/BookmarkBorder";
import WorkOutline from "@mui/icons-material/WorkOutlineOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import DonutLargeOutlined from "@mui/icons-material/DonutLargeOutlined";
import ScienceOutlined from "@mui/icons-material/ScienceOutlined";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import ExpandMore from "@mui/icons-material/ExpandMore";
import { useAuth } from "../auth/AuthContext";
import { websiteUrl, signUpDestination } from "../api";

const links = [["/", "Overview", DashboardOutlined], ["/watchlist", "Watchlist", BookmarkBorder],
  ["/holdings", "Holdings", WorkOutline], ["/orders", "Orders", ReceiptLongOutlined],
  ["/funds", "Funds", AccountBalanceWalletOutlined], ["/analytics", "Analytics", DonutLargeOutlined],
  ["/backtester", "Backtester", ScienceOutlined], ["/insights", "Insights Assistant", AutoAwesomeOutlined]];

export function DashboardNav() {
  return <nav className="finora-dashboard-nav" aria-label="Dashboard navigation">
    <span className="finora-sidebar-label">Workspace</span>
    <ul>{links.map(([path, label, Icon]) => <li key={path}>
      <NavLink to={path} end={path === "/"} className={({ isActive }) => isActive ? "menu selected" : "menu"}>
        <Icon fontSize="small" aria-hidden="true" />{label}
      </NavLink>
    </li>)}</ul>
  </nav>;
}

export default function Menu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const profile = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function outside(event) { if (!profile.current?.contains(event.target)) setOpen(false); }
    function key(event) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const initials = user.isGuest ? "G" : (user.name || "User").trim().split(/\s+/).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
  async function signOut() {
    if (busy) return;
    setBusy(true);
    try { await logout(); } catch { setError("Unable to sign out. Please try again."); setBusy(false); }
  }
  return <div className="finora-topbar-inner">
    <a href={websiteUrl} className="finora-dashboard-brand"><img src={`${process.env.PUBLIC_URL}/finora-logo.svg`} alt="Finora" /></a>
    <NavLink className="finora-top-search" to="/watchlist?search=1"><SearchOutlined fontSize="small" aria-hidden="true" /> <span>Search stocks</span></NavLink>
    <div className="finora-profile" ref={profile}>
      <button className="profile" type="button" ref={trigger} aria-expanded={open} aria-controls="profile-options" onClick={() => setOpen(!open)}>
        <span className="avatar">{initials}</span><span className="username">{user.isGuest ? "Guest Demo" : user.name}</span>
        <ExpandMore fontSize="small" aria-hidden="true" />
      </button>
      {open && <div className="finora-profile-menu" id="profile-options">
        <a href={websiteUrl}>Visit Website</a>
        {user.isGuest && <a href={signUpDestination()}>Create permanent account</a>}
        <button type="button" disabled={busy} onClick={signOut}>{busy ? "Signing out…" : "Logout"}</button>
        {error && <p role="alert">{error}</p>}
      </div>}
    </div>
  </div>;
}
