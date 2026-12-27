import React from "react";
import { render, screen } from "@testing-library/react";
import RiskAnalytics from "./RiskAnalytics";
import { api } from "../api";

jest.mock("../api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
test("shows recorded risk and explains insufficient history", async () => {
  api.get.mockResolvedValue({ data: { history: { observationCount: 1, unavailableReason: "At least three valid observations are required." },
    concentration: { topFive: [{ symbol: "INFY", weight: 0.6 }], concentrationIndex: 0.52 },
    contributions: { available: false, reason: "Insufficient aligned history." } } });
  render(<RiskAnalytics version={0} />);
  expect(await screen.findByText("60.00%")).toBeInTheDocument();
  expect(screen.getByText(/At least three valid/)).toBeInTheDocument();
  expect(screen.getByText("Insufficient aligned history.")).toBeInTheDocument();
});
test("labels modeled contributions with returned observation metadata", async () => {
  api.get.mockResolvedValue({ data: { history: { observationCount: 31, volatilityAnnual: null }, concentration: { topFive: [] },
    contributions: { available: true, observationCount: 252, startDate: "2024-01-01T03:45:00Z", endDate: "2024-12-31T03:45:00Z",
      contributions: [{ symbol: "INFY", fractionOfRisk: 1 }] } } });
  render(<RiskAnalytics version={1} />);
  expect(await screen.findByText(/252 synthetic observations/)).toHaveTextContent("2024-01-01 to 2024-12-31");
  expect(screen.getByText(/Uninvested cash is excluded/)).toBeInTheDocument();
  expect(screen.getByText(/do not reconstruct historical holdings/)).toBeInTheDocument();
});
