import numpy as np
import pandas as pd

from backend.flight import simulate


POINT_COLS = [
    "date", "session_id", "carry_yds", "total_yds", "offline_yds", "ball_speed_mph",
    "club_speed_mph", "launch_deg", "spin_rpm", "smash", "apex_ft", "descent_deg",
    "apex_ft_est", "descent_deg_est",
]


def compute_ellipse_points(offline: np.ndarray, carry: np.ndarray, n_std: float = 1.5, num_points: int = 80):
    """Return x (offline) and y (carry) coordinates for a covariance dispersion ellipse."""
    if len(offline) < 3 or len(carry) < 3:
        return [], []

    pts = np.vstack([offline, carry])
    cov = np.cov(pts)
    vals, vecs = np.linalg.eigh(cov)
    order = vals.argsort()[::-1]
    vals, vecs = vals[order], vecs[:, order]

    theta = np.linspace(0, 2 * np.pi, num_points)
    circle = np.array([np.cos(theta), np.sin(theta)])
    radii = n_std * np.sqrt(np.maximum(vals, 0))
    ellipse = vecs @ (radii[:, None] * circle)

    mean_x, mean_y = np.mean(offline), np.mean(carry)
    return (ellipse[0] + mean_x).round(2).tolist(), (ellipse[1] + mean_y).round(2).tolist()


def add_shot_metrics(df: pd.DataFrame) -> pd.DataFrame:
    """Add smash factor, apex and descent angle. Measured columns win over estimates."""
    df = df.copy()
    speed = df["club_speed_mph"].where(df["club_speed_mph"] > 0)
    df["smash"] = (df["ball_speed_mph"] / speed).round(2)

    flights = [simulate(b, l, s) for b, l, s in zip(df["ball_speed_mph"], df["launch_deg"], df["spin_rpm"])]
    for col, idx in (("apex_ft", 1), ("descent_deg", 2)):
        estimate = pd.Series([f[idx] for f in flights], index=df.index)
        measured = pd.to_numeric(df[col], errors="coerce") if col in df else estimate * float("nan")
        df[col + "_est"] = measured.isna()
        df[col] = measured.fillna(estimate).round(1)
    return df


def summarize_clubs(df: pd.DataFrame, filter_outliers: bool = False):
    summaries = []
    if df.empty:
        return summaries

    df = add_shot_metrics(df)

    for club, grp in df.groupby("club"):
        g = grp.copy()
        if filter_outliers and len(g) >= 5:
            q1, q3 = g["carry_yds"].quantile(0.25), g["carry_yds"].quantile(0.75)
            iqr = q3 - q1
            g = g[(g["carry_yds"] >= q1 - 1.5 * iqr) & (g["carry_yds"] <= q3 + 1.5 * iqr)]

        if g.empty:
            continue

        ell_x, ell_y = compute_ellipse_points(
            g["offline_yds"].to_numpy(dtype=float),
            g["carry_yds"].to_numpy(dtype=float),
            n_std=1.5,
        )

        summaries.append({
            "club": club,
            "shots": int(len(g)),
            "avg_carry": round(float(g["carry_yds"].mean()), 1),
            "avg_total": round(float(g["total_yds"].mean()), 1),
            "std_carry": round(float(g["carry_yds"].std(ddof=1)) if len(g) > 1 else 0.0, 1),
            "std_offline": round(float(g["offline_yds"].std(ddof=1)) if len(g) > 1 else 0.0, 1),
            "avg_ball_speed": round(float(g["ball_speed_mph"].mean()), 1),
            "avg_club_speed": round(float(g["club_speed_mph"].mean()), 1),
            "avg_launch": round(float(g["launch_deg"].mean()), 1),
            "avg_spin": int(round(float(g["spin_rpm"].mean()))),
            "avg_smash": None if g["smash"].isna().all() else round(float(g["smash"].mean()), 2),
            "avg_apex": round(float(g["apex_ft"].mean()), 1),
            "avg_descent": round(float(g["descent_deg"].mean()), 1),
            "apex_estimated": bool(g["apex_ft_est"].any()),
            "descent_estimated": bool(g["descent_deg_est"].any()),
            "ellipse_x": ell_x,
            "ellipse_y": ell_y,
            "points": g[POINT_COLS].astype(object).where(g[POINT_COLS].notna(), None).to_dict(orient="records"),
        })

    # Sort from longest club to shortest club
    summaries.sort(key=lambda s: s["avg_carry"], reverse=True)

    return summaries