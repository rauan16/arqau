"use client";

import { useEffect, useRef } from "react";

/**
 * Lets a group appear once when it is scrolled to. Inside it, `land-in` fades in, `land-wipe` is drawn from its start and
 * `land-grow` grows; `--order` sets the turn. Everything is visible until this runs, and a group that is already
 * on the screen is left alone, so nothing is ever missing without JavaScript or blinks after loading.
 */
export default function Reveal({ className, children }: { className?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    element.dataset.reveal = "wait";
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.dataset.reveal = "in";
      observer.disconnect();
    }, { rootMargin: "0px 0px -15% 0px" });
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, []);
  return <div ref={box} className={className}>{children}</div>;
}

/** The turn of an element inside its group. */
export const turn = (order: number) => ({ "--order": order }) as React.CSSProperties;
