"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { useText } from "@/lib/language-context";
import { iconButton } from "./ui";

/**
 * A task in front of the page: a window on wide screens, a sheet on phones.
 * The native element keeps focus inside, hides the page behind it from screen
 * readers and gives focus back to the button that opened it.
 */
export default function Dialog({ title, busy = false, onClose, children }: {
  title: string;
  /** While something is being saved the dialog cannot be closed. */
  busy?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const tx = useText();
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-first]")?.focus();
    // Closed before it leaves the page (hence a layout effect): that is what returns the focus.
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={box}
      aria-labelledby={titleId}
      className="ui-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      // Browsers may close it themselves after a second Escape.
      onClose={() => { if (box.current && !box.current.open) onClose(); }}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border py-3 pl-5 pr-3 sm:pl-6">
        <h2 id={titleId} className="min-w-0 break-words text-title font-bold">{title}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label={tx("Close", "Закрыть")} className={iconButton}><X size={18} /></button>
      </div>
      {children}
    </dialog>
  );
}
