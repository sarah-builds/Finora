import React, { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { api } from "../api";
import { dashboardDestination } from "../navigation";
import DemoButton from "./DemoButton";
import "./navigation.css";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  useEffect(() => {
    let active = true;
    api.get("/api/auth/me").then(({ data }) => { if (active) setUser(data.user); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const close = () => setOpen(false);
  const links = [["/product", "Features"], ["/how-it-works", "How It Works"], ["/about", "About"]];
  return <nav className="finora-site-nav" aria-label="Main navigation">
    <Link to="/" onClick={close}><img src="/media/images/finora-logo.svg" alt="Finora" /></Link>
    <button className="finora-nav-toggle" aria-label="Toggle navigation" aria-expanded={open} aria-controls="site-links"
      onClick={() => setOpen(!open)}><span aria-hidden="true">☰</span></button>
    <div id="site-links" className={"finora-site-links" + (open ? " is-open" : "")}>
      <div className="finora-site-centre">{links.map(([path, label]) =>
        <NavLink key={path} to={path} onClick={close}>{label}</NavLink>)}</div>
      <div className="finora-site-actions">
        {user?.isGuest && <span className="finora-guest-label">Guest Demo</span>}
        {!user && <NavLink to="/login" onClick={close}>Login</NavLink>}
        {user ? <a className="finora-site-cta" href={dashboardDestination("/")} onClick={close}>
          {user.isGuest ? "Continue Demo" : "Dashboard"}</a> : <DemoButton onStart={close} />}
      </div>
    </div>
  </nav>;
}
