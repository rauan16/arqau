import type { Metadata } from "next";
import { AuthHeader } from "@/components/app/auth/AuthFrame";
import LearnPractice from "@/components/app/LearnPractice";

export const metadata: Metadata = {
  title: "Practice · ARQAU",
  description: "Work out how much of a month's money is really free, and see what your answer may have missed. No account needed.",
};

/** Open to everyone and independent of the backend, so it works while the server is asleep. */
export default function Page() {
  return (
    <div data-ui="app" className="flex min-h-dvh flex-col bg-canvas text-ink">
      <AuthHeader />
      <main className="flex-1 px-5 py-8 sm:px-8 sm:py-12"><div className="mx-auto max-w-3xl"><LearnPractice next="/demo" /></div></main>
    </div>
  );
}
