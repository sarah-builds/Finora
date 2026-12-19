import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";
import { api } from "../api";

jest.mock("../api", () => ({
  api: { get: jest.fn(), post: jest.fn(), interceptors: { response: { use: jest.fn(), eject: jest.fn() } } },
  signInDestination: () => "http://localhost:3000/login",
  signUpDestination: () => "http://localhost:3000/signup",
  websiteUrl: "http://localhost:3000/",
}));
function PrivateView() {
  const { user } = useAuth();
  return <p>Workspace for {user.name}</p>;
}
test("direct visitors must choose guest access before a session is created", async () => {
  api.get.mockRejectedValueOnce({ response: { status: 401 } });
  api.post.mockResolvedValueOnce({ data: { user: { name: "Guest", isGuest: true } } });
  render(<AuthProvider><PrivateView /></AuthProvider>);
  const guest = await screen.findByRole("button", { name: "Continue as Guest" });
  expect(api.post).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Log In" })).toBeInTheDocument();
  fireEvent.click(guest);
  expect(await screen.findByText("Workspace for Guest")).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith("/api/auth/guest");
});
test("a session check outage offers retry without creating a guest", async () => {
  api.get.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: { user: { name: "Alice" } } });
  render(<AuthProvider><PrivateView /></AuthProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Workspace for Alice")).toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

test("an expired guest session explains the loss of temporary access", async () => {
  api.get.mockResolvedValueOnce({ data: { user: { name: "Guest", isGuest: true, expiresAt: "2000-01-01T00:00:00Z" } } });
  render(<AuthProvider><PrivateView /></AuthProvider>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Your guest session has ended");
  expect(screen.getByRole("button", { name: "Continue as Guest" })).toBeInTheDocument();
});
