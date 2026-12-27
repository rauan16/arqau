"""Do the answer checks catch wrong answers? Free: no key, no network, no database.

    python -m scripts.benchmark_checks

Each case in benchmark/cases.json is an answer a language model could give about
the sample account, labelled correct or wrong. Three systems decide whether a
person would see it:

    no check       every answer is shown
    numbers only   shown if every amount and percentage is in the account or the question
    ARQAU          the product's own code, exactly as it runs after the model replies

benchmark/facts.json is the account frozen on 27 December 2026, so the result does
not depend on the day. Writes benchmark/results.json.
"""

import asyncio
import json
import logging
import math
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("APP_ENV", "development")

from app.core.rate_limit import get_provider_limiter
from app.schemas.ai_copilot import AuthoritativeCopilotFacts
from app.schemas.financial_context import WithdrawalAnalysis
from app.services.ai_copilot import (
    FakeCopilotProvider,
    generate_copilot_answer,
)

FOLDER = Path(__file__).resolve().parents[1] / "benchmark"
SYSTEMS = ("no check", "numbers only", "ARQAU")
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


async def arqau(answer: str, question: str, facts: dict) -> tuple[bool, str | None]:
    get_provider_limiter().reset()
    analysis = facts["analysis"]
    reply = await generate_copilot_answer(
        FakeCopilotProvider(response={"response": answer}), facts["payload"],
        AuthoritativeCopilotFacts.model_validate(facts["facts"]), question, "benchmark",
        analysis=WithdrawalAnalysis.model_validate(analysis) if analysis else None,
        purchase_analysis=facts["purchase_analysis"], saving_analysis=facts["saving_analysis"],
    )
    return reply.ai_metadata.generated, reply.ai_metadata.fallback_reason


def interval(part: int, whole: int) -> str:
    """95% Wilson interval, in percent."""
    z, share = 1.96, part / whole
    middle = (share + z * z / (2 * whole)) / (1 + z * z / whole)
    half = z * math.sqrt(share * (1 - share) / whole + z * z / (4 * whole * whole)) / (1 + z * z / whole)
    return f"{100 * max(0, middle - half):.0f}-{100 * min(1, middle + half):.0f}%"


async def main() -> None:
    logging.disable(logging.CRITICAL)
    sys.stdout.reconfigure(encoding="utf-8")  # a Windows console may not know ₸
    data = json.loads((FOLDER / "cases.json").read_text(encoding="utf-8"))
    accounts = json.loads((FOLDER / "facts.json").read_text(encoding="utf-8"))
    rows = []
    for case in data["cases"]:
        question = data["questions"][case["question"]][case["lang"]]
        facts = accounts[f"{case['question']}-{case['lang']}"]
        shown, reason = await arqau(case["answer"], question, facts)
        rows.append({**case, "shown": {"no check": True, "numbers only": numbers_only(case["answer"], question, facts),
                                       "ARQAU": shown}, "arqau_reason": reason})

    good = [row for row in rows if row["correct"]]
    bad = [row for row in rows if not row["correct"]]
    groups = [("All wrong answers", bad)] + [(title, [row for row in bad if row["kind"] == kind]) for kind, title in KINDS.items()]
    groups += [(f"Wrong answers in {name}", [row for row in bad if row["lang"] == lang]) for lang, name in (("en", "English"), ("ru", "Russian"))]
    summary: dict[str, dict] = defaultdict(dict)
    print(f"{len(rows)} answers: {len(good)} correct, {len(bad)} wrong\n\nWrong answers stopped (more is better)")
    print(f"{'':34}" + "".join(f"{name:>22}" for name in SYSTEMS))
    for title, group in groups:
        stopped = {name: sum(not row["shown"][name] for row in group) for name in SYSTEMS}
        summary["wrong_stopped"][title] = {**stopped, "of": len(group)}
        print(f"{title:34}" + "".join(f"{f'{stopped[name]}/{len(group)} ({interval(stopped[name], len(group))})':>22}" for name in SYSTEMS))
    lost = {name: sum(not row["shown"][name] for row in good) for name in SYSTEMS}
    summary["correct_rejected"] = {**lost, "of": len(good)}
    print(f"\nCorrect answers rejected by mistake (less is better)\n{'':34}"
          + "".join(f"{f'{lost[name]}/{len(good)} ({interval(lost[name], len(good))})':>22}" for name in SYSTEMS))
    print("\nMistakes of ARQAU:")
    for row in rows:
        if row["shown"]["ARQAU"] != row["correct"]:
            print(f"  {'rejected, but correct' if row['correct'] else 'shown, but wrong':22} {row['id']:14} {row['answer']}")
    (FOLDER / "results.json").write_text(
        json.dumps({"summary": summary, "cases": rows}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    asyncio.run(main())
