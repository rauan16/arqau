"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type EmailPreferences as Preferences } from "@/lib/api";
import { errorText } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { ErrorNote, panel } from "./ui";

/** Which emails can be turned off, and which always come. */
export default function EmailPreferences() {
  const tx = useText();
  const locale = useLocale();
  const [value, setValue] = useState<Preferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      setValue(await api.auth.preferences());
      setError("");
    } catch (e) {
      setError(errorText(e, locale));
    }
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function change(change: Partial<Preferences>) {
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      setValue(await api.auth.savePreferences(change));
      setSaved(true);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  }

  const option = (key: "email_new_requests" | "email_company_updates", title: string, text: string) => (
    <label className="flex items-start gap-3 py-3">
      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-orange-dark" checked={value![key]} disabled={busy} onChange={(e) => void change({ [key]: e.target.checked })} />
      <span><span className="block font-bold">{title}</span><span className="mt-0.5 block text-ink-soft">{text}</span></span>
    </label>
  );

  return (
    <section className={`${panel} text-[14px] leading-relaxed`}>
      <h2 className="text-[18px] font-extrabold">{tx("Emails", "Письма")}</h2>
      <p className="mt-1 text-ink-soft">{tx("They come in the language you use in ARQAU.", "Приходят на том языке, который выбран в ARQAU.")}</p>
      <div className="mt-3 empty:hidden"><ErrorNote text={error} onRetry={value ? undefined : () => void load()} /></div>
      {!value && !error && <div aria-busy="true" className="mt-3 h-24 animate-pulse rounded-xl bg-ink/5" />}
      {value && (
        <div className="mt-2 divide-y divide-ink/[0.07]">
          {value.decides_requests && option("email_new_requests",
            tx("New early-access requests", "Новые запросы на досрочную выплату"),
            tx("When an employee you are responsible for sends a request.", "Когда сотрудник, за чьи запросы вы отвечаете, отправляет запрос."))}
          {option("email_company_updates",
            tx("Company updates", "Новости компании"),
            tx("Someone accepted an invitation, or your name, number or department was changed.", "Кто-то принял приглашение или изменились ваше имя, табельный номер или отдел."))}
          <div className="py-3">
            <p className="font-bold">{tx("Always sent", "Приходят всегда")}</p>
            <p className="mt-0.5 text-ink-soft">{tx(
              "Invitations, decisions on your requests, changes to your salary or payday, and the end of employment. They concern your money and your access.",
              "Приглашения, решения по вашим запросам, изменения зарплаты или дня выплаты и завершение работы. Они касаются ваших денег и доступа.",
            )}</p>
          </div>
        </div>
      )}
      <p role="status" className="text-[13px] text-green-800">{saved ? tx("Saved.", "Сохранено.") : ""}</p>
    </section>
  );
}
