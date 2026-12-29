# Is Safe to Spend really safe? A test on real bank accounts

## Result

1,921 held-out accounts, 19,098 months of 1998. The rules below were committed first (commit `4217037`), then the test ran once.

| What is kept back | Score, lower is better | Ran short before pay | Kept in vain, months of pay | Nothing left to spend |
|---|---|---|---|---|
| Nothing: the bank balance | 0.416 | 65.2% | 0.00 | 0.0% |
| Bills until the end of the month | 0.356 | 54.1% | 0.06 | 0.1% |
| **ARQAU today:** bills and budgets until the end of the month | 0.257 | **38.2%** (37.3-39.0) | 0.39 | 4.8% |
| ARQAU today + the best flat reserve | 0.147 | 8.4% | 0.97 | 14.7% |
| Until the next pay + the best flat reserve | 0.114 | 9.1% | 0.61 | 6.1% |
| Simple rule: worst of the last 6 months | 0.103 | 10.9% | 0.55 | 3.7% |
| **Learned need** | **0.083** (0.077-0.090) | **8.9%** (8.5-9.4) | **0.44** | 0.4% |

**What we learned about our own product.** The formula in ARQAU stops at the end of the month, but these people are mostly paid between the 4th and the 14th. The days between are not covered, unless the person sets a reserve. More than 20 days before pay it ran short in 60% of cases.

**What the model adds.** It ran short about four times less often than the formula, and kept back only a little more money. A flat reserve can be as safe, but it locks up twice as much. The simple rule already brings most of the improvement. The model is better than it by 0.015 to 0.024 on the score, so it passed the test we set.

**What the product does with it.** The month formula stayed. On top of it a person can turn on an automatic reserve: every day it adds to bills and budgets what is missing to the learned need (`app/services/pay_outlook.py`). ARQAU sees records and not the bank account, so we set two limits. The model never hears of a balance below two months of pay, because people with little money also spend less, and it would then ask for too little. The reserve never goes above the person's own worst stretch before pay plus a quarter.

| Same accounts and months | Score | Ran short before pay | Kept in vain | Nothing left to spend |
|---|---|---|---|---|
| ARQAU today | 0.257 | 38.2% | 0.39 | 4.8% |
| With the automatic reserve | 0.108 | 8.4% | 0.65 | 5.4% |
| The same, when the balance is not known | 0.114 | 11.1% | 0.56 | 5.4% |

It is as safe as the bare model but keeps back more, because it never takes money out of the bills and budgets the person entered. Read this table with care: we chose the two limits after the test above, on the development half, and scored the held-out accounts twice, before and after adding the second limit. So this is a check of what we built and not a second untouched test. Figures: `results-built-in.json`.

**What this does not show**

- **Other people today.** This is one Czech bank in the 1990s. Workers in Kazakhstan may differ, and we have no data on them.
- **People without a regular monthly pay.** They are left out, and so are the first months of an account.
- **Behaviour.** The replay keeps the rest of life as it was. A person who has just spent the money might spend less afterwards. Much of what we call "needed" is cash withdrawn, and some of it could have waited.
- **How users really set ARQAU up.** "ARQAU today" is our assumption of a careful user without a reserve or goals.
- **Safety in every case.** In 8.9% of cases the money still ran out, half of the time by more than 22% of a month's pay.

All figures with intervals: `results-final.json`. The development half: `results-dev.json`.

## Rules, fixed before the held-out accounts were opened

**Question.** ARQAU names an amount. If a person spends all of it today, on top of their normal life, does the money last until the next pay?

**Data.** 4,500 real, anonymous accounts of a Czech bank, 1993 to 1998, published for the PKDD'99 Discovery Challenge by Petr Berka and Marta Sochorova. The copy we used is https://github.com/jlacko/berka-dataset at commit `77e9972a1ead107e5f42a91dd989d587bff055a4`. It names no licence, so the data is not in this repository. The script checks the SHA-256 of `trans.asc`.

**Split.** A hash of the account number puts each account in one half. All choices were made on the development half. The model learns only from its months before 1998. The test uses the other half, and only its months in 1998: other people and a later time.

**One case.** One day in each month, chosen by a hash. Everything after it is hidden. A case counts if the last three full months show a pay: the largest income of the month, dates at most 3 days apart, amounts between half and twice the median. The account must have money, and at least three earlier pay periods to look at. All of this uses the past only.

**What is needed.** The deepest fall of the balance from that evening until the day before the next pay really arrives (within 7 days of the usual date; if it does not come, 7 days after it).

**Methods.** Each names an amount to keep, the rest is "safe".

| Method | Keeps |
|---|---|
| balance | nothing |
| balance minus bills | repeating bills until the end of the month |
| ARQAU today | the same, plus what is left of a budget equal to last month's everyday spending |
| ARQAU today + flat reserve | plus the one share of pay that works best on the development half |
| until pay + flat reserve | bills and everyday spending until the next pay, plus its own best flat reserve |
| worst of 6 months | the deepest fall in the same stretch before pay in the last six months |
| learned need | boosted trees that predict the 90% quantile of the need, stored in `app/services/reserve_model.json` |

"ARQAU today" assumes a careful person, who entered every repeating bill and a budget. Bills are found by one rule: the same amount in each of three months, 25 to 36 days apart.

**Measures.** Amounts are in months of the account's own pay.

- **Score (main measure):** quantile loss at 90%. Keeping too little costs nine times as much as keeping too much. Lower is better.
- **Ran short:** the method called some money safe, it was spent, and the rest did not last until pay. The aim is 10%.
- **Kept in vain:** money kept back that was not needed.
- 95% intervals resample whole accounts.

**What would count as failure.** If the learned need does not beat "worst of 6 months" on the score, with the whole interval below zero, the product gets the simple rule instead. If it runs short in more than 12% of cases, we do not call it "nine out of ten".

The final part is run once. Whatever it shows goes into this file.

## Repeat it

```bash
cd backend
pip install -r requirements-research.txt
# put trans.asc from the link above into a folder
python -m scripts.benchmark_real --data <folder> dev      # trains the model again
python -m scripts.benchmark_real --data <folder> final
python -m scripts.benchmark_real --data <folder> built-in   # the automatic reserve of the product
```
