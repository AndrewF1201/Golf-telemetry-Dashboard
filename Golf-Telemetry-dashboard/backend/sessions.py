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


def select_sessions(keys: list[str], selection: str) -> list[str]:
    """Turn a dropdown value into session keys. `keys` must be oldest first.

    LAST30D counts back from the newest session, not from today.
    """
    if selection == "ALL":
        return keys
    if selection == "LAST3":
        return keys[-3:]
    if selection == "LAST30D":
        dates = pd.to_datetime(pd.Series([k.split(" ")[0] for k in keys], dtype=str), errors="coerce")
        cutoff = dates.max() - pd.Timedelta(days=29)
        return [k for k, d in zip(keys, dates) if d >= cutoff]
    return [k for k in keys if k == selection]
