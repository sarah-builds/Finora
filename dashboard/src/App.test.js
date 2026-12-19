import React from "react";
import { render, screen } from "@testing-library/react";
import App from "./App";
import { api } from "./api";

jest.mock("react-router-dom", () => {
  const { TextEncoder, TextDecoder } = require("util");
  global.TextEncoder = TextEncoder;
  global.TextDecoder = TextDecoder;
  return jest.requireActual("react-router");
});
jest.mock("./api", () => ({
  api: { get: jest.fn(), interceptors: { response: { use: jest.fn(), eject: jest.fn() } } },
  signInDestination: () => "/login", signUpDestination: () => "/signup", websiteUrl: "/",
}));

test("the dashboard application offers explicit guest access", async () => {
  api.get.mockRejectedValue({ response: { status: 401 } });
  render(<App />);
  expect(await screen.findByRole("button", { name: "Continue as Guest" })).toBeInTheDocument();
});
