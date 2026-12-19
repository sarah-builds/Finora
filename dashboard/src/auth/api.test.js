import { api, signInDestination, websiteUrl } from "../api";

jest.mock("axios", () => ({ create: (config) => ({ defaults: config }) }));

test("dashboard API includes cookies on requests", () => {
  expect(api.defaults.withCredentials).toBe(true);
});

test("sign-in returns only to a recognized dashboard route", () => {
  expect(websiteUrl).toBe("http://localhost:3000/");
  expect(new URL(signInDestination("/holdings")).searchParams.get("returnTo")).toBe("/holdings");
  expect(new URL(signInDestination("/stocks/M%26M")).searchParams.get("returnTo")).toBe("/stocks/M%26M");
  for (const path of ["https://evil.example", "//evil.example", "/%2f%2fevil.example"]) {
    expect(new URL(signInDestination(path)).searchParams.get("returnTo")).toBe("/");
  }
});
