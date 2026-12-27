import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import Menu, { DashboardNav } from "./Menu";

const mockLogout = jest.fn();
jest.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: { name: "Alice Example" }, logout: mockLogout }) }));
jest.mock("react-router-dom", () => ({ NavLink: ({ to, children }) => <a href={to}>{children}</a> }));
test("brand and website links return to the website and profile offers logout", () => {
  render(<><Menu /><DashboardNav /></>);
  expect(screen.getByRole("link", { name: "Finora" })).toHaveAttribute("href", "http://localhost:3000/");
  expect(within(screen.getByRole("navigation", { name: "Dashboard navigation" })).getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Overview", "Watchlist", "Holdings", "Orders", "Funds", "Analytics", "Backtester", "Insights Assistant",
  ]);
  fireEvent.click(screen.getByRole("button", { name: /Alice Example/ }));
  expect(screen.getByRole("link", { name: "Visit Website" })).toHaveAttribute("href", "http://localhost:3000/");
  fireEvent.click(screen.getByRole("button", { name: "Logout" }));
  expect(mockLogout).toHaveBeenCalledTimes(1);
});
