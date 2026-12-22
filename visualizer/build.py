"""Create a portable studio and test files without serving any local directories."""
from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import json

from layout import layout
from shows import EXPORTS, STAR_STEPS, DELAY_MS, all_shows, generate

HERE = Path(__file__).resolve().parent


def build():
    shows = generate(all_shows())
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
                             sha256=sha256(gif).hexdigest()))
    data = json.dumps(dict(leds=layout(), shows=shows, starStart=256-STAR_STEPS),
                      separators=(',', ':')).replace('<', r'\u003c')
    html = (HERE/'studio.html').read_text()
    for name in ['studio.css', 'wall.js', 'tree.js', 'simulator.js', 'inspector.js', 'studio.js']:
        html = html.replace('/* '+name+' */', (HERE/name).read_text())
    html = html.replace('/* DATA */', data)
    (HERE/'XMASTREE.html').write_text(html)
    # Remove GIFs left behind by scenes that were deleted since the last build.
    built = {show['id'] + '.gif' for show in shows}
    for stale in EXPORTS.glob('*.gif'):
        if stale.name not in built:
            stale.unlink()
    (HERE/'exports'/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')
    print(f"Built {len(shows)} shows in {HERE/'XMASTREE.html'}")


if __name__ == '__main__':
    build()
