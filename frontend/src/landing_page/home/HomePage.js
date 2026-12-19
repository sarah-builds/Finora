import React from "react";
import Hero from "./Hero";
import ProductShowcase from "./ProductShowcase";
import FeaturesBenefits from "./FeaturesBenefits";
import AboutFinora from "../about/AboutFinora";
import FinoraFAQ from "../about/FinoraFAQ";
import OpenAccount from "../OpenAccount";
import { HowItWorksSection } from "../HowItWorks";

export default function HomePage() {
  return <main>
    <Hero />
    <ProductShowcase />
    <HowItWorksSection />
    <FeaturesBenefits />
    <AboutFinora />
    <FinoraFAQ />
    <OpenAccount />
  </main>;
}
