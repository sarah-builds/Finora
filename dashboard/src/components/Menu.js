import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const links = [["/", "Dashboard"], ["/orders", "Orders"], ["/holdings", "Holdings"],
  ["/positions", "Positions"], ["/funds", "Funds"], ["/analytics", "Analytics"], ["/apps", "Apps"]];

export default function Menu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
  async function signOut() {
    if (busy) return;
    setBusy(true);
    try { await logout(); } catch { setError("Unable to sign out. Please try again."); setBusy(false); }
  }
  return <div className="menu-container">
    <img src="/logo-d.png" alt="Finora" style={{ width: "50px" }} />
    <div className="menus">
      <ul>{links.map(([path, label]) => <li key={path}>
        <NavLink to={path} end={path === "/"} className={({ isActive }) => isActive ? "menu selected" : "menu"}>{label}</NavLink>
      </li>)}</ul>
      <hr />
      <div className="finora-profile">
        <button className="profile" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="avatar">{initials}</span><span className="username">{user.name}</span>
        </button>
        {open && <div className="finora-profile-menu"><button type="button" disabled={busy} onClick={signOut}>{busy ? "Signing out…" : "Sign out"}</button>
          {error && <p role="alert">{error}</p>}</div>}
      </div>
    </div>
  </div>;
}
