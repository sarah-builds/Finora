import React, { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api";

const Summary = () => {
  const { user } = useAuth();
  const [holdings, setHoldings] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api.get("/allholdings").then(({ data }) => { if (active) setHoldings(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const investment = (holdings || []).reduce((sum, item) => sum + (item.avg || 0) * (item.qty || 0), 0);
  const value = (holdings || []).reduce((sum, item) => sum + (item.price || 0) * (item.qty || 0), 0);
  const profit = value - investment;
  const money = (amount) => amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <>
      <div className="username">
        <h6>Hi, {user.name}!</h6>
        <hr className="divider" />
      </div>

      <div className="section">
        <span>
          <p>Equity · sample figures</p>
        </span>

        <div className="data">
          <div className="first">
            <h3>3.74k</h3>
            <p>Margin available</p>
          </div>
          <hr />

          <div className="second">
            <p>
              Margins used <span>0</span>{" "}
            </p>
            <p>
              Opening balance <span>3.74k</span>{" "}
            </p>
          </div>
        </div>
        <hr className="divider" />
      </div>

      <div className="section">
        <span>
          <p>Holdings {holdings && `(${holdings.length})`}</p>
        </span>

        {error && <p role="alert">Unable to load holdings. Please refresh to try again.</p>}
        {!holdings && !error && <p role="status">Loading holdings…</p>}
        {holdings && <div className="data">
          <div className="first">
            <h3 className={profit >= 0 ? "profit" : "loss"}>{money(profit)}</h3>
            <p>P&L</p>
          </div>
          <hr />

          <div className="second">
            <p>
              Current Value <span>{money(value)}</span>{" "}
            </p>
            <p>
              Investment <span>{money(investment)}</span>{" "}
            </p>
          </div>
        </div>}
        <hr className="divider" />
      </div>
    </>
  );
};

export default Summary;
