import { type Idea, IDEAS } from "@/lib/learn";

/** The clay figures as pictures, for every screen but the landing page. They are drawn by scripts/render-figures.mjs from the models in ./world. */
const SIZE: Record<string, [number, number]> = { monster: [640, 617], cub: [520, 529], dragon: [760, 641] };

function Figure({ name, size, className = "", style, first = false }: { name: string; size: [number, number]; className?: string; style?: React.CSSProperties; first?: boolean }) {
  // Small files of a fixed size: there is nothing for the image service to do.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/learn/${name}.webp`} alt="" width={size[0]} height={size[1]} draggable={false} loading={first ? "eager" : "lazy"} decoding="async" className={`h-auto select-none ${className}`} style={style} />;
}
/** Not met yet: only the outline. */
const DARK: React.CSSProperties = { filter: "brightness(0) opacity(0.4)" };

/** One monster is one mistake in thinking about money. It always comes with its name in words. */
export function Monster({ idea, mood = "calm", className, shade = false, first }: { idea: Idea; mood?: "calm" | "hurt" | "bite"; className?: string; shade?: boolean; first?: boolean }) {
  return <Figure name={mood === "calm" ? idea : `${idea}-${mood}`} size={SIZE.monster} className={className} style={shade ? DARK : undefined} first={first} />;
}

/** Back to front, so that the middle heads cover the outer ones. */
const LAYERS = [0, 6, 1, 5, 2, 4, 3].map((index) => ({ idea: IDEAS[index], side: index - 3 }));

/** Seven heads, one for each idea. A head that was beaten hangs and has lost its colour. */
export function Dragon({ beaten = [], className = "", shade = false, alive = false, first }: { beaten?: Idea[]; className?: string; shade?: boolean; alive?: boolean; first?: boolean }) {
  if (!alive && !beaten.length) return <Figure name="dragon" size={SIZE.dragon} className={className} style={shade ? DARK : undefined} first={first} />;
  const layer = "absolute inset-0 w-full";
  return (
    <div className={className} style={shade ? DARK : undefined}>
      <div className="relative" style={{ aspectRatio: "760 / 641" }}>
        <Figure name="dragon-rear" size={SIZE.dragon} className={layer} first={first} />
        {LAYERS.map(({ idea, side }) => { const down = beaten.includes(idea); return <Figure key={`${idea}${down}`} name={`dragon-${idea}${down ? "-down" : ""}`} size={SIZE.dragon} className={`${layer} ${down ? "dragon-fall" : "dragon-head"}`} style={{ "--order": side } as React.CSSProperties} first={first} />; })}
        <Figure name="dragon-body" size={SIZE.dragon} className={layer} first={first} />
      </div>
    </div>
  );
}

/** The learner's own character: a snow leopard cub. `mood` follows the battle. */
export function Leopard({ mood = "calm", className, first }: { mood?: "calm" | "happy" | "hurt"; className?: string; first?: boolean }) {
  return <Figure name={mood === "calm" ? "cub" : `cub-${mood}`} size={SIZE.cub} className={className} first={first} />;
}

/** Things that stand along the path. */
const THINGS = { coin: [420, 420], yurt: [420, 368], fir: [260, 355], "fir-blue": [260, 355], bush: [260, 148], balbal: [220, 389], cloud: [420, 197], peaks: [760, 429], "peaks-red": [760, 429], step: [420, 338], "step-now": [420, 338], "step-done": [420, 338], pebble: [120, 69] } as const;
export type ThingName = keyof typeof THINGS;
export function Thing({ name, className, style }: { name: ThingName; className?: string; style?: React.CSSProperties }) {
  return <Figure name={name} size={[...THINGS[name]]} className={className} style={style} />;
}

/** One part of the yurt, drawn in the same frame as the others, so they fit when laid on top of each other. */
export function YurtPart({ idea, gold, missing, className }: { idea: Idea; gold: boolean; missing: boolean; className?: string }) {
  return <Figure name={`yurt-${idea}${gold ? "-gold" : ""}`} size={[640, 455]} className={className} style={missing ? { filter: "brightness(0) opacity(0.1)" } : undefined} />;
}
