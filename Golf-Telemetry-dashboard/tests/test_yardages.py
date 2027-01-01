import pandas as pd

from backend.yardages import club_yardages


def history(*days):
    """history(("2026-12-01", [150] * 6), ...) -> shot rows for one club."""
    return pd.DataFrame([
        {"date": date, "session_id": "Tue 9:00 AM", "club": "7i", "carry_yds": carry}
        for date, carries in days for carry in carries
    ])


def change(*days):
    return club_yardages(history(*days))[0]["change"]


def test_clear_gain_is_reported():
    result = change(("2026-12-01", [150] * 6), ("2026-12-08", [160] * 8))
    assert (result["from"], result["to"]) == (150, 160)


def test_clear_loss_is_reported():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [140] * 8))["to"] == 140


def test_small_change_is_ignored():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [152] * 8)) is None


def test_too_few_new_shots_is_ignored():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [170] * 4)) is None


def test_mixed_new_shots_are_ignored():
    assert change(("2026-12-01", [150] * 5), ("2026-12-08", [140] * 4 + [165] * 6)) is None


def test_mishits_do_not_lower_the_number():
    entry = club_yardages(history(("2026-12-01", [150] * 8 + [40, 60])))[0]
    assert entry["number"] == 150
