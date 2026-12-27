"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { DemoRole, UserDemo } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DEMO_HOME, DEMO_ROLES, demoRoleText, demoStep } from "@/lib/demo";
import { demoError } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { Confirm } from "./company/shared";
import { ErrorNote, smallButton } from "./ui";

/** Above every page of a demo account: who you are, the next step, and the ways out. */
export default function DemoBar({ demo }: { demo: UserDemo }) {
  const tx = useText();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { enterDemo, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const role = demo.role ?? "employee";
  const step = demoStep(role, pathname, tx);

  async function go(to: DemoRole, href = DEMO_HOME[to], reset = false) {
    setBusy(true);
    setError("");
    try {
      await enterDemo(to, locale, reset);
      router.push(href);
    } catch (failure) {
      setError(demoError(failure, locale));
      setBusy(false);
    }
  }

  return (
    <section aria-label={tx("Demo", "Демо")} className="border-b border-border bg-cream-orange px-5 py-2.5 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-label font-semibold">{tx("Demo, sample data", "Демо, данные вымышлены")}</p>
        <div role="group" aria-label={tx("Role", "Роль")} className="ui-segments ui-segments-brand max-sm:order-last max-sm:w-full">
          {DEMO_ROLES.map((item) => (
            <button key={item} type="button" aria-pressed={item === role} disabled={busy} onClick={() => { if (item !== role) void go(item); }}>{demoRoleText(item, tx)}</button>
          ))}
        </div>
        <div className="ml-auto flex gap-4 text-label font-semibold">
          <button type="button" disabled={busy} onClick={() => setAsking(true)} className="min-h-11 text-ink-soft hover:text-ink">{tx("Start over", "Начать заново")}</button>
          <button type="button" disabled={busy} onClick={() => void logout()} className="min-h-11 text-ink-soft hover:text-ink">{tx("Leave", "Выйти")}</button>
        </div>
      </div>
      {step && !asking && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-label">
          <p className="min-w-0 text-ink-soft">{step.text}</p>
          <button type="button" disabled={busy} onClick={() => void go(step.next, step.href)} className={smallButton}>
            {{ employee: tx("Continue as Employee", "Дальше как сотрудник"), manager: tx("Continue as Manager", "Дальше как менеджер"), owner: tx("Continue as Owner", "Дальше как владелец") }[step.next]}
          </button>
        </div>
      )}
      {asking && (
        <Confirm
          title={tx("Start the demo over?", "Начать демо заново?")}
          text={tx("Everything you changed in this demo is deleted, and a fresh sample company opens.", "Всё, что вы изменили в этом демо, удалится, и откроется новая компания-пример.")}
          action={busy ? tx("Starting over…", "Начинаю заново…") : tx("Start over", "Начать заново")}
          busy={busy} onConfirm={() => void go(role, DEMO_HOME[role], true)} onCancel={() => setAsking(false)}
        />
      )}
      {error && <div className="py-2"><ErrorNote text={error} /></div>}
    </section>
  );
}
