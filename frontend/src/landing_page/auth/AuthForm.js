import React, { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { returnDestination, authSwitchPath } from "../../navigation";
import "./auth.css";

export default function AuthForm({ mode, guest = false }) {
  const registering = mode === "register";
  const [values, setValues] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = React.useRef(false);
  function change(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }
  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const issues = {};
    if (registering && (!values.name.trim() || values.name.trim().length > 100)) issues.name = "Enter your full name (up to 100 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) || values.email.trim().length > 254) issues.email = "Enter a valid email address.";
    if (values.password.length < 8 || new TextEncoder().encode(values.password).length > 72) issues.password = "Use at least 8 characters and no more than 72 bytes.";
    if (registering && values.confirm !== values.password) issues.confirm = "Passwords must match.";
    setErrors(issues);
    setMessage("");
    if (Object.keys(issues).length) return;
    submitting.current = true;
    setBusy(true);
    try {
      await api.post(`/api/auth/${registering ? "register" : "login"}`, {
        ...(registering ? { name: values.name.trim() } : {}), email: values.email.trim(), password: values.password,
      });
      setMessage(registering ? "Account created. Opening your dashboard…" : "Signed in. Opening your dashboard…");
      window.location.assign(returnDestination());
    } catch (error) {
      setErrors({ form: error.response?.data?.error || "Unable to connect. Please try again." });
      submitting.current = false;
      setBusy(false);
    }
  }
  function field(name, label, type, autoComplete) {
    return <div className="finora-auth-field" key={name}>
      <label htmlFor={`auth-${name}`}>{label}</label>
      <input id={`auth-${name}`} name={name} type={type} autoComplete={autoComplete} value={values[name]} onChange={change}
        required aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `error-${name}` : undefined} />
      {errors[name] && <span className="finora-auth-error" id={`error-${name}`}>{errors[name]}</span>}
    </div>;
  }
  return <main className="finora-auth">
    <section className="finora-auth-card" aria-labelledby="auth-title">
      <p className="finora-auth-kicker">Finora account</p>
      <h1 id="auth-title">{registering ? "Create an account" : "Sign in"}</h1>
      <p className="finora-auth-intro">{registering ? "Set up your portfolio workspace." : "Access your portfolio workspace."}</p>
      {guest && <p role="note">Your guest portfolio and trading history are temporary and will not transfer to a permanent account.</p>}
      <form onSubmit={submit} noValidate>
        {registering && field("name", "Full name", "text", "name")}
        {field("email", "Email address", "email", "email")}
        {field("password", "Password", visible ? "text" : "password", registering ? "new-password" : "current-password")}
        {registering && field("confirm", "Confirm password", visible ? "text" : "password", "new-password")}
        <button type="button" className="finora-auth-toggle" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? "Hide passwords" : "Show passwords"}</button>
        {errors.form && <p role="alert" className="finora-auth-error">{errors.form}</p>}
        {message && <p role="status" className="finora-auth-success">{message}</p>}
        <button className="finora-button finora-button--primary finora-auth-submit" disabled={busy} type="submit">
          {busy ? "Please wait…" : registering ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="finora-auth-switch">{registering ? <>Already have an account? <Link to={authSwitchPath("/login")}>Sign in</Link></> : <>New to Finora? <Link to={authSwitchPath("/signup")}>Create an account</Link></>}</p>
    </section>
  </main>;
}
