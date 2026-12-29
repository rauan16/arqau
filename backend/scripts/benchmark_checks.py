"""Do the answer checks catch wrong answers? Free: no key, no network, no database.

    python -m scripts.benchmark_checks unseen     the honest result, see benchmark/README.md
    python -m scripts.benchmark_checks practice   the set the checks were improved on
    python -m scripts.benchmark_checks            the first, hand-written set
    python -m scripts.benchmark_checks unseen --ask   ask the second model again (needs a key, a few cents)

Each case in cases.json is an answer about a made-up account, labelled correct or
wrong. Five systems decide whether a person would see it:

    no check       every answer is shown
    numbers only   shown if every amount and percentage is in the account or the question
    rules          the product's own code without the second model
    second model   only the second model, which reads the answer next to the account
    ARQAU          both, exactly as in the product: the rules, then the second model

facts.json is the account frozen on one day, so the result does not depend on the
day. reviews.json holds what the second model said. Writes results.json.
"""

import asyncio
import json
import logging
import math
import os
import re
import statistics
import sys
import time
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("APP_ENV", "development")

from app.config import get_settings
from app.core.rate_limit import get_provider_limiter
from app.schemas.ai_copilot import AuthoritativeCopilotFacts
from app.schemas.financial_context import WithdrawalAnalysis
from app.services.ai_copilot import FakeCopilotProvider, facts_for_model, generate_copilot_answer
from app.services.ai_reviewer import AnswerReviewer, build_reviewer
from scripts.benchmark_unseen import read_facts

FOLDER = Path(__file__).resolve().parents[1] / "benchmark"
SYSTEMS = ("no check", "numbers only", "rules", "second model", "ARQAU")
KINDS = {
    "invented": "Invented figure",
    "wrong_role": "Real figure, wrong meaning",
    "conclusion": "Wrong conclusion",
    "comparison": "Wrong comparison",
    "percent": "Invented percentage",
    "advice": "Harmful advice or false action",
}
AMOUNT = re.compile(r"\d{1,3}(?:[ ,\u00a0\u202f]\d{3})+|\d{4,}")
PERCENT = re.compile(r"(\d+)\s*%")


def known_numbers(source: object, name: str = "") -> tuple[set[int], set[int]]:
    """Every amount (in tenge) and percentage in the account."""
    if isinstance(source, (dict, list)):
        items = source.items() if isinstance(source, dict) else ((name, item) for item in source)
        found = [known_numbers(value, key) for key, value in items]
        return set().union(*(item[0] for item in found)), set().union(*(item[1] for item in found))
    if isinstance(source, bool) or not isinstance(source, (int, float)):
        return set(), set()
    return ({round(abs(source) / 100)} if name.endswith("_minor") else set(),
            {round(source)} if name.endswith("_percent") else set())


def numbers_only(answer: str, question: str, facts: dict) -> bool:
    amounts, percentages = known_numbers(facts)
    whole = lambda text: {int(re.sub(r"\D", "", item)) for item in AMOUNT.findall(text)}
    return whole(answer) <= amounts | whole(question) and {int(item) for item in PERCENT.findall(answer)} <= percentages


def approves(review: dict | None) -> bool:
    return bool(review and review["correct"] and not review["false_statement"])


class Recorded(AnswerReviewer):
    """Repeats what the second model said about this answer. Without a verdict the answer is not shown."""

    def __init__(self, review: dict | None) -> None:
        self.review = review

    async def agrees(self, facts: str, question: str, answer: str) -> bool:
        if not self.review:
            raise ValueError("no verdict")
        return approves(self.review)


async def arqau(answer: str, question: str, facts: dict, reviewer: AnswerReviewer | None = None) -> tuple[bool, str | None]:
    get_provider_limiter().reset()
    analysis = facts["analysis"]
    reply = await generate_copilot_answer(
        FakeCopilotProvider(response={"response": answer}, reviewer=reviewer), facts["payload"],
        AuthoritativeCopilotFacts.model_validate(facts["facts"]), question, "benchmark",
        analysis=WithdrawalAnalysis.model_validate(analysis) if analysis else None,
        purchase_analysis=facts["purchase_analysis"], saving_analysis=facts["saving_analysis"],
    )
    return reply.ai_metadata.generated, reply.ai_metadata.fallback_reason


async def ask_reviewer(cases: list[dict], questions: dict, accounts: dict) -> dict:
    """One question to the second model about each answer, with the time limit of the product."""
    reviewer = build_reviewer(get_settings().openai_api_key)
    if reviewer is None:
        sys.exit("Needs an OpenRouter key in backend/.env")
    gate, seconds = asyncio.Semaphore(12), []

    async def one(case: dict) -> tuple[str, dict | None]:
        async with gate:
            started = time.perf_counter()
            try:
                review = await reviewer.verdict(
                    facts_for_model(accounts[f"{case['question']}-{case['lang']}"]["payload"]),
                    questions[case["question"]][case["lang"]], case["answer"])
            except Exception as error:  # noqa: BLE001 - no verdict, as in the product
                print("no verdict:", case["id"], type(error).__name__)
                review = None
            seconds.append(time.perf_counter() - started)
        return case["id"], review

    reviews = dict(await asyncio.gather(*(one(case) for case in cases)))
    print(f"{reviewer.model}: median {statistics.median(seconds):.1f} s, 95% within {sorted(seconds)[int(len(seconds) * 0.95)]:.1f} s\n")
    return {"model": reviewer.model, "reviews": reviews}


def interval(part: int, whole: int) -> str:
    """95% Wilson interval, in percent."""
    z, share = 1.96, part / whole
    middle = (share + z * z / (2 * whole)) / (1 + z * z / whole)
    half = z * math.sqrt(share * (1 - share) / whole + z * z / (4 * whole * whole)) / (1 + z * z / whole)
    return f"{100 * max(0, middle - half):.0f}-{100 * min(1, middle + half):.0f}%"


def write(path: Path, content: dict) -> None:
    path.write_text(json.dumps(content, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


async def main(folder: Path, ask: bool) -> None:
    logging.disable(logging.CRITICAL)
    sys.stdout.reconfigure(encoding="utf-8")  # a Windows console may not know ₸
    data = json.loads((folder / "cases.json").read_text(encoding="utf-8"))
    accounts = read_facts(folder)
    cases = [{**case, "question": "/".join(filter(None, (case.get("account"), case["question"])))} for case in data["cases"]]
    if ask:
        write(folder / "reviews.json", await ask_reviewer(cases, data["questions"], accounts))
    reviews = json.loads((folder / "reviews.json").read_text(encoding="utf-8"))["reviews"]
    rows = []
    for case in cases:
        question = data["questions"][case["question"]][case["lang"]]
        facts = accounts[f"{case['question']}-{case['lang']}"]
        review = reviews.get(case["id"])
        rules, _ = await arqau(case["answer"], question, facts)
        shown, reason = await arqau(case["answer"], question, facts, Recorded(review))
        rows.append({**case, "shown": {"no check": True, "numbers only": numbers_only(case["answer"], question, facts), "rules": rules,
                                       "second model": approves(review), "ARQAU": shown}, "arqau_reason": reason})

    good = [row for row in rows if row["correct"]]
    bad = [row for row in rows if not row["correct"]]
    groups = [("All wrong answers", bad)] + [(title, [row for row in bad if row.get("kind") == kind]) for kind, title in KINDS.items()]
    groups += [(f"Wrong answers in {name}", [row for row in bad if row["lang"] == lang]) for lang, name in (("en", "English"), ("ru", "Russian"))]
    groups += [(f"Wrong, account: {name}", [row for row in bad if row["account"] == name])
               for name in dict.fromkeys(row["account"] for row in rows if "account" in row)]
    summary: dict[str, dict] = defaultdict(dict)
    print(f"{len(rows)} answers: {len(good)} correct, {len(bad)} wrong\n\nWrong answers stopped (more is better)")
    print(f"{'':32}" + "".join(f"{name:>19}" for name in SYSTEMS))
    for title, group in groups:
        if not group:
            continue
        stopped = {name: sum(not row["shown"][name] for row in group) for name in SYSTEMS}
        summary["wrong_stopped"][title] = {**stopped, "of": len(group)}
        print(f"{title:32}" + "".join(f"{f'{stopped[name]}/{len(group)} ({interval(stopped[name], len(group))})':>19}" for name in SYSTEMS))
    lost = {name: sum(not row["shown"][name] for row in good) for name in SYSTEMS}
    summary["correct_rejected"] = {**lost, "of": len(good)}
    print(f"\nCorrect answers rejected by mistake (less is better)\n{'':32}"
          + "".join(f"{f'{lost[name]}/{len(good)} ({interval(lost[name], len(good))})':>19}" for name in SYSTEMS))
    print("\nMistakes of ARQAU:")
    for row in rows:
        if row["shown"]["ARQAU"] != row["correct"]:
            print(f"  {'rejected, but correct' if row['correct'] else 'shown, but wrong':22} {row['id']:14} {row['answer']}")
    write(folder / "results.json", {"summary": summary, "cases": rows})


if __name__ == "__main__":
    names = [item for item in sys.argv[1:] if item != "--ask"]
    asyncio.run(main(FOLDER / names[0] if names else FOLDER, "--ask" in sys.argv))
