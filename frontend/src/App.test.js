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
jest.mock("./api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

test("the public application renders the landing page and navigation", async () => {
  window.history.replaceState({}, "", "/");
  api.get.mockRejectedValue({ response: { status: 401 } });
  render(<App />);
  expect(screen.getByRole("heading", { name: "Practice investing with Finora" })).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Try Demo" })).toBeInTheDocument();
  expect(screen.getByRole("main")).toBeInTheDocument();
});
