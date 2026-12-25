import type { Metadata } from "next";
import WaitlistPage from "@/components/app/auth/WaitlistPage";

export const metadata: Metadata = { title: "Early access · ARQAU" };

/** Accounts are not open to the public yet. Invited people register at /invite/register. */
export default function Page() {
  return <WaitlistPage />;
}
