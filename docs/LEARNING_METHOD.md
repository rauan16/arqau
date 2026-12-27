# How the practice works, and what we know about it

The practice is at [`/learn`](https://arqau.vercel.app/learn), the page for teachers at [`/learn/teachers`](https://arqau.vercel.app/learn/teachers). This page describes the method, what has been checked and what has not.

## The idea it teaches

Money that is still there is not the same as money that is free to spend. The learner has to tell apart:

| Idea | What to do with it |
|---|---|
| Money already spent | Take away |
| Bills still to come, everyday costs, a goal, a reserve | Take away: they are promised |
| Money that has not arrived, early pay included | Leave out |
| Payments already made | Leave out: they are inside the amount spent |

## From a number to a way of thinking

1. For each situation we list the recognised mistakes: any set of forgotten plans, together with at most one other slip.
2. Each mistake gives one amount. The figures are chosen so that no two give the same one.
3. A wrong answer is looked up in this list. The practice shows the way of counting that gives exactly this number, fact by fact, and the learner can correct it.
4. A number that is not on the list is called unclear. Nothing is guessed.

No language model is used. The code is in [`lib/learn.ts`](../lib/learn.ts) and [`lib/learnMore.ts`](../lib/learnMore.ts).

## What has been checked

| Question | Result | Where |
|---|---|---|
| Can one number mean two different mistakes? | No, in the three fixed situations and in 700 generated ones | `lib/learn.test.ts`, `lib/learn-more.test.ts` |
| Does the rebuilt way of counting give the learner's number? | Yes, for every recognised mistake | `lib/learn-more.test.ts` |
| How often would a random number look like a mistake? | 3.8%, 8.6% and 27.4% in situations 1, 2 and 3 | `chanceMatches` in `lib/learn.ts` |

The last row is the weak point. It counts every amount from zero to the starting sum in steps of 500 ₸. The third situation has small sums, so a slip in arithmetic can look like a mistake in thinking more often. This is why the practice says that a number *comes out* this way and lets the learner correct it, and why the page for teachers says to ask.

## What has not been checked

- **Nobody has measured learning yet.** We do not know whether people keep the idea a week later.
- The list of mistakes comes from the structure of the problem, not from watching learners.
- "Free to spend" follows one order of priorities. Households can choose another.

## Plan for a first study

- **Question:** after the practice, is the same idea missed less often in a new situation?
- **Who:** 20 to 30 students and young workers, split at random into two groups.
- **Groups:** one uses the practice. The other gets the same three situations, "right" or "wrong", and the calculation.
- **Tasks:** one situation before, one right after, one a week later. All are generated, so nobody sees the same figures twice.
- **Main measure:** ideas missed in the first answer a week later.
- **Second measure:** how often "certain" goes with a wrong answer.
- **We would change the design if** the groups do not differ after a week, or if learners often correct the way of counting that we show them.
- A group this small can show whether the method is worth a larger study. It cannot prove that it works.
