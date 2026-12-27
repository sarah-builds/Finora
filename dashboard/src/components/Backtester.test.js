import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Backtester from "./Backtester";
import { api } from "../api";

jest.mock("../api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock("react-chartjs-2", () => ({ Line: () => <div>Chart</div> }));
const originalCrypto = Object.getOwnPropertyDescriptor(window, "crypto");
beforeAll(() => Object.defineProperty(window, "crypto", { configurable: true, value: {
  getRandomValues: (bytes) => { bytes.fill(42); return bytes; },
} }));
afterAll(() => { if (originalCrypto) Object.defineProperty(window, "crypto", originalCrypto); });
beforeEach(() => { api.get.mockReset(); api.post.mockReset(); });
test("selects an uploaded dataset and displays the saved result", async () => {
  api.get.mockImplementation((path) => Promise.resolve({ data: path.endsWith("datasets") ? {
    minimumCandles: 52, datasets: [{ type: "synthetic", symbol: "INFY", version: "synthetic-v1", name: "INFY", rowCount: 500 },
      { type: "csv", id: "abc", name: "Sixty", version: "csv-v1", rowCount: 60 }],
  } : { runs: [] } }));
  api.post.mockResolvedValue({ data: { run: { _id: "run", dataset: { type: "csv", name: "Sixty", version: "csv-v1" },
    initialCapitalPaise: 10000000, summary: { finalEquityPaise: 10000000, totalReturnPercent: 0,
      maxDrawdownPercent: 0, closedTrades: 0, winningTrades: 0, losingTrades: 0, winRatePercent: null,
      realizedPnlPaise: 0, unrealizedPnlPaise: 0, cashPaise: 10000000, openPosition: null },
    trades: [], equityCurve: [{ timestamp: "2025-01-01T00:00:00Z", equityPaise: 10000000 }],
    priceSeries: [{ timestamp: "2025-01-01T00:00:00Z", closePaise: 100, sma20Paise: null, sma50Paise: null }] } } });
  render(<Backtester />);
  const select = await screen.findByLabelText("Dataset");
  fireEvent.change(select, { target: { value: "abc" } });
  expect(screen.getByText(/10 after SMA warmup/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Run backtest" }));
  expect(await screen.findByText("Equity curve")).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith("/api/backtests", { dataset: { type: "csv", id: "abc" }, initialCapitalPaise: 10000000,
    submissionKey: "2a".repeat(16) });
  expect(screen.getByText("No trades were executed.")).toBeInTheDocument();
  expect(screen.getByText("Unavailable")).toBeInTheDocument();
});

test("retries the same submission key after an uncertain response", async () => {
  api.get.mockImplementation((path) => Promise.resolve({ data: path.endsWith("datasets") ? {
    minimumCandles: 52, datasets: [{ type: "synthetic", symbol: "INFY", version: "synthetic-v1", name: "INFY", rowCount: 500 }],
  } : { runs: [] } }));
  api.post.mockRejectedValue(new Error("Request failed"));
  render(<Backtester />);
  const submit = await screen.findByRole("button", { name: "Run backtest" });
  fireEvent.click(submit);
  await screen.findByRole("alert");
  fireEvent.click(submit);
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
  expect(api.post.mock.calls[0][1].submissionKey).toBe(api.post.mock.calls[1][1].submissionKey);
});

test("loads the next page of saved runs", async () => {
  const run = (id) => ({ _id: id, dataset: { name: id }, createdAt: "2025-01-01", summary: { totalReturnPercent: 2 } });
  api.get.mockImplementation((path, options) => Promise.resolve({ data: path.endsWith("datasets") ? {
    minimumCandles: 52, datasets: [],
  } : options ? { runs: [run("older")], nextCursor: null } : { runs: [run("newer")], nextCursor: "cursor" } }));
  render(<Backtester />);
  fireEvent.click(await screen.findByRole("button", { name: "Load more saved runs" }));
  expect(await screen.findByRole("button", { name: /older/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /newer/ })).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith("/api/backtests", { params: { before: "cursor" } });
});

test("a failed page request preserves the current runs and can be retried", async () => {
  const run = { _id: "recent", dataset: { name: "Recent" }, createdAt: "2025-01-01", summary: { totalReturnPercent: 1 } };
  let attempts = 0;
  api.get.mockImplementation((path, options) => {
    if (path.endsWith("datasets")) return Promise.resolve({ data: { datasets: [], minimumCandles: 52 } });
    if (!options) return Promise.resolve({ data: { runs: [run], nextCursor: "cursor" } });
    if (attempts++ === 0) return Promise.reject(new Error("Unavailable"));
    return Promise.resolve({ data: { runs: [], nextCursor: null } });
  });
  render(<Backtester />);
  const more = await screen.findByRole("button", { name: "Load more saved runs" });
  fireEvent.click(more);
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load more saved runs.");
  expect(screen.getByRole("button", { name: /Recent/ })).toBeInTheDocument();
  fireEvent.click(more);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Load more saved runs" })).not.toBeInTheDocument());
});
