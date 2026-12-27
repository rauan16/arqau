import { ArrowDownLeft, Briefcase, Bus, CreditCard, HeartPulse, Home, Plane, Receipt, Shirt, UserRound, UserRoundCheck, Utensils, Wifi, type LucideIcon } from "lucide-react";

/** Colours that tell kinds of money apart. Orange is not one of them: it always means "free to use" or the main action. */
export type Tone = "blue" | "amber" | "teal" | "rose" | "green" | "stone" | "orange";

// Whole class names, so that Tailwind finds them.
export const FILL: Record<Tone, string> = {
  blue: "bg-tone-blue", amber: "bg-tone-amber", teal: "bg-tone-teal", rose: "bg-tone-rose",
  green: "bg-tone-green", stone: "bg-tone-stone", orange: "bg-orange",
};
const TILE: Record<Tone, string> = {
  blue: "bg-tone-blue-soft text-tone-blue", amber: "bg-tone-amber-soft text-warning", teal: "bg-tone-teal-soft text-tone-teal",
  rose: "bg-tone-rose-soft text-tone-rose", green: "bg-tone-green-soft text-tone-green", stone: "bg-tone-stone-soft text-tone-stone",
  orange: "bg-orange-soft text-orange-dark",
};

/** People type categories themselves, in either language. An unknown one is simply grey. */
const KINDS: [RegExp, Tone, LucideIcon][] = [
  [/жиль|аренд|коммунал|ипотек|hous|rent|utilit|mortgage/i, "blue", Home],
  [/еда|еду|продукт|кафе|ресторан|супермаркет|food|grocer|caf[eé]|restaurant|supermarket/i, "amber", Utensils],
  [/отпуск|путешеств|holiday|vacation|trip/i, "teal", Plane],
  [/транспорт|такси|бензин|проезд|transport|taxi|fuel|travel/i, "teal", Bus],
  [/подписк|интернет|связь|телефон|кино|subscri|internet|phone|film/i, "rose", Wifi],
  [/здоров|аптек|врач|стоматолог|health|pharmac|doctor|dentist/i, "green", HeartPulse],
  [/одежд|обув|clothe|shoes/i, "stone", Shirt],
  [/кредит|рассрочк|loan|credit/i, "stone", CreditCard],
];
const kindOf = (name?: string | null) => KINDS.find(([words]) => words.test(name ?? ""));
export const toneOf = (name?: string | null): Tone => kindOf(name)?.[1] ?? "stone";

export function IconTile({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control ${TILE[tone]}`}><Icon size={17} strokeWidth={1.8} /></span>;
}

export function CategoryTile({ name, income = false }: { name?: string | null; income?: boolean }) {
  return income ? <IconTile icon={ArrowDownLeft} tone="green" /> : <IconTile icon={kindOf(name)?.[2] ?? Receipt} tone={toneOf(name)} />;
}

/** One colour per role, the same on /demo and in the lists of the company. */
export const ROLE_TILE = {
  employee: { icon: UserRound, tone: "teal" },
  manager: { icon: UserRoundCheck, tone: "amber" },
  owner: { icon: Briefcase, tone: "orange" },
} as const;

export function RoleTile({ role }: { role?: string | null }) {
  return <IconTile {...(ROLE_TILE[role as keyof typeof ROLE_TILE] ?? ROLE_TILE.employee)} />;
}

export type Part = { label: string; amount: number; tone: Tone | "ink"; text: string };

/** One sum split into its parts. The bar is for the eye; every part is listed below it with its amount. */
export function PartsBar({ parts }: { parts: Part[] }) {
  const shown = parts.filter(({ amount }) => amount > 0);
  const fill = (tone: Part["tone"]) => (tone === "ink" ? "bg-ink/80" : FILL[tone]);
  if (!shown.length) return null;
  return (
    <>
      <div aria-hidden="true" className="mt-3 flex h-4 gap-0.5 overflow-hidden rounded-control">
        {shown.map(({ label, amount, tone }) => <span key={label} className={`min-w-1 ${fill(tone)}`} style={{ flex: `${amount} 1 0%` }} />)}
      </div>
      <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-body sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(({ label, tone, text }) => (
          <li key={label} className="flex items-baseline gap-2">
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${fill(tone)}`} />
            <span className="min-w-0 text-ink-soft [overflow-wrap:anywhere]">{label}</span>
            <span className="ml-auto whitespace-nowrap font-semibold numbers">{text}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The one block of brand colour on a page: the amount that is free to use. Text on it is always ink. */
export function LeadBlock({ alert = false, quiet = false, className = "", children }: { alert?: boolean; quiet?: boolean; className?: string; children: React.ReactNode }) {
  return <div className={`rounded-control p-5 sm:p-6 ${alert ? "bg-danger-soft" : quiet ? "bg-orange-soft" : "bg-orange"} ${className}`}>{children}</div>;
}
