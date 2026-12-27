import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
import Home from "./Home";
import { api } from "../api";

jest.mock("react-router-dom", () => {
  const { TextEncoder, TextDecoder } = require("util");
  global.TextEncoder = TextEncoder;
  global.TextDecoder = TextDecoder;
  return jest.requireActual("react-router");
});
jest.mock("../api", () => ({
  api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
  websiteUrl: "http://localhost:3000/", signUpDestination: () => "http://localhost:3000/signup",
}));
jest.mock("../trading/format", () => ({ ...jest.requireActual("../trading/format"), tradeKey: () => "test-order-key" }));
let mockUser;
jest.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: mockUser, logout: jest.fn() }) }));
jest.mock("react-chartjs-2", () => ({ Line: () => <div>Line chart</div>,
  Doughnut: () => <div>Allocation chart</div>, Bar: () => <div>Bar chart</div> }));

const quote = { symbol: "INFY", name: "Infosys", pricePaise: 155545, tradeable: true, provider: "demo" };
const holding = { _id: "holding", symbol: "INFY", name: "Infosys", qty: 2, avg: 1555.45,
  costBasisPaise: 311090, currentValuePaise: 311090, pricePaise: 155545, unrealizedPnlPaise: 0,
  returnPercent: 0, quote };
const overview = { source: "demo", valuationComplete: true, portfolioValuePaise: 0, investedCostPaise: 0,
  walletBalancePaise: 10000000, totalAssetValuePaise: 10000000, realizedPnlPaise: 0,
  unrealizedPnlPaise: 0, combinedPnlPaise: 0, allocation: [], recentOrders: [],
  performers: { best: [], worst: [], highestValue: [], positive: [], negative: [] } };

beforeEach(() => {
  mockUser = { name: "Alice", isGuest: false };
  api.get.mockImplementation(async (path) => {
    const data = {
      "/api/watchlist": { items: [{ symbol: "INFY", instrument: { companyName: "Infosys" }, quote }] },
      "/allholdings": [holding], "/api/orders": [],
      "/api/wallet": { availableBalancePaise: 10000000 },
      "/api/wallet/transactions": { transactions: [], nextCursor: null },
      "/api/portfolio/overview": overview, "/api/portfolio/performance": { snapshots: [] },
    }[path];
    if (data === undefined) throw new Error("Unexpected request: " + path);
    return { data };
  });
});
function openPage(path) {
  return render(<MemoryRouter initialEntries={[path]}><Home /></MemoryRouter>);
}
test.each([
  ["/", "Hi, Alice", "Overview"], ["/watchlist", "Personal Watchlist", "Watchlist"],
  ["/holdings", "Holdings (1)", "Holdings"], ["/orders", "Orders (0)", "Orders"],
  ["/funds", "Virtual wallet", "Funds"], ["/analytics", "Portfolio analytics", "Analytics"],
])("direct navigation and remount at %s render the selected page", async (path, heading, link) => {
  window.history.replaceState({}, "", path);
  const mount = () => render(<BrowserRouter><Home /></BrowserRouter>);
  const first = mount();
  await screen.findByRole("heading", { name: heading });
  first.unmount();
  mount();
  await screen.findByRole("heading", { name: heading });
  const nav = screen.getByRole("navigation", { name: "Dashboard navigation" });
  const links = within(nav).getAllByRole("link");
  expect(links).toHaveLength(8);
  expect(links.map((item) => item.textContent)).toEqual([
    "Overview", "Watchlist", "Holdings", "Orders", "Funds", "Analytics", "Backtester", "Insights Assistant",
  ]);
  expect(within(nav).getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");
  if (path !== "/watchlist") {
    expect(screen.queryByRole("heading", { name: "Personal Watchlist" })).not.toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url === "/api/watchlist")).toBe(path === "/");
  }
});
test("navigation updates the active link and keeps the shared sidebar", async () => {
  openPage("/watchlist");
  await screen.findByRole("heading", { name: "Personal Watchlist" });
  const nav = screen.getByRole("navigation", { name: "Dashboard navigation" });
  fireEvent.click(within(nav).getByRole("link", { name: "Orders" }));
  await screen.findByRole("heading", { name: "Orders (0)" });
  expect(within(nav).getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("heading", { name: "Personal Watchlist" })).not.toBeInTheDocument();
  expect(api.get.mock.calls.filter(([url]) => url === "/api/watchlist")).toHaveLength(1);
});

test("overview uses recorded values, holdings and a compact watchlist", async () => {
  const getDefault = api.get.getMockImplementation();
  api.get.mockImplementation(async (path) => {
    if (path === "/api/portfolio/overview") return { data: { ...overview,
      positions: [{ symbol: "INFY", name: "Infosys", valid: true, marketValuePaise: 311090 }],
      allocation: [{ symbol: "INFY", percent: 100, valuePaise: 311090 }],
      recentOrders: [{ _id: "order", mode: "BUY", symbol: "INFY", status: "EXECUTED" }],
    } };
    if (path === "/api/portfolio/performance") return { data: { snapshots: [
      { snapshotDate: "2025-01-01", totalAssetValuePaise: 10000000, source: "demo" },
      { snapshotDate: "2025-01-02", totalAssetValuePaise: 10010000, source: "demo" },
    ] } };
    return getDefault(path);
  });
  openPage("/");
  await screen.findByText("Line chart");
  expect(screen.getByText("Simulated market data", { exact: false })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Top holdings" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Recent orders" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Watchlist preview" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Personal Watchlist" })).not.toBeInTheDocument();
});

test("stock search shortcut focuses the watchlist search", async () => {
  openPage("/watchlist?search=1");
  expect(await screen.findByLabelText("Find a stock")).toHaveFocus();
});

test("legacy positions route redirects to holdings", async () => {
  openPage("/positions");
  expect(await screen.findByRole("heading", { name: "Holdings (1)" })).toBeInTheDocument();
});

test("stock details remain reachable within the shared shell", async () => {
  const getDefault = api.get.getMockImplementation();
  api.get.mockImplementation(async (path) => {
    if (path === "/api/stocks/INFY") return { data: { instrument: { symbol: "INFY", companyName: "Infosys" }, quote } };
    if (path === "/api/stocks/INFY/candles") return { data: { provider: "demo", source: "Simulated fixture",
      frequency: "simulated daily", latestTimestamp: "2025-01-17T03:45:00Z",
      candles: [{ timestamp: "2025-01-16T03:45:00Z", closePaise: 155000 },
        { timestamp: "2025-01-17T03:45:00Z", closePaise: 155545 }] } };
    return getDefault(path);
  });
  openPage("/stocks/INFY");
  expect(await screen.findByRole("heading", { name: "Infosys" })).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Dashboard navigation" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Personal Watchlist" })).not.toBeInTheDocument();
  await screen.findByText("Line chart");
  expect(screen.getByText(/Simulated history/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "3M" }));
  await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/stocks/INFY/candles", { params: { period: "3M" } }));
  fireEvent.click(await screen.findByRole("button", { name: "Sell" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Sell Infosys");
});
test("guest sessions can navigate and open buy and sell actions", async () => {
  mockUser = { name: "Guest", isGuest: true, expiresAt: "2026-12-20T12:00:00Z" };
  openPage("/watchlist");
  await screen.findByRole("button", { name: "Buy" });
  fireEvent.click(screen.getByRole("button", { name: "Buy" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Buy Infosys");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  const nav = screen.getByRole("navigation", { name: "Dashboard navigation" });
  fireEvent.click(within(nav).getByRole("link", { name: "Holdings" }));
  await screen.findByRole("heading", { name: "Holdings (1)" });
  fireEvent.click(screen.getByRole("button", { name: "Sell" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Sell Infosys");
  await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === "/api/watchlist")).toHaveLength(1));
});

test.each([false, true])("watchlist and trades use the existing endpoints (guest: %s)", async (isGuest) => {
  mockUser = { name: isGuest ? "Guest" : "Alice", isGuest, expiresAt: "2026-12-20T12:00:00Z" };
  let saved = true;
  const getDefault = api.get.getMockImplementation();
  api.get.mockImplementation(async (path) => {
    if (path === "/api/watchlist") return { data: { items: saved ? [{ symbol: "INFY", instrument: { companyName: "Infosys" }, quote }] : [] } };
    if (path === "/api/stocks") return { data: { instruments: [{ symbol: "INFY", companyName: "Infosys" }] } };
    return getDefault(path);
  });
  api.delete.mockImplementation(async () => { saved = false; });
  api.post.mockImplementation(async (path) => { if (path === "/api/watchlist") saved = true; return {}; });
  openPage("/watchlist");
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  await screen.findByText(/Your watchlist is empty/);
  expect(api.delete).toHaveBeenCalledWith("/api/watchlist/INFY");
  fireEvent.change(screen.getByLabelText("Find a stock"), { target: { value: "Infosys" } });
  fireEvent.click(await screen.findByRole("button", { name: "Add" }));
  await screen.findByRole("button", { name: "Buy" });
  expect(api.post).toHaveBeenCalledWith("/api/watchlist", { symbol: "INFY" });
  fireEvent.click(screen.getByRole("button", { name: "Buy" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm buy" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(api.post).toHaveBeenCalledWith("/newOrder", { symbol: "INFY", qty: 1, mode: "BUY" }, expect.any(Object));
  const nav = screen.getByRole("navigation", { name: "Dashboard navigation" });
  fireEvent.click(within(nav).getByRole("link", { name: "Holdings" }));
  fireEvent.click(await screen.findByRole("button", { name: "Sell" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm sell" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(api.post).toHaveBeenCalledWith("/newOrder", { symbol: "INFY", qty: 1, mode: "SELL" }, expect.any(Object));
});

test("holdings summary uses recorded values and leaves unavailable valuations blank", async () => {
  const getDefault = api.get.getMockImplementation();
  api.get.mockImplementation(async (path) => {
    if (path === "/allholdings") return { data: [holding, {
      ...holding, _id: "other", name: "Other stock", symbol: "OTHER", costBasisPaise: 100000,
      currentValuePaise: null, pricePaise: null, unrealizedPnlPaise: null, returnPercent: null, quote: null,
    }] };
    return getDefault(path);
  });
  openPage("/holdings");
  await screen.findByRole("heading", { name: "Holdings (2)" });
  expect(screen.getByText(/Some quotes are unavailable/)).toBeInTheDocument();
  expect(screen.getByText("₹4,110.90")).toBeInTheDocument();
  const other = screen.getByRole("row", { name: /Other stock/ });
  expect(within(other).getByRole("button", { name: "Sell" })).toBeDisabled();
  fireEvent.click(within(screen.getByRole("row", { name: /Infosys/ })).getByRole("button", { name: "Sell" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Sell Infosys");
});

test("order filters include earlier pages and preserve recorded statuses", async () => {
  const recent = Array.from({ length: 100 }, (_, i) => ({
    _id: String(100 - i), name: "Recent stock", symbol: "REC", mode: "BUY", qty: 1,
    status: i === 0 ? "REJECTED" : "EXECUTED", pricePaise: 10000, totalPaise: 10000,
    executedAt: i === 0 ? null : "2025-01-17T03:45:00Z",
  }));
  const older = [{ _id: "0", name: "Older stock", symbol: "OLD", mode: "SELL", qty: 2,
    status: "EXECUTED", pricePaise: 20000, totalPaise: 40000, realizedPnlPaise: 5000,
    executedAt: "2025-01-16T03:45:00Z" }];
  const getDefault = api.get.getMockImplementation();
  api.get.mockImplementation(async (path, options) => {
    if (path === "/api/orders") return { data: options?.params?.cursor ? older : recent };
    return getDefault(path);
  });
  openPage("/orders");
  await screen.findByRole("heading", { name: "Orders (100)" });
  const rejected = screen.getAllByRole("row").find((row) => row.textContent.includes("REJECTED"));
  expect(within(rejected).getAllByRole("cell")[3]).toHaveTextContent("—");
  fireEvent.click(screen.getByRole("button", { name: "Sell" }));
  await screen.findByRole("heading", { name: "Orders (1)" });
  expect(screen.getByRole("button", { name: "Sell" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("row", { name: /Older stock/ })).toHaveTextContent("₹50.00");
  expect(api.get).toHaveBeenCalledWith("/api/orders", { params: { cursor: "1" } });
  fireEvent.click(screen.getByRole("button", { name: "Executed" }));
  await screen.findByRole("heading", { name: "Orders (100)" });
  expect(screen.queryByText("REJECTED")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Buy" }));
  await screen.findByRole("heading", { name: "Orders (100)" });
  expect(screen.queryByText("Older stock")).not.toBeInTheDocument();
});

test("orders can load earlier records and retry an unsuccessful request", async () => {
  const getDefault = api.get.getMockImplementation();
  let failed = false;
  const recent = Array.from({ length: 100 }, (_, i) => ({ _id: String(100 - i), symbol: "REC", mode: "BUY" }));
  api.get.mockImplementation(async (path, options) => {
    if (path !== "/api/orders") return getDefault(path);
    if (!failed) { failed = true; throw new Error("offline"); }
    return { data: options?.params?.cursor ? [{ _id: "0", symbol: "OLD", status: "PENDING" }] : recent };
  });
  openPage("/orders");
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  fireEvent.click(await screen.findByRole("button", { name: "Load earlier orders" }));
  await screen.findByRole("heading", { name: "Orders (101)" });
  expect(screen.getByText("PENDING")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load earlier orders" })).not.toBeInTheDocument();
});

