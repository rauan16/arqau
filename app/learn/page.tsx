import type { Metadata } from "next";
import LearnPractice from "@/components/app/learn/LearnPractice";

const description = "Work out how much of a month's money is really free. If your answer is off, see how it may have come out. No account needed.";

export const metadata: Metadata = {
  title: "Practice · ARQAU",
  description,
  openGraph: { title: "ARQAU Practice: beyond the right answer", description, type: "website" },
};

export default function Page() {
  return <LearnPractice next="/demo" />;
}
