import { api } from "../api";

jest.mock("axios", () => ({ create: (config) => ({ defaults: config }) }));

test("dashboard API includes cookies on requests", () => {
  expect(api.defaults.withCredentials).toBe(true);
});
