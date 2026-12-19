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
  ["/", "Portfolio overview", "Overview"], ["/watchlist", "Personal Watchlist", "Watchlist"],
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
  expect(within(nav).getAllByRole("link")).toHaveLength(6);
  expect(within(nav).getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");
  if (path !== "/watchlist") {
    expect(screen.queryByRole("heading", { name: "Personal Watchlist" })).not.toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url === "/api/watchlist")).toBe(false);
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
