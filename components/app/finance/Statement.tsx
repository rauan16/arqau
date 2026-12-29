"use client";

import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { api, type StatementPreview } from "@/lib/api";
import { errorText, formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import Dialog from "../Dialog";
import { ErrorNote, smallButton, smallPrimary } from "../ui";
import type { TaskProps } from "./forms";

/** The server takes 64 KiB in one request; the rest is room for the answers below. */
const LARGEST = 63_000;

/** Kazakh and Russian banks still save files in the old Windows encoding. */
export function decode(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

export default function StatementTask({ busy, error, onClose, save }: TaskProps) {
  const tx = useText();
  const locale = useLocale();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; content: string; seen: StatementPreview } | null>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState("");
  const [bills, setBills] = useState<number[]>([]);
  const [useBalance, setUseBalance] = useState(true);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);

  async function look(name: string, getContent: () => Promise<string>) {
    setReading(true);
    setProblem("");
    try {
      const content = await getContent();
      if (new Blob([JSON.stringify({ content })]).size > LARGEST) {
        setProblem(tx("The file is too large. Choose a shorter period, for example eight months.", "Файл слишком большой. Выберите период короче, например восемь месяцев."));
        return;
      }
      const seen = await api.finance.previewStatement(content);
      setBills(seen.bills.map((bill) => bill.amount_minor));
      setFile({ name, content, seen });
    } catch (e) {
      setProblem(errorText(e, locale));
    } finally {
      setReading(false);
    }
  }

  const example = tx("Example statement", "Пример выписки");
  const seen = file?.seen;
  const nothing = !!seen && seen.new === 0 && bills.length === 0 && !(useBalance && seen.balance_minor !== null);

  return (
    <Dialog title={tx("Bank statement", "Выписка из банка")} busy={busy} onClose={onClose}>
      <div className="grid gap-4 px-5 py-5 text-body sm:px-6">
        {!seen ? (
          <>
            <p className="text-ink-soft">{tx("Choose a CSV file with dates and amounts. You will see what was found before anything is added. ARQAU does not keep the file.", "Выберите файл CSV с датами и суммами. Сначала вы увидите, что нашлось, и только потом записи добавятся. Сам файл ARQAU не хранит.")}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" data-first disabled={reading} onClick={() => picker.current?.click()} className={smallPrimary}><FileUp size={15} /> {reading ? tx("Reading…", "Читаю…") : tx("Choose a file", "Выбрать файл")}</button>
              <button type="button" disabled={reading} onClick={() => void look(example, async () => (await api.finance.getStatementExample(locale)).content)} className={smallButton}>{tx("Try an example", "Попробовать на примере")}</button>
            </div>
            <input
              ref={picker} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" aria-label={tx("CSV file", "Файл CSV")}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = "";
                if (chosen) void look(chosen.name, async () => decode(await chosen.arrayBuffer()));
              }}
            />
            <p className="text-caption text-ink-soft">{tx("The example is made up: eight months of a person who is paid on the 10th.", "Пример выдуманный: восемь месяцев человека, который получает зарплату 10-го числа.")}</p>
          </>
        ) : (
          <>
            <div>
              <p className="break-words font-semibold">{file.name}</p>
              <p className="text-ink-soft">{formatDay(seen.first_day, locale)} – {formatDay(seen.last_day, locale)}</p>
            </div>
            <dl className="grid gap-1.5">
              <Line label={tx("Records found", "Найдено записей")} value={String(seen.found)} />
              {seen.duplicates > 0 && <Line label={tx("Already in ARQAU, will be left out", "Уже есть в ARQAU, не добавятся")} value={String(seen.duplicates)} />}
              {seen.skipped > 0 && <Line label={tx("Lines that could not be read", "Не удалось прочитать строк")} value={String(seen.skipped)} />}
              <Line label={tx("Income", "Доходы")} value={`+${fmt(seen.income_minor)}`} />
              <Line label={tx("Expenses", "Расходы")} value={`−${fmt(seen.expense_minor)}`} />
              {seen.usual_pay_minor !== null && <Line label={tx("Usual pay", "Обычная зарплата")} value={fmt(seen.usual_pay_minor)} />}
              {seen.next_pay && <Line label={tx("Next pay", "Следующая зарплата")} value={formatDay(seen.next_pay, locale)} />}
            </dl>
            <div>
              <h3 className="font-semibold">{tx("Latest records", "Последние записи")}</h3>
              <ul className="mt-1.5 grid gap-1 text-label text-ink-soft">
                {seen.newest.map((row, index) => (
                  <li key={index} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{formatDay(row.date, locale)} · {row.text || row.category || "—"}</span>
                    <span className="whitespace-nowrap numbers">{row.amount_minor > 0 ? "+" : "−"}{fmt(Math.abs(row.amount_minor))}</span>
                  </li>
                ))}
              </ul>
            </div>
            {seen.bills.length > 0 && (
              <fieldset className="grid gap-1">
                <legend className="font-semibold">{tx("Payments that repeat every month. Add them as bills?", "Эти платежи повторяются каждый месяц. Добавить их в счета?")}</legend>
                {seen.bills.map((bill) => (
                  <Tick
                    key={bill.amount_minor} checked={bills.includes(bill.amount_minor)} disabled={busy}
                    onChange={(on) => setBills(on ? [...bills, bill.amount_minor] : bills.filter((minor) => minor !== bill.amount_minor))}
                    text={`${bill.title}, ${fmt(bill.amount_minor)}, ${tx("next", "следующий")} ${formatDay(bill.due_date, locale)}`}
                  />
                ))}
              </fieldset>
            )}
            {seen.balance_minor !== null && (
              <Tick checked={useBalance} disabled={busy} onChange={setUseBalance} text={tx(`Count from the balance in the file: ${fmt(seen.balance_minor)}`, `Считать от остатка в выписке: ${fmt(seen.balance_minor)}`)} />
            )}
            {seen.replaces && <p className="rounded-control bg-canvas p-3 text-label">{tx("In the demo these records replace the made-up ones, together with the bills. Budgets and the goal stay.", "В демо эти записи заменят выдуманные операции и счета. Бюджеты и цель останутся.")}</p>}
          </>
        )}
        <ErrorNote text={problem || error} />
      </div>
      <div className="ui-dialog-actions">
        {seen
          ? <button type="button" disabled={busy} onClick={() => setFile(null)} className={`${smallButton} mr-auto`}>{tx("Another file", "Другой файл")}</button>
          : null}
        <button type="button" disabled={busy} onClick={onClose} className={smallButton}>{tx("Cancel", "Отмена")}</button>
        {file && (
          <button
            type="button" disabled={busy || nothing} className={smallPrimary}
            onClick={() => save(() => api.finance.importStatement({ content: file.content, bills, use_balance: useBalance && file.seen.balance_minor !== null }), tx("The statement is added.", "Выписка добавлена."))}
          >
            {busy ? tx("Adding…", "Добавляю…") : nothing ? tx("Nothing new", "Нового нет") : tx(`Add records: ${file.seen.new}`, `Добавить записи: ${file.seen.new}`)}
          </button>
        )}
      </div>
    </Dialog>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-ink-soft">{label}</dt><dd className="whitespace-nowrap font-semibold numbers">{value}</dd></div>;
}

function Tick({ checked, disabled, onChange, text }: { checked: boolean; disabled: boolean; onChange: (on: boolean) => void; text: string }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
      <input type="checkbox" className="h-5 w-5 shrink-0 accent-orange-dark" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /> <span className="min-w-0 break-words">{text}</span>
    </label>
  );
}
