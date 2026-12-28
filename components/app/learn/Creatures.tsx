import { type Idea, IDEAS } from "@/lib/learn";
import type { Tone } from "../tones";
import { TONES } from "./ideas";

const line = (tone: Tone) => `var(--tone-${tone})`;
const soft = (tone: Tone) => `var(--tone-${tone}-soft)`;
const INK = "var(--ink)", WHITE = "var(--canvas)", ORANGE = "var(--orange)";

function Eye({ x, y, r = 8, look = -2 }: { x: number; y: number; r?: number; look?: number }) {
  return <><circle cx={x} cy={y} r={r} fill={WHITE} stroke={INK} strokeWidth="2.5" /><circle cx={x + look} cy={y + 1} r={r * 0.45} fill={INK} /></>;
}
/** An angry brow over an eye. */
const brow = (x: number, y: number, tilt: number) => <path d={`M${x - 9} ${y - tilt} L${x + 9} ${y + tilt}`} stroke={INK} strokeWidth="4" strokeLinecap="round" />;
const teeth = (x: number, y: number, count: number, size: number, up = false) => <path d={`M${x} ${y} ${Array.from({ length: count }, () => `l${size / 2} ${up ? -size : size} l${size / 2} ${up ? size : -size}`).join(" ")} Z`} fill={WHITE} />;

const BODIES: Record<Idea, React.ReactNode> = {
  // A long receipt with a torn, biting edge.
  bills: (
    <>
      <path d="M42 126 l-6 10 M98 126 l6 10" stroke={line("blue")} strokeWidth="7" strokeLinecap="round" />
      <path d="M28 20 l10 -8 10 8 10 -8 12 8 12 -8 10 8 10 -8 10 8 V122 l-10 9 -11 -9 -11 9 -11 -9 -11 9 -10 -9 -10 9 -10 -9 Z" fill={soft("blue")} stroke={line("blue")} strokeWidth="5" strokeLinejoin="round" />
      <path d="M42 34 H70 M42 43 H60 M88 34 H98 M88 43 H98" stroke={line("blue")} strokeWidth="4" strokeLinecap="round" />
      <Eye x={54} y={62} r={10} /><Eye x={87} y={62} r={10} />{brow(54, 49, 4)}{brow(87, 49, -4)}
      <path d="M40 84 H102 V104 Q71 118 40 104 Z" fill={INK} />{teeth(40, 84, 5, 12.4)}
      <path d="M22 78 q-14 -2 -14 -16 M120 78 q14 -2 14 -16" fill="none" stroke={line("blue")} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  // A round pot belly that is all mouth, with a spoon.
  budgets: (
    <>
      <path d="M50 124 v12 M92 124 v12" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M38 34 q-12 -10 -6 -22 q14 2 18 14 M104 34 q12 -10 6 -22 q-14 2 -18 14" fill={line("amber")} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M71 22 C112 22 126 54 126 82 C126 114 104 130 71 130 C38 130 16 114 16 82 C16 54 30 22 71 22 Z" fill={line("amber")} stroke={INK} strokeWidth="4" />
      <path d="M26 78 Q71 66 116 78 Q114 118 71 118 Q28 118 26 78 Z" fill={INK} />
      <path d="M46 108 Q71 88 96 108 Q71 122 46 108 Z" fill={line("rose")} />
      <path d="M36 76 l7 13 8 -15 M106 76 l-7 13 -8 -15" fill={WHITE} />
      <Eye x={54} y={50} r={11} look={3} /><Eye x={88} y={50} r={11} look={3} />
      <path d="M126 86 l18 -34" stroke={line("stone")} strokeWidth="6" strokeLinecap="round" /><ellipse cx="146" cy="44" rx="9" ry="13" transform="rotate(26 146 44)" fill={soft("stone")} stroke={line("stone")} strokeWidth="4" />
    </>
  ),
  // The same creature twice.
  paid: (
    <>
      {[34, 0].map((move, index) => (
        <g key={move} transform={`translate(${move} ${index ? 0 : -10})`} opacity={index ? 1 : 0.55}>
          <path d="M14 130 V64 C14 34 32 20 54 20 C76 20 94 34 94 64 V130 l-13 -10 -13 10 -14 -10 -14 10 -13 -10 Z" fill={soft("stone")} stroke={line("stone")} strokeWidth="5" strokeLinejoin="round" />
          <Eye x={40} y={62} r={10} look={3} /><Eye x={70} y={62} r={10} look={3} />{brow(40, 49, 4)}{brow(70, 49, -4)}
          <path d="M34 86 Q55 100 76 86 Q72 108 55 108 Q38 108 34 86 Z" fill={INK} />{teeth(42, 90, 2, 11)}
        </g>
      ))}
    </>
  ),
  // A speech bubble with a sly smile.
  expected: (
    <>
      <path d="M22 58 q-18 -14 -16 -32 q18 0 26 16 M120 58 q18 -14 16 -32 q-18 0 -26 16" fill={soft("rose")} stroke={line("rose")} strokeWidth="4" strokeLinejoin="round" />
      <path d="M71 18 C106 18 126 40 126 66 C126 94 104 112 72 112 C66 112 60 111 54 110 L30 132 L34 102 C22 94 16 80 16 66 C16 40 36 18 71 18 Z" fill={line("rose")} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M40 48 Q51 40 62 50 Q58 62 49 61 Q41 59 40 48 Z M102 48 Q91 40 80 50 Q84 62 93 61 Q101 59 102 48 Z" fill={WHITE} stroke={INK} strokeWidth="2.5" />
      <circle cx="53" cy="52" r="4.5" fill={INK} /><circle cx="88" cy="52" r="4.5" fill={INK} />
      <path d="M38 74 Q71 82 106 70 Q102 100 74 100 Q46 100 38 74 Z" fill={INK} />
      <circle cx="58" cy="85" r="5" fill={WHITE} /><circle cx="74" cy="86" r="5" fill={WHITE} /><circle cx="90" cy="83" r="5" fill={WHITE} />
    </>
  ),
  // A dream cloud with a bite taken out of it.
  goals: (
    <>
      <path d="M52 22 L46 6 M90 22 L98 8" stroke={line("teal")} strokeWidth="4" strokeLinecap="round" />
      <path d="M46 -3 l3 6 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1 Z M99 0 l3 6 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1 Z" fill={line("amber")} />
      <path d="M36 110 C14 110 6 92 14 78 C4 60 22 42 38 46 C46 22 82 16 96 38 C118 30 138 48 130 68 C142 84 130 110 108 108 C98 124 78 126 70 114 C60 124 42 122 36 110 Z" fill={soft("teal")} stroke={line("teal")} strokeWidth="5" strokeLinejoin="round" />
      <path d="M50 120 v14 M92 120 v14" stroke={line("teal")} strokeWidth="8" strokeLinecap="round" />
      <Eye x={54} y={64} r={11} /><Eye x={90} y={64} r={11} />{brow(54, 49, 4)}{brow(90, 49, -4)}
      <path d="M46 86 H98 Q94 106 72 106 Q50 106 46 86 Z" fill={INK} />{teeth(48, 86, 4, 12)}
    </>
  ),
  // A lazy blob in dark glasses.
  reserve: (
    <>
      <path d="M71 24 C92 24 104 42 106 66 C108 88 134 98 134 116 C134 130 120 132 104 132 H36 C20 132 8 130 8 116 C8 98 34 88 36 66 C38 42 50 24 71 24 Z" fill={line("green")} stroke={INK} strokeWidth="4" />
      <path d="M71 24 q-4 -16 8 -22 q8 12 -4 22" fill={soft("green")} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M34 54 H108" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M40 54 H68 V62 Q66 76 54 76 Q42 76 40 62 Z M75 54 H103 V62 Q101 76 89 76 Q77 76 75 62 Z" fill={INK} />
      <path d="M46 59 l8 0 -7 9 Z M81 59 l8 0 -7 9 Z" fill={WHITE} opacity="0.75" />
      <path d="M50 94 Q76 106 96 88" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M22 116 q14 -10 26 0 M96 116 q14 -10 26 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  // The ghost of a payday, with an empty wallet.
  spent: (
    <>
      <path d="M18 132 V66 C18 32 42 12 71 12 C100 12 124 32 124 66 V132 q-9 -12 -18 0 q-9 10 -17 0 q-9 -12 -18 0 q-9 10 -18 0 q-9 -12 -17 0 q-9 10 -18 0 Z" fill={WHITE} stroke={line("stone")} strokeWidth="5" strokeLinejoin="round" />
      <ellipse cx="52" cy="54" rx="10" ry="14" fill={INK} /><ellipse cx="90" cy="54" rx="10" ry="14" fill={INK} />
      <circle cx="55" cy="49" r="3.5" fill={WHITE} /><circle cx="93" cy="49" r="3.5" fill={WHITE} />
      <ellipse cx="71" cy="82" rx="9" ry="11" fill={INK} />
      <path d="M38 100 H104 V124 H38 Z" fill={line("stone")} stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d="M38 100 L46 90 H112 L104 100" fill={soft("stone")} stroke={INK} strokeWidth="3" strokeLinejoin="round" /><circle cx="96" cy="112" r="4" fill={soft("stone")} />
    </>
  ),
};

/** One monster is one mistake in thinking about money. It always comes with its name in words. */
export function Monster({ idea, className = "", shade = false }: { idea: Idea; className?: string; shade?: boolean }) {
  return <svg viewBox="-6 -10 164 152" aria-hidden="true" className={className} style={shade ? { filter: "brightness(0)", opacity: 0.22 } : undefined}>{BODIES[idea]}</svg>;
}

const HEADS = IDEAS.map((idea, index) => {
  const angle = ((index - 3) * 27 * Math.PI) / 180;
  return { idea, x: 160 + Math.sin(angle) * 122, y: 178 - Math.cos(angle) * 128, turn: (index - 3) * 9 };
});

/** Seven heads, one for each idea. A head that was beaten has lost its colour. */
export function Dragon({ beaten = [], className = "", shade = false }: { beaten?: Idea[]; className?: string; shade?: boolean }) {
  return (
    <svg viewBox="0 0 320 262" aria-hidden="true" className={className} style={shade ? { filter: "brightness(0)", opacity: 0.22 } : undefined}>
      <path d="M212 214 Q288 232 300 176 q8 22 4 40 Q292 262 206 246 Z" fill="var(--tone-green)" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      {HEADS.map(({ idea, x, y, turn }) => {
        const down = beaten.includes(idea);
        const tone = TONES[idea];
        return (
          <g key={idea} className={down ? undefined : "dragon-head"} style={{ "--order": turn + 27 } as React.CSSProperties}>
            <path d={`M160 210 Q${160 + (x - 160) * 0.25} ${y + 62} ${x} ${y}`} fill="none" stroke={INK} strokeWidth="22" strokeLinecap="round" />
            <path d={`M160 210 Q${160 + (x - 160) * 0.25} ${y + 62} ${x} ${y}`} fill="none" stroke={down ? "var(--field-border)" : line(tone)} strokeWidth="15" strokeLinecap="round" />
            <g transform={`translate(${x} ${y}) rotate(${turn})`}>
              <path d="M-14 -14 L-21 -31 L-5 -20 Z M14 -14 L21 -31 L5 -20 Z" fill={ORANGE} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M0 -22 C16 -22 24 -12 24 0 C24 16 14 24 0 24 C-14 24 -24 16 -24 0 C-24 -12 -16 -22 0 -22 Z" fill={down ? "var(--border)" : soft(tone)} stroke={INK} strokeWidth="3" />
              {down
                ? <path d="M-14 -7 l8 8 M-6 -7 l-8 8 M6 -7 l8 8 M14 -7 l-8 8" stroke={INK} strokeWidth="3" strokeLinecap="round" />
                : <><circle cx="-9" cy="-4" r="6" fill={WHITE} stroke={INK} strokeWidth="2" /><circle cx="9" cy="-4" r="6" fill={WHITE} stroke={INK} strokeWidth="2" /><circle cx="-8" cy="-3" r="2.6" fill={INK} /><circle cx="8" cy="-3" r="2.6" fill={INK} /><path d="M-17 -13 l12 4 M17 -13 l-12 4" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>}
              <path d="M-13 9 H13 Q10 19 0 19 Q-10 19 -13 9 Z" fill={INK} />{!down && <path d="M-9 9 l3.5 6 3.5 -6 Z M2 9 l3.5 6 3.5 -6 Z" fill={WHITE} />}
            </g>
          </g>
        );
      })}
      <path d="M160 150 C206 150 232 184 232 214 C232 240 204 254 160 254 C116 254 88 240 88 214 C88 184 114 150 160 150 Z" fill="var(--tone-green)" stroke={INK} strokeWidth="4" />
      <path d="M160 176 C184 176 198 196 198 216 C198 236 184 246 160 246 C136 246 122 236 122 216 C122 196 136 176 160 176 Z" fill="var(--tone-green-soft)" />
      <path d="M130 204 H190 M126 220 H194 M134 235 H186" stroke="var(--tone-green)" strokeWidth="4" strokeLinecap="round" />
      <path d="M100 246 l-8 10 M118 251 l-4 9 M220 246 l8 10 M202 251 l4 9" stroke={INK} strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

/** The learner's own character: a snow leopard cub. `mood` follows the battle. */
export function Leopard({ mood = "calm", className = "" }: { mood?: "calm" | "happy" | "hurt"; className?: string }) {
  const fur = "var(--tone-stone-soft)", spot = "var(--tone-stone)";
  return (
    <svg viewBox="0 0 150 160" aria-hidden="true" className={className}>
      <path d="M104 128 C140 134 150 104 134 88 C126 80 114 88 120 98 C128 110 116 118 100 112" fill={fur} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M132 90 q6 8 5 16 M131 122 q6 -4 8 -9" stroke={spot} strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M44 98 C32 118 32 140 38 152 H104 C110 140 110 118 98 98 Z" fill={fur} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M58 118 C62 108 80 108 84 118 C88 134 84 150 71 150 C58 150 54 134 58 118 Z" fill={WHITE} />
      <path d="M50 152 q-1 -9 8 -9 q8 0 8 9 M76 152 q0 -9 8 -9 q9 0 8 9" fill={WHITE} stroke={INK} strokeWidth="3.5" />
      <path d="M26 42 C16 24 22 10 32 10 C42 10 50 18 52 28 M116 42 C126 24 120 10 110 10 C100 10 92 18 90 28" fill={fur} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M31 28 q-1 -9 4 -10 q6 2 7 9 M111 28 q1 -9 -4 -10 q-6 2 -7 9" fill={ORANGE} opacity="0.65" />
      <path d="M71 20 C104 20 124 40 124 64 C124 90 102 104 71 104 C40 104 18 90 18 64 C18 40 38 20 71 20 Z" fill={fur} stroke={INK} strokeWidth="4" />
      <path d="M58 32 q4 -5 8 0 M76 32 q4 -5 8 0 M66 42 q5 -5 10 0 M30 56 q-3 5 1 9 M112 56 q3 5 -1 9 M36 44 q2 -6 7 -7 M106 44 q-2 -6 -7 -7" stroke={spot} strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M71 66 C92 66 98 78 94 88 C90 98 82 100 71 100 C60 100 52 98 48 88 C44 78 50 66 71 66 Z" fill={WHITE} />
      {mood === "happy" && <path d="M38 62 q8 -11 16 0 M88 62 q8 -11 16 0" stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none" />}
      {mood === "hurt" && <path d="M39 54 l12 6 -12 6 M103 54 l-12 6 12 6" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />}
      {mood === "calm" && <><ellipse cx="47" cy="60" rx="8" ry="10" fill={INK} /><ellipse cx="95" cy="60" rx="8" ry="10" fill={INK} /><circle cx="50" cy="56" r="3.2" fill={WHITE} /><circle cx="98" cy="56" r="3.2" fill={WHITE} /></>}
      <path d="M64 73 H78 L71 81 Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d={mood === "hurt" ? "M61 93 q10 -7 20 0" : "M71 81 V86 M58 85 q6 8 13 1 q7 7 13 -1"} stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M40 98 Q71 114 102 98 L104 109 Q71 126 38 109 Z" fill={ORANGE} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M90 112 l10 22 -12 -3 -5 -16 Z" fill={ORANGE} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Hills behind a battle. */
export function Steppe({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className}>
      <circle cx="398" cy="46" r="24" fill="var(--orange-soft)" />
      <path d="M0 170 L64 82 L108 126 L170 52 L232 124 L292 70 L350 132 L412 88 L480 164 V220 H0 Z" fill="var(--cream-soft)" />
      <path d="M170 52 l-20 24 14 -3 8 10 11 -10 10 5 Z M292 70 l-16 14 11 -2 8 9 9 -9 8 2 Z" fill="var(--canvas)" />
      <path d="M0 176 Q120 140 240 168 T480 160 V220 H0 Z" fill="var(--tone-green-soft)" />
    </svg>
  );
}
