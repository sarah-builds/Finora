import React, { useState, useContext } from "react";
import { api } from "../api";

import GeneralContext from "./GeneralContext";

import "./BuyActionWindow.css";

const BuyActionWindow = ({ uid }) => {
  const [stockQuantity, setStockQuantity] = useState(1);
  const [stockPrice, setStockPrice] = useState(0.0);
  const generalContext = useContext(GeneralContext);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const handleBuyClick = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/newOrder", {
        name: uid,
        qty: stockQuantity,
        price: stockPrice,
        mode: "BUY",
      });
      generalContext.closeBuyWindow();
    } catch (err) {
      setError(err.response?.data?.error || "Unable to save order. Please try again.");
      setBusy(false);
    }
  };

  const handleCancelClick = () => {
    generalContext.closeBuyWindow();
  };

  return (
    <div className="container" id="buy-window" draggable="true">
      <div className="regular-order">
        <div className="inputs">
          <fieldset>
            <legend>Qty.</legend>
            <input
              type="number"
              name="qty"
              id="qty"
              onChange={(e) => setStockQuantity(e.target.value)}
              value={stockQuantity}
            />
          </fieldset>
          <fieldset>
            <legend>Price</legend>
            <input
              type="number"
              name="price"
              id="price"
              step="0.05"
              onChange={(e) => setStockPrice(e.target.value)}
              value={stockPrice}
            />
          </fieldset>
        </div>
      </div>

      <div className="buttons">
        <span>Estimated value ₹{(Number(stockQuantity) * Number(stockPrice) || 0).toFixed(2)}</span>
        <div>
          <button type="button" disabled={busy} className="btn btn-blue" onClick={handleBuyClick}>{busy ? "Saving…" : "Buy"}</button>
          <button type="button" className="btn btn-grey" onClick={handleCancelClick}>Cancel</button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
};

export default BuyActionWindow;
