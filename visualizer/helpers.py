"""Helpers that scene files may import: from helpers import wave, bell, stagger, WIDTH."""

from math import cos, exp, tau
from random import Random

WIDTH = 211  # 210 tree LEDs and the star, as one row


def wave(turns):
    return .5 + .5 * cos(tau * turns)


def bell(distance, width):
    return exp(-.5 * (distance / width) ** 2)


def stagger(seed):
    rng = Random(seed)
    return [(rng.random(), rng.random(), rng.random()) for _ in range(WIDTH - 1)]
