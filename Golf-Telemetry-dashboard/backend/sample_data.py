from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from pathlib import Path

CLUB_PROFILES = {
    "Driver": {"carry": 265, "std_carry": 12, "std_offline": 16, "ball_spd": 154, "club_spd": 104, "launch": 11.5, "spin": 2400},
    "5W":     {"carry": 225, "std_carry": 10, "std_offline": 13, "ball_spd": 141, "club_spd": 96,  "launch": 14.0, "spin": 3600},
    "7i":     {"carry": 170, "std_carry": 6,  "std_offline": 8,  "ball_spd": 121, "club_spd": 85,  "launch": 17.5, "spin": 6400},
    "PW":     {"carry": 132, "std_carry": 4,  "std_offline": 5,  "ball_spd": 100, "club_spd": 76,  "launch": 25.0, "spin": 8800},
    "52W":    {"carry": 110, "std_carry": 4,  "std_offline": 4.5,"ball_spd": 86,  "club_spd": 70,  "launch": 29.0, "spin": 9600},
    "58W":    {"carry": 88,  "std_carry": 4,  "std_offline": 4,  "ball_spd": 73,  "club_spd": 64,  "launch": 33.0, "spin": 10200},
}

def generate_sample_csv(out_path="data/sample_shots.csv", seed=42):
    rng = np.random.default_rng(seed)
    rows = []
    base_date = datetime.now() - timedelta(days=21)

    for session_idx in range(4):
        session_date = (base_date + timedelta(days=session_idx * 6)).strftime("%Y-%m-%d")
        for club, p in CLUB_PROFILES.items():
            for _ in range(12):
                carry = float(np.round(rng.normal(p["carry"], p["std_carry"]), 1))
                offline = float(np.round(rng.normal(0, p["std_offline"]), 1))
                total = float(np.round(carry + rng.normal(12 if club == "Driver" else 5, 2.5), 1))
                rows.append({
                    "date": session_date,
                    "session_id": f"S{session_idx + 1}",
                    "club": club,
                    "carry_yds": carry,
                    "total_yds": max(carry, total),
                    "offline_yds": offline,
                    "ball_speed_mph": float(np.round(rng.normal(p["ball_spd"], 2.8), 1)),
                    "club_speed_mph": float(np.round(rng.normal(p["club_spd"], 1.8), 1)),
                    "launch_deg": float(np.round(rng.normal(p["launch"], 1.4), 1)),
                    "spin_rpm": int(max(1200, rng.normal(p["spin"], 350))),
                })

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_csv(out_path, index=False)
    return out_path

if __name__ == "__main__":
    path = generate_sample_csv()
    print(f"Generated sample dataset at {path}")