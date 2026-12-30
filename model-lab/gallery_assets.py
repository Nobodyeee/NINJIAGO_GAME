"""Build lossless, independently readable data blocks for the offline gallery."""
import base64
from collections import defaultdict
import gzip
import json
import struct

import numpy as np


def block(name, data):
    if isinstance(data, str):
        data = data.encode('utf8')
    data = gzip.compress(data, 6, mtime=0)
    # Bound the line length even in attachment previews that treat HTML as text.
    b64 = base64.b64encode(data).decode('ascii')
    lines = '\n'.join(b64[i:i+8192] for i in range(0, len(b64), 8192))
    return f'<script id="asset-{name}" type="application/octet-stream">{lines}</script>'


def model_blocks(models):
    """Group identical GLB buffers by the exact sets that use them.

    Preserve the header and JSON verbatim, including part numbers, transforms and
    all original offsets. A single viewer needs only the groups for that set.
    """
    owners = defaultdict(set)
    entries = {}
    blocks = []
    for code, raw in models.items():
        size, = struct.unpack_from('<I', raw, 12)
        doc = json.loads(raw[20:20+size])
        start = size+28
        assert raw[:4] == b'glTF' and raw[start-4:start] == b'BIN\x00'
        blocks.append(block('header-'+code, raw[:start]))
        views = []
        for v in doc['bufferViews']:
            assert start == size+28+v['byteOffset'] and v['buffer'] == 0
            end = start+v['byteLength']
            item = (v['target'], raw[start:end])
            assert len(item[1]) == v['byteLength'] and item[0] in (34962, 34963)
            owners[item].add(code)
            views.append(item)
            start = end
        assert start == len(raw)
        entries[code] = (len(raw), views)

    # Store positions without rounding. Delta coding the 32-bit triangle indices
    # in separate low and high byte lanes helps gzip on neighbouring triangles.
    groups = defaultdict(bytearray)
    locations = {}
    for item, codes in owners.items():
        target, data = item
        indices = target == 34963
        key = (indices, tuple(sorted(codes)))
        group = groups[key]
        locations[item] = (key, len(group), len(data))
        group.extend(data)
    names = {}
    for n, (key, group) in enumerate(groups.items()):
        indices = key[0]
        name = ('i' if indices else 'v')+str(n)
        names[key] = name
        data = group
        if indices:
            values = np.frombuffer(group, dtype='<u4')
            assert values.max() <= 65535
            delta = np.diff(values.astype('<u2'), prepend=np.zeros(1, dtype='<u2'))
            data = delta.view('u1').reshape(-1, 2).T.tobytes()
        blocks.append(block(name, data))
    manifest = {}
    for code, (length, views) in entries.items():
        # Group the copies so the decoder can release each block immediately.
        copies = defaultdict(list)
        dest = length - sum(len(v[1]) for v in views)
        for item in views:
            group, offset, count = locations[item]
            copies[names[group]].extend((offset, dest, count))
            dest += count
        manifest[code] = [length, copies]
    blocks.append(block('models', json.dumps(manifest, separators=(',', ':'))))
    return blocks
