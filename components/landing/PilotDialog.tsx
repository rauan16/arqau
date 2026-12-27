"use client";

import { ArrowUpRight, Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import Dialog from "@/components/app/Dialog";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";

/** The same letter in every form: for a mail app, for Gmail in the browser and for the clipboard. */
export function usePilotDraft() {
  const tx = useText();
  const { contactEmail } = landingFacts;
  if (!contactEmail) return null;
  const subject = tx("ARQAU pilot", "Пилот ARQAU");
  const questions = tx(
    "Company name:\n\nYour role:\n\nNumber of employees:\n\nDo employees work in shifts?\n\nWhat problem do you want to solve?\n\n",
    "Название компании:\n\nВаша должность:\n\nСколько сотрудников:\n\nРаботают ли сотрудники по сменам?\n\nКакую проблему вы хотите решить?\n\n",
  );
  const encodedSubject = encodeURIComponent(subject);
  const body = encodeURIComponent(questions.replaceAll("\n", "\r\n")); // mail apps expect CRLF
  return {
    email: contactEmail,
    mailto: `mailto:${contactEmail}?subject=${encodedSubject}&body=${body}`,
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(contactEmail)}&su=${encodedSubject}&body=${body}`,
    text: `${contactEmail}\n${subject}\n\n${questions.trim()}\n`,
  };
}

/**
 * Three ways to write about a pilot. A mailto link alone does nothing on a computer without a mail app,
 * so the browser and the clipboard stand next to it.
 */
export default function PilotDialog({ draft, onClose }: { draft: NonNullable<ReturnType<typeof usePilotDraft>>; onClose: () => void }) {
  const tx = useText();
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  const row = "group flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-cream-orange sm:px-6";
  const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#fce5d5] text-orange-dark";
  const name = "block text-[17px] font-semibold leading-snug";
  const note = "mt-0.5 block text-body text-ink-soft";
  return (
    <Dialog title={tx("Discuss a pilot", "Обсудить пилот")} onClose={onClose}>
      <p className="px-5 pt-5 text-[16px] leading-[1.5] text-ink-soft sm:px-6">{tx(
        "Choose how to write to us. The letter already has five short questions. Nothing is sent until you send it.",
        "Выберите, как нам написать. В письме уже есть пять коротких вопросов. Ничего не отправится, пока вы сами не отправите.",
      )}</p>
      <ul className="mt-4 divide-y divide-border border-y border-border">
        <li>
          <a data-first href={draft.mailto} className={row}>
            <span aria-hidden="true" className={icon}><Mail size={20} strokeWidth={1.75} /></span>
            <span className="flex-1"><span className={name}>{tx("Mail app", "Почтовое приложение")}</span><span className={note}>{tx("Opens a draft on this device", "Откроет черновик на этом устройстве")}</span></span>
          </a>
        </li>
        <li>
          <a href={draft.gmail} target="_blank" rel="noreferrer" className={row}>
            <span aria-hidden="true" className={icon}><ArrowUpRight size={20} strokeWidth={1.75} /></span>
            <span className="flex-1"><span className={name}>{tx("Gmail in the browser", "Gmail в браузере")}</span><span className={note}>{tx("Opens a draft in a new tab", "Откроет черновик в новой вкладке")}</span></span>
          </a>
        </li>
        <li>
          <button type="button" onClick={copy} className={row}>
            <span aria-hidden="true" className={icon}>{copied === "yes" ? <Check size={20} strokeWidth={2} /> : <Copy size={20} strokeWidth={1.75} />}</span>
            <span className="flex-1"><span className={name}>{tx("Copy the address and questions", "Скопировать адрес и вопросы")}</span><span className={note}>{tx("For any other mail or messenger", "Для другой почты или мессенджера")}</span></span>
          </button>
        </li>
      </ul>
      <div className="px-5 pb-6 pt-4 text-body text-ink-soft sm:px-6">
        <p role="status" className="font-medium text-ink">
          {copied === "yes" && tx("Copied. Paste it into a new message.", "Скопировано. Вставьте в новое сообщение.")}
          {copied === "failed" && tx("The browser did not allow copying. Select the address below.", "Браузер не разрешил копирование. Выделите адрес ниже.")}
        </p>
        <p>{tx("Address: ", "Адрес: ")}<span className="select-all break-all text-ink">{draft.email}</span></p>
      </div>
    </Dialog>
  );
}
