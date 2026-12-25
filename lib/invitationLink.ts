const TOKEN = "arqau-invitation";
const SENT_TO = "arqau-invitation-sent-to";

/** The token from the email link. Kept for this tab only, so signing in or up does not lose it. */
export function takeToken(): string {
  const fromLink = window.location.hash.slice(1);
  try {
    if (fromLink) sessionStorage.setItem(TOKEN, fromLink);
    return fromLink || sessionStorage.getItem(TOKEN) || "";
  } catch {
    return fromLink; // Storage is blocked: the link still works until the page is left.
  } finally {
    // Out of the address bar and the browser history.
    if (fromLink) window.history.replaceState(null, "", window.location.pathname);
  }
}

export interface SentTo {
  company: string;
  /** Masked by the server: "a***@example.com". */
  email: string;
}

/** For the sign-in and sign-up forms, so the right address is used the first time. */
export function rememberSentTo(value: SentTo) {
  try {
    sessionStorage.setItem(SENT_TO, JSON.stringify(value));
  } catch {}
}

export function readSentTo(): SentTo | null {
  try {
    return JSON.parse(sessionStorage.getItem(SENT_TO) ?? "null");
  } catch {
    return null;
  }
}

export function forgetInvitation() {
  try {
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(SENT_TO);
  } catch {}
}
