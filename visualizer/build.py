"""Create a portable studio and test files without serving any local directories."""
from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import json
from tempfile import TemporaryDirectory

from layout import layout
from shows import EXPORTS, STAR_STEPS, DELAY_MS, all_shows, generate

HERE = Path(__file__).resolve().parent


def build():
    with TemporaryDirectory(dir=HERE) as temp:
        stage = Path(temp)
        shows = generate(all_shows(), stage/'exports')
        prepare(stage, shows)
        publish(stage)
    print(f"Built {len(shows)} shows in {HERE/'XMASTREE.html'}")


def publish(stage):
    # Keep old files available for rollback, including on Ctrl-C. Replace the
    # self-contained page last. Leave unrelated files in exports untouched.
    EXPORTS.mkdir(exist_ok=True)
    fresh = stage/'exports'
    previous = stage/'previous'
    previous.mkdir()
    paths = sorted(fresh.glob('*.gif'))
    paths += [fresh/p.name for p in EXPORTS.glob('*.gif') if not (fresh/p.name).exists()]
    paths += [fresh/'manifest.json', stage/'XMASTREE.html']
    changes = []
    try:
        for src in paths:
            target = HERE/src.relative_to(stage)
            old = previous/src.name
            if target.exists():
                old.hardlink_to(target)
            changes.append((target, old))
            if src.exists():
                src.replace(target)
            else:
                target.unlink()
    except BaseException:
        for target, old in reversed(changes):
            if old.exists():
                old.replace(target)
            else:
                target.unlink(missing_ok=True)
        raise


def prepare(stage, shows):
    manifest = []
    for show in shows:
        gif = b64decode(show['gif'])
        frames = b64decode(show['frames'])
        # Tuning edits the one global palette in place, leaving the LZW stream alone.
        if gif[:6] != b'GIF89a' or gif[10] & 135 != 135:
            raise ValueError('Studio requires a 256-entry global colour table')
        manifest.append(dict(id=show['id'], name=show['name'], description=show['description'],
                             frames=len(frames)//633,
                             nominal_fps=show['fps'], delay_ms=DELAY_MS, bytes=len(gif),
                             sha256=sha256(gif).hexdigest(),
                             **{key: show[key] for key in ('sequence','stage','once','previewOnly')
                                if show.get(key)}))
    data = json.dumps(dict(leds=layout(), shows=shows, starStart=256-STAR_STEPS),
                      separators=(',', ':')).replace('<', r'\u003c')
    html = (HERE/'studio.html').read_text()
    for name in ['studio.css', 'wall.js', 'tree.js', 'simulator.js', 'inspector.js', 'studio.js']:
        html = html.replace('/* '+name+' */', (HERE/name).read_text())
    html = html.replace('/* DATA */', data)
    (stage/'XMASTREE.html').write_text(html)
    (stage/'exports'/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')


if __name__ == '__main__':
    build()
