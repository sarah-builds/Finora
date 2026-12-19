import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, signInDestination, signUpDestination, websiteUrl } from "../api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [expired, setExpired] = useState(false);
  const userRef = useRef(null);
  userRef.current = user;
  useEffect(() => {
    let active = true;
    api.get("/api/auth/me").then(({ data }) => {
      if (active) { setUser(data.user); setStatus("authenticated"); }
    }).catch((error) => {
      if (active) setStatus(error.response?.status === 401 ? "anonymous" : "error");
    });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    const interceptor = api.interceptors.response.use((response) => response, (error) => {
      if (error.response?.status === 401 && !error.config?.url?.includes("/api/auth/me")) {
        setExpired(Boolean(userRef.current?.isGuest));
        setUser(null);
        setStatus("anonymous");
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptor);
  }, []);
  useEffect(() => {
    if (!user?.isGuest || !user.expiresAt) return undefined;
    const deadline = Date.parse(user.expiresAt);
    if (!Number.isFinite(deadline)) return undefined;
    let timer;
    function checkExpiry() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        setExpired(true); setUser(null); setStatus("anonymous");
      } else {
        clearTimeout(timer);
        timer = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
      }
    }
    checkExpiry();
    document.addEventListener("visibilitychange", checkExpiry);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", checkExpiry); };
  }, [user]);
  async function logout() {
    await api.post("/api/auth/logout");
    setUser(null);
    setStatus("anonymous");
    window.location.replace(websiteUrl);
  }
  if (status === "loading") return <p role="status" className="finora-loading-state">Checking your session…</p>;
  if (status === "anonymous") return <GuestAccess expired={expired} onGuest={(guest) => { setExpired(false); setUser(guest); setStatus("authenticated"); }} />;
  if (status === "error") return <div role="alert" className="finora-empty-state">Unable to check your session. <button onClick={() => { setStatus("loading"); setAttempt(attempt + 1); }}>Retry</button></div>;
  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}

function GuestAccess({ onGuest, expired }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function continueGuest() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.post("/api/auth/guest");
      onGuest(data.user);
    } catch (err) { setError(err.response?.data?.error || "Unable to start a guest session."); }
    finally { setBusy(false); }
  }
  return <main className="finora-access finora-card">
    <h1>Explore Finora</h1>
    {expired && <p role="alert">Your guest session has ended. Guest history is temporary. Start a new demo or sign in to continue.</p>}
    <p>Sign in or continue with a temporary 24-hour paper-trading session.</p>
    <div className="finora-watch-actions">
      <a href={signInDestination()}>Log In</a>
      <a href={signUpDestination()}>Sign Up</a>
      <button disabled={busy} onClick={continueGuest}>{busy ? "Starting…" : "Continue as Guest"}</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </main>;
}
