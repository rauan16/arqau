"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useText } from "@/lib/language-context";
import { ErrorNote } from "./ui";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { state, refreshUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const tx = useText();

  useEffect(() => {
    if (state === "unauthenticated") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [state, router, pathname]);

  if (state === "authenticated") return <>{children}</>;
  return (
    <main data-ui="app" className="min-h-screen bg-canvas px-5 py-16">
      <div className="mx-auto max-w-4xl space-y-5">
        {state === "unavailable" ? (
          <ErrorNote
            text={tx("The server is not responding. You are still signed in.", "Сервер не отвечает. Вы по-прежнему в аккаунте.")}
            onRetry={() => void refreshUser()}
          />
        ) : (
          <>
            <div className="h-10 w-56 animate-pulse rounded-control bg-cream-soft" />
            <div className="h-56 animate-pulse rounded-panel bg-cream-soft" />
          </>
        )}
      </div>
    </main>
  );
}
