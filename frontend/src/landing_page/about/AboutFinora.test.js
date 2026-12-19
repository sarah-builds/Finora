import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import AboutPage from "./AboutPage";

test("renders the learning section and seven accessible FAQ disclosures", () => {
  render(<AboutPage />);
  expect(screen.getByRole("heading", { level: 1, name: "A better way to understand how investing works." })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Built around learning and exploration." })).toBeInTheDocument();
  const questions = [
    "Is Finora real-money trading?", "Do I need to create an account?",
    "How much virtual money do I receive?", "How long does a guest session last?",
    "Are the stock prices live?", "Can I track my portfolio?", "Does Finora provide investment advice?",
  ];
  for (const question of questions) {
    const summary = screen.getByText(question).closest("summary");
    expect(summary.tagName).toBe("SUMMARY");
    expect(summary.parentElement).not.toHaveAttribute("open");
    fireEvent.click(summary);
    expect(summary.parentElement).toHaveAttribute("open");
    fireEvent.click(summary);
    expect(summary.parentElement).not.toHaveAttribute("open");
  }
  expect(screen.getByText(/Guest sessions last 24 hours/)).toBeInTheDocument();
});
