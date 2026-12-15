"""Estimated centre-pole helix from the seven bands in the marked photo."""
from math import cos, floor, hypot, pi, sin

MARKS = (258, 510, 810, 1125, 1365, 1620, 1940, 2025)
WRAPS = (5, 5, 5, 5, 5, 5, 3)
TOP, BOTTOM = 1.70, 0.30
COUNT, DENSITY = 210, 60


def layout():
    span = TOP - BOTTOM
    drops = [span * (b - a) / (MARKS[-1] - MARKS[0])
             for a, b in zip(MARKS, MARKS[1:])]

    def lengths(radius):
        return [hypot(2 * pi * radius * turns, drop)
                for turns, drop in zip(WRAPS, drops)]

    # The first and last emitter are only 209 intervals apart.
    lo, hi = 0.0, 0.1
    for _ in range(55):
        mid = (lo + hi) / 2
        if sum(lengths(mid)) < (COUNT - 1) / DENSITY:
            lo = mid
        else:
            hi = mid

    bands = lengths(hi)
    leds = []
    for i in range(COUNT):
        remaining = (COUNT - 1 - i) / DENSITY
        turns_down, y = 0, TOP
        for length, turns, drop in zip(bands, WRAPS, drops):
            part = min(1, remaining / length)
            turns_down += part * turns
            y -= part * drop
            remaining -= part * length
            if remaining <= 0:
                break
        angle = round(-turns_down * 360, 8) % 360
        a = angle * pi / 180
        leds.append(dict(i=i, n=i+1, s=i/DENSITY, x=hi*sin(a), y=round(y, 10),
                         h=round(y, 10), z=hi*cos(a), angle=angle,
                         row=max(0, sum(WRAPS)-1-floor(turns_down + 1e-9)),
                         hn=round((y-BOTTOM)/span, 10)))
    return leds
