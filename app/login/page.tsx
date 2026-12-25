import type { Metadata } from "next";
import { AuthPage } from "@/components/app/auth/AuthPage";

export const metadata: Metadata = { title: "Sign in · ARQAU" };

export default function Page() {
  return <AuthPage mode="login" />;
}
