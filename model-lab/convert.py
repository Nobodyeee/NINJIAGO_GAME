"""Local 70620 experiment. Map LDD positions to LDraw, then bake reusable meshes."""
import json
import math
import re
import struct
import xml.etree.ElementTree as ET
from collections import Counter
from functools import cache
from pathlib import Path
from zipfile import ZipFile

import numpy as np

OUT = Path(__file__).resolve().parent
DATA = OUT / 'inputs'
STUD = 0.32
FLIP = np.diag([1., -1., -1.])
LIB = ZipFile(DATA / 'complete.zip')
FILES = {p.lower(): p for p in LIB.namelist()}
MAP = ET.parse(DATA / 'ldraw.xml').getroot()
PARTS, PAINT = [{v.get('lego'): v.get('ldraw') for v in MAP.findall(t)}
                for t in ('Brick', 'Material')]
OFFSETS = {v.get('ldraw'): v for v in MAP.findall('Transformation')}
skipped = Counter()
credits = {}
# Boutique mannequins and maintenance robot, including their accessories.
DISPLAY_REFS = {*range(3556,3567),3666,3667,3668,*range(3670,3676),*range(4614,4625)}

# Book 2, step 326. The LXF has the four hats on edge, nested in the
# right order and orientation, but the entire row is parked beside the base.
SHOP_HATS = {'132', '131', '4860', '164'}


def placement(part, name):
    # Local XYZ axes are columns in the bone matrix. Offsets map in reverse.
    t = np.fromstring(part.find('Bone').get('transformation'), sep=',')
    a, p = t[:9].reshape(3, 3).T, t[9:]
    if name in OFFSETS:
        e = OFFSETS[name]
        x, y, z = (float(e.get('a' + i)) for i in 'xyz')
        k = np.array([[0., -z, y], [z, 0., -x], [-y, x, 0.]])
        theta = -float(e.get('angle'))
        a = a @ (np.eye(3) + math.sin(theta)*k + (1-math.cos(theta))*k@k)
        p = p - a @ np.array([float(e.get('t'+i)) for i in 'xyz'])
    return a, p


@cache
def geometry(name):
    # LDraw type 1 nests transforms, 3 and 4 describe faces. Lines are omitted.
    name = name.lower().replace('\\', '/')
    source = next((FILES[k] for k in ('ldraw/parts/'+name, 'ldraw/p/'+name)
                   if k in FILES), None)
    if not source:
        raise KeyError(name)
    doc = LIB.read(source).decode('utf-8-sig', errors='replace').splitlines()
    credits[source] = ' | '.join(l[2:] for l in doc
                                 if l.startswith(('0 Author:', '0 !LICENSE')))
    pieces, faces = [], []
    clockwise = invert = False
    for line in doc:
        s = line.split()
        if not s:
            continue
        if s[:2] == ['0','BFC']:
            if s[-1] in ('CCW','CW'):
                clockwise = s[-1] == 'CW'
            if 'INVERTNEXT' in s:
                invert = True
        elif s[0] == '1':
            m = np.array(s[5:14], dtype=float).reshape(3, 3)
            sub = geometry(' '.join(s[14:])) @ m.T + np.array(s[2:5], dtype=float)
            if invert != (np.linalg.det(m) < 0):
                sub = sub[:, ::-1]
            pieces.append(sub)
            invert = False
        elif s[0] in ('3','4'):
            n = int(s[0])
            q = np.array(s[2:2+3*n], dtype=float).reshape(n, 3)
            if clockwise:
                q = q[::-1]
            faces.append(q[:3])
            if n == 4:
                faces.append(q[[0,2,3]])
    if faces:
        pieces.append(np.stack(faces))
    return np.concatenate(pieces) if pieces else np.empty((0,3,3))


def palette():
    colors = {}
    for row in LIB.read('ldraw/LDConfig.ldr').decode('utf-8-sig').splitlines():
        m = re.match(r'0\s+!COLOUR\s+(\S+)\s+CODE\s+(\d+)\s+VALUE\s+#(\w{6})', row)
        if m:
            label, code, value = m.groups()
            rgb = np.array(list(bytes.fromhex(value))) / 255
            linear = np.where(rgb <= .04045, rgb / 12.92, ((rgb+.055)/1.055)**2.4)
            colors[code] = (label, linear.tolist(), 'ALPHA' in row)
    return colors


def export():
    with ZipFile(DATA / "stephan.lxf") as archive:
        root = ET.fromstring(archive.read("IMAGE100.LXFML"))
    board = root.find(".//Part[@designID='3811']")
    basis, origin = placement(board, '3811.dat')
    def point(ref, name):
        return placement(root.find(f".//Part[@refID='{ref}']"), name)[1]

    rack = (point(2596, '2412b.dat') + point(2624, '2412b.dat')) / 2
    # In LDraw units the radius is 30 and the rim is 5 behind the origin.
    # Seat the first rim 1 unit inside the rear rail (-20), on a grille rib.
    hat_shift = basis.T @ (rack - point(132, '93059.dat')) + np.array([0, 30, -14]) / 25
    colors = palette()
    gl = dict(asset=dict(version="2.0", generator="model-lab 70620",
                         copyright="Layout by Stephan (Eurobricks). Parts by LDraw.org contributors, CC BY 4.0. See credits.txt."),
              scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[],
              accessors=[], bufferViews=[])
    data = bytearray()
    ldr = ['0 70620 - building study', '0 Author: Stephan (Eurobricks), converted for local preview',
           '0 // Filtered layout. No steps. See README.md for limitations.']
    triangles = 0

    def add(field, obj):
        gl[field].append(obj)
        return len(gl[field])-1

    def buffer(a, kind):
        coords = kind == 'VEC3'
        a = np.ascontiguousarray(a, dtype='<f4' if coords else '<u4')
        view = add('bufferViews', dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes,
                   target=34962 if coords else 34963))
        data.extend(a.tobytes())
        attrs = dict(bufferView=view, count=len(a), type=kind, componentType=5126 if coords else 5125)
        if coords:
            attrs.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        return add('accessors', attrs)

    @cache
    def shape(name):
        tri = geometry(name)
        if not len(tri):
            raise KeyError(name)
        v, ix = np.unique(np.round(tri.reshape(-1,3), 4), axis=0, return_inverse=True)
        v = (v @ FLIP) * (STUD / 20)
        if name == '3811.dat':
            assert np.allclose(np.ptp(v,axis=0)[[0,2]], 32*STUD)
        return dict(attributes=dict(POSITION=buffer(v, 'VEC3')), indices=buffer(ix.ravel(), 'SCALAR'))

    @cache
    def material(code):
        label, rgb, glass = colors[code]
        desc = dict(name=label, doubleSided=True, pbrMetallicRoughness=dict(
                    baseColorFactor=rgb+[.73 if glass else 1], roughnessFactor=.6, metallicFactor=0))
        if glass:
            desc['alphaMode'] = 'BLEND'
        return add("materials", desc)

    @cache
    def mesh(name, code):
        return add('meshes', dict(name=name, primitives=[dict(**shape(name), material=material(code))]))

    for part in root.iter('Part'):
        ident = part.get('designID')
        name = PARTS.get(ident, ident + '.dat').lower()
        a, p = placement(part, name)
        p = basis.T @ (p - origin)
        a = basis.T @ a
        if part.get('refID') in SHOP_HATS:
            assert name == '93059.dat'
            p += hat_shift
        if p[1]<6 and (p[0]>14.5 or p[2]>15 or p[2]<-14.2):
            skipped['off-board'] += 1
            continue
        if len(part.findall('Bone')) > 1:
            skipped['flexible '+ident] += 1
            continue
        code = PAINT[part.get("materials").split(',')[0]]
        try:
            mid = mesh(name, code)
        except KeyError as err:
            skipped['missing '+str(err.args[0])] += 1
            continue
        mat = np.eye(4)
        mat[:3,:3] = a
        mat[:3,3] = p * (STUD / .8)
        node = dict(mesh=mid, matrix=mat.T.round(7).ravel().tolist(),
                    extras=dict(part=name[:-4],color=code,ref=part.get('refID')),
                    name=ident+'_'+part.get('refID'))
        gl['scenes'][0]['nodes'].append(add('nodes', node))
        triangles += len(geometry(name))
        values = [* (FLIP @ p * 25), *(FLIP @ a @ FLIP).ravel()]
        ldr.append(f'1 {code} ' + ' '.join(f'{v:.7f}'.rstrip('0').rstrip('.') for v in values) + ' ' + name)
    assert DISPLAY_REFS <= {int(n['extras']['ref']) for n in gl['nodes']}
    gl['buffers'] = [dict(byteLength=len(data))]
    (OUT/'districts').mkdir(exist_ok=True)
    (OUT/'districts'/'70620.json').write_text(json.dumps(dict(code='70620',title='城市',english='CITY',stud=STUD,footprint=[32,32],parts=len(gl['nodes']),triangles=triangles,view=[.76,.44,1]),ensure_ascii=False,indent=2),encoding='utf-8')
    desc = json.dumps(gl, separators=(',',':'), allow_nan=False).encode()
    desc += b' ' * (-len(desc) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28+len(desc)+len(data), len(desc), b'JSON')
    (OUT/'70620.glb').write_bytes(header+desc+struct.pack('<I4s', len(data), b'BIN\0')+data)
    (OUT/'70620.ldr').write_text('\n'.join(ldr)+'\n',encoding='utf-8')
    credit = ['70620 layout by Stephan (stephan3321). See README.md for source and edits.',
              'Parts from the LDraw.org Parts Library. https://library.ldraw.org/',
              'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
              'Converted to triangles. Linework and subpart color variation omitted.']
    credit += [key+' | '+val for key,val in sorted(credits.items())]
    (OUT/'credits.txt').write_text('\n'.join(credit)+'\n',encoding='utf-8')
    print(dict(bricks=len(root.findall('.//Brick')), parts=len(root.findall('.//Part')),
               placed=len(gl['nodes']), geometries=shape.cache_info().currsize,
               colors=len(gl['materials']), triangles=triangles, excluded=dict(skipped)))


if __name__ == '__main__':
    export()
