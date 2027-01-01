# Golf Telemetry Range Studio

A FastAPI and Plotly.js dashboard for FlightScope Mevo+ launch monitor CSVs: 3D flight tracer, 2D dispersion map, club gapping table and session summaries.

## Run it

```bash
cd Golf-Telemetry-dashboard
pip install -r ../requirements.txt
uvicorn backend.main:app --reload
```

Then open http://127.0.0.1:8000. Set `DEMO_MODE=true` to turn off uploads when hosting.

## CSV formats

Raw FlightScope (FS Golf) exports upload directly. Keep the original file name, such as `thursday__03_24_pm.csv`, and enter the session date when asked.

Or use these columns:

`date, session_id, club, carry_yds, total_yds, offline_yds, ball_speed_mph, club_speed_mph, launch_deg, spin_rpm`

Optional columns `apex_ft` and `descent_deg` are used when present. Otherwise both are estimated from ball speed, launch and spin, and marked "est.".

Uploads are added to your history, and duplicate rows are skipped.

## The four tabs

- **Bag:** the number to play with each club. Driver, woods and hybrids use total distance; everything else uses carry. A club needs 8 solid shots first. **Finish session** lists them all to copy or download as CSV.
- **Shots:** 3D flight tracer, 2D dispersion map and the gapping table.
- **Practice:** this week's number changes, what to work on, distance goals (saved in your browser) and progress over time.
- **Target:** enter the yards to the pin, then wind, lie and pin position, to get a club. It also says which side that club usually finishes, so you know where to start it.

A number change is suggested only when the newest practice day has at least 5 solid shots, the number moves 2 yards or more (3 for driver, woods and hybrids), and at least 70% of the new shots agree.

A left or right tendency is shown only when recent solid shots typically finish 5 yards or more off line and at least 60% finish on that side.

## Tests

```bash
pytest
node --test tests/stats.test.js
```
