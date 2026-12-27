"use client";

import { useState } from "react";
import { parseHours, todayInKazakhstan } from "@/lib/appText";
import { useText } from "@/lib/language-context";
import { field, labelText } from "./ui";

/** The day and the paid hours of one shift. */
export function useShift() {
  const tx = useText();
  const today = todayInKazakhstan();
  const [day, setDay] = useState(today);
  const [hours, setHours] = useState("");
  function read(onError: (text: string) => void) {
    const minutes = parseHours(hours);
    if (minutes === null) {
      onError(tx("Enter paid hours from 0 to 24, for example 12 or 7.5.", "Введите оплачиваемые часы от 0 до 24, например 12 или 7,5."));
      return null;
    }
    return { work_date: day, minutes };
  }
  return { today, day, setDay, hours, setHours, read };
}

export function ShiftFields({ shift, first = false }: { shift: ReturnType<typeof useShift>; first?: boolean }) {
  const tx = useText();
  return (
    <div className="grid items-end gap-4 sm:grid-cols-2">
      <label className={labelText}>{tx("Day of the shift", "День смены")}
        <input data-first={first || undefined} className={field} type="date" min={`${shift.today.slice(0, 8)}01`} max={shift.today} value={shift.day} onChange={(e) => shift.setDay(e.target.value)} required />
      </label>
      <label className={labelText}>{tx("Paid hours, without breaks", "Оплачиваемые часы, без перерывов")}
        <input className={`${field} numbers`} inputMode="decimal" placeholder="12" value={shift.hours} onChange={(e) => shift.setHours(e.target.value)} required />
      </label>
    </div>
  );
}
