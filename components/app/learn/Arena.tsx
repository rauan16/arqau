"use client";

import { useEffect, useRef } from "react";
import type { Idea } from "@/lib/learn";
import BigWord from "./BigWord";

export type Block = Idea | "hero" | "coin" | "pile";

/** The place where something happens: one colour, one word as large as the place, and the figures in front of it. */
export default function Arena({ block, word, className = "", children }: { block: Block; word: string[]; className?: string; children: React.ReactNode }) {
  return (
    <div data-block={block} className={`arena ${className}`}>
      <BigWord key={word.join()} rows={word} tall={3} />
      {children}
    </div>
  );
}

type Drop = { x: number; y: number; vx: number; vy: number; r: number; turn: number; spin: number };
/** Coins that fall, bounce off each other and stay lying where they land. They can be pushed. */
export function CoinRain({ count = 22 }: { count?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current, pen = node?.getContext?.("2d");
    if (!node || !pen || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const picture = new Image();
    picture.src = "/learn/coin.webp";
    const scale = Math.min(2, window.devicePixelRatio || 1), width = node.clientWidth, height = node.clientHeight;
    node.width = width * scale; node.height = height * scale;
    const drops: Drop[] = Array.from({ length: count }, (_, index) => { const r = (width < 420 ? 15 : 22) * (0.75 + (index % 4) * 0.14); return { x: r + Math.random() * (width - r * 2), y: -r - index * 34, vx: (Math.random() - 0.5) * 120, vy: 0, r, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 7 }; });
    const finger = { x: -999, y: -999 };
    let frame = 0, last = 0, quiet = 0;
    function tick(now: number) {
      const step = Math.min(0.03, last ? (now - last) / 1000 : 0.016);
      last = now;
      let moving = 0;
      for (const drop of drops) {
        drop.vy += 1500 * step; drop.x += drop.vx * step; drop.y += drop.vy * step; drop.turn += drop.spin * step;
        const dx = drop.x - finger.x, dy = drop.y - finger.y, near = Math.hypot(dx, dy), reach = drop.r + 34;
        if (near < reach) { drop.vx += (dx / (near || 1)) * 420; drop.vy += (dy / (near || 1)) * 420 - 90; quiet = 0; }
        if (drop.x < drop.r) { drop.x = drop.r; drop.vx = Math.abs(drop.vx) * 0.5; } else if (drop.x > width - drop.r) { drop.x = width - drop.r; drop.vx = -Math.abs(drop.vx) * 0.5; }
        if (drop.y > height - drop.r) { drop.y = height - drop.r; drop.vy *= -0.42; drop.vx *= 0.86; drop.spin = drop.vx / drop.r; }
      }
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < drops.length; i++) for (let j = i + 1; j < drops.length; j++) {
        const a = drops[i], b = drops[j], dx = b.x - a.x, dy = b.y - a.y, gap = Math.hypot(dx, dy) || 0.01, over = a.r + b.r - gap;
        if (over <= 0) continue;
        const nx = dx / gap, ny = dy / gap, hit = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        a.x -= (nx * over) / 2; a.y -= (ny * over) / 2; b.x += (nx * over) / 2; b.y += (ny * over) / 2;
        if (hit < 0) { const push = hit * 0.62; a.vx += push * nx; a.vy += push * ny; b.vx -= push * nx; b.vy -= push * ny; }
      }
      pen!.setTransform(scale, 0, 0, scale, 0, 0); pen!.clearRect(0, 0, width, height);
      for (const { x, y, vx, vy, r, turn } of drops) { if (Math.abs(vx) + Math.abs(vy) > 60 || y < 0) moving++; pen!.save(); pen!.translate(x, y); pen!.rotate(turn); if (picture.complete) pen!.drawImage(picture, -r, -r, r * 2, r * 2); pen!.restore(); }
      quiet = moving ? 0 : quiet + 1;
      frame = quiet < 90 ? requestAnimationFrame(tick) : 0;
    }
    const move = (event: PointerEvent) => { const box = node.getBoundingClientRect(); finger.x = event.clientX - box.left; finger.y = event.clientY - box.top; quiet = 0; if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };
    const away = () => { finger.x = finger.y = -999; };
    frame = requestAnimationFrame(tick);
    node.addEventListener("pointermove", move); node.addEventListener("pointerdown", move); node.addEventListener("pointerleave", away);
    return () => { cancelAnimationFrame(frame); node.removeEventListener("pointermove", move); node.removeEventListener("pointerdown", move); node.removeEventListener("pointerleave", away); };
  }, [count]);
  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full touch-pan-y" />;
}
