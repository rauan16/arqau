"""How much a person will probably still need before the next pay.

A small model of boosted trees, trained on real bank accounts and stored as JSON, so
the product needs no machine learning library. It answers in units of one month's pay
and aims to be enough in nine cases out of ten. Training and test:
scripts/benchmark_real.py and benchmark/real/README.md.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Mapping

MODEL_FILE = Path(__file__).with_name("reserve_model.json")


@lru_cache(maxsize=1)
def load_model() -> dict:
    return json.loads(MODEL_FILE.read_text(encoding="utf-8"))


def predict_need(features: Mapping[str, float], model: dict | None = None) -> float:
    """The need until the next pay, in months of pay. Never below zero.

    A leaf is a number. Any other node is [feature, threshold, left, right], and a
    value up to the threshold goes left.
    """
    model = model or load_model()
    values = [float(features[name]) for name in model["features"]]
    total = model["start"]
    for tree in model["trees"]:
        node = tree[0]
        while isinstance(node, list):
            node = tree[node[2] if values[node[0]] <= node[1] else node[3]]
        total += node
    return max(0.0, total)
