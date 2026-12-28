import type { Stage } from "@/lib/course";
import { type Idea, IDEAS } from "@/lib/learn";

const WALL = "M96 196 Q240 218 384 196 L384 290 Q240 316 96 290 Z";
const steps = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
const POLES = steps(0, 14, 1).map((index) => {
  const share = index / 14;
  const [x0, y0] = [100 + share * 280, 197 + 44 * share * (1 - share)];
  const [x1, y1] = [206 + share * 68, 90 + 40 * share * (1 - share)];
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${(x0 + (x1 - x0) * 0.3).toFixed(1)} ${(y1 + (y0 - y1) * 0.34).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
});

/** The ram's horn, the most common Kazakh ornament: two curls on one stem. */
function Horns({ x, y, size = 1, flip = false }: { x: number; y: number; size?: number; flip?: boolean }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size} ${flip ? -size : size})`} fill="none" stroke="var(--orange)" strokeWidth={3.4 / Math.max(size, 0.7)} strokeLinecap="round"
      d="M0 10 V0 C0 -9 -13 -11 -14 -3 C-14 3 -6 4 -6 -1 M0 0 C0 -9 13 -11 14 -3 C14 3 6 4 6 -1"
    />
  );
}

/**
 * The prize of the course: a yurt that is put up part by part. Each part stands for one idea and has its colour.
 * A part that is not earned yet is a dashed plan, an idea that was kept has its ornament.
 */
export default function Yurt({ stages, fresh, label, className = "" }: { stages: Record<Idea, Stage>; fresh?: Idea; label: string; className?: string }) {
  const has = (idea: Idea) => stages[idea] !== "none";
  const gold = (idea: Idea) => stages[idea] === "gold";
  const part = (idea: Idea, built: React.ReactNode, plan: React.ReactNode) => (has(idea)
    ? <g key={idea} className={fresh === idea ? "yurt-new" : undefined}>{built}</g>
    : <g key={idea} fill="none" stroke="var(--field-border)" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.75">{plan}</g>);

  return (
    <svg viewBox="0 0 480 360" role="img" aria-label={`${label}: ${IDEAS.filter(has).length} / 7`} className={className}>
      <defs>
        <clipPath id="yurt-wall"><path d={WALL} /></clipPath>
      </defs>
      <circle cx="392" cy="72" r="30" fill="var(--orange-soft)" />
      <path d="M0 292 L70 196 L112 240 L170 150 L226 226 L286 164 L344 232 L402 182 L480 292 Z" fill="var(--cream-soft)" />
      <path d="M170 150 l-20 31 14 -4 9 10 10 -11 12 6 Z M286 164 l-17 17 12 -2 8 9 9 -9 8 3 Z" fill="var(--canvas)" />
      <ellipse cx="240" cy="318" rx="232" ry="36" fill="var(--tone-green-soft)" />

      {part("bills", (
        <>
          <path d={WALL} fill="var(--tone-blue-soft)" />
          <g clipPath="url(#yurt-wall)" stroke="var(--tone-blue)" strokeWidth="4.5">
            {steps(-40, 400, 22).map((x) => <path key={x} d={`M${x} 320 L${x + 130} 190 M${x} 190 L${x + 130} 320`} />)}
          </g>
          <path d={WALL} fill="none" stroke="var(--tone-blue)" strokeWidth="4" strokeLinejoin="round" />
          {gold("bills") && (
            <>
              <path d="M96 238 Q240 262 384 238 L384 254 Q240 278 96 254 Z" fill="var(--canvas)" stroke="var(--orange)" strokeWidth="3" />
              {steps(112, 368, 32).map((x) => <path key={x} d={`M${x - 7} ${246 + 23 * (1 - ((x - 240) / 144) ** 2) / 2} l7 -6 7 6 -7 6 Z`} fill="var(--orange)" />)}
            </>
          )}
        </>
      ), <path d={WALL} />)}

      {part("expected", (
        <>
          <g fill="none" stroke="var(--tone-rose)" strokeWidth="4.5" strokeLinecap="round">{POLES.map((d) => <path key={d} d={d} />)}</g>
          {gold("expected") && <path d="M127 160 Q240 186 353 160" fill="none" stroke="var(--orange)" strokeWidth="6" strokeDasharray="10 7" />}
        </>
      ), <path d={`${POLES[0]} L274 90 M274 90 Q327 127 380 197`} />)}

      {part("reserve", (
        <>
          <path d="M296 209 Q342 205 390 194 L390 292 Q344 304 296 309 Z" fill="var(--canvas)" stroke="var(--tone-green)" strokeWidth="4" strokeLinejoin="round" />
          <path d="M292 212 Q345 207 394 194 Q348 122 276 86 L250 98 Q282 140 292 212 Z" fill="var(--canvas)" stroke="var(--tone-green)" strokeWidth="4" strokeLinejoin="round" />
          <path d="M296 224 Q344 220 390 209" fill="none" stroke="var(--tone-green)" strokeWidth="6" />
          {gold("reserve") && <><Horns x={325} y={172} size={1.25} /><Horns x={319} y={262} size={1} /><Horns x={362} y={256} size={1} /></>}
        </>
      ), <path d="M292 212 Q345 207 394 194 Q348 122 276 86 M390 200 L390 292 Q344 304 296 309 L296 212" />)}

      {part("goals", (
        <>
          <ellipse cx="240" cy="92" rx="40" ry="14" fill="var(--canvas)" stroke="var(--tone-teal)" strokeWidth="9" />
          <path d="M203 88 Q240 54 277 88 M212 98 Q236 62 262 81 M268 98 Q244 62 218 81" fill="none" stroke="var(--tone-teal)" strokeWidth="5" strokeLinecap="round" />
          {gold("goals") && <><path d="M240 68 V40" stroke="var(--orange)" strokeWidth="3.5" strokeLinecap="round" /><path d="M240 40 l25 7 -25 8 Z" fill="var(--orange)" /><circle cx="203" cy="94" r="4.5" fill="var(--orange)" /><circle cx="240" cy="106" r="4.5" fill="var(--orange)" /><circle cx="277" cy="94" r="4.5" fill="var(--orange)" /></>}
        </>
      ), <><ellipse cx="240" cy="92" rx="40" ry="14" /><path d="M203 88 Q240 54 277 88" /></>)}

      {part("paid", (
        <>
          <path d="M202 218 H278 V310 H202 Z" fill="var(--tone-stone)" />
          <path d="M210 226 H238 V308 H210 Z M242 226 H270 V308 H242 Z" fill="var(--tone-stone-soft)" />
          <circle cx="234" cy="268" r="2.5" fill="var(--tone-stone)" /><circle cx="246" cy="268" r="2.5" fill="var(--tone-stone)" />
          {gold("paid") && <><Horns x={224} y={246} size={0.72} /><Horns x={256} y={246} size={0.72} /><Horns x={224} y={288} size={0.72} flip /><Horns x={256} y={288} size={0.72} flip /></>}
        </>
      ), <path d="M202 218 H278 V310 H202 Z M240 218 V310" />)}

      {part("spent", (
        <>
          <path d="M184 322 H296 L326 350 H154 Z" fill="var(--tone-stone)" stroke="var(--tone-stone)" strokeWidth="4" strokeLinejoin="round" />
          <path d="M191 328 H289 L307 344 H173 Z" fill="var(--tone-amber-soft)" />
          {gold("spent") && <><path d="M191 328 H289 L307 344 H173 Z" fill="none" stroke="var(--orange)" strokeWidth="3" /><path d="M226 336 l14 -6 14 6 -14 6 Z M194 336 l10 -5 10 5 -10 5 Z M266 336 l10 -5 10 5 -10 5 Z" fill="var(--orange)" /></>}
        </>
      ), <path d="M184 322 H296 L326 350 H154 Z" />)}

      {part("budgets", (
        <>
          <path d="M66 322 q-3 -14 8 -24 q2 9 7 10 q1 -13 11 -20 q-1 13 8 18 q5 -3 5 -9 q8 12 2 25 Z" fill="var(--tone-amber)" />
          <path d="M54 334 L84 236 M116 334 L86 236 M85 236 V334" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M56 274 H114 Q113 304 85 304 Q57 304 56 274 Z" fill="var(--ink)" />
          <path d="M52 274 H118" stroke="var(--ink)" strokeWidth="6" strokeLinecap="round" />
          {gold("budgets") && <><path d="M60 281 H110" stroke="var(--orange)" strokeWidth="4" strokeDasharray="7 5" /><path d="M74 264 q-6 -7 0 -14 M97 264 q6 -7 0 -14" fill="none" stroke="var(--orange)" strokeWidth="3" strokeLinecap="round" /></>}
        </>
      ), <path d="M56 274 H114 Q113 304 85 304 Q57 304 56 274 Z M54 334 L84 236 M116 334 L86 236" />)}
    </svg>
  );
}
