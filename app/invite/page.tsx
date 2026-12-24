import type { Metadata } from "next";
import InvitePage from "@/components/app/InvitePage";

export const metadata: Metadata = {
  title: "Invitation · ARQAU",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <InvitePage />;
}
