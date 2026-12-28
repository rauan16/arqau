import type { Metadata } from "next";
import LearnLanding from "@/components/app/learn/LearnLanding";

const description = "Seven short stories about sneakers, friends and a first job. You decide, the month plays out, and you see what your answer missed. Free, no account.";

export const metadata: Metadata = {
  title: "ARQAU Practice: is the money really free?",
  description,
  openGraph: { title: "ARQAU Practice: beyond the right answer", description, type: "website" },
};

export default function Page() {
  return <LearnLanding />;
}
