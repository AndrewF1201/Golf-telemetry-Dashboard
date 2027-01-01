import pandas as pd

from backend.yardages import _miss, club_yardages


def history(*days):
    """history(("2026-12-01", [150] * 6), ...) -> shot rows for one club."""
    return pd.DataFrame([
        {"date": date, "session_id": "Tue 9:00 AM", "club": "7i", "carry_yds": carry, "total_yds": carry + 10, "offline_yds": 0}
        for date, carries in days for carry in carries
    ])


def change(*days):
    return club_yardages(history(*days))[0]["change"]


def test_clear_gain_is_reported():
    result = change(("2026-12-01", [150] * 6), ("2026-12-08", [160] * 8))
    assert (result["from"], result["to"]) == (150, 156)


def test_clear_loss_is_reported():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [140] * 8))["to"] == 144


def test_small_change_is_ignored():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [151] * 8)) is None


def test_too_few_new_shots_is_ignored():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [170] * 4)) is None


def test_mixed_new_shots_are_ignored():
    assert change(("2026-12-01", [150] * 5), ("2026-12-08", [140] * 4 + [165] * 6)) is None


def test_mishits_do_not_lower_the_number():
    entry = club_yardages(history(("2026-12-01", [150] * 8 + [40, 60])))[0]
    assert entry["number"] == 150


def test_two_yards_counts_for_irons():
    assert change(("2026-12-01", [150] * 6), ("2026-12-08", [152] * 20))["to"] == 152


def test_woods_and_hybrids_use_total_and_irons_use_carry():
    shots = history(("2026-12-01", [200] * 6))
    for club, measure, number in [("3W", "total", 210), ("QI4D", "total", 210), ("Paradym 4H", "total", 210), ("52W", "carry", 200), ("7i", "carry", 200)]:
        entry = club_yardages(shots.assign(club=club))[0]
        assert (entry["measure"], entry["number"]) == (measure, number)


def test_average_and_range():
    entry = club_yardages(history(("2026-12-01", [140, 150, 160, 162])))[0]
    assert (entry["number"], entry["low"], entry["high"]) == (153, 140, 162)


def test_safe_carry_is_reached_by_most_shots():
    carries = [140, 150, 152, 154, 156, 158, 160, 162]
    entry = club_yardages(history(("2026-12-01", carries)))[0]
    assert sum(c >= entry["safe_carry"] for c in carries) >= 0.75 * len(carries)


def test_miss_side_needs_a_clear_pattern():
    def shots(offline):
        return pd.DataFrame({"offline_yds": offline})

    assert _miss(shots([8, 10, 12, -2, 9])) == {"side": "right", "yards": 9}
    assert _miss(shots([-7, -9, -6, 1, -8])) == {"side": "left", "yards": 7}
    assert _miss(shots([2, -3, 4, 1, -1])) is None
    assert _miss(shots([20, 22, -18, -25])) is None
