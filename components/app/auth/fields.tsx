"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useText } from "@/lib/language-context";
import { field, iconButton, labelText } from "../ui";

interface Props extends Omit<React.ComponentProps<"input">, "onChange" | "id"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  children?: React.ReactNode;
}

/** A labelled input with its hint, or what is wrong with it, right below. */
export function TextField({ label, onChange, error, hint, className = "", children, ...input }: Props) {
  const id = useId();
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className={labelText}>{label}</label>
      <div className="relative">
        <input
          {...input} id={id} className={`${field} ${className}`} onChange={(event) => onChange(event.target.value)}
          aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined}
        />
        {children}
      </div>
      {note && <p id={`${id}-note`} className={`mt-1.5 text-label ${error ? "text-danger" : "text-ink-soft"}`}>{note}</p>}
    </div>
  );
}

export function PasswordField(props: Omit<Props, "type" | "children">) {
  const tx = useText();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <TextField {...props} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="pr-12">
      <button
        type="button" onClick={() => setShown(!shown)} aria-pressed={shown} className={`${iconButton} absolute inset-y-0 right-1 my-auto`}
        aria-label={tx("Show password", "Показать пароль")} title={shown ? tx("Hide password", "Скрыть пароль") : tx("Show password", "Показать пароль")}
      ><Icon size={18} strokeWidth={1.8} /></button>
    </TextField>
  );
}
