"""Run with python3 -B -m unittest test_shows from this directory."""

import subprocess
import tempfile
import unittest
from base64 import b64decode
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from PIL import Image, ImageSequence

import shows


class ShowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.exports = Path(tmp.name)
        with patch.object(shows, 'EXPORTS', cls.exports):
            cls.library = {item['id']: item for item in shows.generate()}

    def test_export_profile(self):
        self.assertEqual(next(iter(self.library)), 'rising-gold')
        self.assertEqual(len(self.library), len(shows.SHOWS))
        for slug, _, _, seconds, pattern, colors in shows.SHOWS:
            with self.subTest(slug=slug):
                item = self.library[slug]
                gif = b64decode(item['gif'], validate=True)
                rgb = b64decode(item['frames'], validate=True)
                self.assertEqual((self.exports / (slug + '.gif')).read_bytes(), gif)
                self.assertEqual(item['fps'], 42)
                self.assertEqual(len(rgb), seconds * 42 * 633)
                self.assertLess(len(gif), len(rgb))
                palette, rows = shows.indexed_frames(pattern, seconds, colors, shows.layout())
                expected = b''.join(palette[i * 3:i * 3 + 3] for row in rows for i in row)
                self.assertTrue(expected == rgb, 'GIF changed the intended RGB values')
                with Image.open(BytesIO(gif)) as image:
                    self.assertEqual(image.size, (211, 1))
                    self.assertEqual(image.info['loop'], 0)
                    self.assertEqual(image.n_frames, seconds * 42)
                    for frame in ImageSequence.Iterator(image):
                        self.assertEqual(frame.info['duration'], shows.DELAY_MS)
                        self.assertEqual(frame.tile[0].extents, (0, 0, 211, 1))

    def test_independent_ffmpeg_decode(self):
        for slug, item in self.library.items():
            with self.subTest(slug=slug):
                # A normal frame-rate conversion could duplicate/drop frames.
                decoded = subprocess.run([
                    'ffmpeg', '-v', 'error', '-xerror', '-ignore_loop', '1',
                    '-i', str(self.exports / (slug + '.gif')),
                    '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
                ], check=True, stdout=subprocess.PIPE, timeout=15)
                self.assertTrue(decoded.stdout == b64decode(item['frames']),
                                'FFmpeg and Pillow disagree on decoded frames')

    def test_star_and_estimated_digital_budget(self):
        # Full master and segment brightness with WLED colour gamma enabled.
        # The PWM star is separate from the digital limiter calculation.
        gamma = bytes(round(255 * (v / 255) ** 2.2) for v in range(256))
        for slug, item in self.library.items():
            with self.subTest(slug=slug):
                rgb = b64decode(item['frames'])
                stars = set()
                for offset in range(0, len(rgb), 633):
                    row = rgb[offset:offset + 633]
                    self.assertEqual(len(set(row[-3:])), 1)
                    stars.add(row[-1])
                    self.assertLess(330 + sum(row[:-3].translate(gamma)) * 55 / 765, 1500)
                self.assertGreater(len(stars), 1)

    def test_calibration_holds_and_physical_order(self):
        rgb = b64decode(self.library['calibration']['frames'])
        rows = [rgb[i:i + 633] for i in range(0, len(rgb), 633)]
        self.assertEqual(len(set(rows[:42])), 1)
        self.assertGreater(rows[0][0], 0)
        self.assertGreater(rows[0][629], 0)
        self.assertEqual(sum(v != 0 for v in rows[0]), 2)
        for index, row in enumerate(rows[42:252]):
            lit = [i for i, v in enumerate(row) if v]
            self.assertEqual(lit, list(range(index * 3, index * 3 + 3)))
        self.assertEqual(len(set(rows[252:294])), 1)
        self.assertFalse(any(rows[252][:630]))
        self.assertGreater(rows[252][630], 0)
        self.assertEqual(set(rows[294:]), {bytes(633)})

    def test_loop_boundaries(self):
        # One step over the loop seam should resemble ordinary motion.
        for slug, item in self.library.items():
            if slug == 'calibration':
                continue
            with self.subTest(slug=slug):
                rgb = b64decode(item['frames'])
                rows = [rgb[i:i + 633] for i in range(0, len(rgb), 633)]
                jumps = [sum(abs(a - b) for a, b in zip(rows[i - 1], rows[i]))
                         for i in range(len(rows))]
                self.assertGreater(min(jumps), 0)
                self.assertLessEqual(jumps[0], 1.1 * max(jumps[1:]))


if __name__ == '__main__':
    unittest.main()
