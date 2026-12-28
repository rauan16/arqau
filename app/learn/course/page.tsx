import type { Metadata } from "next";
import Course from "@/components/app/learn/Course";

export const metadata: Metadata = {
  title: "The path · ARQAU Practice",
  description: "Seven monsters, seven mistakes with money, and a dragon at both ends of the path. No account, nothing is sent.",
};

export default function Page() {
  return <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-8 sm:py-10 print:p-0"><Course next="/demo" /></div>;
}
