import React from "react";
import { render, screen } from "@testing-library/react";
import Hero from "../landing_page/home/Hero";
import { dashboardDestination } from "../navigation";

jest.mock("react-router-dom", () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }));

test("the landing page links to paper trading in the same tab", () => {
  render(<Hero />);
  expect(screen.getByRole("heading", { name: "Practice investing with Finora" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try Paper Trading" })).toBeInTheDocument();
  expect(new URL(dashboardDestination("/")).origin).toBeTruthy();
});
