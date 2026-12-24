"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ChevronRight, CircleDollarSign, History, Home, Menu, MessageCircle, Settings, SlidersHorizontal, Users, Wallet, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useText, useTranslation } from "@/lib/language-context";
import LanguageSwitcher from "@/components/app/LanguageSwitcher";
import BrandLogo from "@/components/ui/BrandLogo";

const employeeNav = [
  { labelKey: "navHome", href: "/dashboard", icon: Home },
  { labelKey: "navFinance", href: "/dashboard/finance", icon: BarChart3 },
  { labelKey: "navAi", href: "/dashboard/ai", icon: MessageCircle },
  { labelKey: "navWhatIf", href: "/dashboard/what-if", icon: SlidersHorizontal },
  { labelKey: "navGetMoney", href: "/dashboard/get-money", icon: Wallet },
  { labelKey: "navHistory", href: "/dashboard/history", icon: History },
  { labelKey: "navSettings", href: "/dashboard/settings", icon: Settings },
];

const employerNav = [
  { labelKey: "navBusinessOverview", href: "/business", icon: Home },
  { labelKey: "navBusinessEmployees", href: "/business/employees", icon: Users },
  { labelKey: "navBusinessEWA", href: "/business/requests", icon: CircleDollarSign },
  { labelKey: "navBusinessSettings", href: "/business/settings", icon: Settings },
];

function isEmployerRoute(pathname: string) {
  return pathname.startsWith("/business");
}

function isActiveNavItem(href: string, pathname: string) {
  if (href === "/business" || href === "/dashboard" || href === "/demo") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The demo is a public surface, so its destinations stay inside `/demo` instead
 * of sending an anonymous visitor into the authenticated application.
 */
function demoNavHref(href: string) {
  if (href === "/dashboard") return "/demo";
  return `/demo${href.slice("/dashboard".length)}`;
}

export interface AppShellProps {
  children: React.ReactNode;
  /** Optional demo user for demo mode (bypasses auth) */
  demoUser?: { name: string; email: string } | null;
  /** Whether to run in demo mode without authentication */
  isDemo?: boolean;
}

export default function AppShell({ children, demoUser, isDemo = false }: AppShellProps) {
  const pathname = usePathname();
  const { user: authUser } = useAuth();
  const { t } = useTranslation();
  const tx = useText();
  const [open, setOpen] = useState(false);

  const user = isDemo && demoUser ? demoUser : authUser;
  const displayName = user?.name || user?.email?.split("@")[0] || t.navGuest;
  const initial = displayName.slice(0, 1).toUpperCase();
  const employer = isEmployerRoute(pathname);
  const nav = employer ? employerNav : employeeNav;

  return (
    <div className="min-h-screen bg-cream text-ink lg:grid lg:grid-cols-[250px_1fr]">
      <aside className={`${open ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-50 flex w-[250px] flex-col overflow-y-auto border-r border-ink/[0.08] bg-white px-5 py-6 transition-transform lg:static lg:translate-x-0`}>
        <div className="mb-10 flex items-center justify-between">
          <Link href="/" className="flex items-center"><BrandLogo size={44} /></Link>
          <button className="lg:hidden focus-ring" onClick={() => setOpen(false)} aria-label={tx("Close menu", "Закрыть меню")}><X size={20} /></button>
        </div>
        {employer && (
          <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-soft">{tx("Company", "Компания")}</p>
        )}
        <nav className="space-y-1">
          {nav
            .filter(({ href }) => !(isDemo && !employer && href === "/dashboard/settings"))
            .map(({ labelKey, href, icon: Icon }) => {
            // Demo mode keeps every destination inside the public demo tree.
            const target = isDemo && !employer ? demoNavHref(href) : href;
            const active = isActiveNavItem(target, pathname);
            return (
              <Link
                key={href}
                href={target}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-[12px] px-3 py-3 text-[14px] font-semibold transition-colors ${active ? "bg-cream-orange text-ink" : "text-ink-soft hover:bg-orange-soft hover:text-orange-dark"}`}
              >
                <Icon size={17} strokeWidth={1.8} className={active ? "text-orange" : undefined} />
                {t[labelKey as keyof typeof t] as string}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto pt-8">
          {employer ? (
            <Link href="/dashboard" className="flex items-center justify-between rounded-[14px] border border-orange/25 bg-orange-soft p-3 text-[13px] font-semibold text-orange-dark">
              {tx("My personal account", "Мой личный кабинет")} <ChevronRight size={16} />
            </Link>
          ) : !isDemo ? (
            <Link href="/business" className="flex items-center justify-between rounded-[14px] border border-orange/25 bg-orange-soft p-3 text-[13px] font-semibold text-orange-dark">
              {tx("For employers", "Для работодателей")} <ChevronRight size={16} />
            </Link>
          ) : (
            <div className="rounded-[14px] bg-cream/60 p-4">
              <p className="text-[12px] font-bold text-ink">{t.navDemoNoticeTitle}</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">{t.navDemoNoticeBody}</p>
            </div>
          )}
          <div className="mt-5 flex items-center gap-3 border-t border-ink/[0.08] pt-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-cream">{initial}</div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold">{displayName}</p>
              <p className="truncate text-[11px] text-ink-soft">{employer ? user?.email : t.navEmployeeRole}</p>
            </div>
          </div>
        </div>
      </aside>
      {open && <button className="fixed inset-0 z-40 bg-ink/20 lg:hidden" aria-label={tx("Close menu", "Закрыть меню")} onClick={() => setOpen(false)} />}
      <main className="min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 border-b border-ink/[0.08] bg-cream/90 px-5 backdrop-blur-md sm:px-8 lg:px-12">
          <div className="flex items-center gap-3">
            <button className="lg:hidden focus-ring" onClick={() => setOpen(true)} aria-label={tx("Open menu", "Открыть меню")}><Menu size={22} /></button>
            <Link href="/" className="lg:hidden"><BrandLogo size={38} /></Link>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <LanguageSwitcher />
          </div>
        </header>
        <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-12">{children}</div>
      </main>
    </div>
  );
}
