import type { Metadata } from "next";
import DemoStart from "@/components/app/auth/DemoStart";

export const metadata: Metadata = { title: "Demo · ARQAU" };

export default function Page() {
  return <DemoStart />;
}
