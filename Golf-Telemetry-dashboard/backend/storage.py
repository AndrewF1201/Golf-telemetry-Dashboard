"""Reading, validating and appending shot data."""
from pathlib import Path

import pandas as pd

from backend.sample_data import generate_sample_csv

NUMERIC_COLS = [
    "carry_yds", "total_yds", "offline_yds",
    "ball_speed_mph", "club_speed_mph", "launch_deg", "spin_rpm",
]
REQUIRED_COLS = ["date", "session_id", "club", *NUMERIC_COLS]


def load_shots(path: Path) -> pd.DataFrame:
    # Auto-generate sample data if the CSV isn't there yet
    if not path.exists():
        generate_sample_csv(str(path))
    return pd.read_csv(path)


def validate(df: pd.DataFrame) -> pd.DataFrame:
    """Return a cleaned copy, or raise ValueError with a readable message."""
    missing = set(REQUIRED_COLS) - set(df.columns)
    if missing:
        raise ValueError(f"Missing columns: {sorted(missing)}")
    df = df.copy()
    for col in NUMERIC_COLS:
        nums = pd.to_numeric(df[col], errors="coerce")
        if nums.isna().any():
            raise ValueError(f"Bad or empty number in column: {col}")
        df[col] = nums
    return df


def append_shots(path: Path, new_df: pd.DataFrame) -> dict:
    """Append to the existing history, skipping duplicate rows."""
    path.parent.mkdir(parents=True, exist_ok=True)
    old_df = pd.read_csv(path) if path.exists() else new_df.iloc[0:0]
    combined = pd.concat([old_df, new_df], ignore_index=True)
    before = len(combined)
    # A repeated shot can still fill in columns it was missing, such as apex_ft
    combined = combined.groupby(REQUIRED_COLS, as_index=False, sort=False, dropna=False).first()
    combined.to_csv(path, index=False)
    return {
        "added": int(len(combined) - len(old_df)),
        "skipped_duplicates": int(before - len(combined)),
        "total_rows": int(len(combined)),
    }
