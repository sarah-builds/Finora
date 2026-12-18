import React, { useContext, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api";
import GeneralContext from "./GeneralContext";
import { money } from "../trading/format";

export default function Summary() {
  const { user } = useAuth();
  const { holdings, version, error } = useContext(GeneralContext);
  const [wallet, setWallet] = useState(null);
  const [walletError, setWalletError] = useState(false);
  useEffect(() => {
    let active = true;
    api.get("/api/wallet").then(({ data }) => { if (active) { setWallet(data); setWalletError(false); } })
      .catch(() => { if (active) setWalletError(true); });
    return () => { active = false; };
  }, [version]);
  const cost = holdings.reduce((sum, h) => sum + (h.costBasisPaise || 0), 0);
  const value = holdings.reduce((sum, h) => sum + (h.currentValuePaise || 0), 0);
  return <>
    <div className="username"><h6>Hi, {user.name}!</h6><hr className="divider" /></div>
    <section className="section"><span><p>Virtual wallet</p></span>
      {walletError ? <p role="alert">Unable to load wallet.</p> : wallet ? <div className="data">
        <div className="first"><h3>{money(wallet.availableBalancePaise)}</h3><p>Available simulated balance</p></div>
      </div> : <p role="status">Loading wallet…</p>}
      <hr className="divider" />
    </section>
    <section className="section"><span><p>Holdings ({holdings.length})</p></span>
      {error && <p role="alert">{error}</p>}
      <div className="data"><div className="first"><h3 className={value >= cost ? "profit" : "loss"}>{money(value - cost)}</h3><p>Unrealized P&L</p></div>
        <hr /><div className="second"><p>Current value <span>{money(value)}</span></p><p>Investment <span>{money(cost)}</span></p></div>
      </div><hr className="divider" />
    </section>
  </>;
}
