import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { api } from "../../api";
import AuthForm from "./AuthForm";

jest.mock("axios", () => ({ create: (config) => ({ defaults: config, post: jest.fn() }) }));
jest.mock("react-router-dom", () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }));

test("registration validates fields and toggles password visibility", () => {
  render(<AuthForm mode="register" />);
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByText("Enter your full name (up to 100 characters).")).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  fireEvent.click(screen.getByRole("button", { name: "Show passwords" }));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  expect(screen.getByLabelText("Confirm password")).toHaveAttribute("type", "text");
  expect(api.defaults.withCredentials).toBe(true);
});
