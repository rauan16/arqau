"use client";

import { useEffect, useState, type RefObject } from "react";

type Point = { x: number; y: number };
type Card = RefObject<HTMLElement | null>;

/** hero-warm-workspace.jpg, and the right edge of the cup in it. */
const PHOTO = { width: 1672, height: 941, cup: { x: 1090, y: 592 } };

const left = (card: HTMLElement): Point => ({ x: card.offsetLeft, y: card.offsetTop + card.offsetHeight / 2 });
const right = (card: HTMLElement): Point => ({ x: card.offsetLeft + card.offsetWidth, y: card.offsetTop + card.offsetHeight / 2 });

/** The cup on the screen: the photo covers the section and is centred (object-cover object-center). */
function cup(section: HTMLElement): Point {
  const { clientWidth: width, clientHeight: height } = section;
  const scale = Math.max(width / PHOTO.width, height / PHOTO.height);
  return { x: (width - PHOTO.width * scale) / 2 + PHOTO.cup.x * scale, y: (height - PHOTO.height * scale) / 2 + PHOTO.cup.y * scale };
}

/** The two lines of the hero. Their ends are measured, so they always lie on the edges of the cards. From 1024px. */
export default function HeroLines({ section, whatIf, earned, safe }: { section: Card; whatIf: Card; earned: Card; safe: Card }) {
  const [lines, setLines] = useState<[Point, Point][]>([]);

  useEffect(() => {
    const [box, a, b, c] = [section.current, whatIf.current, earned.current, safe.current];
    if (!box || !a || !b || !c) return;
    const observer = new ResizeObserver(() => setLines([[right(a), left(b)], [cup(box), left(c)]]));
    [box, a, b, c].forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [section, whatIf, earned, safe]);

  return (
    <svg aria-hidden="true" fill="none" stroke="var(--orange)" strokeWidth="1.5" className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block">
      {lines.map(([from, to], index) => {
        const middle = (from.x + to.x) / 2;
        return (
          <g key={index}>
            <path d={`M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`} />
            {[from, to].map((end) => <circle key={end.x} cx={end.x} cy={end.y} r="4" fill="var(--orange)" stroke="none" />)}
          </g>
        );
      })}
    </svg>
  );
}
