"""Generate the Pages entry and small, cacheable downloads from the offline build."""
import base64
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re

CHUNK = 224 * 1024


def publish(root, template, blocks, reader):
    output = root / 'web'
    output.mkdir(exist_ok=True)
    keep = set()

    def write(data, ext='bin'):
        name = 'game-' + hashlib.sha256(data).hexdigest()[:20] + '.' + ext
        path = output / name
        if not path.exists() or path.read_bytes() != data:
            path.write_bytes(data)
        keep.add(name)
        return 'web/' + name

    # Thumbnails are requested only when a card or the building tray is visible.
    template = re.sub(r'(?<=src=")data:image/webp;base64,([A-Za-z0-9+/=]+)',
                      lambda m: write(base64.b64decode(m[1]), 'webp'), template)
    groups = defaultdict(list)
    for tag in blocks:
        name = tag.split('id="asset-', 1)[1].split('"', 1)[0]
        data = base64.b64decode(tag.split('>', 1)[1].split('<', 1)[0])
        # Keep each large geometry pair and all set-specific textures independent.
        # Bundle the many tiny shared pieces to avoid a request per buffer view.
        if re.fullmatch('[iv][0-9]+', name) and len(data) < 105000:
            group = 'shared'
        else:
            group = name
        groups[group].append((name, data))
    table = {}
    for items in groups.values():
        payload = b''.join(data for _, data in items)
        files = [write(payload[i:i+CHUNK]) for i in range(0, len(payload), CHUNK)]
        start = 0
        for name, data in items:
            stop = start + len(data)
            table[name] = [[files[i], min(CHUNK, len(payload)-i*CHUNK),
                            max(0, start-i*CHUNK), min(CHUNK, stop-i*CHUNK)]
                           for i in range(start//CHUNK, (stop-1)//CHUNK+1)]
            start = stop
    loader = reader.replace('@FILES@', json.dumps(table, separators=(',', ':')))
    template = template.replace('@NETWORK@', loader).replace('@ASSETS@', '')
    page = root / 'index.html'
    page.write_text(template, encoding='utf8', newline='\n')
    # Only retire generated, content-addressed files from prior builds.
    for old in output.iterdir():
        if old.name not in keep and re.fullmatch(r'game-[0-9a-f]{20}\.(bin|webp)', old.name) and old.is_file():
            old.unlink()
    print('Pages:', page.stat().st_size, 'bytes in index,', len(keep), 'assets')
