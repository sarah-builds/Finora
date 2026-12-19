import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Navbar from "./Navbar";
import { api } from "../api";

jest.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
  NavLink: ({ to, children, end, ...props }) => <a href={to} {...props}>{children}</a>,
}));
jest.mock("../api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));
test("website navigation offers the compact guest entry and login", async () => {
  api.get.mockRejectedValue({ response: { status: 401 } });
  render(<Navbar />);
  expect(screen.getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
  expect(screen.getByRole("link", { name: "How It Works" })).toHaveAttribute("href", "/how-it-works");
  expect(screen.getByRole("button", { name: "Try Demo" })).toBeInTheDocument();
  const menu = screen.getByRole("button", { name: "Toggle navigation" });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute("aria-expanded", "true");
});
