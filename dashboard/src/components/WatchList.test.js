import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import WatchList from "./WatchList";
import GeneralContext from "./GeneralContext";
import { api } from "../api";

jest.mock("../api", () => ({ api: { get: jest.fn() } }));
jest.mock("react-router-dom", () => ({ Link: ({ children }) => <a>{children}</a> }));

test("searches the local catalogue and adds a selected stock", async () => {
  const changeWatchlist = jest.fn().mockResolvedValue(undefined);
  api.get.mockResolvedValue({ data: { instruments: [{ symbol: "INFY", companyName: "Infosys" }] } });
  render(<GeneralContext.Provider value={{ watchlist: [], holdings: [], changeWatchlist, version: 0,
    dataStatus: { watchlist: "ready", holdings: "ready" }, loadData: jest.fn() }}>
    <WatchList />
  </GeneralContext.Provider>);
  expect(screen.getByText(/Your watchlist is empty/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Find a stock"), { target: { value: "Infosys" } });
  await screen.findByText("Infosys · INFY");
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(api.get.mock.calls[0][0]).toBe("/api/stocks");
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await waitFor(() => expect(changeWatchlist).toHaveBeenCalledWith("INFY", true));
});
