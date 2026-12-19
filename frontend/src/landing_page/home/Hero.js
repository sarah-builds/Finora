import React from "react";
import DemoButton from "../DemoButton";

export default function Hero() {
  return <div className="container p-5">
    <div className="row text-center">
      <img src="/media/images/homeHero.png" alt="Finora paper trading" className="mb-5 mx-auto" style={{ width: "75%", height: "auto" }} />
      <h1>Practice investing with Finora</h1>
      <p>Explore stocks and track a virtual portfolio with paper trading.</p>
      <div><DemoButton label="Try Paper Trading" /></div>
    </div>
  </div>;
}
