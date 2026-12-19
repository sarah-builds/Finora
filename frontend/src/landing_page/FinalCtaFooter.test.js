import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import OpenAccount from "./OpenAccount";
import Footer from "./Footer";
import { useDemoEntry } from "../guest";
import { dashboardDestination } from "../navigation";

jest.mock("../guest", () => ({ useDemoEntry: jest.fn() }));
jest.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}));

test("final CTA opens registration and starts the existing demo flow", () => {
  const start = jest.fn();
  useDemoEntry.mockReturnValue({ start, busy: false, error: "" });
  render(<OpenAccount />);
  expect(screen.getByRole("link", { name: "Create a Permanent Account" })).toHaveAttribute("href", "/signup");
  fireEvent.click(screen.getByRole("button", { name: "Try Finora Free" }));
  expect(start).toHaveBeenCalledTimes(1);
});

test("footer links use real routes and demo entry", () => {
  const start = jest.fn();
  useDemoEntry.mockReturnValue({ start, busy: false, error: "" });
  render(<Footer />);
  expect(screen.getByRole("link", { name: "Watchlist" })).toHaveAttribute("href", dashboardDestination("/watchlist"));
  expect(screen.getByRole("link", { name: "Portfolio Analytics" })).toHaveAttribute("href", dashboardDestination("/analytics"));
  expect(screen.getByRole("link", { name: "Help / FAQ" })).toHaveAttribute("href", "/about#faq");
  expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
  fireEvent.click(screen.getByRole("button", { name: "Try Demo" }));
  expect(start).toHaveBeenCalledTimes(1);
});
