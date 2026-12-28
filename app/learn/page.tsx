import type { Metadata } from "next";
import LearnLanding from "@/components/app/learn/LearnLanding";

const description = "A free game about money for teenagers. Walk the path, fight seven monsters and learn to see how much of your money you can really spend. No account.";

export const metadata: Metadata = {
  title: "ARQAU Practice: beat the monsters that eat your money",
  description,
  openGraph: { title: "ARQAU Practice: beat the monsters that eat your money", description, type: "website" },
};

export default function Page() {
  return <LearnLanding />;
}
