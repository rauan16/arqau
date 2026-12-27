"use client";

import { ArrowRight, Check, CircleHelp, X } from "lucide-react";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS, markIdea, type Situation } from "@/lib/learn";
import KeepLanguageLink from "../KeepLanguageLink";
import { panel, smallButton, smallPrimary } from "../ui";
import { useIdeas } from "./ideas";
import { type First, useSureNames } from "./Task";

/** After this many new situations the table is long enough, and a break teaches more. */
const MOST = 6;

/** What the first answers showed, idea by idea. It describes these answers, not the person. */
export default function Results({ situations, firsts, next, onMore, onRestart }: {
  situations: Situation[]; firsts: First[]; next: string; onMore: (focus: Idea[]) => void; onRestart: () => void;
}) {
  const tx = useText();
  const ideas = useIdeas();
  const sureNames = useSureNames();
  const right = firsts.filter(({ reading }) => reading.kind === "right").length;
  const rows = IDEAS.map((idea) => ({ idea, marks: situations.map((situation, index) => markIdea(situation, firsts[index].reading, idea)) }));
  const last = (marks: string[]) => marks.filter((mark) => mark !== "absent").at(-1);
  const again = rows.filter(({ marks }) => last(marks) === "missed").map(({ idea }) => idea);
  const caught = rows.filter(({ marks }) => marks.includes("missed") && last(marks) === "used").map(({ idea }) => idea);
  const unclear = firsts.some(({ reading }) => reading.kind === "unknown");
  const numbers = (test: (first: First) => boolean) => firsts.flatMap((first, index) => (test(first) ? [index + 1] : [])).join(", ");
  const overSure = numbers(({ sure, reading }) => sure === "certain" && reading.kind !== "right");
  const underSure = numbers(({ sure, reading }) => sure === "guess" && reading.kind === "right");
  const names = (list: Idea[]) => list.map((idea) => ideas[idea].name).join(", ");
  const text = { used: tx("Right", "Верно"), missed: tx("Missed", "Упущено"), unclear: tx("Unclear", "Неясно") };
  const look = { used: "text-success", missed: "text-danger", unclear: "text-ink-soft" };
  const icons = { used: Check, missed: X, unclear: CircleHelp };

  return (
    <section className={panel} aria-labelledby="results">
      <h2 id="results" className="text-title font-bold">{tx(`Right on the first try: ${right} of ${situations.length}`, `Верно с первого раза: ${right} из ${situations.length}`)}</h2>
      <div className="mt-2 space-y-1.5 text-body">
        {caught.length > 0 && <p>{tx("Missed at first, right in a later situation:", "Сначала упущено, но позже уже верно:")} <b>{names(caught)}</b>.</p>}
        {again.length > 0 && <p>{tx("Worth another look:", "К этому стоит вернуться:")} <b>{names(again)}</b>.</p>}
        {overSure && <p>{tx(`You were certain, but something was missed. Situation: ${overSure}. These are the most useful mistakes to know about.`, `Вы ответили «Точно верно», но кое-что было упущено. Ситуация: ${overSure}. О таких ошибках полезнее всего знать.`)}</p>}
        {underSure && <p>{tx(`You called it a guess, and it was right. Situation: ${underSure}.`, `Вы ответили наугад и попали. Ситуация: ${underSure}.`)}</p>}
        {right === situations.length && <p>{tx("You separated free money from promised money every time.", "Вы каждый раз отделили свободные деньги от обещанных.")}</p>}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="ui-table">
          <thead>
            <tr>
              <th scope="col">{tx("In your first answer", "В вашем первом ответе")}</th>
              {situations.map(({ id }, index) => <th key={id} scope="col"><span className="sr-only">{tx("Situation", "Ситуация")} </span>{index + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ idea, marks }) => (
              <tr key={idea}>
                <td>{ideas[idea].name}</td>
                {marks.map((mark, index) => {
                  if (mark === "absent") return <td key={index} className="text-ink-soft"><span aria-hidden="true">—</span><span className="sr-only">{tx("Not in this situation", "Не было в этой ситуации")}</span></td>;
                  const Icon = icons[mark];
                  return <td key={index}><span className={`inline-flex items-center gap-1.5 font-semibold ${look[mark]}`}><Icon size={15} aria-hidden="true" /><span className={situations.length > 4 ? "sr-only" : "max-sm:sr-only"}>{text[mark]}</span></span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-label text-ink-soft">{tx("How sure you were:", "Ваша уверенность:")} {firsts.map(({ sure }, index) => `${index + 1} — ${sureNames[sure].toLowerCase()}`).join(", ")}.</p>
      <p className="mt-2 text-label text-ink-soft">
        {tx("Only the first answer to each situation is counted, because later ones had a hint.", "Учитывается только первый ответ в каждой ситуации: дальше были подсказки.")}{" "}
        {unclear && tx("“Unclear” means the number did not match a known mistake.", "«Неясно» значит, что число не совпало с известной ошибкой.")}{" "}
        {tx("This is practice, not a test of financial literacy.", "Это практика, а не проверка финансовой грамотности.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {situations.length < MOST && <button type="button" onClick={() => onMore(again)} className={smallPrimary}>{again.length ? tx("Practise what you missed", "Потренировать упущенное") : tx("One more, with new numbers", "Ещё одна, с новыми числами")} <ArrowRight size={16} /></button>}
        <KeepLanguageLink href={next} className={smallButton}>{tx("Try it on a sample account", "Попробовать на примере счёта")}</KeepLanguageLink>
        <button type="button" onClick={onRestart} className={smallButton}>{tx("Start again", "Начать заново")}</button>
      </div>
    </section>
  );
}
