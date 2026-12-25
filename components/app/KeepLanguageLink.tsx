"use client";

import Link from "next/link";
import { useTranslation } from "@/lib/language-context";

/** Pages differ in their first language. Whoever follows this link keeps the one they are reading. */
export default function KeepLanguageLink({ onClick, ...link }: React.ComponentProps<typeof Link>) {
  const { locale, setLocale } = useTranslation();
  return <Link {...link} onClick={(event) => { setLocale(locale); onClick?.(event); }} />;
}
