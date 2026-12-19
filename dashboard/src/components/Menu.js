import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { api, websiteUrl, signUpDestination } from "../api";
import { money } from "../trading/format";

const links = [["/", "Overview"], ["/watchlist", "Watchlist"], ["/holdings", "Holdings"],
  ["/orders", "Orders"], ["/funds", "Funds"], ["/analytics", "Analytics"]];

export function DashboardNav() {
  return <nav className="finora-dashboard-nav" aria-label="Dashboard navigation"><ul>
    {links.map(([path, label]) => <li key={path}>
      <NavLink to={path} end={path === "/"} className={({ isActive }) => isActive ? "menu selected" : "menu"}>{label}</NavLink>
    </li>)}
  </ul></nav>;
}

export default function Menu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [balance, setBalance] = useState(null);
  useEffect(() => {
    if (!user.isGuest) return;
    let active = true;
    function update() {
      api.get("/api/wallet").then(({ data }) => { if (active) setBalance(data.availableBalancePaise); })
        .catch(() => { if (active) setBalance(null); });
    }
    update();
    window.addEventListener("finora-wallet-changed", update);
    return () => { active = false; window.removeEventListener("finora-wallet-changed", update); };
  }, [user.isGuest]);
  const initials = user.isGuest ? "G" : user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
  async function signOut() {
    if (busy) return;
    setBusy(true);
    try { await logout(); } catch { setError("Unable to sign out. Please try again."); setBusy(false); }
  }
  return <div className="menu-container">
    <a href={websiteUrl} className="finora-dashboard-brand"><img src="/finora-logo.svg" alt="Finora" /></a>
    <div className="menus">
      <div className="finora-profile">
        <button className="profile" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="avatar">{initials}</span><span className="username">{user.isGuest ? "Guest Demo" : user.name}</span>
        </button>
        {user.isGuest && <small className="finora-guest-balance">{money(balance)} virtual funds</small>}
        {open && <div className="finora-profile-menu">
          <a href={websiteUrl}>Visit Website</a>
          {user.isGuest && <a href={signUpDestination()}>Create permanent account</a>}
          <button type="button" disabled={busy} onClick={signOut}>{busy ? "Signing out…" : "Logout"}</button>
          {error && <p role="alert">{error}</p>}
        </div>}
      </div>
    </div>
  </div>;
}
