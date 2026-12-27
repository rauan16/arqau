"use client";

import Link from "next/link";
import BrandLogo from "@/components/ui/BrandLogo";
import LanguageSwitcher from "../LanguageSwitcher";

/** The page around sign-in, registration, the first steps and an invitation. */
export default function AuthFrame({ children, aside, asideOnPhone = false }: {
  children: React.ReactNode;
  aside?: React.ReactNode;
  /** On phones the form comes first, and the aside only where the step is about it. */
  asideOnPhone?: boolean;
}) {
  return (
    <div data-ui="app" className="flex min-h-dvh flex-col bg-canvas text-ink">
      <AuthHeader />
      {aside ? (
        <main className="grid flex-1 content-start lg:grid-cols-2 lg:content-stretch">
          <div className="px-5 py-8 sm:px-8 sm:py-12 lg:px-12 lg:py-20">
            <div className="mx-auto w-full max-w-[420px]">{children}</div>
          </div>
          <div className={`px-5 pb-12 sm:px-8 lg:block lg:border-l lg:border-border lg:bg-cream-orange lg:px-12 lg:py-20 ${asideOnPhone ? "" : "hidden"}`}>
            <div className="mx-auto w-full max-w-[420px]">{aside}</div>
          </div>
        </main>
      ) : (
        <main className="flex-1 px-5 py-8 sm:py-16"><div className="mx-auto max-w-[520px]">{children}</div></main>
      )}
    </div>
  );
}

export function AuthHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5 sm:px-8 lg:px-12">
      <Link href="/" className="rounded-control"><BrandLogo size={44} /></Link>
      <LanguageSwitcher />
    </header>
  );
}

export const heading = "text-figure font-bold tracking-[-0.02em] break-words outline-none sm:text-page";
export const lead = "mt-3 text-lead text-ink-soft";
