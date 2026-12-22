# Custom scenes

Each `<slug>.py` in this folder adds a show. The file name is the slug: lowercase letters, digits and single hyphens, such as `warm-glow`. Built-in shows come first in the studio. Build with `python3 visualizer/build.py`, check with `python3 visualizer/check_scene.py warm-glow`.

## Contract

| Name | Type | Rule |
|---|---|---|
| `NAME` | text | Non-empty. Unique, ignoring case, among all shows. |
| `DESCRIPTION` | text | Shown under the show name. |
| `SECONDS` | int | 1 to 30. |
| `COLORS` | tuple of 6-digit hex strings | No `#`. 1 to 96. The star reserves 64 entries and each colour needs at least two levels. Each colour gets its own ramp of levels. |
| `pattern(t, leds, seeds)` | function | `t` runs from 0 up to, not including, 1 over the loop. Return `(pixels, star)`. |

`pattern` returns `pixels`, a list of 210 `(hue index, peak)` pairs in LED order (LED 1 first), where the hue index is an int from 0 to `len(COLORS) - 1` and the peak is 0 to 255. `star` is the star level, 0 to 255. Keep the patterns periodic in `t` so the loop joins cleanly.

`leds` holds one dict per LED with keys `i`, `n`, `s`, `x`, `y`, `h`, `z`, `angle`, `row` and `hn` (height from 0 at the bottom to 1 at the top). `seeds` holds 210 random triples from a fixed seed, so the same index gives the same LED each time.

Scenes can import from `helpers`:

- `wave(turns) -> float`: 0 to 1, cosine with period 1 in `turns`.
- `bell(distance, width) -> float`: Gaussian, 1 at distance 0, falling with `width`.
- `stagger(seed) -> list`: 210 `(a, b, c)` random triples, each 0 to 1, for the given seed.
- `WIDTH`: 211, the GIF width (210 LEDs and the star).

## Example

`warm-glow.py`:

```python
from helpers import wave

NAME = 'Warm Glow'
DESCRIPTION = 'A slow amber swell that rises up the tree.'
SECONDS = 6
COLORS = ('ff8a1f', 'ffd08a')


def pattern(t, leds, seeds):
    pixels = [(i % 2, 90 * wave(t + led['hn'])) for i, led in enumerate(leds)]
    return pixels, 90
```

Run `python3 visualizer/check_scene.py warm-glow`. Failures stop the scene from building. Warnings (seam jump, power over 1500 mA, nearly static, GIF over 300 kB) do not.

## Optional playback metadata

- `ONE_SHOT = True` starts with looping off. The preview holds the last frame until replay.
- `SEQUENCE = 'Star Rise'` groups related scenes. Give each playable stage a unique positive integer `STAGE`. Play sequence starts at the lowest number, plays each stage once and holds the final frame. Selecting another scene or changing loop mode cancels the sequence.
- Omit `STAGE` on a combined preview. Set `PREVIEW_ONLY = True` to disable both downloads in the studio. The build keeps a reference GIF in exports and marks the manifest entry.

These options affect the studio. GIF loop flags and timings stay unchanged.
