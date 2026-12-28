"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS } from "@/lib/learn";
import { encodeResult, readCodes, type Result, summarise, toCsv } from "@/lib/resultCode";
import { FILL } from "../tones";
import { field, labelText, panel, smallButton } from "../ui";
import { TONES, useIdeas } from "./ideas";

const made = (id: number, before: Idea[], after: Idea[], sure: [0 | 1 | 2, 0 | 1 | 2]): Result => {
  const names = ["guess", "fairly", "certain"] as const;
  return { version: 2, id, form: (id % 2) as 0 | 1, russian: false, age: 2, firstTry: 7 - before.length, before: { missed: before, sure: names[sure[0]] }, after: { missed: after, sure: names[sure[1]] }, later: null };
};
/** Eight invented learners. They show what the table looks like and say nothing about real ones. */
export const MADE_UP: Result[] = [
  made(1, ["expected", "reserve", "goals"], ["expected"], [2, 1]), made(2, ["reserve", "paid"], [], [1, 2]), made(3, ["bills", "goals", "reserve", "expected"], ["goals"], [1, 1]),
  made(4, ["paid"], ["paid"], [2, 2]), made(5, ["expected", "reserve", "paid"], ["reserve"], [0, 1]), made(6, [], [], [1, 2]),
  made(7, ["reserve", "goals", "budgets"], [], [2, 1]), made(8, ["reserve"], ["expected"], [2, 1]),
];

/** How many learners had each idea right, before in outline and after in colour. */
export function IdeaBars({ results }: { results: Result[] }) {
  const tx = useText();
  const ideas = useIdeas();
  const { ideas: rows, total } = summarise(results);
  return (
    <table className="w-full text-body">
      <thead className="sr-only"><tr><th>{tx("Idea", "Идея")}</th><th>{tx("Right before", "Верно до")}</th><th>{tx("Right after", "Верно после")}</th></tr></thead>
      <tbody>
        {rows.map(({ idea, before, after }) => (
          <tr key={idea} className="align-top">
            <th scope="row" className="block pb-4 text-left font-normal">
              <span className="flex justify-between gap-3"><span>{ideas[idea].name}</span><span aria-hidden="true" className="whitespace-nowrap font-bold numbers">{before} → {after}</span></span>
              <span aria-hidden="true" className="mt-1.5 block space-y-1">
                <span className="block h-2 rounded-full bg-cream-soft"><span className="block h-full rounded-full bg-field-border" style={{ width: `${(before / total) * 100}%` }} /></span>
                <span className="block h-2 rounded-full bg-cream-soft"><span className={`land-grow block h-full rounded-full ${FILL[TONES[idea]]}`} style={{ width: `${(after / total) * 100}%` }} /></span>
              </span>
            </th>
            <td className="sr-only">{before}</td><td className="sr-only">{after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The codes of a class, pasted as they came from a chat. Everything is worked out in the browser. */
export default function ClassResults() {
  const tx = useText();
  const [typed, setTyped] = useState("");
  const { results, broken, repeated } = readCodes(typed);
  const sum = summarise(results);
  const example = results.length > 0 && results.every(({ id }) => id > 0 && id <= MADE_UP.length);
  const one = (value: number) => value.toLocaleString(tx("en-GB", "ru-RU"), { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(results)], { type: "text/csv;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "arqau-practice.csv" });
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className={panel} aria-labelledby="codes">
      <h2 id="codes" className="text-title font-bold">{tx("What changed in your class", "Что изменилось в вашем классе")}</h2>
      <p className="mt-1.5 max-w-[66ch] text-body">{tx("Paste the messages with the codes, even the whole chat. Names and other text are ignored.", "Вставьте сообщения с кодами, можно весь чат целиком. Имена и остальной текст не учитываются.")}</p>
      <div className="mt-4 grid gap-6 md:grid-cols-[260px_1fr]">
        <div>
          <label className={labelText}>{tx("Codes of the learners", "Коды учеников")}
            <textarea className={`${field} numbers`} rows={8} placeholder="ARQ-…" value={typed} onChange={(event) => setTyped(event.target.value)} />
          </label>
          <button type="button" onClick={() => setTyped(MADE_UP.map(encodeResult).join("\n"))} className={`${smallButton} mt-3 w-full justify-center`}>{tx("See a made-up class", "Показать вымышленный класс")}</button>
        </div>
        <div aria-live="polite">
          {results.length === 0
            ? <p className="rounded-control bg-cream p-4 text-body text-ink-soft">{tx("The comparison appears here. The codes stay in this browser.", "Здесь появится сравнение. Коды остаются в этом браузере.")}{broken > 0 && ` ${tx(`Codes with a mistake: ${broken}.`, `Кодов с ошибкой: ${broken}.`)}`}</p>
            : (
              <>
                {example && <p className="mb-3 text-label font-semibold text-warning">{tx("These learners are made up. They only show what the table looks like.", "Эти ученики вымышлены. Они только показывают, как выглядит таблица.")}</p>}
                <p className="text-display font-bold tracking-[-0.03em] numbers">{one(sum.before)} → {one(sum.after)}</p>
                <p className="text-body text-ink-soft">{tx(`ideas right out of ${IDEAS.length} on average, before and after. Learners: ${sum.total}.`, `верных идей из ${IDEAS.length} в среднем, до и после. Учеников: ${sum.total}.`)}</p>
                <ul className="mt-3 space-y-1 text-body">
                  <li>{tx(`Better: ${sum.better}, the same: ${sum.same}, worse: ${sum.worse}.`, `Лучше: ${sum.better}, так же: ${sum.same}, хуже: ${sum.worse}.`)}</li>
                  <li>{tx(`Certain but wrong: ${sum.sureAndWrong[0]} before, ${sum.sureAndWrong[1]} after.`, `Были уверены, но ошиблись: до — ${sum.sureAndWrong[0]}, после — ${sum.sureAndWrong[1]}.`)}</li>
                  {sum.later.total > 0 && <li>{tx(`Checked again later: ${sum.later.total}, on average ${one(sum.later.mean)} right.`, `Прошли проверку позже: ${sum.later.total}, в среднем верно ${one(sum.later.mean)}.`)}</li>}
                  {broken > 0 && <li className="text-danger">{tx(`Codes with a mistake, not counted: ${broken}.`, `Кодов с ошибкой, не учтены: ${broken}.`)}</li>}
                  {sum.versions > 1 && <li className="text-warning">{tx("Codes of two versions of the course are mixed here. Compare them apart: the table has a column for it.", "Здесь смешаны коды двух версий курса. Сравнивайте их отдельно: в таблице для этого есть столбец.")}</li>}
                  {repeated > 0 && <li>{tx(`Repeated codes, counted once: ${repeated}.`, `Повторов, учтены один раз: ${repeated}.`)}</li>}
                </ul>
                <h3 className="mb-3 mt-6 text-body font-bold">{tx("Learners with the idea right, before and after", "Сколько учеников применили идею верно, до и после")}</h3>
                <IdeaBars results={results} />
                <button type="button" onClick={download} className={`${smallButton} mt-1`}><Download size={16} /> {tx("Download the table (CSV)", "Скачать таблицу (CSV)")}</button>
              </>
            )}
        </div>
      </div>
      <p className="mt-5 max-w-[75ch] text-label text-ink-soft">{tx("What this can show: a change in this group on the same day. What it cannot: that the course caused all of it. There is no comparison group, a second try helps by itself, and those who stopped halfway have no code.", "Что здесь видно: изменение в этой группе за один день. Чего не видно: что всё это заслуга курса. Группы для сравнения нет, вторая попытка помогает сама по себе, а у тех, кто не дошёл до конца, кода нет.")}</p>
    </section>
  );
}
