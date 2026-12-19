import React from "react";
import { render, screen, within } from "@testing-library/react";
import FeaturesBenefits from "./FeaturesBenefits";

test("presents six benefits with clearly labeled illustrative previews", () => {
  render(<FeaturesBenefits />);
  const section = screen.getByRole("region", { name: "Practice smarter. Understand your investments." });
  const cards = within(section).getAllByRole("article");
  expect(cards).toHaveLength(6);
  for (const name of ["Stock Discovery", "Personal Watchlists", "Virtual Wallet", "Paper Trading", "Transaction History", "Portfolio Analytics"]) {
    expect(within(section).getByRole("heading", { name })).toBeInTheDocument();
  }
  expect(within(section).getByText("Start with ₹1,00,000 in simulated funds.")).toBeInTheDocument();
  expect(within(section).getByText("Stock search preview · demo data")).toBeInTheDocument();
  expect(within(section).getByText("Allocation preview · illustrative data")).toBeInTheDocument();
});
