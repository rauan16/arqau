"use client";

import LanguageSync from "@/components/app/LanguageSync";
import { AuthProvider } from "@/lib/auth-context";
import { LanguageProvider } from "@/lib/language-context";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <LanguageProvider><LanguageSync />{children}</LanguageProvider>
    </AuthProvider>
  );
}
