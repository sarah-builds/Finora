export const dashboardUrl = process.env.REACT_APP_DASHBOARD_URL || (process.env.NODE_ENV === "production" ? "/app" : "http://localhost:3001");
function dashboardBase() {
  return new URL(dashboardUrl, window.location.origin);
}
export function safeDashboardPath(path) {
  if (typeof path !== "string") return "/";
  const prefix = dashboardBase().pathname.replace(/\/$/, "");
  const internalPath = prefix && (path === prefix || path.startsWith(prefix + "/")) ? path.slice(prefix.length) || "/" : path;
  return /^(\/|\/(orders|holdings|positions|funds|analytics|watchlist)|\/stocks\/(?:[A-Za-z0-9&]|%26){1,24})$/.test(internalPath) ? internalPath : "/";
}
export function dashboardDestination(returnTo) {
  const base = dashboardBase();
  const prefix = base.pathname.replace(/\/$/, "");
  const path = safeDashboardPath(returnTo);
  return new URL(prefix + (path === "/" ? "" : path) || "/", base.origin).href;
}
export function returnDestination() {
  return dashboardDestination(new URLSearchParams(window.location.search).get("returnTo"));
}
export function authSwitchPath(path) {
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");
  return returnTo ? path + "?" + new URLSearchParams({ returnTo: safeDashboardPath(returnTo) }).toString() : path;
}
