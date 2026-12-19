import { api } from "./api";
import { dashboardDestination } from "./navigation";
import { useState, useRef } from "react";

export async function ensureDemoSession() {
  try { return (await api.get("/api/auth/me")).data.user; }
  catch (error) {
    if (error.response?.status !== 401) throw error;
    return (await api.post("/api/auth/guest")).data.user;
  }
}
export async function enterDemo() {
  await ensureDemoSession();
  window.location.assign(dashboardDestination("/"));
}

export function useDemoEntry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function start() {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError("");
    try { await enterDemo(); }
    catch (err) { setError(err.response?.data?.error || "Unable to open the demo. Please try again."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return { start, busy, error };
}
