import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import HowItWorks, { HowItWorksSection } from "./HowItWorks";
import { useDemoEntry } from "../guest";

jest.mock("../guest", () => ({ useDemoEntry: jest.fn() }));

test("shows the ordered steps and uses the existing demo entry", () => {
  const start = jest.fn();
  useDemoEntry.mockReturnValue({ start, busy: false, error: "" });
  render(<HowItWorksSection />);
  expect(screen.getByRole("heading", { level: 2, name: "Your first trade is just three steps away." })).toBeInTheDocument();
  const steps = within(screen.getByRole("list")).getAllByRole("listitem");
  expect(steps).toHaveLength(3);
  expect(steps.map((step) => within(step).getByRole("heading").textContent)).toEqual([
    "Explore Stocks", "Practise Trading", "Review Your Portfolio",
  ]);
  expect(screen.getByText(/Guest demo sessions last 24 hours/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try Paper Trading" }));
  expect(start).toHaveBeenCalledTimes(1);
});

test("the standalone page has a primary heading", () => {
  useDemoEntry.mockReturnValue({ start: jest.fn(), busy: false, error: "" });
  render(<HowItWorks />);
  expect(screen.getByRole("heading", { level: 1, name: "Your first trade is just three steps away." })).toBeInTheDocument();
});
