import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ProductShowcase from "./ProductShowcase";

test("shows the requested features and clearly labels illustrative quotes", () => {
  render(<ProductShowcase />);
  expect(screen.getByRole("heading", { name: "Everything you need to practise investing" })).toBeInTheDocument();
  expect(screen.getByText("Demo data")).toBeInTheDocument();
  expect(screen.getByText(/Illustrative quotes in INR/)).toBeInTheDocument();
  for (const title of ["Smart Watchlists", "Simulated Trading", "Portfolio Insights"]) {
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  }
  expect(screen.getByText("+1.24%")).toBeInTheDocument();
  expect(screen.getByText("-0.68%")).toBeInTheDocument();
});

test("searches, adds and removes stocks locally in the preview", () => {
  render(<ProductShowcase />);
  const search = screen.getByLabelText("Find a stock");
  fireEvent.change(search, { target: { value: "HDFC" } });
  fireEvent.click(screen.getByRole("button", { name: "Add HDFCBANK to preview watchlist" }));
  expect(search).toHaveValue("");
  expect(screen.getByRole("status")).toHaveTextContent("HDFCBANK added");
  fireEvent.change(search, { target: { value: "HDFC" } });
  expect(screen.getByRole("button", { name: "HDFCBANK already saved" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove HDFCBANK from preview watchlist" }));
  expect(screen.queryByRole("button", { name: "Remove HDFCBANK from preview watchlist" })).not.toBeInTheDocument();
  fireEvent.change(search, { target: { value: "unknown" } });
  expect(screen.getByText("No matching demo stocks.")).toBeInTheDocument();
});
