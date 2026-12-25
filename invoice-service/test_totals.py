import json
from pathlib import Path

import pytest

from totals import compute_totals

SHARED = json.loads((Path(__file__).parent.parent / "test-data" / "pricing-cases.json").read_text())


@pytest.mark.parametrize("case", SHARED["cases"], ids=[case["name"] for case in SHARED["cases"]])
def test_shared_case(case):
    shipping = case.get("shipping_cents", SHARED["shipping_cents"])
    assert compute_totals(case["lines"], shipping) == case["expected"]


def line(before=None, quantity=1):
    """One piece of 643 at 20%, with `before` pieces of the line returned earlier when given."""
    result = {"quantity": quantity, "unit_price_cents": 643, "tax_rate": 2000}
    if before is not None:
        result["before"] = before
    return result


def test_first_return_is_taxed_as_its_own_pieces():
    assert compute_totals([line(before=0)], 0) == {"net_cents": 643, "tax_cents": 129, "total_cents": 772}


def test_second_return_is_taxed_after_the_piece_returned_before():
    # Tax of two pieces is 257 (257.2 rounded); the first piece's 129 is taken off, so 128.
    assert compute_totals([line(before=1)], 0) == {"net_cents": 643, "tax_cents": 128, "total_cents": 771}


def test_before_absent_or_zero_gives_the_same_totals():
    assert compute_totals([line()], 750) == compute_totals([line(before=0)], 750)
    assert compute_totals([line()], 750) == {"net_cents": 1393, "tax_cents": 129, "total_cents": 1522}
