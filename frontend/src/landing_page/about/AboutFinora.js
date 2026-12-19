import React from "react";
import { Check } from "lucide-react";
import "./about-faq.css";

const learningPoints = [
  "Practice without financial risk.",
  "Learn how stock transactions affect a portfolio.",
  "Understand how holdings and virtual balances change.",
  "Review performance using portfolio analytics.",
];

export default function AboutFinora({ page = false }) {
  const Heading = page ? "h1" : "h2";
  const Subheading = page ? "h2" : "h3";
  return <section className="finora-about" aria-labelledby="about-finora-heading">
    <div className="finora-about-intro">
      <Heading id="about-finora-heading">A better way to understand how investing works.</Heading>
      <p>Finora is a paper-trading platform designed to help people explore the stock market, practise simulated trades and understand portfolio performance. It offers a virtual environment where you can experiment with investment decisions without using real money.</p>
    </div>
    <div className="finora-about-learning">
      <Subheading>Built around learning and exploration.</Subheading>
      <ul>{learningPoints.map((point) => <li key={point}><Check size={17} aria-hidden="true" /><span>{point}</span></li>)}</ul>
    </div>
  </section>;
}
