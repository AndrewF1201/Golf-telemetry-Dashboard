"""HTTP routes only. Data handling lives in storage.py and sessions.py."""
from io import StringIO
import os
from pathlib import Path

from fastapi import FastAPI, File, Form, Query, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import pandas as pd

from backend.analytics import summarize_clubs
from backend.flightscope import convert, is_flightscope
from backend.goals import analyze_goal
from backend.sessions import select_sessions, session_keys, sort_sessions
from backend.storage import append_shots, load_shots, validate
from backend.yardages import club_yardages

app = FastAPI(title="Golf Telemetry Range Studio")

DATA_PATH = Path("data/sample_shots.csv")
FRONTEND_DIR = Path("frontend")

# Set DEMO_MODE=true when hosting so visitors can't overwrite the CSV
DEMO_MODE = os.getenv("DEMO_MODE", "false").lower() == "true"

app.mount("/images", StaticFiles(directory=FRONTEND_DIR / "images"), name="images")
app.mount("/static", StaticFiles(directory=FRONTEND_DIR / "static"), name="static")


@app.get("/")
def index():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/api/telemetry")
def get_telemetry(
    session: str = Query(default="ALL"),
    filter_outliers: bool = Query(default=False),
):
    df = load_shots(DATA_PATH)
    sessions = sort_sessions(df)

    if session != "ALL":
        df = df[session_keys(df).isin(select_sessions(sessions, session))]

    # Compute yardages AFTER filtering so My numbers matches the selected session
    yardages = club_yardages(df)
    clubs = summarize_clubs(df, filter_outliers=filter_outliers)

    return {
        "sessions": sessions,
        "selected_session": session,
        # Counted after filtering so the header badge matches what's plotted
        "total_shots": sum(c["shots"] for c in clubs),
        "demo_mode": DEMO_MODE,
        "clubs": clubs,
        "yardages": yardages,
    }


@app.get("/api/goal")
def get_goal(club: str, target: float = Query(ge=20, le=400)):
    # Goals are judged on the full history, in the order the shots were hit
    df = load_shots(DATA_PATH)
    df = df.assign(
        day=pd.to_datetime(df["date"], errors="coerce"),
        time=pd.to_datetime(df["session_id"], format="%a %I:%M %p", errors="coerce"),
    ).sort_values(["day", "time"], kind="stable")
    try:
        return analyze_goal(df, club, target)
    except ValueError as e:
        return JSONResponse(status_code=404, content={"error": str(e)})


@app.post("/api/upload")
async def upload_csv(file: UploadFile = File(...), date: str = Form(default="")):
    if DEMO_MODE:
        return JSONResponse(status_code=403, content={"error": "Uploads are turned off in demo mode."})

    raw = await file.read()
    try:
        new_df = pd.read_csv(StringIO(raw.decode("utf-8-sig")))
        if is_flightscope(new_df):
            new_df = convert(new_df, file.filename or "", date)
        new_df = validate(new_df)
        return {"status": "ok", **append_shots(DATA_PATH, new_df)}
    except Exception as e:
        return JSONResponse(status_code=400, content={"error": str(e)})


# Without this the browser can keep running old copies of the app after an update
@app.middleware("http")
async def always_revalidate(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response
