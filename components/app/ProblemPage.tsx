"use client";

import Link from "next/link";
import { useText } from "@/lib/language-context";
import AuthFrame, { heading, lead } from "./auth/AuthFrame";

/** A wrong address, or a page that failed to open. `onRetry` only for the second. */
export default function ProblemPage({ onRetry }: { onRetry?: () => void }) {
  const tx = useText();
  return (
    <AuthFrame>
      <h1 className={heading}>{onRetry ? tx("This page did not open", "Страница не открылась") : tx("There is no such page", "Такой страницы нет")}</h1>
      <p className={lead}>
        {onRetry
          ? tx("Something went wrong on our side. What you saved earlier is not affected.", "Что-то пошло не так на нашей стороне. Сохранённые раньше данные не пострадали.")
          : tx("The address may be mistyped, or the page has moved.", "Возможно, в адресе опечатка или страница переехала.")}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        {onRetry
          ? <button type="button" onClick={onRetry} className="btn-primary">{tx("Try again", "Повторить")}</button>
          : <Link href="/dashboard" className="btn-primary">{tx("Open the dashboard", "Открыть главную")}</Link>}
        <Link href="/" className="btn-secondary">{tx("About ARQAU", "Об ARQAU")}</Link>
      </div>
    </AuthFrame>
  );
}
