"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type WorkShift } from "@/lib/api";
import { errorText, formatShiftDay, hoursText, shiftStatusText } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { ShowMore, TaskDialog, useAction } from "./company/shared";
import { ShiftFields, useShift } from "./ShiftFields";
import { EmptyNote, ErrorNote, panel, smallButton, StatusBadge, SuccessNote } from "./ui";

export const SHIFT_TONE = { waiting: "pending", approved: "active", rejected: "rejected" } as const;
const SHOWN = 6;

/** Shifts of the current month. The company approves them, and only then are they earned pay. */
export default function MyShifts({ onChange }: { onChange: () => Promise<void> }) {
  const tx = useText();
  const locale = useLocale();
  const [shifts, setShifts] = useState<WorkShift[] | null>(null);
  const [failed, setFailed] = useState("");
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(SHOWN);
  const load = useCallback(async () => {
    try {
      setShifts(await api.shifts.mine());
      setFailed("");
    } catch (e) {
      setFailed(errorText(e, locale));
    }
  }, [locale]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);
  const { busy, error, setError, message, clear, run } = useAction(async () => { await Promise.all([load(), onChange()]); });

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title font-bold">{tx("Your shifts this month", "Ваши смены за месяц")}</h2>
        <button type="button" className={smallButton} onClick={() => { clear(); setAdding(true); }}><Plus size={15} /> {tx("Add a shift", "Добавить смену")}</button>
      </div>
      <p className="mt-1 text-label text-ink-soft">{tx(
        "Earned pay is approved hours times your hourly rate. Overtime, night and holiday rates, taxes and deductions are not counted.",
        "Заработок: подтверждённые часы, умноженные на вашу ставку. Сверхурочные, ночные и праздничные ставки, налоги и удержания не учтены.",
      )}</p>
      <div className="mt-3 space-y-3 empty:hidden">
        <SuccessNote text={message} />
        <ErrorNote text={failed} onRetry={() => void load()} />
      </div>
      {shifts?.length === 0 && <EmptyNote>{tx("No shifts yet. Add the first one, and your manager will confirm it.", "Смен пока нет. Добавьте первую, и менеджер её подтвердит.")}</EmptyNote>}
      <ul className="mt-2 divide-y divide-border">
        {shifts?.slice(0, shown).map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
            <div>
              <p className="text-body font-bold">{formatShiftDay(item.work_date, locale)}</p>
              <p className="text-caption text-ink-soft numbers">{hoursText(item.minutes, locale)} × {formatMinorAsTenge(item.hourly_rate_minor ?? 0, locale)}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-body font-bold numbers ${item.status === "approved" ? "" : "text-ink-soft"} ${item.status === "rejected" ? "line-through" : ""}`}>{formatMinorAsTenge(item.amount_minor ?? 0, locale)}</span>
              <StatusBadge status={SHIFT_TONE[item.status]} text={shiftStatusText(item.status, locale)} />
            </div>
          </li>
        ))}
      </ul>
      <ShowMore left={(shifts?.length ?? 0) - shown} onClick={() => setShown(shown + 50)} />
      {adding && <AddShift busy={busy} error={error} setError={setError} run={run} onClose={() => { setError(""); setAdding(false); }} />}
    </section>
  );
}

function AddShift({ busy, error, setError, run, onClose }: Pick<ReturnType<typeof useAction>, "busy" | "error" | "setError" | "run"> & { onClose: () => void }) {
  const tx = useText();
  const shift = useShift();
  function save() {
    const data = shift.read(setError);
    if (data) void run(() => api.shifts.addMine(data), tx("Shift added. It counts after your manager approves it.", "Смена добавлена. Она будет учтена, когда менеджер её подтвердит."), onClose);
  }
  return (
    <TaskDialog title={tx("Add a shift", "Добавить смену")} action={tx("Add", "Добавить")} busy={busy} error={error} onSubmit={save} onClose={onClose}>
      <ShiftFields shift={shift} first />
      <p className="text-label text-ink-soft">{tx("Your manager or the owner confirms it. Until then it does not change your earned pay.", "Её подтвердит менеджер или владелец. До этого заработок не изменится.")}</p>
    </TaskDialog>
  );
}
