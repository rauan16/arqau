/** Where to go after sign-in. Only pages of this app, never another site. */
export function safeNext(value: string | null): string | null {
  return value && /^\/(?:dashboard|business|invite)(?:[/?]|$)/.test(value) ? value : null;
}
