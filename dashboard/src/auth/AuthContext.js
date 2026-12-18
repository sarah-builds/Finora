import React, { createContext, useContext, useEffect, useState } from "react";
import { api, loginUrl } from "../api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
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
        window.location.replace(loginUrl);
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptor);
  }, []);
  async function logout() {
    await api.post("/api/auth/logout");
    setUser(null);
    setStatus("anonymous");
    window.location.replace(loginUrl);
  }
  if (status === "loading") return <p role="status" className="finora-loading-state">Checking your session…</p>;
  if (status === "anonymous") return <RedirectToLogin />;
  if (status === "error") return <div role="alert" className="finora-empty-state">Unable to check your session. <button onClick={() => { setStatus("loading"); setAttempt(attempt + 1); }}>Retry</button></div>;
  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}

function RedirectToLogin() {
  useEffect(() => { window.location.replace(loginUrl); }, []);
  return <p role="status">Redirecting to sign in…</p>;
}
