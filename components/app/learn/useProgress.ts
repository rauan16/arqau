"use client";

import { useEffect, useState } from "react";
import type { Progress } from "@/lib/course";

const KEY = "arqau-course-1";

/** The course as far as it was taken, kept in this browser only. Undefined until it has been read. */
export function useProgress() {
  const [progress, setProgress] = useState<Progress | null | undefined>(undefined);
  useEffect(() => {
    let saved: Progress | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* A damaged record starts the course again. */ }
    // A first-version course that was not finished starts again: half of one and half of the other could not be compared with anything.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProgress(saved && Array.isArray(saved.chapters) && (saved.version || saved.finishedAt) ? saved : null);
  }, []);
  function save(next: Progress | null) {
    setProgress(next);
    try { if (next) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY); } catch { /* Without storage the course still runs until the page is closed. */ }
  }
  return [progress, save] as const;
}

/** Neither is a secret: the number only tells two results apart, the form is a coin toss. */
export const newProgress = (age: Progress["age"], checks: boolean): Progress => ({
  version: 2, days: [], id: Math.floor(Math.random() * 2 ** 20), form: Math.random() < 0.5 ? 0 : 1, age, checks,
  before: null, chapters: [], after: null, extra: [], finishedAt: null, later: null,
});
