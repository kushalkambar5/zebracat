import { ArchitectureSection } from "@/components/architecture-section";
import { Footer } from "@/components/footer";
import { HeroSection } from "@/components/hero-section";
import { InteractiveWalkthrough } from "@/components/interactive-walkthrough";
import { ModesSection } from "@/components/modes-section";
import { Navbar } from "@/components/navbar";
import { NetworkSection } from "@/components/network-section";

export default function Home() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <Navbar />
      <main id="main-content">
        <HeroSection />
        <ModesSection />
        <InteractiveWalkthrough />
        <ArchitectureSection />
        <NetworkSection />
      </main>
      <Footer />
    </div>
  );
}
