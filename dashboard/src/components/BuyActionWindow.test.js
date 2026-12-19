import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import BuyActionWindow from "./BuyActionWindow";
import { api } from "../api";

jest.mock("../api", () => ({ api: { post: jest.fn() } }));
jest.mock("../trading/format", () => ({ money: (n) => String(n), tradeKey: () => "test-idempotency-key" }));

const quote = { symbol: "INFY", name: "INFY", pricePaise: 155545 };
test("a sell cannot exceed the owned quantity", () => {
  render(<BuyActionWindow quote={quote} mode="SELL" owned={2} onClose={() => {}} onComplete={() => {}} />);
  fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "3" } });
  expect(screen.getByRole("button", { name: "Confirm sell" })).toBeDisabled();
});
test("an uncertain request retries with the same key and no client price", async () => {
  api.post.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({});
  const complete = jest.fn();
  render(<BuyActionWindow quote={quote} mode="BUY" owned={0} onClose={() => {}} onComplete={complete} />);
  fireEvent.click(screen.getByRole("button", { name: "Confirm buy" }));
  await screen.findByRole("button", { name: "Check order" });
  fireEvent.click(screen.getByRole("button", { name: "Check order" }));
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
  const expected = ["/newOrder", { symbol: "INFY", qty: 1, mode: "BUY" },
    { headers: { "Idempotency-Key": "test-idempotency-key" } }];
  expect(api.post.mock.calls).toEqual([expected, expected]);
});

test("keyboard focus stays inside the trade dialog and Escape closes it", () => {
  const close = jest.fn();
  render(<BuyActionWindow quote={quote} mode="BUY" owned={0} onClose={close} onComplete={() => {}} />);
  const quantity = screen.getByLabelText("Quantity");
  const last = screen.getByRole("button", { name: "Close" });
  expect(quantity).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(last).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(quantity).toHaveFocus();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
});
