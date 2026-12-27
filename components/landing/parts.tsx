"use client";

import { getImageProps } from "next/image";
import { ArrowRight } from "lucide-react";
import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { landingFacts } from "@/lib/landingFacts";
import { useLocale, useText } from "@/lib/language-context";

/** What is still unconfirmed. Seen while developing, never on the published page. */
export function Pending({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <p className={`rounded-control border-2 border-dashed border-warning-line bg-warning-soft p-4 text-body text-warning ${className}`}>
      <b>To confirm, hidden on the published page.</b> {children}
    </p>
  );
}

/** The outlined label above a headline. */
export function Badge({ children }: { children: React.ReactNode }) {
  return <p className="land-badge">{children}</p>;
}

/** A headline whose last words carry the accent of the hero: italic serif in orange. */
export function Title({ id, first, second, className = "" }: { id?: string; first: string; second: string; className?: string }) {
  return <h2 id={id} className={`land-h2 ${className}`}>{first} <span className="land-accent">{second}</span></h2>;
}

const PHONE = [780, 1560] as const;
const DESKTOP = [2560, 1720] as const;
const SHOTS = {
  dashboard: DESKTOP,
  owner: DESKTOP,
  "what-if": DESKTOP,
  "home-phone": PHONE,
  "what-if-phone": PHONE,
  "owner-phone": PHONE,
} as const;

/** A slider with its name and value above it. Amounts move in steps of 1,000 tenge. */
export function Range({ label, value, max, text, onChange, big = false }: { label: string; value: number; max: number; text: string; onChange: (value: number) => void; big?: boolean }) {
  return (
    <label className="block">
      <span className={`flex gap-x-4 ${big ? "flex-col" : "items-baseline justify-between"}`}>
        <span className="text-[16px] text-white/75">{label}</span>
        <span className={`whitespace-nowrap font-semibold numbers ${big ? "text-[34px] leading-tight tracking-[-0.035em]" : "text-[18px]"}`}>{text}</span>
      </span>
      <input
        type="range" min={0} max={max} step={100_000} value={value} aria-valuetext={text} onChange={(event) => onChange(Number(event.target.value))}
        className="land-range" style={{ "--fill": `${(value / max) * 100}%` } as React.CSSProperties}
      />
    </label>
  );
}

/** A screen of the running application with the sample company, in the language being read (public/product), in two shapes: the desktop layout, and the phone layout below 768px. Only the shape in use is loaded. */
export function ScreenPicture({ desktop, phone, alt, sizes, eager = false, className = "" }: { desktop: keyof typeof SHOTS; phone: keyof typeof SHOTS; alt: string; sizes: string; eager?: boolean; className?: string }) {
  const locale = useLocale();
  const props = (name: keyof typeof SHOTS) => getImageProps({
    src: `/product/${name}-${locale}.webp`, alt, width: SHOTS[name][0], height: SHOTS[name][1], sizes,
    loading: eager ? "eager" : "lazy", fetchPriority: eager ? "high" : undefined,
  }).props;
  const small = props(phone);
  const { alt: text, ...large } = props(desktop);
  return (
    <picture>
      <source media="(max-width: 767px)" srcSet={small.srcSet} sizes={small.sizes} width={small.width} height={small.height} />
      <img {...large} alt={text} className={className} />
    </picture>
  );
}

export function DemoLink({ className = "btn-primary" }: { className?: string }) {
  const tx = useText();
  return (
    <KeepLanguageLink href="/demo" className={className}>
      {tx("Explore the demo", "Посмотреть демо")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
    </KeepLanguageLink>
  );
}

export function AccessLink({ className = "btn-outline", short = false }: { className?: string; short?: boolean }) {
  const tx = useText();
  return <KeepLanguageLink href="/signup" className={className}>{short ? tx("Early access", "Ранний доступ") : tx("Get early access", "Получить ранний доступ")}</KeepLanguageLink>;
}

/** The mailbox as text, for people whose browser opens no mail app. */
export function PilotNote({ className = "" }: { className?: string }) {
  const tx = useText();
  const { contactEmail } = landingFacts;
  return (
    <p className={`max-w-[48ch] text-body text-ink-soft ${className}`}>
      {contactEmail
        ? <>{tx("Opens a draft in your email app. Nothing is sent until you send it. Or write to ", "Откроется черновик в вашей почте. Ничего не отправится, пока вы сами не отправите. Или напишите на ")}<a href={`mailto:${contactEmail}`} className="land-link break-words">{contactEmail}</a></>
        : tx("The next page asks only for an email. Use your work address.", "На следующей странице нужен только email. Укажите рабочий адрес.")}
    </p>
  );
}

/** An email with the questions already in it once there is a mailbox, the Early Access form until then. */
export function PilotLink({ className = "btn-primary" }: { className?: string }) {
  const tx = useText();
  const label = tx("Discuss a pilot", "Обсудить пилот");
  const { contactEmail } = landingFacts;
  if (!contactEmail) return <KeepLanguageLink href="/signup" className={className}>{label} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>;
  const subject = tx("ARQAU pilot", "Пилот ARQAU");
  const body = tx(
    "Company name:\n\nYour role:\n\nNumber of employees:\n\nDo employees work in shifts?\n\nWhat problem do you want to solve?\n\n",
    "Название компании:\n\nВаша должность:\n\nСколько сотрудников:\n\nРаботают ли сотрудники по сменам?\n\nКакую проблему вы хотите решить?\n\n",
  ).replaceAll("\n", "\r\n"); // mail apps expect CRLF
  return <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} className={className}>{label} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></a>;
}
