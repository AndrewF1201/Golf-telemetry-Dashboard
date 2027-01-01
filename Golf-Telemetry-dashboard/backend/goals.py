"""Explain what it would take to reach a target distance, using the player's own shots."""
import pandas as pd

from backend.flight import simulate
from backend.yardages import RECENT_SHOTS, distance_column, solid_shots

SPEED_STRETCH = 0.08    # needing more than 8% extra club speed is a long-term goal
FEW_SHOTS = 8


def analyze_goal(df: pd.DataFrame, club: str, target: float) -> dict:
    shots = df[df["club"] == club]
    if shots.empty:
        raise ValueError(f"No shots for {club}")

    column = distance_column(club, shots)
    measure = column.removesuffix("_yds")
    solid = solid_shots(shots)
    current = int(round(solid[column].tail(RECENT_SHOTS).median()))
    gap = int(round(target - current))
    reached = int((solid[column] >= target).sum())
    result = {"club": club, "target": target, "current": current, "gap": gap, "measure": measure, "tips": []}
    tips = result["tips"]

    if len(solid) < FEW_SHOTS:
        tips.append(f"Only {len(solid)} solid shots so far, so treat this as a rough guide.")
    if gap <= 0:
        tips.append("Your current number already meets this target.")
        return result

    tips.append(f"{reached} of {len(solid)} solid shots have already gone {target:g} yds or more.")

    ball = solid["ball_speed_mph"].mean()
    speed = solid["club_speed_mph"].mean()
    launch, spin = solid["launch_deg"].mean(), solid["spin_rpm"].mean()
    # Yards gained per extra mph of ball speed, at this club's usual launch and spin
    per_mph = simulate(ball + 1, launch, spin)[0] - simulate(ball, launch, spin)[0]
    if per_mph <= 0 or speed <= 0:
        return result

    smash = ball / speed
    best = solid.nlargest(max(1, len(solid) // 4), column)
    best_smash = (best["ball_speed_mph"] / best["club_speed_mph"]).mean()
    needed_ball = gap / per_mph
    tips.append(f"You need about {needed_ball:.1f} mph more ball speed (now {ball:.0f} mph).")

    strike_mph = max(0.0, (best_smash - smash) * speed)
    if strike_mph >= 0.5:
        strike_yds = min(gap, round(strike_mph * per_mph))
        tips.append(
            f"Strike: your longest shots average {best_smash:.2f} smash against your usual {smash:.2f}. "
            f"Matching that is worth about {strike_yds} yds. Practise centre-face contact."
        )

    left_mph = needed_ball - strike_mph
    if left_mph > 0.5:
        extra = left_mph / max(smash, best_smash)
        note = " That is a big jump, so make it a long-term goal." if extra > speed * SPEED_STRETCH else ""
        tips.append(f"Speed: the rest takes about {extra:.1f} mph more club speed (now {speed:.0f} mph).{note}")

    launch_diff = best["launch_deg"].mean() - launch
    spin_diff = best["spin_rpm"].mean() - spin
    if abs(launch_diff) >= 1.5:
        tips.append(f"Launch: your longest shots launch {abs(launch_diff):.1f}° {'higher' if launch_diff > 0 else 'lower'} than usual.")
    if abs(spin_diff) >= 500:
        tips.append(f"Spin: your longest shots spin {abs(spin_diff):.0f} rpm {'more' if spin_diff > 0 else 'less'} than usual.")
    return result
