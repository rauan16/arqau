# How ARQAU Practice works, and what we know about it

- [`/learn`](https://arqau.vercel.app/learn): what the game is, with a first blow to try
- [`/learn/course`](https://arqau.vercel.app/learn/course): the path with the monsters
- [`/learn/teachers`](https://arqau.vercel.app/learn/teachers): a lesson with a class, and a paper exercise without devices

It is made for learners from about 13. This page describes the method, what has been checked and what has not.

## The idea it teaches

Money that is still there is not the same as money that is free to spend. Each monster is one way of forgetting it:

| Monster | Idea | What to do with the money | Story | Part of the yurt |
|---|---|---|---|---|
| Billbiter | Payments still to come | Put aside | Sneakers on sale | Kerege, the walls |
| Lunchgulp | Everyday costs | Put aside | Saturday with friends | Oshaq, the hearth |
| Doubler | Payments already made | Do not count: they have left the balance | One more battle pass | Esik, the door |
| Soonster | Money that has not arrived, early pay included | Do not count | "I will pay you back" | Uyq, the roof poles |
| Dreamchew | Money for a goal | Put aside | A concert or a bike | Shanyraq, the crown |
| Itsfine | The reserve | Put aside | The cracked screen | Kiiz, the felt |
| Payday Ghost | Money already spent | Put aside first | The first pay | Syrmaq, the floor |

Aidahar, a dragon with seven heads, has all seven tricks.

## One battle

1. **One message, one decision.** A message with a sum arrives. The learner puts the money aside, does not count it, or adds it. The bar on the screen shows what still looks free.
2. **An answer at once.** After a wrong move the monster bites: one of three hearts is gone, and the learner gets a question, not the answer. The message comes back later in the battle. If it is missed again, the reason is said in full.
3. **Find the trick.** The monster names a wrong sum as free. The learner compares it with the right one and finds which message was meddled with. This keeps the thought the course began with: a wrong number is a trace of a way of counting.
4. **Buy or wait.** The month plays out. Waiting is never punished, buying with promised money is.
5. **The reward.** Stars for the hearts that are left, and a part of the yurt. The ornament comes only when the idea is right again without a hint, against the dragon or in the arena. A battle can be fought again for more stars. The first try stays in the result as it was.

Each story brings one new idea and repeats earlier ones. After the path, the arena makes a new battle each time and picks an idea that is still weak.

## From a number to a way of thinking

For each story we list the recognised mistakes: any set of forgotten plans, together with at most one other slip. The figures are chosen so that no two mistakes give the same number. The monster's number is always one of them, and among the messages offered only one explains it. No language model is used. The paper exercise for teachers reads the answers of a class in the same way. The code is in [`lib/learn.ts`](../lib/learn.ts), [`lib/battle.ts`](../lib/battle.ts), [`lib/course.ts`](../lib/course.ts) and [`lib/learnMore.ts`](../lib/learnMore.ts).

## Measuring a change

- **The dragon is the check.** The learner meets him before the path and after it. Each meeting holds all seven ideas once. The two have different months, and which one comes first is random.
- **Line by line.** The learner decides for each of the seven messages: put aside, do not count or add. A slip in arithmetic cannot look like a mistake in thinking. The first meeting never says what was right. The last one shows which heads fell, after every answer is in.
- **A third check** can be taken later, best after a week. It uses a generated situation.
- **A code instead of a database.** The result is a short code with the seven marks of each check, how sure the learner was, an age group if given, the language, the order of the checks, the version of the course and a random number. It has no name. The site does not receive it: the learner decides whether to pass it on.
- **The page for teachers** reads the codes in the browser, compares before and after by idea, and writes a CSV file with one row per learner. Results of the first version, which had no monsters, are marked and should be compared apart.

## What has been checked

| Question | Result | Where |
|---|---|---|
| Can one number mean two different mistakes? | No, in all stories, the three paper situations and 700 generated ones | `lib/course.test.ts`, `lib/learn.test.ts`, `lib/learn-more.test.ts` |
| Does the month break for every recognised answer that is too high, and never for the right one? | Yes | `lib/course.test.ts` |
| Does exactly one of the offered messages explain the monster's number? | Yes, in all stories and 420 generated battles | `lib/battle.test.ts` |
| How often would a random number look like a mistake? | 3%, 7%, 20%, 10%, 7%, 13% and 26% in stories 1 to 7 | `chanceMatches` in `lib/learn.ts` |

The last row counts every amount from zero to the starting sum in steps of 500 ₸. It is why the game and the checks ask for decisions, not for a number.

## What pupils changed

In December 2026 more than ten pupils went through the first version, a course with typed answers. The author talked to them. This was a conversation, not a study: nothing was counted.

- They liked the idea, and found the screens unclear and the tasks boring. They asked for a path from task to task and for monsters to fight.
- At first they made many mistakes. When they went through it again, they began to look into their own mistakes.

The path, the battles with one decision on a screen, the hearts and the first page that explains the game come from these talks.

## What has not been checked

- **We have no measured results from learners yet.** The new version has not been through a class. We do not know whether people keep the idea a week later, or act on it.
- The list of mistakes comes from the structure of the problem, not from watching learners.
- Hearts, stars and a streak may keep people playing without teaching them more. The check before and after is there to tell.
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
