"""Is Safe to Spend really safe? A replay on real bank accounts.

    python -m scripts.benchmark_real --data <folder> dev      choose rules on the development accounts
    python -m scripts.benchmark_real --data <folder> final    the held-out accounts, meant to be run once
    python -m scripts.benchmark_real --data <folder> built-in the same accounts, the reserve as the product uses it

The folder holds account.asc and trans.asc of the PKDD'99 "Berka" data. How to get
them, the question and the rules fixed in advance: benchmark/real/README.md.
Needs requirements-research.txt.

On one day of every month the future is hidden and each method names an amount that
is safe to spend. We then let the account's real life go on, with that amount gone on
top of it, and see whether the money lasts until the next pay arrives.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

FOLDER = Path(__file__).resolve().parents[1] / "benchmark" / "real"
SHA256 = {
    "trans.asc": "75ab2f39df9d79d79c5c900de90ddd28248b689f214598ac9fa2ff0f574a70d2",
}
TARGET = 0.9  # the money should last in nine cases out of ten
FIRST_TEST_DAY = np.datetime64("1998-01-01")
DAY = np.timedelta64(1, "D")
PAST_CYCLES = 6


def draw(text: str, size: int) -> int:
    """The same "random" number on every computer."""
    return int(hashlib.sha256(text.encode()).hexdigest(), 16) % size


def held_out(account: int) -> bool:
    return draw(f"arqau:{account}", 2) == 1


def load(folder: Path) -> pd.DataFrame:
    path = folder / "trans.asc"
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != SHA256["trans.asc"]:
        raise SystemExit(f"{path} is not the file this benchmark was made with ({found})")
    rows = pd.read_csv(path, sep=";", encoding="latin1", low_memory=False)
    rows["day"] = pd.to_datetime("19" + rows["date"].astype(str)).to_numpy("datetime64[D]")
    rows["signed"] = np.where(rows["type"] == "PRIJEM", rows["amount"], -rows["amount"])
    rows["interest"] = rows["k_symbol"].fillna("").str.strip().eq("UROK")
    return rows[["account_id", "day", "signed", "balance", "interest"]]


def add_months(month: np.datetime64, count: int) -> np.datetime64:
    return month + np.timedelta64(count, "M")


def on_day(month: np.datetime64, day_of_month: int) -> np.datetime64:
    """That day of the month, or its last day when the month is shorter."""
    first = month.astype("datetime64[D]")
    last = add_months(month, 1).astype("datetime64[D]") - DAY
    return min(first + (day_of_month - 1) * DAY, last)


def find_pay(days, signed, interest, today):
    """The usual pay, from the three full months before today. None if there is no pattern."""
    month = today.astype("datetime64[M]")
    dates, amounts = [], []
    for back in (1, 2, 3):
        start = add_months(month, -back).astype("datetime64[D]")
        end = add_months(month, 1 - back).astype("datetime64[D]")
        window = (days >= start) & (days < end) & (signed > 0) & ~interest
        if not window.any():
            return None
        best = np.flatnonzero(window)[np.argmax(signed[window])]
        dates.append(int((days[best] - start) / DAY) + 1)
        amounts.append(signed[best])
    amount = float(np.median(amounts))
    if max(dates) - min(dates) > 3 or min(amounts) < amount / 2 or max(amounts) > amount * 2:
        return None
    return int(np.median(dates)), amount


def find_bills(days, signed, today) -> list[tuple[float, int, np.datetime64]]:
    """(amount, usual day, last paid) of payments made with the same amount for three months.

    Uses dates and amounts only, so the same rule works on any bank statement.
    """
    recent = (days <= today) & (days > today - 100 * DAY) & (signed <= -100)  # not small bank fees
    bills = []
    for amount in np.unique(signed[recent]):
        dates = days[recent & (signed == amount)]
        gaps = np.diff(dates) / DAY
        if len(dates) < 3 or not np.all((gaps >= 25) & (gaps <= 36)):
            continue
        starts = dates.astype("datetime64[M]").astype("datetime64[D]")
        bills.append((-float(amount), int(np.median((dates - starts) / DAY)) + 1, dates[-1]))
    return bills


def due(bills, until) -> float:
    """What these bills still cost up to and including `until`. An overdue one is still owed."""
    total = 0.0
    for amount, usual, paid in bills:
        month = add_months(paid.astype("datetime64[M]"), 1)
        while on_day(month, usual) <= until:
            total += amount
            month = add_months(month, 1)
    return total


def replay(job) -> list[dict]:
    """One row per month of one account: what was known that day, and what happened next."""
    account, days, signed, interest = job
    first, last = days[0], days[-1]
    calendar = np.arange(first, last + DAY, DAY)
    daily = np.zeros(len(calendar))
    np.add.at(daily, ((days - first) / DAY).astype(int), signed)
    balance = np.cumsum(daily)
    at = lambda day: int((day - first) / DAY)  # noqa: E731

    rows = []
    month = add_months(first.astype("datetime64[M]"), 7)
    while month <= last.astype("datetime64[M]"):
        today = on_day(month, 1 + draw(f"day:{account}:{month}", 28))
        month = add_months(month, 1)
        if today > last:
            break
        known = days <= today
        pay = find_pay(days[known], signed[known], interest[known], today)
        if pay is None or balance[at(today)] <= 0:
            continue
        pay_day, pay_amount = pay
        this_month = today.astype("datetime64[M]")
        next_pay = on_day(this_month, pay_day)
        if next_pay <= today:
            next_pay = on_day(add_months(this_month, 1), pay_day)
        if next_pay + 7 * DAY > last:
            continue

        # What really happened: the first pay within a week of the usual date.
        arrived = (days > today) & (days >= next_pay - 7 * DAY) & (days <= next_pay + 7 * DAY)
        arrived &= (signed >= pay_amount / 2) & ~interest
        came = days[arrived].min() if arrived.any() else next_pay + 7 * DAY
        lowest = balance[at(today) + 1 : at(came)].min(initial=balance[at(today)])
        dip = balance[at(today)] - lowest

        # The same stretch before pay in earlier months, all of it already past.
        ahead = int((next_pay - today) / DAY)
        dips = []
        for back in range(1, PAST_CYCLES + 1):
            end = on_day(add_months(next_pay.astype("datetime64[M]"), -back), pay_day)
            start = end - ahead * DAY
            if start < first or end > today:
                continue
            path = balance[at(start) : at(end)]
            dips.append(path[0] - path.min() if len(path) else 0.0)
        month_start = this_month.astype("datetime64[D]")
        month_end = add_months(this_month, 1).astype("datetime64[D]") - DAY
        bills = find_bills(days, signed, today)
        amounts = [-amount for amount, _, _ in bills]

        # Everyday money: everything that went out and is not one of those bills.
        everyday = np.where(known & (signed < 0) & ~np.isin(signed, amounts), -signed, 0.0)
        previous = (days >= add_months(this_month, -1).astype("datetime64[D]")) & (days < month_start)
        out = np.where(known & (signed < 0), -signed, 0.0)
        spent = [
            out[(days > today - 30 * (n + 1) * DAY) & (days <= today - 30 * n * DAY)].sum()
            for n in range(3)
        ]
        rows.append(
            dict(
                account=account, day=today, pay=pay_amount, balance=balance[at(today)], dip=dip,
                ahead=ahead, bills_month=due(bills, month_end),
                bills_pay=due(bills, next_pay - DAY), everyday=everyday[previous].sum(),
                everyday_so_far=everyday[days >= month_start].sum(), pay_missed=not arrived.any(),
                spent_0=spent[0], spent_1=spent[1], spent_2=spent[2],
                dips=len(dips), dip_last=dips[0] if dips else np.nan,
                dip_mean=np.mean(dips) if dips else np.nan, dip_max=max(dips) if dips else np.nan,
                dip_mean3=np.mean(dips[:3]) if dips else np.nan,
                dip_max3=max(dips[:3]) if dips else np.nan,
                calendar_month=int(str(today)[5:7]), pay_day=pay_day,
            )
        )
    return rows


def build(rows: pd.DataFrame, accounts: set[int]) -> pd.DataFrame:
    rows = rows[rows["account_id"].isin(accounts)].sort_values(["account_id", "day"], kind="stable")
    jobs = [
        (int(account), g["day"].to_numpy("datetime64[D]"), g["signed"].to_numpy(), g["interest"].to_numpy())
        for account, g in rows.groupby("account_id")
    ]
    with ProcessPoolExecutor(8) as pool:
        found = [row for part in pool.map(replay, jobs, chunksize=40) for row in part]
    return pd.DataFrame(found)


FEATURES = [
    "ahead", "balance", "bills_pay", "everyday", "spent_0", "spent_1", "spent_2",
    "dip_last", "dip_mean", "dip_max", "dip_mean3", "dip_max3",
]


def table(rows: pd.DataFrame, accounts: set[int]) -> pd.DataFrame:
    """The replay with every amount in units of the account's own monthly pay."""
    # Leave out accounts where the listed operations do not add up to the bank's balance.
    days = rows[rows["account_id"].isin(accounts)].groupby(["account_id", "day"])
    summed = days["signed"].sum().groupby(level=0).cumsum()
    bank = days["balance"].agg(["min", "max"])
    wrong = (summed < bank["min"] - 5) | (summed > bank["max"] + 5)
    broken = set(wrong[wrong].index.get_level_values(0))
    found = build(rows, accounts - broken)
    found = found[found["dips"] >= 3].reset_index(drop=True)
    money = [c for c in found if c in {"balance", "dip", "bills_month", "everyday", "everyday_so_far"} | set(FEATURES)]
    money.remove("ahead")
    found[money] = found[money].div(found["pay"], axis=0)
    found.attrs = {"accounts": len(accounts), "left_out_accounts": len(broken)}
    return found


def pinball(need: np.ndarray, kept: np.ndarray) -> float:
    """One score for both mistakes: too little kept costs nine times as much as too much."""
    return float(np.maximum(TARGET * (need - kept), (1 - TARGET) * (kept - need)).mean())


def arqau_today(t: pd.DataFrame) -> np.ndarray:
    """What the product sets aside now: bills and budgets until the end of the month."""
    return (t["bills_month"] + (t["everyday"] - t["everyday_so_far"]).clip(lower=0)).to_numpy()


def until_pay(t: pd.DataFrame) -> np.ndarray:
    return (t["bills_pay"] + t["everyday"] * t["ahead"] / 30).to_numpy()


def train(t: pd.DataFrame) -> dict:
    """Fit the trees and the best flat reserves, on the development accounts before 1998."""
    from sklearn.ensemble import HistGradientBoostingRegressor

    t = t[t["day"] < FIRST_TEST_DAY]
    need = t["dip"].to_numpy()
    fitted = HistGradientBoostingRegressor(
        loss="quantile", quantile=TARGET, max_iter=80, learning_rate=0.1, max_leaf_nodes=15,
        min_samples_leaf=100, l2_regularization=1, early_stopping=False, random_state=0,
    ).fit(t[FEATURES].to_numpy(), need)
    trees = [
        [
            float(n["value"]) if n["is_leaf"]
            else [int(n["feature_idx"]), float(n["num_threshold"]), int(n["left"]), int(n["right"])]
            for n in predictor[0].nodes
        ]
        for predictor in fitted._predictors
    ]
    grid = np.arange(0, 2.01, 0.05)
    flat = lambda kept: round(float(min(grid, key=lambda g: pinball(need, kept + g))), 2)  # noqa: E731
    return {
        "features": FEATURES,
        "start": float(np.ravel(fitted._baseline_prediction)[0]),
        "trees": trees,
        "flat_reserve": {"month": flat(arqau_today(t)), "pay": flat(until_pay(t))},
        "trained_on": {"accounts": int(t["account"].nunique()), "months": len(t), "before": str(FIRST_TEST_DAY)},
    }


def kept_by_method(t: pd.DataFrame, model: dict) -> dict[str, np.ndarray]:
    from app.services.reserve_model import predict_need

    flat = model["flat_reserve"]
    learned = [predict_need(row, model) for row in t[FEATURES].to_dict("records")]
    return {
        "balance": np.zeros(len(t)),
        "balance minus bills": t["bills_month"].to_numpy(),
        "ARQAU today": arqau_today(t),
        "ARQAU today + flat reserve": arqau_today(t) + flat["month"],
        "until pay + flat reserve": until_pay(t) + flat["pay"],
        "worst of 6 months": t["dip_max"].to_numpy(),
        "learned need": np.array(learned),
    }


def built_in(t: pd.DataFrame, model: dict) -> dict[str, np.ndarray]:
    """The automatic reserve of the product. It only adds to bills and budgets, never takes from
    them. The limits on the model are explained in app/services/pay_outlook.py. Added after `final`."""
    from app.services.pay_outlook import SMALLEST_BALANCE, WORST_STRETCH
    from app.services.reserve_model import predict_need

    def kept(balance):
        rows = t[FEATURES].assign(balance=balance).to_dict("records")
        need = np.minimum([predict_need(row, model) for row in rows], WORST_STRETCH * t["dip_max"])
        return np.maximum(need, arqau_today(t))

    return {
        "ARQAU today": arqau_today(t),
        "automatic reserve": kept(t["balance"].clip(lower=SMALLEST_BALANCE)),
        "same, balance not known": kept(SMALLEST_BALANCE),
    }


def score(t: pd.DataFrame, kept: np.ndarray) -> dict[str, np.ndarray]:
    """Per row. `short`: something was called safe, was spent, and the money ran out before pay."""
    need, have = t["dip"].to_numpy(), t["balance"].to_numpy()
    kept = np.clip(kept, 0, have)
    short = (need > kept + 1e-9) & (kept < have - 1e-9)
    return {
        "pinball": np.maximum(TARGET * (need - kept), (1 - TARGET) * (kept - need)),
        "short": short.astype(float),
        "gap": np.where(short, need - kept, np.nan),
        "locked": np.clip(kept - need, 0, None),
        "nothing_safe": (kept >= have - 1e-9).astype(float),
    }


def evaluate(t: pd.DataFrame, model: dict, methods=kept_by_method, rounds: int = 1000) -> dict:
    """The 1998 months. Intervals resample whole accounts, not months."""
    t = t[t["day"] >= FIRST_TEST_DAY].reset_index(drop=True)
    codes, names = pd.factorize(t["account"])
    size = np.bincount(codes)
    picks = np.random.default_rng(1998).integers(0, len(names), (rounds, len(names)))
    kept = methods(t, model)
    scores = {name: score(t, value) for name, value in kept.items()}
    result = {"accounts": len(names), "months": len(t), "pay_did_not_come": float(t["pay_missed"].mean()), "methods": {}}
    sums = {}
    for name, columns in scores.items():
        entry = {}
        for key in ("pinball", "short", "locked", "nothing_safe"):
            sums[name, key] = np.bincount(codes, columns[key])[picks].sum(1) / size[picks].sum(1)
            low, high = np.percentile(sums[name, key], [2.5, 97.5])
            entry[key] = [round(float(x), 4) for x in (columns[key].mean(), low, high)]
        gaps = columns["gap"][~np.isnan(columns["gap"])]
        entry["median_gap"] = round(float(np.median(gaps)), 4) if len(gaps) else None
        far = t["ahead"].to_numpy() > 20
        entry["short_far_from_pay"] = round(float(columns["short"][far].mean()), 4)
        entry["short_near_pay"] = round(float(columns["short"][~far].mean()), 4)
        result["methods"][name] = entry
    for other in ("ARQAU today", "until pay + flat reserve", "worst of 6 months") if "learned need" in scores else ():
        change = sums["learned need", "pinball"] - sums[other, "pinball"]
        result.setdefault("learned_minus", {})[other] = [round(float(x), 4) for x in np.percentile(change, [2.5, 97.5])]
    return result


def main() -> None:
    from app.services.reserve_model import MODEL_FILE

    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("part", choices=["dev", "final", "built-in"])
    options = parser.parse_args()
    rows = load(options.data)
    final = options.part != "dev"
    methods = built_in if options.part == "built-in" else kept_by_method
    accounts = {int(a) for a in rows["account_id"].unique() if held_out(int(a)) == final}
    t = table(rows, accounts)
    if not final:
        MODEL_FILE.write_text(json.dumps(train(t), separators=(",", ":")) + "\n", encoding="utf-8")
    result = {**t.attrs, **evaluate(t, json.loads(MODEL_FILE.read_text(encoding="utf-8")), methods)}
    (FOLDER / f"results-{options.part}.json").write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    print(f"{result['accounts']} accounts, {result['months']} months, {result['left_out_accounts']} accounts left out")
    print(f"{'':28}{'score':>8}{'ran short':>11}{'kept in vain':>14}{'nothing safe':>14}")
    for name, m in result["methods"].items():
        print(f"{name:28}{m['pinball'][0]:8.3f}{m['short'][0]:11.1%}{m['locked'][0]:14.2f}{m['nothing_safe'][0]:14.1%}")


if __name__ == "__main__":
    main()
