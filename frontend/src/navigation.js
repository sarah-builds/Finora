export const dashboardUrl = process.env.REACT_APP_DASHBOARD_URL || "http://localhost:3001";
export function safeDashboardPath(path) {
  return typeof path === "string" && /^(\/|\/(orders|holdings|positions|funds|analytics|watchlist)|\/stocks\/(?:[A-Za-z0-9&]|%26){1,24})$/.test(path) ? path : "/";
}
export function dashboardDestination(returnTo) {
  const base = new URL(dashboardUrl);
  return new URL(safeDashboardPath(returnTo), base.origin).href;
}
export function returnDestination() {
  return dashboardDestination(new URLSearchParams(window.location.search).get("returnTo"));
}
export function authSwitchPath(path) {
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");
  return returnTo ? path + "?" + new URLSearchParams({ returnTo: safeDashboardPath(returnTo) }).toString() : path;
}
