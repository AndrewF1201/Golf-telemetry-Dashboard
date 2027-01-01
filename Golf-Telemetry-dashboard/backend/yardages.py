"""Stock carry number per club, and whether the newest practice day changes it.

Always uses the full shot history, whatever the dashboard's filters show.
"""
import pandas as pd

SOLID_SHARE = 0.8       # below 80% of a club's good carry counts as a mishit
RECENT_SHOTS = 20       # the number reflects your latest solid shots
MIN_BEFORE = 5          # solid shots needed to have an old number
MIN_NEW = 5             # solid shots needed on the newest day
MIN_CHANGE_YDS = 4
MIN_AGREEMENT = 0.7     # share of new shots that must be past the old number


def _number(shots: pd.DataFrame) -> int:
    return int(round(shots["carry_yds"].tail(RECENT_SHOTS).median()))


def club_yardages(df: pd.DataFrame) -> list[dict]:
    """One entry per club: play number, solid shot count and any justified change."""
    if df.empty:
        return []
    df = df.assign(
        day=pd.to_datetime(df["date"], errors="coerce"),
        time=pd.to_datetime(df["session_id"], format="%a %I:%M %p", errors="coerce"),
    ).sort_values(["day", "time"], kind="stable")
    newest = df["day"].max()

    results = []
    for club, shots in df.groupby("club", sort=False):
        solid = shots[shots["carry_yds"] >= SOLID_SHARE * shots["carry_yds"].quantile(0.75)]
        before = solid[solid["day"] < newest]
        new = solid[solid["day"] == newest]
        entry = {"club": str(club), "number": _number(solid), "solid_shots": len(solid), "change": None}

        if len(before) >= MIN_BEFORE and len(new) >= MIN_NEW:
            old, now = _number(before), entry["number"]
            diff = now - old
            agree = ((new["carry_yds"] - old) * diff > 0).mean()
            if abs(diff) >= MIN_CHANGE_YDS and agree >= MIN_AGREEMENT:
                entry["change"] = {"from": old, "to": now, "date": newest.strftime("%Y-%m-%d"), "shots": len(new)}
        results.append(entry)
    return results
