import React from "react";
import { render, screen } from "@testing-library/react";
import PortfolioAnalytics from "./PortfolioAnalytics";
import GeneralContext from "./GeneralContext";
import { api } from "../api";
import { Bar, Line } from "react-chartjs-2";

jest.mock("../api", () => ({ api: { get: jest.fn() } }));
jest.mock("./RiskAnalytics", () => () => <div>Portfolio risk</div>);
jest.mock("react-chartjs-2", () => ({
  Bar: jest.fn(() => <div>Holding return chart</div>),
  Line: jest.fn(() => <div>Performance chart</div>),
  Doughnut: () => <div>Allocation chart</div>,
}));

const overview = {
  portfolioValuePaise: 10000, investedCostPaise: 9000, walletBalancePaise: 100000,
  totalAssetValuePaise: 110000, unrealizedPnlPaise: 1000, realizedPnlPaise: 0,
  combinedPnlPaise: 1000, combinedReturnPercent: 1, valuationComplete: true,
  allocation: [{ symbol: "INFY", valuePaise: 10000, percent: 100 }],
  performers: { best: [], worst: [], highestValue: [], positive: [], negative: [] }, recentOrders: [],
};
function renderAnalytics() {
  return render(<GeneralContext.Provider value={{ version: 0 }}><PortfolioAnalytics /></GeneralContext.Provider>);
}
beforeEach(() => {
  Bar.mockImplementation(() => <div>Holding return chart</div>);
  Line.mockImplementation(() => <div>Performance chart</div>);
});
test("performance plots only stored observations without connecting missing dates", async () => {
  api.get.mockResolvedValueOnce({ data: overview }).mockResolvedValueOnce({ data: { snapshots: [
    { snapshotDate: "2025-01-01", totalAssetValuePaise: 100000 },
    { snapshotDate: "2025-01-05", totalAssetValuePaise: 110000 },
  ] } });
  renderAnalytics();
  await screen.findByText("Performance chart");
  const chart = Line.mock.calls[0][0].data;
  expect(chart.datasets[0].data).toEqual([
    { x: Date.parse("2025-01-01T00:00:00+05:30"), y: 100000 },
    { x: Date.parse("2025-01-05T00:00:00+05:30"), y: 110000 },
  ]);
  expect(chart.datasets[0].showLine).toBe(false);
});
test("insufficient history and incomplete valuations have clear states", async () => {
  api.get.mockResolvedValueOnce({ data: { ...overview, valuationComplete: false, allocation: [] } })
    .mockResolvedValueOnce({ data: { snapshots: [] } });
  renderAnalytics();
  await screen.findByText(/At least two dates/);
  expect(screen.getByRole("alert")).toHaveTextContent("lack a current valid quote");
  expect(screen.getByText("Allocation is unavailable until quotes are valid.")).toBeInTheDocument();
});


test("uses backend rankings for the return chart and excludes positive returns from underperformers", async () => {

  api.get.mockResolvedValueOnce({ data: { ...overview, performers: {
    best: [{ symbol: "AAA", returnPercent: 12.5 }],
    worst: [{ symbol: "BBB", returnPercent: -4 }, { symbol: "AAA", returnPercent: 12.5 }],
  } } }).mockResolvedValueOnce({ data: { snapshots: [] } });
  renderAnalytics();
  await screen.findByText("Holding return chart");
  expect(Bar.mock.calls[0][0].data.datasets[0].data).toEqual([12.5, -4]);
  expect(screen.getByText("-4.00%")).toBeInTheDocument();
});

test("history failures can be retried independently of portfolio metrics", async () => {
  const { fireEvent } = require("@testing-library/react");
  api.get.mockResolvedValueOnce({ data: overview }).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: { snapshots: [] } });
  renderAnalytics();
  fireEvent.click(await screen.findByRole("button", { name: "Retry history" }));
  await screen.findByText(/At least two dates/);
  expect(api.get.mock.calls.filter(([path]) => path === "/api/portfolio/overview")).toHaveLength(1);
});


