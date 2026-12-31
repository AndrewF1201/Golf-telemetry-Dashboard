import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend import main


def shot(date, session_id, carry=150.0, offline=0.0):
    return {
        "date": date, "session_id": session_id, "club": "P790 9i",
        "carry_yds": carry, "total_yds": carry + 8, "offline_yds": offline,
        "ball_speed_mph": 95.0, "club_speed_mph": 80.0, "launch_deg": 18.0, "spin_rpm": 7500,
    }


def csv_bytes(rows):
    return pd.DataFrame(rows).to_csv(index=False).encode()


@pytest.fixture
def client(tmp_path, monkeypatch):
    path = tmp_path / "shots.csv"
    pd.DataFrame([
        shot("2026-12-27", "Sun 3:25 PM"),
        shot("2026-12-24", "Thu 3:24 PM"),
        shot("2026-12-27", "Sun 7:32 AM"),
    ]).to_csv(path, index=False)
    monkeypatch.setattr(main, "DATA_PATH", path)
    monkeypatch.setattr(main, "DEMO_MODE", False)
    return TestClient(main.app)


def upload(client, rows):
    return client.post("/api/upload", files={"file": ("shots.csv", csv_bytes(rows))})


def test_sessions_are_chronological(client):
    assert client.get("/api/telemetry").json()["sessions"] == [
        "2026-12-24 Thu 3:24 PM", "2026-12-27 Sun 7:32 AM", "2026-12-27 Sun 3:25 PM",
    ]


def test_same_label_on_another_date_is_a_new_session(client):
    upload(client, [shot("2026-12-31", "Thu 3:24 PM", carry=155)])
    data = client.get("/api/telemetry", params={"session": "2026-12-24 Thu 3:24 PM"}).json()
    assert data["total_shots"] == 1
    assert data["sessions"][-1] == "2026-12-31 Thu 3:24 PM"


def test_upload_appends_and_skips_duplicates(client):
    rows = [shot("2026-12-24", "Thu 3:24 PM"), shot("2026-12-28", "Mon 9:00 AM")]
    body = upload(client, rows).json()
    assert (body["added"], body["skipped_duplicates"], body["total_rows"]) == (1, 1, 4)


def test_bad_number_is_rejected_and_nothing_saved(client):
    assert upload(client, [{**shot("2026-12-28", "Mon 9:00 AM"), "carry_yds": "oops"}]).status_code == 400
    assert client.get("/api/telemetry").json()["total_shots"] == 3


def test_demo_mode_blocks_upload(client, monkeypatch):
    monkeypatch.setattr(main, "DEMO_MODE", True)
    assert upload(client, [shot("2026-12-28", "Mon 9:00 AM")]).status_code == 403


def test_last_3_and_last_30_days(client):
    upload(client, [shot("2026-11-01", "Sun 9:00 AM")])
    last3 = client.get("/api/telemetry", params={"session": "LAST3"}).json()
    recent = client.get("/api/telemetry", params={"session": "LAST30D"}).json()
    assert (last3["total_shots"], recent["total_shots"]) == (3, 3)


def test_smash_and_flight_estimates(client):
    club = client.get("/api/telemetry").json()["clubs"][0]
    assert club["avg_smash"] == 1.19
    assert club["apex_estimated"] and 40 < club["avg_apex"] < 120
    assert 30 < club["avg_descent"] < 55


def test_measured_apex_wins_over_estimate(client):
    upload(client, [{**shot("2026-12-28", "Mon 9:00 AM"), "apex_ft": 88, "descent_deg": 47}])
    point = client.get("/api/telemetry", params={"session": "2026-12-28 Mon 9:00 AM"}).json()["clubs"][0]["points"][0]
    assert (point["apex_ft"], point["descent_deg"], point["apex_ft_est"]) == (88, 47, False)


def test_reupload_fills_in_apex(client):
    body = upload(client, [{**shot("2026-12-24", "Thu 3:24 PM"), "apex_ft": 77}]).json()
    assert (body["added"], body["skipped_duplicates"], body["total_rows"]) == (0, 1, 3)
    data = client.get("/api/telemetry", params={"session": "2026-12-24 Thu 3:24 PM"}).json()
    assert data["clubs"][0]["points"][0]["apex_ft"] == 77
