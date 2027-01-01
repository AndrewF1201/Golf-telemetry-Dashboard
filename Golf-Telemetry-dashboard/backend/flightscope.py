"""Convert a raw FlightScope (FS Golf) export into the dashboard's columns.

The export has no date or session column. The session comes from the file name
(for example "thursday__03_24_pm.csv") and the date is passed in by the user.
"""
import re
from pathlib import Path

import pandas as pd

COLUMNS = {
    "club": "club_type",
    "club name": "club",
    "Ball (mph)": "ball_speed_mph",
    "Club (mph)": "club_speed_mph",
    "Carry (yds)": "carry_yds",
    "Total (yds)": "total_yds",
    "Lateral (yds)": "offline_yds",
    "Launch V (°)": "launch_deg",
    "Spin (rpm)": "spin_rpm",
    "Height (ft)": "apex_ft",
}

FILE_NAME = re.compile(r"(mon|tue|wed|thu|fri|sat|sun)[a-z]*[\W_]+(\d{1,2})[\W_]+(\d{2})[\W_]*([ap]m)", re.I)


def is_flightscope(df: pd.DataFrame) -> bool:
    return {"club name", "Ball (mph)", "Shot"} <= set(df.columns)


def session_from_filename(filename: str) -> str:
    """'thursday__03_24_pm.csv' -> 'Thu 3:24 PM'; otherwise the file's own name."""
    match = FILE_NAME.search(filename)
    if not match:
        return Path(filename).stem
    day, hour, minute, half = match.groups()
    return f"{day.title()} {int(hour)}:{minute} {half.upper()}"


def signed_offline(value) -> float:
    """'55.9 R' -> 55.9 and '50.6 L' -> -50.6. Unreadable values become NaN."""
    match = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*([LR]?)\s*", str(value))
    if not match:
        return float("nan")
    number = float(match.group(1))
    return -number if match.group(2) == "L" else number


def convert(df: pd.DataFrame, filename: str, date: str) -> pd.DataFrame:
    missing = set(COLUMNS) - set(df.columns)
    if missing:
        raise ValueError(f"FlightScope export is missing: {sorted(missing)}")
    if pd.isna(pd.to_datetime(date, format="%Y-%m-%d", errors="coerce")):
        raise ValueError("Enter the session date as YYYY-MM-DD.")

    # Drop the per-club "Avg" and "Dev" summary rows
    shots = df[pd.to_numeric(df["Shot"], errors="coerce").notna()]
    out = shots[list(COLUMNS)].rename(columns=COLUMNS)
    out["offline_yds"] = out["offline_yds"].map(signed_offline)
    out.insert(0, "session_id", session_from_filename(filename))
    out.insert(0, "date", date)
    return out
