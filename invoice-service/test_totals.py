import json
from pathlib import Path

import pytest

from totals import compute_totals

SHARED = json.loads((Path(__file__).parent.parent / "test-data" / "pricing-cases.json").read_text())


@pytest.mark.parametrize("case", SHARED["cases"], ids=[case["name"] for case in SHARED["cases"]])
def test_shared_case(case):
    assert compute_totals(case["lines"], SHARED["shipping_cents"]) == case["expected"]
