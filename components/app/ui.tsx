"use client";

import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { useText } from "@/lib/language-context";

export const panel = "rounded-[18px] border border-ink/[0.08] bg-white/80 p-5";
export const field =
  "mt-1.5 w-full rounded-xl border border-ink/[0.12] bg-cream px-3 py-2.5 text-[14px] font-normal outline-none focus:border-orange-dark disabled:opacity-50";
export const labelText = "block text-[12px] font-semibold";
export const smallButton =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/[0.14] bg-white px-3.5 py-2 text-[12px] font-bold transition-colors hover:border-orange hover:text-orange-dark disabled:pointer-events-none disabled:opacity-50";
export const smallPrimary =
  "inline-flex items-center gap-1.5 rounded-full bg-orange px-4 py-2 text-[12px] font-bold text-ink transition-colors hover:bg-orange-2 disabled:pointer-events-none disabled:opacity-50";

export function PageHeader({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[34px] font-extrabold leading-tight tracking-[-0.04em] sm:text-[42px]">{title}</h1>
        {text && <p className="mt-2 max-w-[640px] text-[14px] leading-relaxed text-ink-soft">{text}</p>}
      </div>
      {children}
    </header>
  );
}

export function ErrorNote({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const tx = useText();
  if (!text) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
      <AlertCircle size={16} className="shrink-0" />
      <span className="min-w-0 flex-1">{text}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-bold underline">
          {tx("Try again", "Повторить")}
        </button>
      )}
    </div>
  );
}

export function SuccessNote({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="status" className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-[13px] text-green-800">
      <CheckCircle2 size={16} className="shrink-0" />
      {text}
    </p>
  );
}

export function Skeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-12 w-60 animate-pulse rounded-xl bg-white/70" />
      <div className="h-48 animate-pulse rounded-2xl bg-white/70" />
    </div>
  );
}

export function RefreshButton({ onClick }: { onClick: () => void }) {
  const tx = useText();
  return (
    <button type="button" onClick={onClick} className={smallButton}>
      <RefreshCw size={14} /> {tx("Refresh", "Обновить")}
    </button>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={panel}>
      <p className="text-[12px] font-semibold text-ink-soft">{label}</p>
      <p className="mt-2 text-[26px] font-extrabold leading-tight numbers">{value}</p>
      {note && <p className="mt-1 text-[12px] text-ink-soft">{note}</p>}
    </div>
  );
}

const TONES: Record<string, string> = {
  pending: "bg-orange-soft text-orange-dark",
  invited: "bg-orange-soft text-orange-dark",
  approved: "bg-green-100 text-green-800",
  active: "bg-green-100 text-green-800",
  paid: "bg-green-100 text-green-800",
  completed: "bg-green-100 text-green-800",
  declined: "bg-red-50 text-red-700",
  rejected: "bg-red-50 text-red-700",
};

export function StatusBadge({ status, text }: { status: string; text: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${TONES[status] ?? "bg-ink/5 text-ink-soft"}`}>
      {text}
    </span>
  );
}

/** Minimal Markdown for assistant answers: paragraphs, "- " lists, **bold**. */
export function AnswerText({ text }: { text: string }) {
  const bold = (line: string) =>
    line.split(/\*\*(.+?)\*\*/).map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim());
  return (
    <div className="space-y-3 text-[14px] leading-relaxed">
      {blocks.map((block, index) => {
        const lines = block.split("\n");
        const isItem = (line: string) => /^\s*(?:[-*•]|\d+\.)\s+/.test(line);
        return (
          <div key={index}>
            {lines.map((line, row) =>
              isItem(line) ? (
                <p key={row} className="flex gap-2 pl-1">
                  <span aria-hidden="true">•</span>
                  <span>{bold(line.replace(/^\s*(?:[-*•]|\d+\.)\s+/, ""))}</span>
                </p>
              ) : (
                <p key={row}>{bold(line.replace(/^#+\s*/, ""))}</p>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}
