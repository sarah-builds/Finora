import React from "react";
import { ArrowLeftRight, Bookmark, ChartNoAxesCombined, History, Search, Wallet } from "lucide-react";
import "./features-benefits.css";

const supportingFeatures = [
  { icon: Bookmark, title: "Personal Watchlists", description: "Save and manage stocks you want to track." },
  { icon: Wallet, title: "Virtual Wallet", description: "Start with ₹1,00,000 in simulated funds." },
  { icon: ArrowLeftRight, title: "Paper Trading", description: "Practise buying and selling with virtual money." },
  { icon: History, title: "Transaction History", description: "Review executed trades and wallet movements." },
];

function DiscoveryPreview() {
  return <figure className="finora-benefit-preview">
    <figcaption>Stock search preview · demo data</figcaption>
    <div className="finora-benefit-search"><Search size={16} aria-hidden="true" /> Company or symbol</div>
    <div className="finora-benefit-preview-row"><strong>INFY</strong><span>Infosys</span></div>
    <div className="finora-benefit-preview-row"><strong>TCS</strong><span>Tata Consultancy Services</span></div>
  </figure>;
}

function AnalyticsPreview() {
  return <figure className="finora-benefit-preview">
    <figcaption>Allocation preview · illustrative data</figcaption>
    <div className="finora-benefit-allocation" aria-hidden="true"><span /><span /></div>
    <div className="finora-benefit-legend">
      <span><i /> INFY 60%</span><span><i /> TCS 40%</span>
    </div>
    <div className="finora-benefit-pnl"><span>Realised P&L</span><span>Unrealised P&L</span></div>
  </figure>;
}

function MainFeature({ icon: Icon, title, description, children }) {
  return <article className="finora-benefit-main">
    <span className="finora-benefit-icon"><Icon size={22} aria-hidden="true" /></span>
    <h3>{title}</h3>
    <p>{description}</p>
    {children}
  </article>;
}

export default function FeaturesBenefits() {
  return <section className="finora-benefits" aria-labelledby="benefits-heading">
    <div className="finora-benefits-intro">
      <h2 id="benefits-heading">Practice smarter. Understand your investments.</h2>
    </div>
    <div className="finora-benefits-grid">
      <MainFeature icon={Search} title="Stock Discovery" description="Search supported stocks by company name and symbol.">
        <DiscoveryPreview />
      </MainFeature>
      <MainFeature icon={ChartNoAxesCombined} title="Portfolio Analytics" description="Understand allocation, realised P&L and unrealised P&L.">
        <AnalyticsPreview />
      </MainFeature>
      {supportingFeatures.map(({ icon: Icon, title, description }) => <article className="finora-benefit-support" key={title}>
        <span className="finora-benefit-icon"><Icon size={20} aria-hidden="true" /></span>
        <h3>{title}</h3>
        <p>{description}</p>
      </article>)}
    </div>
  </section>;
}
