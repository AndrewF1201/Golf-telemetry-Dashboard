import pandas as pd
import pytest

from backend.goals import analyze_goal


def shots():
    rows = []
    for i in range(12):
        good = i >= 9
        rows.append({
            "date": "2026-12-01", "session_id": "Tue 9:00 AM", "club": "7i",
            "carry_yds": 160 if good else 150, "total_yds": 168 if good else 158,
            "ball_speed_mph": 112 if good else 106, "club_speed_mph": 82,
            "launch_deg": 18, "spin_rpm": 6500,
        })
    return pd.DataFrame(rows)


def test_goal_already_met():
    result = analyze_goal(shots(), "7i", 145)
    assert result["gap"] < 0 and "already" in result["tips"][-1]


def test_gap_is_explained_by_strike_and_speed():
    result = analyze_goal(shots(), "7i", 180)
    text = " ".join(result["tips"])
    assert (result["current"], result["gap"], result["measure"]) == (152, 28, "carry")
    assert "Strike" in text and "Speed" in text and "long-term" in text


def test_unknown_club():
    with pytest.raises(ValueError):
        analyze_goal(shots(), "9i", 150)
