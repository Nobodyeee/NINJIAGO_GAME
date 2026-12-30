"""Extract a neutral, jointed walker from the project's existing minifigure mesh."""
from functools import cache
import json
from pathlib import Path
import struct
import numpy as np

LAB = Path(__file__).resolve().parent


@cache
def player_data():
    raw = (LAB/'districts/figures.glb').read_bytes()
    size, = struct.unpack_from('<I', raw, 12)
    model = json.loads(raw[20:20+size])
    unit = model['scenes'][0]['extras']['stud']
    nodes = [n for n in model['nodes'] if n.get('extras', {}).get('figure') == '70657-03']
    assert len(nodes) == 10

    def attribute(index):
        accessor = model['accessors'][index]
        view = model['bufferViews'][accessor['bufferView']]
        assert 'byteStride' not in view
        offset = 28 + size + view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        dtype = {5126:'<f4', 5125:'<u4', 5123:'<u2'}[accessor['componentType']]
        n = {'VEC3':3, 'SCALAR':1}[accessor['type']]
        return np.frombuffer(raw, dtype, n * accessor['count'], offset).reshape(-1, n)

    # Keep the source shoulder and hip pivots. A hand travels with its own arm.
    hip = next(n for n in nodes if n['extras']['part'] == '3815b')
    origin = np.array(hip['matrix'][12:15])
    origin[1] = 0
    figures = []
    for node in nodes:
        part = node['extras']['part']
        mesh = model['meshes'][node['mesh']]['primitives'][0]
        matrix = np.array(node['matrix']).reshape(4,4).T
        vertices = attribute(mesh['attributes']['POSITION'])
        vertices = (vertices @ matrix[:3,:3].T + matrix[:3,3] - origin) / unit
        pivot = (matrix[:3,3] - origin) / unit
        figures.append([part, pivot.round(4).tolist(), vertices.round(4).ravel().tolist(),
                        attribute(mesh['indices']).ravel().tolist()])
    names = {p+'.dat' for p,*_ in figures}
    credits = (LAB/'districts/figures-credits.txt').read_text('utf8').splitlines()
    sources = [line for line in credits if line.split(' | ',1)[0].split('/')[-1] in names]
    assert len(sources) == len(names)
    return json.dumps(figures, separators=(',',':')), '\n'.join([
        'Walker adapted from the 70657 figure collection (MOCS.APP). Recoloured and rigged.',
        credits[1], *sources])


def with_walker(page):
    data, credits = player_data()
    code = (LAB/'walker.js').read_text('utf8').replace('@PLAYER_DATA@', data)
    return page.replace('@WALKER_JS@', code).replace('@PLAYER_CREDITS@', credits)


def with_exploration(page):
    for kind, extension in [('STYLE','css'), ('PANEL','html'), ('JS','js')]:
        text = (LAB/('exploration.'+extension)).read_text('utf8')
        page = page.replace('@EXPLORATION_'+kind+'@', text)
    return with_walker(page)
