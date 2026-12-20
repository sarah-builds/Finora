import axios from "axios";

export const frontendUrl = process.env.REACT_APP_FRONTEND_URL || (process.env.NODE_ENV === "production" ? window.location.origin : "http://localhost:3000");
export const websiteUrl = new URL("/", frontendUrl).href;
export const loginUrl = new URL("/login", frontendUrl).href;
export function safeDashboardPath(path, basePath = process.env.PUBLIC_URL || (process.env.NODE_ENV === "production" ? "/app" : "")) {
  if (typeof path !== "string") return "/";
  const prefix = basePath.replace(/\/$/, "");
  const internalPath = prefix && (path === prefix || path.startsWith(prefix + "/")) ? path.slice(prefix.length) || "/" : path;
  return /^(\/|\/(orders|holdings|positions|funds|analytics|watchlist)|\/stocks\/(?:[A-Za-z0-9&]|%26){1,24})$/.test(internalPath) ? internalPath : "/";
}
export function signInDestination(path = window.location.pathname) {
  const safe = safeDashboardPath(path);
  const url = new URL(loginUrl);
  url.searchParams.set("returnTo", safe);
  return url.href;
}
export function signUpDestination(path = window.location.pathname) {
  const url = new URL(signInDestination(path));
  url.pathname = "/signup";
  return url.href;
}
export const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:8080"),
  withCredentials: true,
  timeout: 20000,
});
