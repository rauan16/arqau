"use client";

import { Fragment, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useText } from "@/lib/language-context";
import { loginHref } from "@/lib/nextPath";
import { ErrorNote } from "./ui";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { state, user, ended, refreshUser } = useAuth();
  const router = useRouter();
  const tx = useText();

  useEffect(() => {
    // Whoever signs in after a sign-out starts at their own first page.
    if (state === "unauthenticated") router.replace(ended === "left_demo" ? "/demo" : ended === "signed_out" ? "/login" : loginHref(ended === "expired"));
  }, [state, ended, router]);

  if (state === "authenticated") return <Fragment key={user?.id}>{children}</Fragment>; // Another account starts with fresh screens.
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
