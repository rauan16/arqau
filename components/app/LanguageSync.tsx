"use client";

import { useEffect } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SYNCED_KEY, useTranslation } from "@/lib/language-context";

/** Tells the server which language to write emails in. Silent: a failure is tried again on the next page. */
export default function LanguageSync() {
  const { user } = useAuth();
  const { locale, chosen } = useTranslation();
  const id = user?.id;

  useEffect(() => {
    if (!id) return;
    // On the first render the saved language has not been read yet.
    if ((localStorage.getItem("arqau-locale") ?? "en") !== locale) return;
    const mark = `${id}:${locale}`;
    if (localStorage.getItem(SYNCED_KEY) === mark) return;
    api.auth.savePreferences({ language: locale }).then(() => localStorage.setItem(SYNCED_KEY, mark), () => {});
    // `chosen`: signing in saves the language that is already on screen.
  }, [id, locale, chosen]);

  return null;
}
