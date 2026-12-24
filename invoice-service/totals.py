"""Invoice totals. Money is whole cents, tax rates are basis points (2000 = 20%)."""

from decimal import ROUND_HALF_UP, Decimal


def _tax_of_pieces(pieces, line):
    """The tax of `pieces` pieces of the line, rounded half up."""
    net = Decimal(pieces) * Decimal(line["unit_price_cents"])
    tax = net * Decimal(line["tax_rate"]) / Decimal(10_000)
    return int(tax.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def line_tax_cents(line):
    """The tax of one line, rounded half up.

    `before` is the pieces of the same line returned earlier (a credit note). Its tax is taken
    off the tax of all the pieces, so the taxes of the returns of a line add up to the tax of
    the line's pieces. Without `before` the tax is that of the line's own quantity.
    """
    before = line.get("before", 0)
    return _tax_of_pieces(before + line["quantity"], line) - _tax_of_pieces(before, line)


def compute_totals(lines, shipping_cents):
    """Each line's tax is rounded before the lines are added. Shipping has no tax."""
    net = shipping_cents + sum(line["quantity"] * line["unit_price_cents"] for line in lines)
    tax = sum(line_tax_cents(line) for line in lines)
    return {"net_cents": net, "tax_cents": tax, "total_cents": net + tax}
