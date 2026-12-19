import React, { useEffect, useState } from "react";
import { api } from "../../api";
import { returnDestination } from "../../navigation";
import AuthForm from "./AuthForm";

export default function AuthPage({ mode }) {
  const [status, setStatus] = useState("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.get("/api/auth/me").then(({ data }) => {
      if (!active) return;
      if (data.user?.isGuest) setStatus("guest");
      else window.location.replace(returnDestination());
    })
      .catch((error) => { if (active) setStatus(error.response?.status === 401 ? "anonymous" : "error"); });
    return () => { active = false; };
  }, [attempt]);
  if (status === "checking") return <p role="status">Checking your session…</p>;
  if (status === "error") return <p role="alert">Unable to check your session. <button onClick={() => { setStatus("checking"); setAttempt(attempt + 1); }}>Retry</button></p>;
  return <AuthForm mode={mode} guest={status === "guest"} />;
}
