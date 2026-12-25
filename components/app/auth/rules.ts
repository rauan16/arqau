import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/appText";
import type { Locale } from "@/lib/i18n";

type Say = (en: string, ru: string) => string;

export function emailProblem(value: string, tx: Say): string {
  if (!value.trim()) return tx("Enter your email", "Введите email");
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? "" : tx("Check the address, for example name@example.com", "Проверьте адрес, например name@example.com");
}

/** The server's rules: at least 8 characters, at most 72 bytes. Nothing is cut silently. */
export function newPasswordProblem(value: string, tx: Say): string {
  if (!value) return tx("Choose a password", "Придумайте пароль");
  if ([...value].length < 8) return tx("At least 8 characters are needed", "Нужно не меньше 8 символов");
  return new TextEncoder().encode(value).length <= 72 ? "" : tx(
    "This password is too long. The limit is 72 Latin or 36 Cyrillic characters.",
    "Пароль слишком длинный. Предел: 72 латинских или 36 русских символов.",
  );
}

/** Why signing in or up failed, without saying which addresses have an account. */
export function authError(error: unknown, signingUp: boolean, tx: Say, locale: Locale): { text: string; at?: "email" | "password" } {
  if (!(error instanceof ApiError)) return { text: errorText(error, locale) };
  if (error.status === 429) {
    const minutes = Math.ceil((error.retryAfter ?? 0) / 60);
    return { text: minutes
      ? tx(`Too many attempts. Try again in ${minutes} min.`, `Слишком много попыток. Повторите через ${minutes} мин.`)
      : tx("Too many attempts. Try again later.", "Слишком много попыток. Повторите позже.") };
  }
  if (error.status === 422) return { text: tx("This email is not accepted. Check the address.", "Этот адрес не принят. Проверьте его."), at: "email" };
  if (signingUp && error.status === 400) {
    return { text: tx("Could not create an account with this email. If you already have one, sign in.", "Не удалось создать аккаунт с этим адресом. Если он у вас уже есть, войдите."), at: "email" };
  }
  if (error.message === "Invalid credentials") return { text: tx("Wrong email or password", "Неверный email или пароль"), at: "password" };
  return { text: errorText(error, locale) };
}
