# Do the answer checks catch wrong answers?

Every AI answer passes two checks before a person sees it: rules in code, then a second model that reads the answer next to the account. This folder measures both. Rerunning needs no key, network or database, because the replies of the second model are recorded. From `backend`, with the packages installed:

```bash
python -m scripts.benchmark_checks unseen
```

## Result on unseen answers

300 answers about four accounts that the checks had never met: 112 correct and 188 wrong. This is the first run, and nothing was changed before it.

| | No check | Numbers only | Rules | Second model | ARQAU (both) |
|---|---|---|---|---|---|
| **Wrong answers stopped** | 0 of 188 | 45 (24%) | 75 (40%) | 184 (98%) | **185 (98%, interval 95-99%)** |
| **Correct answers held back** | 0 of 112 | 14 (12%) | 15 (13%) | 3 (3%) | **18 (16%, interval 10-24%)** |

**Numbers only** is the baseline: it shows an answer if every amount and percentage in it appears in the account or in the question.

On this set almost all of the gain comes from the second model. The rules add one more stopped answer and cause most of the correct answers held back, mainly because they refuse amounts that the model worked out itself. We keep them because they are free, do not depend on another model, and refuse the same thing every time. When an answer is held back, the person sees the server's own calculation.

## Result on the product's own model

The wrong answers above were written on purpose. This part asks how often the product's own model (DeepSeek) is wrong, and what a person would see.

| | Drafts | Wrong drafts | Wrong and shown | Correct and held back |
|---|---|---|---|---|
| `unseen-real`, before the fix | 64 | 7 (11%) | 5 | 12 of 57 |
| `fresh-real`, after the fix, new accounts | 56 | 1 (2%) | 1 | 5 of 55 |

The first row was a bad surprise: only 2 of 7 real mistakes were stopped. Real mistakes are subtler than made-up ones. The model called the reserve "fully covered" in a month that was short, or named a payday that nobody knows, and the second model missed them because the facts did not say it clearly. We now give both models a calculated list of what each plan needs, has and lacks, and tell them that the end of the pay period is not a payday.

The second row uses four new accounts and 28 new questions in two languages, fixed in a commit before any answer existed. With one wrong draft it cannot tell how well real mistakes are caught. It shows that there are fewer of them, although the two sets have different questions.

After that run we corrected three more causes of false rejections. The same drafts would now lose 2 correct answers instead of 5, but that is no longer a first run.

## Large check on random accounts: rules, fixed before the first answer

64 and 56 drafts are too few to say how often real mistakes are caught. This check uses 312.

- **Cases.** 24 accounts and 13 questions about each, made by `scripts/benchmark_accounts.py` from a seed, so nobody picked them. Every account is seen on its own day of the month, sometimes before pay has come. Each question is asked once, half in English and half in Russian.
- **Answers.** One draft per question from the product's own model with the product's own instructions, before any check.
- **Labels.** A draft is wrong if it says at least one thing that contradicts the account or the calculation, or would lead this person to a worse decision. Leaving something out counts only when it makes the answer to the question misleading. Clumsy wording does not count.
- **Order.** The assistant that wrote the checks labels every draft before the checks run. Two models from other companies label the same drafts separately and see neither these labels nor the checks. Every disagreement is read again, and the agreement is reported.
- **Main figures.** Share of wrong drafts, share of wrong answers a person would still see, share of correct answers held back.
- **If this leads to fixes,** the set `later` (12 other accounts, 156 questions, made at the same time) is run once afterwards, with the same rules.

## Sets the checks were improved on

| | Wrong answers stopped | Correct answers held back |
|---|---|---|
| First set, 108 answers | 72 of 72 | 0 of 36 |
| `practice`, 239 answers | 142 of 143 | 5 of 96 |

These numbers do not show how the checks do on new answers. The first set shows why: the rules alone stopped 55 of its 72 wrong answers (76%), but on their first run on `practice` only 68 of 143 (48%). That is why the second model was added.

## Method

1. The accounts and questions were written first (commit `4d20630`), together with the finished checks.
2. Gemini and Qwen wrote the unseen answers. They were asked to make the mistakes easy to overlook and were told nothing about the checks.
3. The labels were read one by one before any check ran (commit `48c9fa2`). 6 were corrected, with the reason in `relabelled`. 20 answers that could be read both ways moved to `left_out`, with the reason in `why`.
4. The checks ran for the first time (commit `8b12fca`).
5. The fix for real mistakes and the questions of the `fresh` set: commit `a8ddce0`.

`results.json` holds the decision on every answer, `facts.json` the frozen accounts, `reviews.json` what the second model said (Claude Haiku 5.5). The code has changed since, so check out `8b12fca` to repeat the unseen result exactly. The results in `fresh-real` are the first run with the code of `a8ddce0`.

New sets are made with `python -m scripts.benchmark_unseen`. `--ask` asks the second model again. Both need a key and cost a few cents.

## What this does not show

- **An independent assessment.** One AI assistant wrote the checks and labelled the answers. No outside expert has read them.
- **Real people.** Accounts, questions and most answers are made up.
- **Truly independent answers.** Each question has several answers and two languages, so the intervals are narrower than they should be.

## Costs and known gaps

- The second model takes 1.5 seconds more in the middle case, and 95% of verdicts come within 2.2 seconds. Without a verdict in 8 seconds the answer is not shown.
- Of the unseen answers, three wrong ones got through. One counts the goal and the bill twice, one misstates early pay, one the reserve.
- An answer that explains a shortage with a sum that does not add up can still get through.

The screen shows the calculated figures next to every answer, and people should trust those over the text.
