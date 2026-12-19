import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X, UserRound } from "lucide-react";
import { api } from "../api";
import { dashboardDestination } from "../navigation";
import DemoButton from "./DemoButton";
import "./navigation.css";

const links = [["/product", "Features"], ["/how-it-works", "How It Works"], ["/about", "About"]];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const toggle = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    let active = true;
    const checkSession = () => api.get("/api/auth/me")
      .then(({ data }) => { if (active) setUser(data.user); })
      .catch((error) => { if (active && error.response?.status === 401) setUser(null); })
      .finally(() => { if (active) setChecking(false); });
    void checkSession();
    const onPageShow = (event) => { if (event.persisted) void checkSession(); };
    window.addEventListener("pageshow", onPageShow);
    return () => { active = false; window.removeEventListener("pageshow", onPageShow); };
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);
  const primary = checking ? <span className="finora-nav-placeholder" aria-hidden="true" /> : user
    ? <a className="finora-site-cta" href={dashboardDestination("/")} onClick={close}>{user.isGuest ? "Continue Demo" : "Dashboard"}</a>
    : <DemoButton onStart={close} />;

  return <header className="finora-site-header">
    <nav className="finora-site-nav" aria-label="Main navigation">
      <Link className="finora-site-brand" to="/" onClick={close}>
        <img src="/media/images/finora-logo.svg" alt="Finora" />
      </Link>
      <div id="site-links" className={"finora-site-links" + (open ? " is-open" : "")}>
        {user && <span className="finora-mobile-profile">{user.isGuest ? "Guest Demo" : user.name}</span>}
        {links.map(([path, label]) => <NavLink key={path} to={path} onClick={close}>{label}</NavLink>)}
        {!checking && !user && <NavLink className="finora-mobile-login" to="/login" onClick={close}>Login</NavLink>}
      </div>
      <div className="finora-site-actions">
        {!checking && !user && <NavLink className="finora-desktop-login" to="/login" onClick={close}>Login</NavLink>}
        {user?.isGuest && <span className="finora-nav-profile">Guest Demo</span>}
        {user && !user.isGuest && <span className="finora-nav-profile"><UserRound size={16} aria-hidden="true" />{user.name}</span>}
        {primary}
      </div>
      <button ref={toggle} type="button" className="finora-nav-toggle" aria-label={open ? "Close navigation" : "Toggle navigation"}
        aria-expanded={open} aria-controls="site-links" onClick={() => setOpen(!open)}>
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
    </nav>
  </header>;
}
