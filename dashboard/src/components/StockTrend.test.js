import React from "react";
import { render, screen } from "@testing-library/react";
import StockTrend from "./StockTrend";
import { api } from "../api";
import { stockHistory } from "../trading/stockHistory";

jest.mock("../api", () => ({ api: { get: jest.fn() } }));
jest.mock("react-chartjs-2", () => ({ Line: () => <div>Trend chart</div> }));

test("renders only returned candles and labels simulated trends", async () => {
  api.get.mockResolvedValue({ data: { provider: "demo", source: "Simulated fixture", candles: [
    { timestamp: "2025-01-16T03:45:00Z", closePaise: 10000 },
    { timestamp: "2025-01-17T03:45:00Z", closePaise: 10100 },
  ] } });
  render(<StockTrend symbol="TESTTREND" />);
  expect(await screen.findByRole("img", { name: /TESTTREND.*simulated/ })).toBeInTheDocument();
  expect(screen.getByText("1W · Simulated")).toBeInTheDocument();
  await stockHistory("TESTTREND", "1W");
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("does not draw a trend with insufficient history", async () => {
  api.get.mockResolvedValue({ data: { candles: [] } });
  render(<StockTrend symbol="EMPTYTREND" />);
  expect(await screen.findByText("Trend unavailable")).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
