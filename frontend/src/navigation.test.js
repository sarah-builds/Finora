import { dashboardDestination } from "./navigation";

test("only known dashboard paths can be used as return destinations", () => {
  const origin = new URL(dashboardDestination("/")).origin;
  expect(dashboardDestination("/holdings")).toBe(origin + "/holdings");
  expect(dashboardDestination("/stocks/M&M")).toBe(origin + "/stocks/M&M");
  expect(dashboardDestination("/stocks/M%26M")).toBe(origin + "/stocks/M%26M");
  for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "/%2f%2fevil.example", "/unknown"]) {
    expect(dashboardDestination(value)).toBe(origin + "/");
  }
});
