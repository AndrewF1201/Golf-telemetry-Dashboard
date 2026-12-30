"""Session identity and ordering.

session_id in the CSV is only a weekday and time ("Thu 3:24 PM"), so it repeats
week to week. A session is identified by its date plus that label.
"""
import pandas as pd


def session_keys(df: pd.DataFrame) -> pd.Series:
    return df["date"].astype(str) + " " + df["session_id"].astype(str)


def sort_sessions(df: pd.DataFrame) -> list[str]:
    """Return unique session keys, oldest first."""
    if df.empty:
        return []
    ordered = df.assign(
        key=session_keys(df),
        d=pd.to_datetime(df["date"], errors="coerce"),
        t=pd.to_datetime(df["session_id"], format="%a %I:%M %p", errors="coerce"),
    ).sort_values(["d", "t", "key"])
    return ordered["key"].drop_duplicates().tolist()
