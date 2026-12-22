"""Custom scene loader and check_scene. Run with python3 -B -m unittest test_scenes from this directory."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import build
import check_scene
import shows

HERE = Path(__file__).resolve().parent

PIXELS = "[(i % len(COLORS), {peak} * wave(t + led['hn'])) for i, led in enumerate(leds)]"

GOOD = """from helpers import wave, bell

NAME = {name!r}
DESCRIPTION = 'A test scene.'
SECONDS = {seconds!r}
COLORS = ({colors})


def pattern(t, leds, seeds):
    pixels = {pixels}
    return pixels, {star}
"""


def scene_source(name='Test Scene', seconds=2, colors="'ff0000', '00ff00'", peak='60', star=128,
                 pixels=None):
    if pixels is None:
        pixels = PIXELS.format(peak=peak)
    return GOOD.format(name=name, seconds=seconds, colors=colors, pixels=pixels, star=star)


class Folder:
    """A temporary scenes folder that tests fill with scene files."""

    def __enter__(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name)
        return self

    def __exit__(self, *exc):
        self.tmp.cleanup()

    def write(self, stem, source):
        (self.path / (stem + '.py')).write_text(source)
        return self.path / (stem + '.py')



class FinishingTests(unittest.TestCase):
    def test_palette_boundary(self):
        with Folder() as folder:
            for n in (96, 97):
                source = scene_source(colors=','.join(["'ff0000'"] * n))
                path = folder.write('palette', source)
                fails, _ = check_scene.check('palette', folder.path)
                self.assertEqual(bool(fails), n == 97)
                if n == 97:
                    with self.assertRaisesRegex(ValueError, '96'):
                        shows.load_scene(path)

    def test_invalid_stage(self):
        with Folder() as folder:
            folder.write('a', scene_source() + '\nSTAGE = 1\n')
            with self.assertRaisesRegex(ValueError, 'STAGE'):
                shows.all_shows(folder.path)

    def test_interrupted_publish(self):
        with Folder() as folder:
            root = folder.path
            stage = root/'staging'
            for dest in (root, stage):
                (dest/'exports').mkdir(parents=True)
                for name in ('exports/a.gif', 'exports/manifest.json', 'XMASTREE.html'):
                    (dest/name).write_text(dest.name)
            (root/'exports/old.gif').write_text('keep')
            (stage/'exports/new.gif').write_text('new')
            replace = Path.replace

            def interrupt(path, target):
                if path == stage/'XMASTREE.html':
                    raise KeyboardInterrupt
                return replace(path, target)

            with patch.object(build, 'HERE', root), patch.object(build, 'EXPORTS', root/'exports'), \
                    patch.object(Path, 'replace', interrupt), self.assertRaises(KeyboardInterrupt):
                build.publish(stage)
            for name in ('exports/a.gif', 'exports/manifest.json', 'XMASTREE.html'):
                self.assertEqual((root/name).read_text(), root.name)
            self.assertEqual((root/'exports/old.gif').read_text(), 'keep')
            self.assertFalse((root/'exports/new.gif').exists())


class LoaderTests(unittest.TestCase):
    def test_missing_folder_gives_built_ins_only(self):
        with Folder() as folder:
            found = shows.all_shows(folder.path / 'absent')
        self.assertEqual([s[0] for s in found], [s[0] for s in shows.SHOWS])

    def test_empty_folder_gives_built_ins_only(self):
        with Folder() as folder:
            self.assertEqual(len(shows.all_shows(folder.path)), len(shows.SHOWS))

    def test_custom_scene_follows_built_ins(self):
        with Folder() as folder:
            folder.write('test-scene', scene_source())
            found = shows.all_shows(folder.path)
        self.assertEqual(len(found), len(shows.SHOWS) + 1)
        slug, name, description, seconds, pattern, colors = found[-1]
        self.assertEqual((slug, name, description, seconds, colors),
                         ('test-scene', 'Test Scene', 'A test scene.', 2, ('ff0000', '00ff00')))
        self.assertTrue(callable(pattern))

    def test_bad_file_names_the_file(self):
        cases = {
            'syntax': 'def pattern(:\n',
            'no name': scene_source().replace('NAME =', 'TITLE ='),
            'bad seconds type': scene_source(seconds="'two'"),
            'no pattern': scene_source().replace('def pattern', 'def other'),
            'empty colours': scene_source(colors=''),
            'bad colour text': scene_source(colors="'red'"),
        }
        for label, source in cases.items():
            with self.subTest(label), Folder() as folder:
                folder.write('broken-scene', source)
                with self.assertRaises(ValueError) as caught:
                    shows.all_shows(folder.path)
                self.assertIn('broken-scene.py', str(caught.exception))

    def test_bad_slug_is_rejected(self):
        for stem in ['Bad_Name', 'bad--name', '-lead', 'trail-', 'has space']:
            with self.subTest(stem), Folder() as folder:
                folder.write(stem, scene_source())
                with self.assertRaises(ValueError) as caught:
                    shows.all_shows(folder.path)
                self.assertIn(stem + '.py', str(caught.exception))

    def test_duplicate_slug_with_built_in(self):
        with Folder() as folder:
            folder.write('aurora', scene_source(name='Mine'))
            with self.assertRaisesRegex(ValueError, 'aurora'):
                shows.all_shows(folder.path)

    def test_duplicate_name_ignoring_case_with_built_in(self):
        with Folder() as folder:
            folder.write('mine', scene_source(name='AURORA'))
            with self.assertRaisesRegex(ValueError, 'mine.py'):
                shows.all_shows(folder.path)

    def test_duplicate_name_between_custom_scenes(self):
        with Folder() as folder:
            folder.write('one', scene_source(name='Same Name'))
            folder.write('two', scene_source(name='same name'))
            with self.assertRaisesRegex(ValueError, 'two.py'):
                shows.all_shows(folder.path)

    def test_generate_defaults_to_built_ins(self):
        with Folder() as folder, patch.object(shows, 'EXPORTS', folder.path):
            folder.write('test-scene', scene_source())
            built = shows.generate()
            everything = shows.generate(shows.all_shows(folder.path))
            self.assertEqual([s['id'] for s in built], [s[0] for s in shows.SHOWS])
            self.assertEqual([s['id'] for s in everything][-1], 'test-scene')
            self.assertTrue((folder.path / 'test-scene.gif').exists())


class CheckTests(unittest.TestCase):
    def run_check(self, source, slug='test-scene', gif_limit=300_000):
        with Folder() as folder:
            folder.write(slug, source)
            with patch.object(check_scene, 'GIF_LIMIT', gif_limit):
                return check_scene.check(slug, folder.path)

    def assertFails(self, source, text):
        fails, _ = self.run_check(source)
        self.assertTrue(any(text in f for f in fails), fails)

    def test_clean_scene_has_no_findings(self):
        self.assertEqual(self.run_check(scene_source(peak='90')), ([], []))

    def test_fails(self):
        short = "[(i % len(COLORS), 30) for i, led in enumerate(leds[:200])]"
        self.assertFails(scene_source(pixels=short), 'LED')
        self.assertFails(scene_source(pixels="[(5, 30) for led in leds]"), 'hue')
        self.assertFails(scene_source(pixels="[(0, float('nan')) for led in leds]"), 'finite')
        self.assertFails(scene_source(peak='300'), 'peak')
        self.assertFails(scene_source(star='999'), 'star')
        self.assertFails(scene_source(colors="'ff0000', '#00ff00'"), 'colour')
        self.assertFails(scene_source(colors="'ff0000', '00ff0'"), 'colour')
        self.assertFails(scene_source(seconds=0), 'SECONDS')
        self.assertFails(scene_source(seconds=31), 'SECONDS')
        self.assertFails(scene_source(seconds=True), 'SECONDS')
        self.assertFails(scene_source(seconds=2.0), 'SECONDS')

    def test_missing_scene_file_fails(self):
        with Folder() as folder:
            fails, _ = check_scene.check('no-such-scene', folder.path)
        self.assertTrue(fails)

    def test_seam_warns(self):
        # Ramps from 0 to 60 across the loop, so the last frame is far from the first.
        ramp = "[(i % len(COLORS), 60 * t) for i, led in enumerate(leds)]"
        fails, warns = self.run_check(scene_source(pixels=ramp))
        self.assertEqual(fails, [])
        self.assertTrue(any('seam' in w for w in warns), warns)

    def test_power_warns(self):
        fails, warns = self.run_check(scene_source(peak='255', star=0))
        self.assertEqual(fails, [])
        self.assertTrue(any('power' in w for w in warns), warns)

    def test_static_warns(self):
        fails, warns = self.run_check(scene_source(pixels="[(0, 40) for led in leds]", star=40))
        self.assertEqual(fails, [])
        self.assertTrue(any('static' in w for w in warns), warns)

    def test_nearly_frozen_warns_and_slow_motion_does_not(self):
        frozen = scene_source(pixels="[(0, 40) for led in leds]", star=40)
        self.assertTrue(any('static' in w for w in self.run_check(frozen)[1]))
        # Every LED moves slowly across the loop, so the scene is not static.
        slow = scene_source(pixels="[(i % 2, 90 * wave(t + led['hn'])) for i, led in enumerate(leds)]", star=40)
        self.assertFalse(any('static' in w for w in self.run_check(slow)[1]))

    def test_built_ins_have_no_warnings(self):
        for show in shows.SHOWS:
            with self.subTest(slug=show[0]):
                fails, warns = check_scene.check(show[0])
                self.assertEqual((fails, warns), ([], []))

    def test_large_gif_warns(self):
        fails, warns = self.run_check(scene_source(peak='30'), gif_limit=10)
        self.assertEqual(fails, [])
        self.assertTrue(any('GIF' in w for w in warns), warns)

    def test_cli_exit_codes(self):
        script = str(HERE / 'check_scene.py')
        with Folder() as folder:
            self.assertEqual(check_scene.main([], folder.path), 0)
            folder.write('bad-scene', scene_source(seconds=0))
            self.assertEqual(check_scene.main(['bad-scene'], folder.path), 1)
        with Folder() as folder:
            folder.write('warn-scene', scene_source(pixels="[(0, 40) for led in leds]", star=40))
            self.assertEqual(check_scene.main(['warn-scene'], folder.path), 0)
        with tempfile.TemporaryDirectory() as elsewhere:
            result = subprocess.run([sys.executable, '-B', script, 'calibration'],
                                    cwd=elsewhere, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == '__main__':
    unittest.main()
