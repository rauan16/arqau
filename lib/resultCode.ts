import type { CheckResult, Progress, Sure } from "./course";
import { type Idea, IDEAS } from "./learn";

/**
 * A result as a short code. The learner decides whether to pass it on; the site itself never receives it.
 * It holds which ideas were right before and after, how sure the learner was, an age group and a random number. No name.
 */
export type Result = {
  /** 1: the first course, with typed answers. 2: the path with the monsters. */
  version: 1 | 2;
  id: number;
  form: 0 | 1;
  russian: boolean;
  age: 0 | 1 | 2 | 3;
  before: CheckResult;
  /** Stories without a mistake at the first try. */
  firstTry: number;
  after: CheckResult;
  later: (CheckResult & { days: number }) | null;
};

const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const SURE: Sure[] = ["guess", "fairly", "certain"];
export const MOST_DAYS = 31;

const mask = (missed: Idea[]) => IDEAS.reduce((bits, idea, index) => bits | (missed.includes(idea) ? 1 << index : 0), 0);
const unmask = (bits: number) => IDEAS.filter((_, index) => bits & (1 << index));

/** Ten bits, enough to notice a mistyped letter. It does not stop anyone who wants to invent a result. */
function checksum(bits: string) {
  let sum = 7;
  for (const char of bits) sum = (sum * 33 + Number(char) + 1) % 1021;
  return sum;
}

const LAYOUT = [2, 20, 1, 1, 2, 7, 2, 3, 7, 2, 1, 7, 2, 5] as const;

export function encodeResult(result: Result): string {
  const { before, after, later } = result;
  const values = [
    result.version, result.id, result.form, Number(result.russian), result.age, mask(before.missed), SURE.indexOf(before.sure), result.firstTry,
    mask(after.missed), SURE.indexOf(after.sure), Number(Boolean(later)), later ? mask(later.missed) : 0, later ? SURE.indexOf(later.sure) : 0, later ? Math.min(later.days, MOST_DAYS) : 0,
  ];
  const body = values.map((value, index) => value.toString(2).padStart(LAYOUT[index], "0")).join("");
  const bits = body.padEnd(65, "0") + checksum(body).toString(2).padStart(10, "0");
  const letters = bits.match(/.{5}/g)!.map((five) => LETTERS[parseInt(five, 2)]).join("");
  return `ARQ-${letters.match(/.{5}/g)!.join("-")}`;
}

export function decodeResult(code: string): Result | null {
  const letters = code.toUpperCase().replace(/^ARQ-/, "").replaceAll("-", "");
  if (letters.length !== 15 || [...letters].some((letter) => !LETTERS.includes(letter))) return null;
  const bits = [...letters].map((letter) => LETTERS.indexOf(letter).toString(2).padStart(5, "0")).join("");
  const size = LAYOUT.reduce<number>((sum, length) => sum + length, 0);
  const body = bits.slice(0, size);
  if (parseInt(bits.slice(65), 2) !== checksum(body)) return null;
  let at = 0;
  const [version, id, form, russian, age, before, beforeSure, firstTry, after, afterSure, hasLater, later, laterSure, days] = LAYOUT.map((length) => parseInt(body.slice(at, (at += length)), 2));
  if ((version !== 1 && version !== 2) || [beforeSure, afterSure, laterSure].some((sure) => sure >= SURE.length)) return null;
  return {
    version, id, form: form as 0 | 1, russian: Boolean(russian), age: age as Result["age"], firstTry,
    before: { missed: unmask(before), sure: SURE[beforeSure] },
    after: { missed: unmask(after), sure: SURE[afterSure] },
    later: hasLater ? { missed: unmask(later), sure: SURE[laterSure], days } : null,
  };
}

/** Null until both checks are done: a result without a "before" compares nothing. */
export function resultOf({ version = 1, id, form, age, before, after, chapters, later }: Progress, russian: boolean): Result | null {
  if (!before || !after) return null;
  return { version, id, form, age, russian, before, after, later, firstTry: chapters.filter(({ missed, unclear }) => !missed.length && !unclear).length };
}

/** Finds every code in a pasted chat. The same learner counts once, with the newest code. */
export function readCodes(text: string): { results: Result[]; broken: number; repeated: number } {
  const found = text.match(/ARQ-[0-9A-Z]+(?:-[0-9A-Z]+)*/gi) ?? [];
  const read = found.map(decodeResult);
  const good = read.filter((result) => result !== null);
  const results = [...new Map(good.map((result) => [result.id, result])).values()];
  return { results, broken: read.length - good.length, repeated: good.length - results.length };
}

export const score = ({ missed }: CheckResult) => IDEAS.length - missed.length;

export function summarise(results: Result[]) {
  const count = (test: (result: Result) => boolean) => results.filter(test).length;
  const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
  const again = results.flatMap(({ later }) => (later ? [later] : []));
  return {
    total: results.length,
    versions: new Set(results.map(({ version }) => version)).size,
    before: mean(results.map(({ before }) => score(before))),
    after: mean(results.map(({ after }) => score(after))),
    better: count(({ before, after }) => score(after) > score(before)),
    same: count(({ before, after }) => score(after) === score(before)),
    worse: count(({ before, after }) => score(after) < score(before)),
    sureAndWrong: [count(({ before }) => before.sure === "certain" && before.missed.length > 0), count(({ after }) => after.sure === "certain" && after.missed.length > 0)] as const,
    ideas: IDEAS.map((idea) => ({ idea, before: count(({ before }) => !before.missed.includes(idea)), after: count(({ after }) => !after.missed.includes(idea)) })),
    later: { total: again.length, mean: mean(again.map(score)) },
  };
}

export const AGE_KEYS = ["not_said", "under_14", "14_17", "18_plus"] as const;

/** One row per learner, 1 for an idea that was right. For a spreadsheet or a statistics program. */
export function toCsv(results: Result[]) {
  const right = (result: CheckResult | null) => IDEAS.map((idea) => (result ? Number(!result.missed.includes(idea)) : ""));
  const head = ["learner", "course", "age", "language", "first_form", "before_score", "before_sure", "after_score", "after_sure", "stories_right_first", "later_days", "later_score",
    ...["before", "after", "later"].flatMap((when) => IDEAS.map((idea) => `${when}_${idea}`))];
  const rows = results.map(({ version, id, age, russian, form, before, after, later, firstTry }) => [
    id, version, AGE_KEYS[age], russian ? "ru" : "en", form ? "B" : "A", score(before), before.sure, score(after), after.sure, firstTry, later?.days ?? "", later ? score(later) : "",
    ...right(before), ...right(after), ...right(later),
  ]);
  return [head, ...rows].map((row) => row.join(",")).join("\n");
}
