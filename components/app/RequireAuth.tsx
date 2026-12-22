"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (state === "unauthenticated") router.replace("/login");
  }, [state, router]);

  if (state === "loading" || state === "unauthenticated") {
    return (
      <main className="min-h-screen bg-cream px-5 py-16">
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="h-10 w-56 animate-pulse rounded-xl bg-white/70" />
          <div className="h-56 animate-pulse rounded-2xl bg-white/70" />
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
