import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Navbar from "./Navbar";
import { api } from "../api";
import { dashboardDestination } from "../navigation";

jest.mock("react-router-dom", () => ({
  Link: ({ to, children, onClick, ...props }) => <a href={to} {...props} onClick={(event) => { event.preventDefault(); onClick?.(event); }}>{children}</a>,
  NavLink: ({ to, children, onClick, ...props }) => <a href={to} {...props} onClick={(event) => { event.preventDefault(); onClick?.(event); }}>{children}</a>,
  useLocation: () => ({ pathname: "/" }),
}));
jest.mock("../api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

test("anonymous navigation offers login and demo and closes after navigation", async () => {
  api.get.mockRejectedValue({ response: { status: 401 } });
  render(<Navbar />);
  await screen.findByRole("button", { name: "Try Demo" });
  expect(screen.getAllByRole("link", { name: "Login" })[0]).toHaveAttribute("href", "/login");
  expect(screen.getByRole("link", { name: "How It Works" })).toHaveAttribute("href", "/how-it-works");
  const menu = screen.getByRole("button", { name: "Toggle navigation" });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByRole("link", { name: "About" }));
  expect(menu).toHaveAttribute("aria-expanded", "false");
});

test.each([
  [{ isGuest: true }, "Guest Demo", "Continue Demo"],
  [{ isGuest: false, name: "Alice" }, "Alice", "Dashboard"],
])("session navigation links to the dashboard", async (user, profile, action) => {
  api.get.mockResolvedValue({ data: { user } });
  render(<Navbar />);
  const link = await screen.findByRole("link", { name: action });
  expect(link).toHaveAttribute("href", dashboardDestination("/"));
  expect(screen.getAllByText(profile).length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Try Demo" })).not.toBeInTheDocument();
});
