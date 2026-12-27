import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Backtester from "./Backtester";
import { api } from "../api";

jest.mock("../api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock("react-chartjs-2", () => ({ Line: () => <div>Chart</div> }));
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
  expect(api.post).toHaveBeenCalledWith("/api/backtests", { dataset: { type: "csv", id: "abc" }, initialCapitalPaise: 10000000 });
  expect(screen.getByText("No trades were executed.")).toBeInTheDocument();
  expect(screen.getByText("Unavailable")).toBeInTheDocument();
});
