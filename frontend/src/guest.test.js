import { ensureDemoSession } from "./guest";
import { api } from "./api";
jest.mock("./api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

test("existing registered and guest sessions are resumed", async () => {
  for (const user of [{ isGuest: false }, { isGuest: true }]) {
    api.get.mockResolvedValueOnce({ data: { user } });
    expect(await ensureDemoSession()).toEqual(user);
  }
  expect(api.post).not.toHaveBeenCalled();
});
test("only an unauthenticated response creates a guest", async () => {
  api.get.mockRejectedValueOnce({ response: { status: 401 } });
  api.post.mockResolvedValueOnce({ data: { user: { isGuest: true } } });
  expect(await ensureDemoSession()).toEqual({ isGuest: true });
  expect(api.post).toHaveBeenCalledTimes(1);
  api.get.mockRejectedValueOnce(new Error("offline"));
  await expect(ensureDemoSession()).rejects.toThrow("offline");
  expect(api.post).toHaveBeenCalledTimes(1);
});
