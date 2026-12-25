import { wasDemo } from "./demo";

/** Where to go after sign-in. Only pages of this app, never another site. */
export function safeNext(value: string | null): string | null {
  return value && /^\/(?:dashboard|business|invite|onboarding)(?:[/?]|$)/.test(value) ? value : null;
}

/** Sign-in that returns to the page now open. `ended`: say that the session is over. */
export function loginHref(ended: boolean): string {
  if (ended && wasDemo()) return "/demo?ended=1"; // a demo account has no password to sign in with
  const query = new URLSearchParams();
  const next = safeNext(window.location.pathname + window.location.search);
  if (next) query.set("next", next);
  if (ended) query.set("ended", "1");
  return query.size ? `/login?${query}` : "/login";
}
