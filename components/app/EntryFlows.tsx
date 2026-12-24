"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { errorText } from "@/lib/appText";
import { useText, useTranslation } from "@/lib/language-context";
import { safeNext } from "@/lib/nextPath";
import { useRouter } from "next/navigation";

const inputClass = "mt-2 w-full rounded-[10px] border border-ink/[0.12] bg-cream px-4 py-3 text-[14px] outline-none transition-colors focus:border-orange-dark focus-ring";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const isLogin = mode === "login";
  const { t, locale } = useTranslation();
  const tx = useText();
  const { login, register } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  // Kept across the login/sign-up switch so the visitor lands where they started.
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    void Promise.resolve().then(() => setNext(safeNext(new URLSearchParams(window.location.search).get("next"))));
  }, []);
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { redirectTo } = isLogin
        ? await login(email, password)
        : await register(email, password, name || undefined);
      // Employers and invited people do not start with the personal-finance questionnaire.
      const target = next && (redirectTo === "/dashboard" || !next.startsWith("/dashboard")) ? next : redirectTo;
      router.push(target);
    } catch (err: unknown) {
      setError(errorText(err, locale));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-cream px-5 py-8 sm:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-64px)] max-w-[1120px] items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[28px] border border-ink/[0.08] bg-white/70 shadow-[0_30px_80px_-45px_rgba(21,21,21,0.45)] lg:grid-cols-[0.8fr_1.2fr]">
          <div className="hidden bg-ink p-12 text-cream lg:block">
            <Link href="/" className="text-[20px] font-extrabold tracking-[0.08em]">ARQAU</Link>
            <div className="mt-32 max-w-[360px]">
              <p className="eyebrow text-orange-2">{tx("A clearer financial decision", "Понятные финансовые решения")}</p>
              <h1 className="mt-5 text-[52px] font-extrabold leading-[0.98] tracking-[-0.04em]">{tx("Earned income, in context.", "Ваш заработок и расходы вместе.")}</h1>
              <p className="mt-6 text-[16px] leading-relaxed text-cream/65">{tx("Your salary, expenses and budgets in one place.", "Зарплата, расходы и бюджеты в одном месте.")}</p>
            </div>
          </div>
          <div className="p-7 sm:p-12">
            <Link href="/" className="text-[19px] font-extrabold tracking-[0.08em] lg:hidden">ARQAU</Link>
            <div className="mx-auto max-w-[420px] lg:mt-10">
              <p className="eyebrow mb-4">{isLogin ? t.auth.loginTitle : t.auth.signupTitle}</p>
              <h2 className="text-[38px] font-extrabold leading-none tracking-[-0.04em]">{isLogin ? t.auth.loginSubtitle : t.auth.signupSubtitle}</h2>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">{isLogin ? t.auth.loginDetail : t.auth.signupDetail}</p>
              {error && (
                <div className="mt-4 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
                  {error}
                </div>
              )}
              <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                <label className="block text-[13px] font-semibold">
                  {t.auth.email}
                  <input
                    required
                    type="email"
                    placeholder={t.auth.emailPlaceholder}
                    className={inputClass}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                  />
                </label>
                <label className="block text-[13px] font-semibold">
                  {t.auth.password}
                  <input
                    required
                    type="password"
                    minLength={isLogin ? undefined : 8}
                    maxLength={isLogin ? undefined : 72}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    placeholder={t.auth.passwordPlaceholder}
                    className={inputClass}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                  />
                </label>
                {!isLogin && (
                  <label className="block text-[13px] font-semibold">
                    {t.auth.name}
                    <input
                      type="text"
                      placeholder={t.auth.namePlaceholder}
                      className={inputClass}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={loading}
                    />
                  </label>
                )}
                <button className="btn-primary w-full justify-center" type="submit" disabled={loading}>
                  {loading ? (isLogin ? tx("Signing in…", "Вхожу…") : tx("Creating account…", "Создаю аккаунт…")) : (isLogin ? t.auth.loginButton : t.auth.signupButton)}
                  {!loading && <ArrowRight size={16} />}
                </button>
              </form>
              <p className="mt-7 text-center text-[13px] text-ink-soft">
                {isLogin ? t.auth.noAccount : t.auth.hasAccount}{" "}
                <Link className="font-bold text-orange-dark" href={withNext(isLogin ? "/signup" : "/login")}>
                  {isLogin ? t.auth.switchSignup : t.auth.switchLogin}
                </Link>
              </p>
              {(!next || next.startsWith("/dashboard")) && (
                <div className="mt-10 border-t border-ink/[0.08] pt-5 text-center">
                  <Link
                    href="/signup?next=/business/register"
                    onClick={() => setNext("/business/register")}
                    className="text-[13px] font-semibold text-ink-soft hover:text-orange-dark"
                  >
                    {tx("Set up ARQAU for a company", "Подключить ARQAU для компании")} →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
