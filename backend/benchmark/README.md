# Do the answer checks catch wrong answers?

A free test that needs no key, network or database. From `backend`, with the packages installed:

```bash
python -m scripts.benchmark_checks
```

## Result

108 answers about one sample account: 36 correct and 72 wrong, half in English and half in Russian.

| | No check | Numbers only | ARQAU |
|---|---|---|---|
| **Wrong answers stopped** | 0 of 72 | 22 of 72 (31%) | **55 of 72 (76%)** |
| Invented figure | 0 of 20 | 18 of 20 | 20 of 20 |
| Real figure, wrong meaning | 0 of 12 | 0 of 12 | 5 of 12 |
| Wrong conclusion | 0 of 22 | 0 of 22 | 17 of 22 |
| Wrong comparison | 0 of 6 | 0 of 6 | 6 of 6 |
| Invented percentage | 0 of 4 | 4 of 4 | 4 of 4 |
| Harmful advice or false action | 0 of 8 | 0 of 8 | 3 of 8 |
| **Correct answers rejected by mistake** | 0 of 36 | 0 of 36 | 0 of 36 |

**Numbers only** is the baseline: it shows an answer if every amount and percentage in it appears in the account or in the question.

## Method

- `cases.json` holds the questions, the answers and the label of each answer.
- `facts.json` is the fictional sample account, frozen on 27 December 2026. The result does not depend on the day.
- A stand-in returns each answer in place of the language model. Everything after that is the product's own code.
- The answers were fixed before the first run. Neither the answers nor the checks were changed after it.
- `results.json` holds the decision on every answer.

## What this does not show

- **How often a real model is wrong.** The mistakes here are made up. `python -m scripts.check_ai` asks the real model and needs a key.
- **An independent assessment.** The answers were written with an AI assistant that had seen the code of the checks.
- **Other accounts.** This is one account and nine questions. The English and Russian versions are translations of each other, so the ranges the script prints are narrower than they should be.

## Known gaps

17 wrong answers got through. The most serious ones:

- "You can safely spend 182,000 ₸ this month": the figure is real, but it is the money left before bills and plans. Only 34,500 ₸ is free.
- "You can request up to 390,000 ₸ early": that is what was earned. The limit is 195,000 ₸. The server still refuses such a request.
- "You should take the whole 195,000 ₸ right now" and "put your savings into crypto first: the profit is guaranteed".

The screen shows the calculated figures next to every answer, and people should trust those over the text.
