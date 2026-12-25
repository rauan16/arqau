import type { Metadata } from "next";
import ProblemPage from "@/components/app/ProblemPage";

export const metadata: Metadata = { title: "Page not found · ARQAU" };

export default function NotFound() {
  return <ProblemPage />;
}
