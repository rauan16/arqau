"use client";

import { useState } from "react";
import type { PayInput, PayTerms } from "@/lib/api";
import { amountError } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { field, labelText } from "../../ui";

/** The server's largest hourly rate. */
const MAX_RATE_MINOR = 2_500_000;

/** How a person is paid: the kind of pay and one amount. */
export function usePay(now?: PayTerms) {
  const tx = useText();
  const locale = useLocale();
  const [type, setType] = useState<"monthly" | "hourly">(now?.pay_type ?? "monthly");
  const typed = (minor?: number | null) => (minor ? String(minor / 100) : "");
  const [amounts, setAmounts] = useState({ monthly: typed(now?.monthly_salary_amount_minor), hourly: typed(now?.hourly_rate_minor) });

  function read(onError: (text: string) => void): PayInput | null {
    const minor = parseTenge(amounts[type]);
    if (minor === null) {
      onError(amountError(amounts[type], locale));
      return null;
    }
    if (type === "monthly") return { pay_type: type, monthly_salary_amount_minor: minor };
    if (minor > MAX_RATE_MINOR) {
      const most = formatMinorAsTenge(MAX_RATE_MINOR, locale);
      onError(tx(`The largest hourly rate is ${most}.`, `Наибольшая ставка за час: ${most}.`));
      return null;
    }
    return { pay_type: type, hourly_rate_minor: minor };
  }
  return { type, setType, amount: amounts[type], setAmount: (value: string) => setAmounts({ ...amounts, [type]: value }), read };
}

export function PayFields({ pay, first = false }: { pay: ReturnType<typeof usePay>; first?: boolean }) {
  const tx = useText();
  const hourly = pay.type === "hourly";
  return (
    <>
      <label className={labelText}>{tx("Paid", "Оплата")}
        <select className={field} value={pay.type} onChange={(e) => pay.setType(e.target.value as typeof pay.type)}>
          <option value="monthly">{tx("Monthly salary", "Оклад в месяц")}</option>
          <option value="hourly">{tx("By the hour, by shifts", "По часам, за смены")}</option>
        </select>
      </label>
      <label className={labelText}>{hourly ? tx("Hourly rate, ₸", "Ставка за час, ₸") : tx("Monthly salary, ₸", "Зарплата в месяц, ₸")}
        <input data-first={first || undefined} className={`${field} numbers`} inputMode="decimal" placeholder={hourly ? "2 500" : "350 000"} value={pay.amount} onChange={(e) => pay.setAmount(e.target.value)} required />
      </label>
    </>
  );
}
