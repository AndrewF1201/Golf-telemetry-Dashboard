"""Estimated apex height and descent angle from launch conditions.

A simple drag + lift simulation in still air at sea level, with no side spin or
wind. These are estimates, used only when the CSV has no measured values.
"""
import math

MASS = 0.04593            # kg
RADIUS = 0.02135          # m
AIR_DENSITY = 1.225       # kg/m^3
AREA = math.pi * RADIUS**2
SPIN_DECAY = 25.0         # seconds


def simulate(ball_speed_mph: float, launch_deg: float, spin_rpm: float, dt: float = 0.02):
    """Return (carry_yds, apex_ft, descent_deg)."""
    speed = ball_speed_mph * 0.44704
    vx = speed * math.cos(math.radians(launch_deg))
    vy = speed * math.sin(math.radians(launch_deg))
    omega = spin_rpm * 2 * math.pi / 60
    x = y = t = apex = 0.0
    k = 0.5 * AIR_DENSITY * AREA / MASS

    while (y >= 0 or vy > 0) and t < 15:
        v = math.hypot(vx, vy)
        if v == 0:
            break
        s = RADIUS * omega * math.exp(-t / SPIN_DECAY) / v
        cd = 0.24 + 0.18 * s
        cl = min(0.54 * s**0.4, 0.35) if s > 0 else 0.0
        ax = -k * v * (cd * vx + cl * vy)
        ay = -k * v * (cd * vy - cl * vx) - 9.81
        vx += ax * dt
        vy += ay * dt
        x += vx * dt
        y += vy * dt
        t += dt
        apex = max(apex, y)

    descent = math.degrees(math.atan2(-vy, vx))
    return x * 1.09361, apex * 3.28084, descent
