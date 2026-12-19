import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import AuthPage from "./AuthPage";
import { api } from "../../api";

jest.mock("../../api", () => ({ api: { get: jest.fn() } }));
jest.mock("./AuthForm", () => ({ mode }) => <p>Form {mode}</p>);

test("anonymous visitors see the login form", async () => {
  api.get.mockRejectedValueOnce({ response: { status: 401 } });
  render(<AuthPage mode="login" />);
  expect(await screen.findByText("Form login")).toBeInTheDocument();
});
test("a session check outage offers retry", async () => {
  api.get.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce({ response: { status: 401 } });
  render(<AuthPage mode="register" />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Form register")).toBeInTheDocument();
});
