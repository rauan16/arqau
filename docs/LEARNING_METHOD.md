# How ARQAU Practice works, and what we know about it

- [`/learn`](https://arqau.vercel.app/learn): the first page, where the first story can be played
- [`/learn/course`](https://arqau.vercel.app/learn/course): the course
- [`/learn/teachers`](https://arqau.vercel.app/learn/teachers): a lesson with a class, and a paper exercise without devices

It is made for learners from about 13. This page describes the method, what has been checked and what has not.

## The idea it teaches

Money that is still there is not the same as money that is free to spend. The learner has to tell apart:

| Idea | What to do with it | Story | Part of the yurt |
|---|---|---|---|
| Payments still to come | Take away | Sneakers on sale | Kerege, the walls |
| Everyday costs | Take away | Saturday with friends | Oshaq, the hearth |
| Payments already made | Leave out: they have left the balance | One more battle pass | Esik, the door |
| Money that has not arrived, early pay included | Leave out | "I will pay you back" | Uyq, the roof poles |
| Money for a goal | Take away | A concert or a bike | Shanyraq, the crown |
| The reserve | Take away | The cracked screen | Kiiz, the felt |
| Money already spent | Take away first | The first pay | Syrmaq, the floor |

## One story

1. **Read a phone, not a problem.** A balance, something to want, and messages. Each story brings one new idea and repeats earlier ones.
2. **Commit to a number** and say how sure you are.
3. **Watch the month.** The answer is spent, and the days go on until something can no longer be paid. The feedback is what happens, not a red cross.
4. **See how the number came out.** The course rebuilds the way of counting behind it, asks one question about the missing idea, and lets the learner change each line.
5. **Earn a part of the yurt** for finding the idea. Looking at the calculation earns nothing. The ornament comes only when the idea is right again without a hint. So the prize follows what was understood, not time or clicks.

## From a number to a way of thinking

For each story we list the recognised mistakes: any set of forgotten plans, together with at most one other slip. The figures are chosen so that no two mistakes give the same number. A number that is not on the list is called unknown, and the learner is asked. No language model is used. The code is in [`lib/learn.ts`](../lib/learn.ts), [`lib/course.ts`](../lib/course.ts) and [`lib/learnMore.ts`](../lib/learnMore.ts).

## Measuring a change

- **The same kind of check before and after.** Each holds all seven ideas once. The two have different months, and which one comes first is random.
- **Line by line.** In a check the learner decides for each of the seven lines: take away, leave out or add. A slip in arithmetic cannot look like a mistake in thinking. The check never says what was right.
- **A third check** can be taken later, best after a week. It uses a generated situation.
- **A code instead of a database.** The result is a short code with the seven marks of each check, how sure the learner was, an age group if given, the language, the order of the checks and a random number. It has no name. The site does not receive it: the learner decides whether to pass it on.
- **The page for teachers** reads the codes in the browser, compares before and after by idea, and writes a CSV file with one row per learner.

## What has been checked

| Question | Result | Where |
|---|---|---|
| Can one number mean two different mistakes? | No, in all stories, the three paper situations and 700 generated ones | `lib/course.test.ts`, `lib/learn.test.ts`, `lib/learn-more.test.ts` |
| Does the month break for every recognised answer that is too high, and never for the right one? | Yes | `lib/course.test.ts` |
| Does the rebuilt way of counting give the learner's number? | Yes, for every recognised mistake | `lib/learn-more.test.ts` |
| How often would a random number look like a mistake? | 3%, 7%, 20%, 10%, 7%, 13% and 26% in stories 1 to 7 | `chanceMatches` in `lib/learn.ts` |

The last row is a weak point of the stories. It counts every amount from zero to the starting sum in steps of 500 ₸. This is why a story says that a number *comes out* this way and lets the learner correct it, and why the checks do not use numbers at all.

## What has not been checked

- **We have no results from learners yet.** We do not know whether people keep the idea a week later, or act on it.
- The list of mistakes comes from the structure of the problem, not from watching learners.
- "Free to spend" follows one order of priorities. Households can choose another.
- A code can be invented. Its checksum finds typing mistakes, not cheating.

## Studies

**Pilot, one group.** A class takes the course and sends its codes. This shows which ideas are missed, whether the course can be finished in a lesson, and how the marks change on the same day. It cannot show that the course caused the change: a second try helps by itself, and those who stop halfway leave no code. Report how many started.

**First comparison.**

- **Question:** after the course, is the same idea missed less often in a new situation?
- **Who:** 20 to 30 students, split at random into two groups.
- **Groups:** one takes the course. The other gets the same stories, "right" or "wrong", and the calculation.
- **Main measure:** ideas right in the check a week later.
- **Second measure:** how often "certain" goes with a wrong answer.
- **We would change the design if** the groups do not differ after a week, or if learners often correct the way of counting that we show them.
- A group this small can show whether the method is worth a larger study. It cannot prove that it works.

For learners under age, follow the rules of the school for lessons and consent.
