import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import Funds from "./Funds";
import GeneralContext from "./GeneralContext";
import { api } from "../api";

jest.mock("../api", () => ({ api: { get: jest.fn() } }));
const wallet = { availableBalancePaise: 9000000, initialBalancePaise: 10000000,
  totalBuyPaise: 2000000, totalSellPaise: 1000000 };
function renderFunds() {
  return render(<GeneralContext.Provider value={{ version: 0 }}><Funds /></GeneralContext.Provider>);
}

test("shows virtual balances and loads the complete paginated ledger", async () => {
  api.get.mockImplementation(async (path, options) => {
    if (path === "/api/wallet") return { data: wallet };
    if (options?.params?.cursor) return { data: { transactions: [
      { _id: "initial", type: "INITIAL_CREDIT", amountPaise: 10000000, balanceAfterPaise: 10000000 },
    ], nextCursor: null } };
    return { data: { transactions: [
      { _id: "buy", type: "BUY_DEBIT", amountPaise: 2000000, balanceAfterPaise: 8000000 },
      { _id: "sell", type: "SELL_CREDIT", amountPaise: 1000000, balanceAfterPaise: 9000000 },
    ], nextCursor: "buy" } };
  });
  renderFunds();
  await screen.findByText("₹90,000.00", { selector: "strong" });
  expect(screen.getByText("₹1,00,000.00")).toBeInTheDocument();
  expect(screen.getByText("−₹20,000.00")).toBeInTheDocument();
  expect(screen.getByText("+₹10,000.00")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load earlier transactions" }));
  await screen.findByText("Initial credit");
  expect(api.get).toHaveBeenCalledWith("/api/wallet/transactions", { params: { cursor: "buy" } });
});

test("wallet and history errors can be retried independently", async () => {
  let walletFailed = false;
  api.get.mockImplementation(async (path) => {
    if (path === "/api/wallet") {
      if (!walletFailed) { walletFailed = true; throw new Error("offline"); }
      return { data: wallet };
    }
    return { data: { transactions: [], nextCursor: null } };
  });
  renderFunds();
  fireEvent.click(await screen.findByRole("button", { name: "Retry balance" }));
  await screen.findByText("₹90,000.00", { selector: "strong" });
  expect(screen.getByText("No wallet transactions recorded yet.")).toBeInTheDocument();
  expect(api.get.mock.calls.filter(([path]) => path === "/api/wallet/transactions")).toHaveLength(1);
});

