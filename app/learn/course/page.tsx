import type { Metadata } from "next";
import Course from "@/components/app/learn/Course";

export const metadata: Metadata = {
  title: "Seven stories · ARQAU Practice",
  description: "A check, seven stories from a teenager's month, and a check again. No account, nothing is sent.",
};

export default function Page() {
  return <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10 print:p-0"><Course next="/demo" /></div>;
}
