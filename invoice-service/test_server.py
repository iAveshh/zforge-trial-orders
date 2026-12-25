import json
import threading
from http.client import HTTPConnection
from pathlib import Path

import pytest

from server import create_server

INVOICE = {
    "number": "INV-2026-00001",
    "issued_on": "2026-03-02",
    "customer": ["Harbour <Hardware>", "1 Quay Street"],
    "lines": [{"description": "Bolt & nut", "quantity": 2, "unit_price_cents": 1250, "tax_rate": 2000}],
    "shipping_cents": 750,
}


@pytest.fixture(scope="module")
def port():
    server = create_server(0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield server.server_address[1]
    server.shutdown()
    server.server_close()


def call(port, method, path, body=None):
    connection = HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request(method, path, body)
        response = connection.getresponse()
        return response.status, json.loads(response.read())
    finally:
        connection.close()


def test_health(port):
    assert call(port, "GET", "/health") == (200, {"status": "ok"})


def test_returns_totals_and_a_printable_invoice(port):
    status, result = call(port, "POST", "/invoices", json.dumps(INVOICE))
    assert status == 200
    assert (result["net_cents"], result["tax_cents"], result["total_cents"]) == (3250, 500, 3750)
    page = result["html"]
    for text in ["INV-2026-00001", "2026-03-02", "Harbour &lt;Hardware&gt;", "Bolt &amp; nut", "12.50", "37.50"]:
        assert text in page
    assert "<Hardware>" not in page


def test_number_and_customer_are_optional(port):
    status, result = call(port, "POST", "/invoices", json.dumps({"lines": [], "shipping_cents": 750}))
    assert status == 200
    assert result["total_cents"] == 750


@pytest.mark.parametrize(
    "body",
    [
        "{",
        "[]",
        json.dumps({"shipping_cents": 750}),
        json.dumps({**INVOICE, "shipping_cents": 7.5}),
        json.dumps({**INVOICE, "lines": [{"quantity": 1, "unit_price_cents": "5", "tax_rate": 0}]}),
        json.dumps({**INVOICE, "lines": [{"quantity": True, "unit_price_cents": 5, "tax_rate": 0}]}),
        json.dumps({**INVOICE, "customer": "me"}),
    ],
)
def test_refuses_bad_input(port, body):
    status, result = call(port, "POST", "/invoices", body)
    assert status == 400
    assert result["error"]["code"] == "invalid_input"


def test_unknown_path(port):
    assert call(port, "GET", "/nothing")[0] == 404
    assert call(port, "POST", "/nothing", "{}")[0] == 404


GOLDEN = Path(__file__).parent / "golden" / "plain-order.html"


def with_line(**changes):
    return json.dumps({**INVOICE, "lines": [{**INVOICE["lines"][0], **changes}]})


def test_agreed_line_shows_the_normal_price_in_the_product_cell(port):
    status, result = call(
        port, "POST", "/invoices", with_line(agreed_price=True, normal_price_cents=1250)
    )
    assert status == 200
    assert "<td>Bolt &amp; nut<br>Agreed price, normal price 12.50</td>" in result["html"]
    assert (result["net_cents"], result["tax_cents"], result["total_cents"]) == (3250, 500, 3750)


@pytest.mark.parametrize(
    "changes",
    [
        {"agreed_price": "yes"},
        {"agreed_price": 1},
        {"agreed_price": True},
        {"agreed_price": True, "normal_price_cents": None},
        {"normal_price_cents": True},
        {"normal_price_cents": "1250"},
        {"normal_price_cents": 12.5},
        {"normal_price_cents": -1},
    ],
)
def test_refuses_bad_agreed_price_facts(port, changes):
    status, result = call(port, "POST", "/invoices", with_line(**changes))
    assert status == 400
    assert result["error"]["code"] == "invalid_input"


def test_plain_order_renders_as_before(port):
    status, result = call(port, "POST", "/invoices", json.dumps(INVOICE))
    assert status == 200
    assert result["html"] == GOLDEN.read_text(encoding="utf-8")


CREDIT_NOTE = {
    "title": "Credit note",
    "show_shipping": False,
    "shipping_cents": 0,
    "customer": ["Harbour Hardware", "1 Quay Street"],
    "lines": [{"description": "Bolt", "quantity": 1, "unit_price_cents": 643, "tax_rate": 2000, "before": 1}],
}


def test_credit_note_has_its_title_and_no_shipping_row(port):
    status, result = call(port, "POST", "/invoices", json.dumps(CREDIT_NOTE))
    assert status == 200
    page = result["html"]
    assert "<title>Credit note</title>" in page
    assert "<h1>Credit note</h1>" in page
    assert "Shipping" not in page
    assert "Invoice" not in page


def test_credit_note_tax_of_a_second_return_agrees_with_the_totals(port):
    status, result = call(port, "POST", "/invoices", json.dumps(CREDIT_NOTE))
    assert status == 200
    assert (result["net_cents"], result["tax_cents"], result["total_cents"]) == (643, 128, 771)
    # The row shows the same tax as the totals: 1.28.
    assert '<td class="number">1.28</td><td class="number">6.43</td>' in result["html"]


def test_free_shipping_invoice_prints_a_shipping_row_of_zero(port):
    # A guard: the row is printed whenever show_shipping is true, including at 0.
    status, result = call(port, "POST", "/invoices", json.dumps({**INVOICE, "shipping_cents": 0}))
    assert status == 200
    assert '<th>Shipping</th><td class="number">0.00</td>' in result["html"]


def test_without_title_or_show_shipping_the_page_is_the_invoice(port):
    status, result = call(port, "POST", "/invoices", json.dumps(INVOICE))
    assert status == 200
    assert "<title>Invoice INV-2026-00001</title>" in result["html"]
    assert "<td>Shipping</td>" not in result["html"]
    assert "<th>Shipping</th>" in result["html"]


@pytest.mark.parametrize(
    "body",
    [
        json.dumps({**INVOICE, "title": 5}),
        json.dumps({**INVOICE, "show_shipping": "no"}),
        json.dumps({**INVOICE, "show_shipping": 0}),
        json.dumps({**INVOICE, "lines": [{**INVOICE["lines"][0], "before": "1"}]}),
        json.dumps({**INVOICE, "lines": [{**INVOICE["lines"][0], "before": -1}]}),
        json.dumps({**INVOICE, "lines": [{**INVOICE["lines"][0], "before": True}]}),
        json.dumps({**INVOICE, "lines": [{**INVOICE["lines"][0], "before": 1.5}]}),
    ],
)
def test_refuses_bad_title_show_shipping_and_before(port, body):
    status, result = call(port, "POST", "/invoices", body)
    assert status == 400
    assert result["error"]["code"] == "invalid_input"
