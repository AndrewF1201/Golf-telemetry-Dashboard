"""Stock carry number per club, and whether the newest practice day changes it.

Always uses the full shot history, whatever the dashboard's filters show.
"""
import re

import pandas as pd

SOLID_SHARE = 0.8       # below 80% of a club's good carry counts as a mishit
RECENT_SHOTS = 20       # the number reflects your latest solid shots
MIN_BEFORE = 5          # solid shots needed to have an old number
MIN_NEW = 5             # solid shots needed on the newest day
# Driver, woods and hybrids are tracked by total distance; everything else by carry
MIN_CHANGE_YDS = {"total_yds": 3, "carry_yds": 2}
TOTAL_NAME = re.compile(r"driver|wood|hybrid|rescue|\bDR\b|\b(?:[1-9]|1[01])\s?W\b|\b[1-7]\s?(?:H|HY)\b", re.I)
# Names that don't say what kind of club they are
OTHER_TOTAL = {"QI4D"}
MIN_AGREEMENT = 0.7     # share of new shots that must be past the old number
MIN_MISS_YDS = 5        # a typical finish closer to the line than this is not worth aiming off
MIN_MISS_SHARE = 0.6    # share of shots that must finish on the same side


def distance_column(club: str, shots: pd.DataFrame) -> str:
    # FlightScope uploads also record a generic type such as "Driver" or "5 Wood"
    kinds = shots["club_type"].dropna().astype(str).tolist() if "club_type" in shots else []
    uses_total = club in OTHER_TOTAL or any(TOTAL_NAME.search(text) for text in [club, *kinds])
    return "total_yds" if uses_total else "carry_yds"


def _number(shots: pd.DataFrame, column: str) -> int:
    return int(round(shots[column].tail(RECENT_SHOTS).mean()))


def solid_shots(shots: pd.DataFrame) -> pd.DataFrame:
    """Drop mishits. Judged on carry, since a topped shot can still roll a long way."""
    return shots[shots["carry_yds"] >= SOLID_SHARE * shots["carry_yds"].quantile(0.75)]


def _safe_carry(shots: pd.DataFrame) -> int:
    """A carry that 3 of every 4 recent solid shots reached, for clearing hazards."""
    return int(shots["carry_yds"].tail(RECENT_SHOTS).quantile(0.25))


def _range(shots: pd.DataFrame, column: str) -> dict:
    """Lowest and farthest of the same shots the average comes from."""
    recent = shots[column].tail(RECENT_SHOTS)
    return {"low": int(round(recent.min())), "high": int(round(recent.max()))}


def _miss(shots: pd.DataFrame) -> dict | None:
    """The side recent solid shots usually finish, or None when there is no clear one."""
    offline = shots["offline_yds"].tail(RECENT_SHOTS)
    typical = offline.median()
    if abs(typical) < MIN_MISS_YDS:
        return None
    share = (offline * typical > 0).mean()
    if share < MIN_MISS_SHARE:
        return None
    return {"side": "right" if typical > 0 else "left", "yards": int(round(abs(typical)))}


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
        column = distance_column(str(club), shots)
        solid = solid_shots(shots)
        before = solid[solid["day"] < newest]
        new = solid[solid["day"] == newest]
        entry = {"club": str(club), "number": _number(solid, column), "measure": column.removesuffix("_yds"), "solid_shots": len(solid), "change": None,
                 "carry": _number(solid, "carry_yds"), "total": _number(solid, "total_yds"), **_range(solid, column), "safe_carry": _safe_carry(solid), "miss": _miss(solid)}

        if len(before) >= MIN_BEFORE and len(new) >= MIN_NEW:
            old, now = _number(before, column), entry["number"]
            diff = now - old
            agree = ((new[column] - old) * diff > 0).mean()
            if abs(diff) >= MIN_CHANGE_YDS[column] and agree >= MIN_AGREEMENT:
                entry["change"] = {"from": old, "to": now, "date": newest.strftime("%Y-%m-%d"), "shots": len(new)}
        results.append(entry)
    return results
