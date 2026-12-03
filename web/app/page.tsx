import { ArchitectureSection } from "@/components/architecture-section";
import { FeaturesSection } from "@/components/features-section";
import { FlowsSection } from "@/components/flows-section";
import { Footer } from "@/components/footer";
import { HeroSection } from "@/components/hero-section";
import { InteractiveWalkthrough } from "@/components/interactive-walkthrough";
import { Navbar } from "@/components/navbar";
import { NetworkSection } from "@/components/network-section";
import { PrivacyComparisonSection } from "@/components/privacy-comparison-section";

export default function Home() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <Navbar />
      <main id="main-content">
        <HeroSection />
        <PrivacyComparisonSection />
        <FlowsSection />
        <InteractiveWalkthrough />
        <ArchitectureSection />
        <FeaturesSection />
        <NetworkSection />
      </main>
      <Footer />
    </div>
  );
}
