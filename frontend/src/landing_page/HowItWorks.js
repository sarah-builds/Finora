import React from "react";
import { ArrowLeftRight, ChartPie, Info, Search } from "lucide-react";
import DemoButton from "./DemoButton";
import "./how-it-works.css";

const steps = [
  { icon: Search, title: "Explore Stocks", description: "Search companies, explore available quotes and build your personal watchlist." },
  { icon: ArrowLeftRight, title: "Practise Trading", description: "Simulate stock purchases and sales using virtual money, without risking real funds." },
  { icon: ChartPie, title: "Review Your Portfolio", description: "Monitor holdings, understand profit and loss, and explore portfolio analytics." },
];

export function HowItWorksSection({ page = false }) {
  const Heading = page ? "h1" : "h2";
  const StepHeading = page ? "h2" : "h3";
  return <section className="finora-how" aria-labelledby="how-it-works-heading">
    <div className="finora-how-inner">
      <div className="finora-how-intro">
        <Heading id="how-it-works-heading">Your first trade is just three steps away.</Heading>
        <p>Explore the market, practise with virtual funds and learn from your portfolio.</p>
      </div>
      <ol className="finora-how-steps">
        {steps.map(({ icon: Icon, title, description }, index) => <li key={title}>
          <span className="finora-how-icon"><Icon size={25} aria-hidden="true" /></span>
          <div className="finora-how-step-copy">
            <span className="finora-how-number">Step {index + 1}</span>
            <StepHeading>{title}</StepHeading>
            <p>{description}</p>
          </div>
        </li>)}
      </ol>
      <div className="finora-how-action">
        <DemoButton label="Try Paper Trading" />
        <p><Info size={17} aria-hidden="true" /> <span>Guest demo sessions last 24 hours. Create an account to maintain a permanent portfolio.</span></p>
      </div>
    </div>
  </section>;
}

export default function HowItWorks() {
  return <main><HowItWorksSection page /></main>;
}
