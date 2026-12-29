"""The replay on real accounts. Skipped unless requirements-research.txt is installed."""

from datetime import date

import pytest

np = pytest.importorskip("numpy")
pytest.importorskip("pandas")

from app.models import Budget, PlannedBill  # noqa: E402
from app.services.money_overview import Entry, summarize  # noqa: E402
from scripts import benchmark_real as real  # noqa: E402


def account(months=14, future=None):
    """Pay of 10,000 on the 10th, a bill of 3,000 on the 5th, 1,000 spent on the 20th."""
    rows = []
    for n in range(months):
        month = np.datetime64("1996-01") + np.timedelta64(n, "M")
        for day, amount in ((5, -3000.0), (10, 10000.0), (20, -1000.0 - n)):
            when = real.on_day(month, day)
            if future is not None and when > future:
                amount *= 0.37
            rows.append((when, amount))
    rows.sort()
    days = np.array([r[0] for r in rows], dtype="datetime64[D]")
    return 7, days, np.array([r[1] for r in rows]), np.zeros(len(rows), dtype=bool)


def test_changing_the_future_changes_nothing_that_was_known():
    rows = real.replay(account())
    assert rows
    for row in rows:
        again = next(r for r in real.replay(account(future=row["day"])) if r["day"] == row["day"])
        outcome = {"dip", "pay_missed"}
        assert {k: v for k, v in row.items() if k not in outcome} == {
            k: v for k, v in again.items() if k not in outcome
        }


def test_need_is_the_deepest_dip_before_the_next_pay():
    for row in real.replay(account()):
        day = int(str(row["day"])[8:])
        # The bill of the 5th comes before pay on the 10th, so it is needed from the 10th on.
        assert row["bills_pay"] == (0 if 5 <= day < 10 else 3000)
        assert row["dip"] >= row["bills_pay"]


def test_an_uneven_income_is_not_called_pay():
    _, days, signed, interest = account()
    today = np.datetime64("1996-08-15")
    assert real.find_pay(days, signed, interest, today) == (10, 10000.0)
    june = (days >= np.datetime64("1996-06-01")) & (days < np.datetime64("1996-07-01")) & (signed > 0)
    assert real.find_pay(days, np.where(june, signed * 3, signed), interest, today) is None


def test_overdue_and_short_months():
    paid = np.datetime64("1997-01-31")
    assert real.due([(500.0, 31, paid)], np.datetime64("1997-02-27")) == 0
    assert real.due([(500.0, 31, paid)], np.datetime64("1997-02-28")) == 500
    assert real.due([(500.0, 31, paid)], np.datetime64("1997-03-31")) == 1000


def test_arqau_today_is_the_formula_of_the_product():
    pd = pytest.importorskip("pandas")
    row = pd.DataFrame([{"bills_month": 3000.0, "everyday": 5000.0, "everyday_so_far": 1200.0}])
    kept = real.arqau_today(row)[0]
    overview = summarize(
        [Entry("income", 1_000_000, "pay", date(1998, 3, 1)), Entry("expense", 120_000, "everyday", date(1998, 3, 4))],
        [Budget(id="b", category="everyday", period="monthly", limit_minor=500_000)],
        date(1998, 3, 10),
        [PlannedBill(id="p", title="Rent", category="Rent", amount_minor=300_000, due_date=date(1998, 3, 25), repeats_monthly=True)],
    )
    assert overview.safe_to_spend_minor == (10_000 - 1_200 - kept) * 100


def test_halves_do_not_overlap_and_the_score_is_the_quantile_loss():
    assert {real.held_out(a) for a in range(1, 200)} == {True, False}
    assert real.pinball(np.array([1.0]), np.array([0.0])) == pytest.approx(0.9)
    assert real.pinball(np.array([0.0]), np.array([1.0])) == pytest.approx(0.1)
