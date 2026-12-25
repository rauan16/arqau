import type { FinanceSummary } from "./api";
import type { Locale } from "./i18n";

/** The sums behind "safe to spend". The figure itself always comes from the server. */
export function monthFigures(summary: FinanceSummary) {
  const left = summary.month_net_minor + summary.carried_over_minor;
  const aside = summary.bills_unpaid_minor + summary.budgets_set_aside_minor + summary.goals_set_aside_minor + (summary.reserve_minor ?? 0);
  return {
    left,
    aside,
    // "About" needs no tiyn.
    perDay: Math.floor((summary.safe_to_spend_per_day_minor ?? 0) / 100) * 100,
    // The server reports zero when the month is short; the same sum says by how much.
    short: summary.safe_to_spend_minor === 0 ? Math.max(0, aside - left) : 0,
  };
}

/** YYYY-MM as "December 2026" or "декабрь 2026". */
export function monthLabel(month: string, locale: Locale): string {
  return new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)
    .toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", { month: "long", year: "numeric" }).replace(/ г\.$/, "");
}

export const capitalized = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
