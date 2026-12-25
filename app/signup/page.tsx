import type { Metadata } from "next";
import { AuthPage } from "@/components/app/auth/AuthPage";

export const metadata: Metadata = { title: "Create an account · ARQAU" };

export default function Page() {
  return <AuthPage mode="signup" />;
}
