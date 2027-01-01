# Golf Telemetry Range Studio

A FastAPI and Plotly.js dashboard for FlightScope Mevo+ launch monitor CSVs: 3D flight tracer, 2D dispersion map, club gapping table and session summaries.

## Run it

```bash
cd Golf-Telemetry-dashboard
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

Then open http://127.0.0.1:8000. Set `DEMO_MODE=true` to turn off uploads when hosting.

## CSV formats

Raw FlightScope (FS Golf) exports upload directly. Keep the original file name, such as `thursday__03_24_pm.csv`, and enter the session date when asked.

Or use these columns:

`date, session_id, club, carry_yds, total_yds, offline_yds, ball_speed_mph, club_speed_mph, launch_deg, spin_rpm`

Optional columns `apex_ft` and `descent_deg` are used when present. Otherwise both are estimated from ball speed, launch and spin, and marked "est.".

Uploads are added to your history, and duplicate rows are skipped.

## Club numbers

Session Summary shows a number for each club: total distance for driver, woods and hybrids, carry for everything else. It suggests a change only when the newest practice day has at least 5 solid shots, the number moves 2 yards or more (3 for driver, woods and hybrids), and at least 70% of the new shots agree.

## Goals and Finish Session

Set a target distance per club in Session Summary to see what it would take, based on your own shots. Goals are saved in your browser.

**Finish Session** shows the number to play, a safe carry for hazards and the range for each club (once it has 8 solid shots), ready to copy or download as CSV.

## Tests

```bash
pytest
node --test tests/stats.test.js
```
