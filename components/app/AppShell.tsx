"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CalendarClock, ChevronRight, CircleDollarSign, GraduationCap, History, Home, KeyRound, Menu, MessageCircle, Network, ScrollText, Settings, SlidersHorizontal, Users, Wallet, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CompanyPermission } from "@/lib/api";
import { roleText } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useCompanies } from "@/lib/company-context";
import { useLocale, useText, useTranslation } from "@/lib/language-context";
import DemoBar from "@/components/app/DemoBar";
import LanguageSwitcher from "@/components/app/LanguageSwitcher";
import { usePersonLabel } from "@/components/app/samplePeople";
import BrandLogo from "@/components/ui/BrandLogo";

const employeeNav = [
  { labelKey: "navHome", href: "/dashboard", icon: Home },
  { labelKey: "navFinance", href: "/dashboard/finance", icon: BarChart3 },
  { labelKey: "navAi", href: "/dashboard/ai", icon: MessageCircle },
  { labelKey: "navWhatIf", href: "/dashboard/what-if", icon: SlidersHorizontal },
  { labelKey: "navLearn", href: "/dashboard/learn", icon: GraduationCap },
  { labelKey: "navGetMoney", href: "/dashboard/get-money", icon: Wallet },
  { labelKey: "navHistory", href: "/dashboard/history", icon: History },
  { labelKey: "navSettings", href: "/dashboard/settings", icon: Settings },
];

/** `needs` only hides links that would be refused; the server checks every call. */
const employerNav: { labelKey: string; href: string; icon: typeof Home; needs?: CompanyPermission }[] = [
  { labelKey: "navBusinessOverview", href: "/business", icon: Home },
  { labelKey: "navBusinessEmployees", href: "/business/employees", icon: Users },
  { labelKey: "navBusinessShifts", href: "/business/shifts", icon: CalendarClock },
  { labelKey: "navBusinessEWA", href: "/business/requests", icon: CircleDollarSign },
  { labelKey: "navBusinessDepartments", href: "/business/departments", icon: Network, needs: "departments.edit" },
  { labelKey: "navBusinessAccess", href: "/business/access", icon: KeyRound, needs: "members.manage" },
  { labelKey: "navBusinessActivity", href: "/business/activity", icon: ScrollText, needs: "activity.view" },
  { labelKey: "navBusinessSettings", href: "/business/settings", icon: Settings },
];

function isEmployerRoute(pathname: string) {
  return pathname.startsWith("/business");
}

function isActiveNavItem(href: string, pathname: string) {
  if (href === "/business" || href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { t } = useTranslation();
  const tx = useText();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  // The menu is a drawer on small screens only: focus goes in and comes back, Escape closes it.
  useEffect(() => {
    if (!open) return;
    const back = opener.current;
    closer.current?.focus();
    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    const wide = window.matchMedia("(min-width: 1024px)");
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", close);
      // After React has made the page behind the drawer usable again.
      requestAnimationFrame(() => back?.focus());
    };
  }, [open]);

  const displayName = usePersonLabel()(user?.name) || user?.email?.split("@")[0] || t.navGuest;
  const initial = displayName.slice(0, 1).toUpperCase();
  const employer = isEmployerRoute(pathname);
  const locale = useLocale();
  const company = useCompanies();
  const current = company?.current ?? null;
  const nav = employer
    ? employerNav.filter(({ needs }) => !needs || current?.permissions.includes(needs))
    : employeeNav;

  return (
    <div data-ui="app" className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[250px_1fr]">
      <aside className={`${open ? "visible translate-x-0 transition-transform" : "invisible -translate-x-full transition-[transform,visibility]"} fixed inset-y-0 left-0 z-50 flex w-[250px] flex-col overflow-y-auto border-r border-border bg-canvas px-4 py-5 lg:visible lg:sticky lg:top-0 lg:h-screen lg:translate-x-0`}>
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center pl-3"><BrandLogo size={44} /></Link>
          <button ref={closer} type="button" className="ui-icon-button lg:hidden" onClick={() => setOpen(false)} aria-label={tx("Close menu", "Закрыть меню")}><X size={20} /></button>
        </div>
        {employer && company && company.companies.length > 1 ? (
          <label className="mb-4 block text-[12px] font-semibold text-ink-soft">{tx("Company", "Компания")}
            <select
              className="ui-field"
              value={current?.employer.id}
              onChange={(event) => company.select(event.target.value)}
            >
              {company.companies.map(({ employer: item }) => <option key={item.id} value={item.id}>{item.display_name || item.legal_name}</option>)}
            </select>
          </label>
        ) : employer && (
          <p className="mb-4 truncate text-[12px] font-semibold text-ink-soft">{current ? current.employer.display_name || current.employer.legal_name : tx("Company", "Компания")}</p>
        )}
        <nav className="space-y-1">
          {nav.map(({ labelKey, href, icon: Icon }) => {
            const active = isActiveNavItem(href, pathname);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 min-h-11 rounded-control px-3 py-2 text-body transition-colors ${active ? "bg-orange-soft font-semibold text-ink" : "font-medium text-ink-soft hover:bg-cream hover:text-ink"}`}
              >
                <Icon size={17} strokeWidth={1.8} className={active ? "text-orange-dark" : undefined} />
                {t[labelKey as keyof typeof t] as string}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto pt-8">
          {employer ? (
            <Link href="/dashboard" className="flex items-center justify-between rounded-control border border-border-strong p-3 text-label font-semibold text-ink transition-colors hover:border-ink">
              {tx("My personal account", "Мой личный кабинет")} <ChevronRight size={16} />
            </Link>
          ) : user?.demo?.role !== "employee" && (
            <Link href="/business" className="flex items-center justify-between rounded-control border border-border-strong p-3 text-label font-semibold text-ink transition-colors hover:border-ink">
              {tx("For employers", "Для работодателей")} <ChevronRight size={16} />
            </Link>
          )}
          <div className="mt-5 flex items-center gap-3 border-t border-ink/[0.08] pt-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange text-[13px] font-bold text-ink">{initial}</div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold">{displayName}</p>
              <p className="truncate text-[11px] text-ink-soft">{user?.demo ? tx("Demo account", "Демо-аккаунт") : !employer ? t.navEmployeeRole : current ? roleText(current.role, current.department_name, locale) : user?.email}</p>
            </div>
          </div>
        </div>
      </aside>
      {open && <button type="button" tabIndex={-1} className="fixed inset-0 z-40 bg-ink/40 lg:hidden" aria-label={tx("Close menu", "Закрыть меню")} onClick={() => setOpen(false)} />}
      {/* `clip`, not `hidden`: `hidden` makes a scroll box and the header would not stick. */}
      <main inert={open} className="min-w-0 overflow-x-clip">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-canvas px-5 sm:px-8 lg:px-12">
          <div className="flex items-center gap-3">
            <button ref={opener} type="button" className="ui-icon-button -ml-1.5 lg:hidden" aria-expanded={open} onClick={() => setOpen(true)} aria-label={tx("Open menu", "Открыть меню")}><Menu size={22} /></button>
            <Link href="/" className="lg:hidden"><BrandLogo size={38} /></Link>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <LanguageSwitcher />
          </div>
        </header>
        {user?.demo && <DemoBar demo={user.demo} />}
        <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
