import type { Metadata } from "next";
import Onboarding from "@/components/app/auth/Onboarding";

export const metadata: Metadata = { title: "First steps · ARQAU" };

/** The layout asks for a session. */
export default function Page() {
  return <Onboarding />;
}
