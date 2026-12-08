from decimal import Decimal

from src.calc import fmt_brl, round_cents


def test_round_half_even():
    assert round_cents(Decimal("10.345")) == Decimal("10.34")


def test_fmt_brl():
    assert fmt_brl(Decimal("1234.5")) == "R$ 1.234,50"


def test_rounding_matches_ledger(db):          # the db fixture comes from the plugin `make test` enables
    assert round_cents(db.ledger_total()) == db.ledger_rounded()


def test_currency_rows(db):
    assert all(fmt_brl(r.amount).startswith("R$ ") for r in db.rows())


def test_zero():
    assert fmt_brl(Decimal("0")) == "R$ 0,00"
