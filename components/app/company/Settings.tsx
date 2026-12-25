"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type CompanyMembership, type EmployerRead, type EwaPolicyRead } from "@/lib/api";
import { errorText } from "@/lib/appText";
import { useCompanies, useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { parseTenge } from "@/lib/money";
import { ErrorNote, field, labelText, PageHeader, panel, Skeleton, smallPrimary, SuccessNote } from "../ui";
import { orNull, useAction } from "./shared";

const read = ({ employer }: CompanyMembership) => orNull(api.employers.getPolicy(employer.id));

/** `create` is the address used by "register a company": it opens the form unless the person already owns one. */
export function CompanySettingsPage({ create = false }: { create?: boolean }) {
  const tx = useText();
  const router = useRouter();
  const companies = useCompanies()!;
  const { company, can, data: policy, loading, error, load } = useCompany(read);
  if (loading) return <Skeleton />;
  const creating = !error && (!company || (create && !companies.companies.some((item) => item.role === "owner")));

  async function created(id: string) {
    companies.select(id);
    await load();
    router.replace("/business/settings");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={creating ? tx("Create your company", "Создайте компанию") : tx("Company settings", "Настройки компании")} />
      <ErrorNote text={error} onRetry={() => void load()} />
      {creating && <CompanyForm onCreated={created} />}
      {company && !creating && (
        <Fragment key={company.id}>
          <ProfileForm company={company} editable={can("company.edit")} onSaved={load} />
          {!error && (can("company.edit") || policy) && <PolicyForm company={company} policy={policy} editable={can("company.edit")} />}
        </Fragment>
      )}
    </div>
  );
}

function ProfileForm({ company, editable, onSaved }: { company: EmployerRead; editable: boolean; onSaved: () => Promise<void> }) {
  const tx = useText();
  const { busy, error, message, run } = useAction(onSaved);
  const [values, setValues] = useState({
    legal_name: company.legal_name, display_name: company.display_name ?? "", registration_number: company.registration_number ?? "",
  });
  const input = (key: keyof typeof values, label: string, maxLength: number, required = false) => (
    <label className={labelText}>{label}
      <input className={field} maxLength={maxLength} required={required} value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
    </label>
  );
  return (
    <section className={panel}>
      <h2 className="text-title font-bold">{tx("Company", "Компания")}</h2>
      <form className="mt-4" onSubmit={(event) => {
        event.preventDefault();
        void run(() => api.company.update(company.id, values), tx("Company details saved.", "Данные компании сохранены."));
      }}>
        <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
          {input("legal_name", tx("Legal name", "Юридическое название"), 200, true)}
          {input("display_name", tx("Display name", "Короткое название"), 120)}
          {input("registration_number", tx("Registration number", "БИН"), 40)}
          {editable && <button className={`${smallPrimary} justify-center self-end py-3`} disabled={busy || !values.legal_name.trim()}>{tx("Save details", "Сохранить данные")}</button>}
        </fieldset>
      </form>
      <p className="mt-3 text-caption text-ink-soft">{editable
        ? tx("ARQAU does not verify these details.", "ARQAU не проверяет эти данные.")
        : tx("Only an owner can change settings.", "Изменять настройки может только владелец.")}</p>
      <div className="mt-3 space-y-3"><ErrorNote text={error} /><SuccessNote text={message} /></div>
    </section>
  );
}

function CompanyForm({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const tx = useText();
  const locale = useLocale();
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [number, setNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const made = await api.employers.create({ legal_name: legalName.trim(), display_name: displayName.trim() || undefined, registration_number: number.trim() || undefined, country: "KZ" });
      await onCreated(made.id);
    } catch (e) {
      setError(errorText(e, locale));
      setSaving(false);
    }
  }

  return (
    <section className={panel}>
      <p className="text-body leading-relaxed text-ink-soft">{tx("You become its owner. Next you set the early-access limits and invite employees.", "Вы станете её владельцем. Затем задайте лимиты досрочного доступа и пригласите сотрудников.")}</p>
      <form onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className={labelText}>{tx("Legal name", "Юридическое название")}<input className={field} placeholder={tx("Example LLP", "ТОО «Пример»")} value={legalName} onChange={(e) => setLegalName(e.target.value)} required /></label>
        <label className={labelText}>{tx("Display name (optional)", "Короткое название (необязательно)")}<input className={field} value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></label>
        <label className={labelText}>{tx("Registration number (optional)", "БИН (необязательно)")}<input className={field} value={number} onChange={(e) => setNumber(e.target.value)} /></label>
        <button className={`${smallPrimary} justify-center self-end py-3`} disabled={saving || !legalName.trim()}>{saving ? tx("Creating…", "Создаю…") : tx("Create company", "Создать компанию")}</button>
      </form>
      <div className="mt-3"><ErrorNote text={error} /></div>
    </section>
  );
}

function PolicyForm({ company, policy, editable }: { company: EmployerRead; policy: EwaPolicyRead | null; editable: boolean }) {
  const tx = useText();
  const locale = useLocale();
  // An empty field means "no limit"; a saved zero stays zero.
  const text = (value: number | null | undefined, fallback: string, scale = 1) =>
    policy ? (value == null ? "" : String(value / scale)) : fallback;
  const [enabled, setEnabled] = useState(policy?.enabled ?? false);
  const [values, setValues] = useState({
    percent: text(policy?.max_access_percentage, "50"),
    requests: text(policy?.max_withdrawals_per_period, "2"),
    tenure: text(policy?.minimum_tenure_days, "7"),
    remaining: text(policy?.minimum_remaining_salary_minor, "0", 100),
    minimum: text(policy?.minimum_withdrawal_minor, "5000", 100),
    maximum: text(policy?.maximum_withdrawal_minor, "100000", 100),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    // undefined marks an unreadable value, null an empty one.
    const whole = (value: string) => (value.trim() === "" ? null : /^\d{1,6}$/.test(value.trim()) ? Number(value) : undefined);
    const money = (value: string) => (value.trim() === "" ? null : /^0+$/.test(value.trim()) ? 0 : (parseTenge(value) ?? undefined));
    const percent = whole(values.percent);
    const requests = whole(values.requests);
    const tenure = whole(values.tenure);
    const remaining = money(values.remaining);
    const minimum = money(values.minimum);
    const maximum = money(values.maximum);
    if (percent == null || percent > 100) return setError(tx("Set the share of earned wages between 0 and 100%.", "Укажите долю заработка от 0 до 100%."));
    if ([requests, tenure, remaining, minimum, maximum].includes(undefined)) return setError(tx("Use whole numbers or amounts, or leave a field empty.", "Введите числа или оставьте поле пустым."));
    if (maximum != null && minimum != null && maximum < minimum) return setError(tx("The largest request must not be below the smallest.", "Максимальный запрос не может быть меньше минимального."));
    setSaving(true);
    setError("");
    try {
      await api.employers.savePolicy(company.id, {
        enabled,
        max_access_percentage: percent,
        max_withdrawals_per_period: requests,
        minimum_tenure_days: tenure,
        minimum_remaining_salary_minor: remaining,
        minimum_withdrawal_minor: minimum,
        maximum_withdrawal_minor: maximum,
      });
      setMessage(enabled ? tx("Saved. Early access is on.", "Сохранено. Досрочный доступ включён.") : tx("Saved. Early access is off.", "Сохранено. Досрочный доступ выключен."));
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setSaving(false);
    }
  }

  const input = (key: keyof typeof values, label: string) => (
    <label className={labelText}>{label}
      <input className={field} inputMode="decimal" value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
    </label>
  );
  return (
    <section className={panel}>
      <h2 className="text-title font-bold">{tx("Early-access rules", "Правила досрочного доступа")}</h2>
      <p className="mt-1 text-label text-ink-soft">{tx("They apply to every employee. Leave a field empty for no limit.", "Действуют для всех сотрудников. Пустое поле означает «без ограничения».")}</p>
      <form onSubmit={save} className="mt-4">
        <fieldset disabled={!editable} className="space-y-4">
        <label className="flex items-center gap-3 rounded-control bg-cream p-3 text-body font-semibold">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-orange-dark" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {tx("Employees can request early access", "Сотрудники могут запрашивать досрочную выплату")}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("percent", tx("Share of earned wages, %", "Доля от заработанного, %"))}
          {input("requests", tx("Requests per pay period", "Запросов за период"))}
          {input("minimum", tx("Smallest request, ₸", "Минимальный запрос, ₸"))}
          {input("maximum", tx("Largest request, ₸", "Максимальный запрос, ₸"))}
          {input("tenure", tx("Days worked before the first request", "Дней работы до первого запроса"))}
          {input("remaining", tx("Earned wages to keep until payday, ₸", "Оставить до дня зарплаты, ₸"))}
        </div>
        {editable && <button className={`${smallPrimary} py-3`} disabled={saving}>{saving ? tx("Saving…", "Сохраняю…") : tx("Save rules", "Сохранить правила")}</button>}
        </fieldset>
      </form>
      <div className="mt-3 space-y-3">
        <ErrorNote text={error} />
        <SuccessNote text={message} />
      </div>
    </section>
  );
}
