"use client";

import { Banknote, Check, Clock, KeyRound, Settings, Users, X, type LucideIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { api, type CompanyActivity, type CompanyMembership } from "@/lib/api";
import { activityDetail, activityText } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { usePersonLabel } from "../samplePeople";
import { IconTile, type Tone } from "../tones";
import { EmptyNote, ErrorNote, PageHeader, panel, RefreshButton, smallButton } from "../ui";
import { PAGE, useCompanyGate } from "./shared";

/** What kind of change it was, at a glance. The words say the rest. */
const LOOKS: [RegExp, Tone, LucideIcon][] = [
  [/PAID/, "green", Banknote], [/REQUESTED/, "orange", Clock], [/APPROVED|ACCEPTED/, "blue", Check],
  [/REJECTED|DECLINED|CANCELLED|WITHDRAWN|ENDED|REMOVED|ARCHIVED/, "rose", X],
  [/SHIFT/, "orange", Clock], [/ADMIN/, "amber", KeyRound], [/EMPLOYMENT|INVITATION|SALARY/, "teal", Users],
];
const look = (action: string) => {
  const [, tone, icon] = LOOKS.find(([words]) => words.test(action)) ?? [null, "stone", Settings] as const;
  return { tone, icon };
};

export function CompanyActivityPage() {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const [page, setPage] = useState(0);
  const read = useCallback(
    async ({ employer, permissions }: CompanyMembership) => (permissions.includes("activity.view") ? api.company.activity(employer.id, page * PAGE) : null),
    [page],
  );
  const { company, can, data, loading, error, load } = useCompany(read);
  const gate = useCompanyGate({ loading, error, company, allowed: can("activity.view"), onRetry: () => void load() });
  if (gate) return gate;
  const detail = (item: CompanyActivity) => activityDetail({ ...item, subject_name: personLabel(item.subject_name) }, locale);
  // Stored as UTC without a zone.
  const when = (value: string) => new Date(`${value}Z`).toLocaleString(locale === "ru" ? "ru-RU" : "en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty",
  });
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={tx("Activity", "Журнал действий")} text={tx("Every change in the company, newest first. Entries cannot be edited or deleted.", "Все изменения в компании, сначала новые. Записи нельзя изменить или удалить.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={error} onRetry={() => void load()} />
      {data && (
        <section className={panel}>
          {data.items.length === 0 && <EmptyNote>{tx("Nothing here yet.", "Здесь пока пусто.")}</EmptyNote>}
          <ul className="divide-y divide-ink/[0.07]">
            {data.items.map((item) => (
              <li key={item.id} className="grid gap-x-6 gap-y-0.5 py-3 text-[14px] grid-cols-[auto_1fr] items-center sm:grid-cols-[auto_1fr_auto]">
                <IconTile {...look(item.action)} />
                <span className="min-w-0 break-words"><b>{activityText(item.action, locale)}</b>{detail(item) && <span className="text-ink-soft"> · {detail(item)}</span>}</span>
                <span className="text-[12px] text-ink-soft max-sm:col-start-2 sm:text-right">{personLabel(item.actor_name) || "ARQAU"}, <span className="numbers">{when(item.created_at)}</span></span>
              </li>
            ))}
          </ul>
          {(page > 0 || data.next_offset !== null) && (
            <div className="mt-4 flex gap-2">
              <button type="button" className={smallButton} disabled={page === 0} onClick={() => setPage(page - 1)}>{tx("Newer", "Новее")}</button>
              <button type="button" className={smallButton} disabled={data.next_offset === null} onClick={() => setPage(page + 1)}>{tx("Older", "Старее")}</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
