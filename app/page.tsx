import AboutSection from "@/components/landing/AboutSection";
import EmployerSection from "@/components/landing/EmployerSection";
import ExperienceSection from "@/components/landing/ExperienceSection";
import FAQSection from "@/components/landing/FAQSection";
import FinalCTA from "@/components/landing/FinalCTA";
import Footer from "@/components/landing/Footer";
import Hero from "@/components/landing/Hero";
import HowItWorks from "@/components/landing/HowItWorks";
import Navbar from "@/components/landing/Navbar";
import PricingSection from "@/components/landing/PricingSection";
import ProblemSection from "@/components/landing/ProblemSection";
import ResearchSection from "@/components/landing/ResearchSection";
import SolutionSection from "@/components/landing/SolutionSection";

export default function Home() {
  return (
    <div data-ui="app" data-landing className="bg-canvas text-ink">
      <Navbar />
      <main>
        <Hero />
        <ProblemSection />
        <ResearchSection />
        <SolutionSection />
        <ExperienceSection />
        <HowItWorks />
        <EmployerSection />
        <AboutSection />
        <PricingSection />
        <FAQSection />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
