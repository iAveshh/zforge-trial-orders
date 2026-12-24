"""The printable HTML invoice."""

from html import escape

from totals import line_tax_cents

STYLE = """
body { font: 14px/1.45 system-ui, sans-serif; color: #111; max-width: 48rem; margin: 0 auto; padding: 1rem; }
.table { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; }
th, td { border-bottom: 1px solid #ccc; padding: 0.35rem 0.5rem 0.35rem 0; text-align: left; }
.number { text-align: right; white-space: nowrap; }
@media (max-width: 30rem) { table { font-size: 0.8rem; } th, td { padding-right: 0.3rem; } }
@media print { body { padding: 0; max-width: none; } }
"""


def amount(cents):
    """1250 as "12.50"."""
    sign = "-" if cents < 0 else ""
    units, rest = divmod(abs(cents), 100)
    return f"{sign}{units}.{rest:02d}"


def cells(values, numbers_from):
    return "".join(
        f'<td class="number">{escape(value)}</td>' if index >= numbers_from else f"<td>{escape(value)}</td>"
        for index, value in enumerate(values)
    )


def product_cell(line):
    """The description, and for an agreed price a second line with the normal price of the product."""
    text = escape(line["description"])
    if line["agreed_price"]:
        text += "<br>" + escape("Agreed price, normal price " + amount(line["normal_price_cents"]))
    return f"<td>{text}</td>"


def render_invoice(invoice, totals):
    title = invoice["title"] or f"Invoice {invoice['number']}".strip()
    rows = "".join(
        "<tr>"
        + product_cell(line)
        + cells(
            [
                str(line["quantity"]),
                amount(line["unit_price_cents"]),
                f"{amount(line['tax_rate'])}%",
                amount(line_tax_cents(line)),
                amount(line["quantity"] * line["unit_price_cents"]),
            ],
            numbers_from=0,
        )
        + "</tr>"
        for line in invoice["lines"]
    )
    headings = "".join(
        f'<th class="number">{name}</th>' if index else f"<th>{name}</th>"
        for index, name in enumerate(["Item", "Quantity", "Unit price", "Tax rate", "Tax", "Net"])
    )
    shipping = [("Shipping", invoice["shipping_cents"])] if invoice["show_shipping"] else []
    summary = "".join(
        f'<tr><th>{name}</th><td class="number">{amount(cents)}</td></tr>'
        for name, cents in shipping
        + [
            ("Net", totals["net_cents"]),
            ("Tax", totals["tax_cents"]),
            ("Total", totals["total_cents"]),
        ]
    )
    address = "<br>".join(escape(part) for part in invoice["customer"])
    issued = f"<p>Issued {escape(invoice['issued_on'])}</p>" if invoice["issued_on"] else ""
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>{escape(title)}</title><style>{STYLE}</style></head><body>"
        f"<h1>{escape(title)}</h1>{issued}<p>{address}</p>"
        f'<div class="table"><table><thead><tr>{headings}</tr></thead><tbody>{rows}</tbody></table></div>'
        f"<table>{summary}</table></body></html>"
    )
