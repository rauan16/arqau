/**
 * Minor unit (tiyin) conversion utilities.
 *
 * Backend stores all monetary values as integer minor units (1 tenge = 100 tiyin).
 * Frontend user input and display work in tenge (major units).
 * These utilities handle the conversion.
 */

export const MINOR_UNITS_PER_MAJOR = 100;

/** Largest amount the backend stores. */
export const MAX_AMOUNT_MINOR = 2_147_483_647;

/** Convert minor units (tiyin) to major units (tenge) for display. */
export function minorToMajor(minor: number): number {
  return minor / MINOR_UNITS_PER_MAJOR;
}

/** Convert major units (tenge) to minor units (tiyin) for API requests. */
export function majorToMinor(major: number): number {
  return Math.round(major * MINOR_UNITS_PER_MAJOR);
}

/**
 * Format minor units as tenge string for display (e.g., "1,234 ₸").
 *
 * Defaults to English grouping so existing callers keep their current output.
 * Pass "ru" for the Russian grouping used by the dashboard references
 * (e.g. "1 234 ₸" with a non-breaking space).
 */
export function formatMinorAsTenge(minor: number, locale: "en" | "ru" = "en"): string {
  const major = minorToMajor(minor);
  return `${major.toLocaleString(locale === "ru" ? "ru-RU" : "en-US")} ₸`;
}

/** True when a readable amount is above what one record can hold. */
export function isTooLarge(input: string): boolean {
  const digits = input.replace(/[\s\u00a0\u202f₸]/g, "").replace(/[.,]\d{1,2}$/, "").replace(/,/g, "");
  return /^\d+$/.test(digits) && Number(digits) * MINOR_UNITS_PER_MAJOR > MAX_AMOUNT_MINOR;
}

/** Read an amount typed by a person: "50000", "50 000", "50,000", "50 000,50". Null if invalid. */
export function parseTenge(input: string): number | null {
  const compact = input.replace(/[\s\u00a0\u202f₸]/g, "");
  const normalized = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(compact)
    ? compact.replace(/,/g, "")
    : compact.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const minor = majorToMinor(Number(normalized));
  return minor > 0 && minor <= MAX_AMOUNT_MINOR ? minor : null;
}

/** Format major units (tenge) as string for display. */
export function formatTenge(value: number): string {
  return `${value.toLocaleString("en-US")} ₸`;
}

/**
 * Format major units (tenge) as string for display with locale support.
 * Uses the same grouping conventions as the rest of the application.
 */
export function formatMajorAsTenge(value: number, locale: "en" | "ru" = "en"): string {
  return `${value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US")} ₸`;
}

/** Compact chart-axis label for a minor-unit amount (e.g. 2500000 -> "25k"). */
export function compactTenge(minor: number): string {
  const major = minorToMajor(minor);
  if (Math.abs(major) >= 1000) {
    const thousands = major / 1000;
    const rounded = Math.abs(thousands) >= 100 ? Math.round(thousands) : Math.round(thousands * 10) / 10;
    return `${rounded}k`;
  }
  return `${Math.round(major)}`;
}

/** Parse user input string as major units (tenge) and convert to minor units. */
export function parseAmountInput(input: string): number {
  const major = Number(input);
  if (!Number.isFinite(major) || major < 0) return 0;
  return majorToMinor(major);
}
