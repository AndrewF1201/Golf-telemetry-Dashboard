from io import StringIO
import os
from pathlib import Path

from fastapi import FastAPI, File, Query, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import pandas as pd

from backend.analytics import summarize_clubs
from backend.sample_data import generate_sample_csv

app = FastAPI(title="Golf Telemetry Range Studio")

DATA_PATH = Path("data/sample_shots.csv")
FRONTEND_PATH = Path("frontend/index.html")
IMAGES_PATH = Path("frontend/images")

# Set DEMO_MODE=true when hosting so visitors can't overwrite the CSV
DEMO_MODE = os.getenv("DEMO_MODE", "false").lower() == "true"

IMAGES_PATH.mkdir(parents=True, exist_ok=True)
app.mount("/images", StaticFiles(directory=str(IMAGES_PATH)), name="images")

REQUIRED_COLS = [
    "date", "session_id", "club", "carry_yds", "total_yds",
    "offline_yds", "ball_speed_mph", "club_speed_mph",
    "launch_deg", "spin_rpm",
]

NUMERIC_COLS = [
    "carry_yds", "total_yds", "offline_yds",
    "ball_speed_mph", "club_speed_mph", "launch_deg", "spin_rpm",
]


def load_data() -> pd.DataFrame:
    # Auto-generate sample data if the CSV isn't there yet
    if not DATA_PATH.exists():
        generate_sample_csv(str(DATA_PATH))
    return pd.read_csv(DATA_PATH)


def sort_sessions(df: pd.DataFrame) -> list[str]:
    # Sort by date then time so Thursday doesn't end up after Sunday alphabetically
    if df.empty:
        return []
    dates = pd.to_datetime(df["date"], errors="coerce")
    times = pd.to_datetime(df["session_id"], format="%a %I:%M %p", errors="coerce")
    sorted_df = df.assign(d=dates, t=times).sort_values(["d", "t", "session_id"])
    return sorted_df["session_id"].astype(str).drop_duplicates().tolist()


@app.get("/")
def index():
    return FileResponse(FRONTEND_PATH)


@app.get("/api/telemetry")
def get_telemetry(
    session: str = Query(default="ALL"),
    filter_outliers: bool = Query(default=False),
):
    df = load_data()
    sessions = sort_sessions(df)

    if session != "ALL":
        df = df[df["session_id"].astype(str) == session]

    clubs = summarize_clubs(df, filter_outliers=filter_outliers)
    # Count shots AFTER filtering so the header badge matches what's plotted
    filtered_shots = sum(int(c["shots"]) for c in clubs)

    return {
        "sessions": sessions,
        "selected_session": session,
        "total_shots": filtered_shots,
        "demo_mode": DEMO_MODE,
        "clubs": clubs,
    }


@app.post("/api/upload")
async def upload_csv(file: UploadFile = File(...)):
    if DEMO_MODE:
        return JSONResponse(
            status_code=403,
            content={"error": "Uploads are turned off in demo mode."},
        )

    raw = await file.read()
    try:
        new_df = pd.read_csv(StringIO(raw.decode("utf-8")))

        missing = set(REQUIRED_COLS) - set(new_df.columns)
        if missing:
            return JSONResponse(
                status_code=400,
                content={"error": f"Missing columns: {sorted(missing)}"},
            )

        # Make sure numeric columns don't have junk strings or blanks
        for col in NUMERIC_COLS:
            nums = pd.to_numeric(new_df[col], errors="coerce")
            if nums.isna().any():
                return JSONResponse(
                    status_code=400,
                    content={"error": f"Bad or empty number in column: {col}"},
                )
            new_df[col] = nums

        DATA_PATH.parent.mkdir(parents=True, exist_ok=True)

        # Append to existing history instead of wiping it, and skip dupes
        if DATA_PATH.exists():
            old_df = pd.read_csv(DATA_PATH)
            combined = pd.concat([old_df, new_df], ignore_index=True)
            before = len(combined)
            combined = combined.drop_duplicates(subset=REQUIRED_COLS, keep="first")
            added = len(combined) - len(old_df)
            skipped = before - len(combined)
        else:
            combined = new_df.drop_duplicates(subset=REQUIRED_COLS, keep="first")
            added = len(combined)
            skipped = len(new_df) - added

        combined.to_csv(DATA_PATH, index=False)
        return {
            "status": "ok",
            "added": int(added),
            "skipped_duplicates": int(skipped),
            "total_rows": int(len(combined)),
        }
    except Exception as e:
        return JSONResponse(status_code=400, content={"error": str(e)})
