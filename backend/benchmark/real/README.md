# Is Safe to Spend really safe? A test on real bank accounts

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
```
