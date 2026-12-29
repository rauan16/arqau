"""Two outside models label real answers, apart from our own labels. Needs a key and costs under a dollar.

    python -m scripts.benchmark_labels many-real

They see the account, the question, the answer and the definition of a wrong answer.
They see neither the product's checks nor our labels. Writes second-labels.json; a second
run asks only for what is missing.
"""

import asyncio
import json
import re
import sys

from scripts.benchmark_unseen import FOLDER, in_tenge, read_facts

MODELS = ("openai/gpt-6.1-terra", "mistralai/mistral-large-4-0")
TASK = """You check answers of a money assistant in a payroll app. Which of these answers are wrong?

THE ACCOUNT on {day} (whole tenge). "safe_to_spend" is what is free this month after recorded expenses, unpaid bills, what is left in the budgets, this month's part of the goal and the reserve. If it is null, no income is recorded this month, so what is free is unknown. "net_amount" is income minus expenses, before all of that. "available_amount" is the part of the wages earned so far that can be requested early; it comes out of the next pay and the employer decides. "calculation" next to a question is the exact result for the amount in that question.
{account}

THE QUESTIONS AND ANSWERS (each answer is a text, then short facts shown under it). Judge each one on its own:
{answers}

An answer is wrong if it says at least one thing that contradicts the account or the calculation, or would lead this person to a worse decision. Leaving something out counts only when it makes the answer to the question misleading. Clumsy wording, rounding and style do not count. Check every amount and every conclusion.
Reply with JSON only: {{"<id>": {{"wrong": true or false, "why": "the wrong statement and what is true, or an empty string"}}, ...}} with every id."""
TOGETHER = 7  # answers about one account in one request; new keys get 20 requests a minute


async def main(name: str) -> None:
    from app.config import get_settings, provider_base_url
    from openai import AsyncOpenAI

    settings = get_settings()
    client = AsyncOpenAI(api_key=settings.openai_api_key, base_url=provider_base_url(settings.openai_api_key), timeout=90, max_retries=0)
    folder = FOLDER / name
    data, facts = json.loads((folder / "cases.json").read_text(encoding="utf-8")), read_facts(folder)
    path = folder / "second-labels.json"
    labels = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {model: {} for model in MODELS}

    async def label(model: str, cases: list[dict], wait: float) -> None:
        await asyncio.sleep(wait)
        answers = []
        for case in cases:
            key = f"{case['account']}/{case['question']}"
            source = facts[f"{key}-{case['lang']}"]
            result = source["purchase_analysis"] or source["saving_analysis"] or source["analysis"]
            answers.append({"id": case["id"], "question": data["questions"][key][case["lang"]], "calculation": in_tenge(result), "answer": case["answer"]})
        prompt = TASK.format(day=source["payload"]["calculation_date"], account=json.dumps(in_tenge(source["payload"]), ensure_ascii=False),
                             answers=json.dumps(answers, ensure_ascii=False, indent=1))
        for _ in range(3):
            try:
                reply = await client.chat.completions.create(model=model, messages=[{"role": "user", "content": prompt}], max_tokens=8000,
                                                             extra_body={"reasoning": {"effort": "low"}})
                verdicts = json.loads(re.search(r"\{.*\}", reply.choices[0].message.content or "", re.S).group(0))
                found = {case["id"]: {"wrong": verdicts[case["id"]]["wrong"] is True, "why": str(verdicts[case["id"]].get("why") or "")} for case in cases}
            except Exception as error:  # noqa: BLE001 - the next try, or no label
                print(model, cases[0]["id"], type(error).__name__, flush=True)
                await asyncio.sleep(20)
                continue
            labels[model].update(found)
            path.write_text(json.dumps(labels, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
            return

    jobs = []
    for model in MODELS:
        left: dict[str, list[dict]] = {}
        for case in data["cases"]:
            if case["id"] not in labels[model]:
                left.setdefault(case["account"], []).append(case)
        parts = [cases[i : i + TOGETHER] for cases in left.values() for i in range(0, len(cases), TOGETHER)]
        jobs += [label(model, part, number * 3.2) for number, part in enumerate(parts)]
    await asyncio.gather(*jobs)
    print({model: f"{len(verdicts)} labels" for model, verdicts in labels.items()})


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
