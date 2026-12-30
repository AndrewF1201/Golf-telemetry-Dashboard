from io import StringIO
from pathlib import Path

from fastapi import FastAPI, File, Query, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import pandas as pd

from backend.analytics import summarize_clubs
from backend.sample_data import generate_sample_csv

app = FastAPI(title="Golf Telemetry & Dispersion Dashboard")

DATA_PATH = Path("data/sample_shots.csv")
FRONTEND_PATH = Path("frontend/index.html")
IMAGES_PATH = Path("frontend/images")

IMAGES_PATH.mkdir(parents=True, exist_ok=True)
app.mount("/images", StaticFiles(directory=str(IMAGES_PATH)), name="images")


def load_dataframe():
    if not DATA_PATH.exists():
        generate_sample_csv(str(DATA_PATH))
    return pd.read_csv(DATA_PATH)


@app.get("/")
def serve_index():
    return FileResponse(FRONTEND_PATH)


@app.get("/api/telemetry")
def get_telemetry(
    session: str = Query(default="ALL"),
    filter_outliers: bool = Query(default=False),
):
    df = load_dataframe()
    sessions = sorted(df["session_id"].astype(str).unique().tolist())

    if session != "ALL":
        df = df[df["session_id"].astype(str) == session]

    clubs = summarize_clubs(df, filter_outliers=filter_outliers)
    return {
        "sessions": sessions,
        "selected_session": session,
        "total_shots": int(len(df)),
        "clubs": clubs,
    }


@app.post("/api/upload")
async def upload_csv(file: UploadFile = File(...)):
    content = await file.read()
    try:
        df = pd.read_csv(StringIO(content.decode("utf-8")))
        required = {
            "date", "session_id", "club", "carry_yds", "total_yds",
            "offline_yds", "ball_speed_mph", "club_speed_mph",
            "launch_deg", "spin_rpm"
        }
        missing = required - set(df.columns)
        if missing:
            return JSONResponse(status_code=400, content={"error": f"Missing columns: {sorted(missing)}"})
        DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(DATA_PATH, index=False)
        return {"status": "ok", "rows": int(len(df))}
    except Exception as exc:
        return JSONResponse(status_code=400, content={"error": str(exc)})