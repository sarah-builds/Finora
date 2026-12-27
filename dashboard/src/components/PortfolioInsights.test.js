import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PortfolioInsights from "./PortfolioInsights";
import { api } from "../api";

jest.mock("../api", () => ({ api: { post: jest.fn() } }));
beforeEach(() => jest.clearAllMocks());
const response = { intent: "value", answer: "Invested portfolio value is ₹100.00.",
  metrics: [{ label: "Invested portfolio value", value: 10000, unit: "paise" }],
  dataSource: { portfolio: "demo" }, limitations: ["Market prices are simulated."] };

test("suggestions submit and show loading and calculated evidence", async () => {
  let resolve;
  api.post.mockReturnValue(new Promise((done) => { resolve = done; }));
  render(<PortfolioInsights />);
  fireEvent.click(screen.getByRole("button", { name: "What is my current portfolio value?" }));
  expect(screen.getByRole("status")).toHaveTextContent("Calculating");
  expect(api.post).toHaveBeenCalledWith("/api/portfolio/insights", { question: "What is my current portfolio value?" });
  resolve({ data: response });
  expect(await screen.findByText(/Invested portfolio value is/)).toBeInTheDocument();
  expect(screen.getByText("Market prices are simulated.")).toBeInTheDocument();
});

test("typed questions display unsupported answers and API failures", async () => {
  api.post.mockResolvedValueOnce({ data: { intent: "unsupported", answer: "I can currently answer supported questions.", metrics: [], limitations: [] } })
    .mockRejectedValueOnce(new Error("Unavailable"));
  render(<PortfolioInsights />);
  const input = screen.getByLabelText("Your question");
  fireEvent.change(input, { target: { value: "What is the weather?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask assistant" }));
  expect(await screen.findByText(/I can currently answer supported/)).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "What is my balance?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask assistant" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load");
  await waitFor(() => expect(input).toHaveValue("What is my balance?"));
});

test("empty questions are rejected locally", () => {
  render(<PortfolioInsights />);
  fireEvent.click(screen.getByRole("button", { name: "Ask assistant" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a question first.");
  expect(api.post).not.toHaveBeenCalled();
});

test("shows historical sources and observation period alongside simulated disclosures", async () => {
  api.post.mockResolvedValueOnce({ data: { intent: "weeklyChange", answer: "Recorded account value changed.",
    metrics: [], dataSource: { portfolio: "demo", history: ["demo"] },
    observationPeriod: { start: "2025-01-01", end: "2025-01-08", observations: 2 }, limitations: [] } });
  render(<PortfolioInsights />);
  fireEvent.click(screen.getByRole("button", { name: "What changed in my portfolio recently?" }));
  expect(await screen.findByText(/Historical source · Simulated market data/)).toBeInTheDocument();
  expect(screen.getByText(/Observed period · 2025-01-01 to 2025-01-08/)).toBeInTheDocument();
  expect(screen.getByText(/Simulated prices and account records/)).toBeInTheDocument();
});

test("displays invested value, wallet and total account value distinctly", async () => {
  api.post.mockResolvedValueOnce({ data: { intent: "value", answer: "Your total account value is ₹150.00.",
    metrics: [{ label: "Invested portfolio value", value: 10000, unit: "paise" },
      { label: "Available wallet balance", value: 5000, unit: "paise" },
      { label: "Total account value", value: 15000, unit: "paise" }],
    dataSource: { portfolio: "demo" }, limitations: ["Market prices are simulated."] } });
  render(<PortfolioInsights />);
  fireEvent.click(screen.getByRole("button", { name: "What is my current portfolio value?" }));
  expect(await screen.findByText("Invested portfolio value")).toBeInTheDocument();
  expect(screen.getByText("Available wallet balance")).toBeInTheDocument();
  expect(screen.getByText("Total account value")).toBeInTheDocument();
});
