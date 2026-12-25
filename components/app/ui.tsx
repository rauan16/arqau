"use client";

import { AlertCircle, CheckCircle2, RefreshCw, X } from "lucide-react";
import { useText } from "@/lib/language-context";

// Styles and states live in app/globals.css; the rules are in docs/DESIGN_SYSTEM.md.
export const panel = "ui-panel";
export const field = "ui-field";
export const labelText = "ui-label";
export const smallButton = "ui-button";
export const smallPrimary = "ui-button-primary";
export const dangerButton = "ui-button-danger";
export const iconButton = "ui-icon-button";
export const dangerIconButton = "ui-icon-button ui-icon-button-danger";

export function PageHeader({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-figure font-bold tracking-[-0.02em] sm:text-page">{title}</h1>
        {text && <p className="mt-2 max-w-[640px] text-body text-ink-soft">{text}</p>}
      </div>
      {children}
    </header>
  );
}

export function ErrorNote({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const tx = useText();
  if (!text) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-control border border-danger-line bg-danger-soft p-3 text-label text-danger">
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
    <p role="status" className="flex items-center gap-2 rounded-control border border-success-line bg-success-soft p-3 text-label text-success">
      <CheckCircle2 size={16} className="shrink-0" />
      {text}
    </p>
  );
}

/** The result of an action, in view wherever the page is scrolled. Stays until it is closed. */
export function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  const tx = useText();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
      {text && (
        <p className="pointer-events-auto flex max-w-xl items-center gap-2.5 rounded-control bg-ink py-1.5 pl-4 pr-1.5 text-body font-medium text-white shadow-overlay">
          <CheckCircle2 size={17} className="shrink-0" />
          <span className="min-w-0 py-1">{text}</span>
          <button type="button" onClick={onClose} aria-label={tx("Close the message", "Закрыть сообщение")} className={`${iconButton} text-white`}><X size={16} /></button>
        </p>
      )}
    </div>
  );
}

/** What a list shows while it has nothing to list. */
export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 rounded-control bg-cream px-4 py-3 text-label text-ink-soft">{children}</p>;
}

export function Skeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-10 w-60 animate-pulse rounded-control bg-cream-soft" />
      <div className="h-48 animate-pulse rounded-panel bg-cream-soft" />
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
      <p className="text-label font-medium text-ink-soft">{label}</p>
      <p className="mt-2 text-figure font-bold tracking-[-0.01em] numbers">{value}</p>
      {note && <p className="mt-1 text-caption text-ink-soft">{note}</p>}
    </div>
  );
}

const TONES: Record<string, string> = {
  pending: "border-warning-line bg-warning-soft text-warning",
  invited: "border-info-line bg-info-soft text-info",
  approved: "border-success-line bg-success-soft text-success",
  active: "border-success-line bg-success-soft text-success",
  paid: "border-success-line bg-success-soft text-success",
  completed: "border-success-line bg-success-soft text-success",
  declined: "border-danger-line bg-danger-soft text-danger",
  overdue: "border-danger-line bg-danger-soft text-danger",
  rejected: "border-danger-line bg-danger-soft text-danger",
};

export function StatusBadge({ status, text }: { status: string; text: string }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-caption font-semibold ${TONES[status] ?? "border-border bg-cream text-ink-soft"}`}>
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
    <div className="space-y-3 text-body">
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
