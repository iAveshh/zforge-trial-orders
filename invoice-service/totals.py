"""Invoice totals. Money is whole cents, tax rates are basis points (2000 = 20%)."""

from decimal import ROUND_HALF_UP, Decimal


def line_tax_cents(line):
    """The tax of one line, rounded half up."""
    net = Decimal(line["quantity"]) * Decimal(line["unit_price_cents"])
    tax = net * Decimal(line["tax_rate"]) / Decimal(10_000)
    return int(tax.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def compute_totals(lines, shipping_cents):
    """Each line's tax is rounded before the lines are added. Shipping has no tax."""
    net = shipping_cents + sum(line["quantity"] * line["unit_price_cents"] for line in lines)
    tax = sum(line_tax_cents(line) for line in lines)
    return {"net_cents": net, "tax_cents": tax, "total_cents": net + tax}
