import axios from "axios";

export const frontendUrl = process.env.REACT_APP_FRONTEND_URL || "http://localhost:3000";
export const websiteUrl = new URL("/", frontendUrl).href;
export const loginUrl = new URL("/login", frontendUrl).href;
export function signInDestination(path = window.location.pathname) {
  const safe = /^(\/|\/(orders|holdings|positions|funds|analytics|watchlist)|\/stocks\/(?:[A-Za-z0-9&]|%26){1,24})$/.test(path) ? path : "/";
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
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:8080",
  withCredentials: true,
  timeout: 20000,
});
