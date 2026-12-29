"""The stored model: plain Python, no machine learning library."""

import pytest

from app.services.reserve_model import load_model, predict_need


def test_walks_the_trees_and_never_goes_below_zero():
    model = {"features": ["a", "b"], "start": 1.0, "trees": [[[0, 5.0, 1, 2], 0.5, [1, 0.0, 3, 4], -0.25, -9.0]]}
    assert predict_need({"a": 5, "b": 0}, model) == 1.5  # equal goes left
    assert predict_need({"a": 6, "b": 0}, model) == 0.75
    assert predict_need({"a": 6, "b": 1}, model) == 0


def test_every_stored_tree_can_be_walked():
    model = load_model()
    for tree in model["trees"]:
        for position, node in enumerate(tree):
            if isinstance(node, list):
                feature, _, left, right = node
                assert 0 <= feature < len(model["features"])
                assert position < left < len(tree) and position < right < len(tree)


def test_a_missing_feature_is_an_error_not_a_guess():
    with pytest.raises(KeyError):
        predict_need({"ahead": 10})
