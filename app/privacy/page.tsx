import type { Metadata } from "next";
import PrivacyPage from "@/components/landing/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy policy (draft) · ARQAU",
  description: "What ARQAU collects, why, who can see it, where it goes and how to ask for deletion. A draft that describes how the product works today.",
};

export default function Page() {
  return <PrivacyPage />;
}
