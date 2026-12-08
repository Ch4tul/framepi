"""Billing arithmetic."""
from decimal import Decimal, ROUND_HALF_EVEN


def round_cents(x: Decimal) -> Decimal:
    return x.quantize(Decimal("0.01"), rounding=ROUND_HALF_EVEN)


def fmt_brl(x: Decimal) -> str:
    return f"R$ {round_cents(x):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
