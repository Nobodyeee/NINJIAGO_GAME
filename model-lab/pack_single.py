"""Package existing GLBs into independent offline pages without the raw LDraw library."""
import base64
import gzip
import html
import json
from pathlib import Path
import sys
from sticker_assets import assets
from player_asset import with_exploration

LAB = Path(__file__).resolve().parent
HOME = LAB.parent
DEST = LAB / 'districts'


def package(code):
    if code=='70620':
        info=dict(title='城市',english='CITY',footprint=[32,32],view=[.76,.44,1])
        glb=LAB/'70620.glb'
        attribution='credits.txt'
    else:
        info=json.loads((DEST/(code+'.json')).read_text(encoding='utf8'))
        glb=DEST/(code+'.glb')
        attribution='districts/'+code+'-credits.txt'
    def read(path):
        return (LAB/path).read_text(encoding='utf8')
    def mod(path):
        data=read('three/'+path).replace('../utils/BufferGeometryUtils.js','three/addons/utils/BufferGeometryUtils.js')
        return 'data:text/javascript;base64,'+base64.b64encode(data.encode()).decode()
    imports={'three':mod('build/three.module.js')}
    for key in ['controls/OrbitControls.js','loaders/GLTFLoader.js','utils/BufferGeometryUtils.js']:
        imports['three/addons/'+key]=mod('examples/jsm/'+key)
    doc=read('figures.html' if code=='figures' else 'district.html')
    data=glb.read_bytes()
    # The layout editor still consumes unmodified GLBs and drags whole sets.
    assembly_view = code in ('70620','70657','71741','71799','71837')
    assembly_setup = 'null'
    assembly_panel=assembly_style=assembly_js=''
    if assembly_view:
        doc=with_exploration(doc)
        config = json.loads(read('districts/'+code+'-modules.json'))
        assert config['set'] == code
        config.update(title=info['title'],view=info['view'])
        assembly_js=read('docks.js')+'\n'+read('mechanism-player.js')
        if code in ('70657','71837'):
            assembly_js+='\n'+read('crane-cable.js')
        assembly_style=read('docks.css')
        assembly_panel='<div id="dock-label" hidden></div>'
        if code=='70657':
            actions=json.loads(read('districts/70657-actions.json'))
            assert actions['set']==code and actions['parts']==config['parts'] and actions['groups']
            assert all(g['triggerMode'] in ('part','both') for g in actions['groups'])
            config['groups']=actions['groups']
        assembly_panel=read('docks.html').replace('@MECHANISM_PANEL@',read('mechanisms.html'))+assembly_panel
        assembly_style+='\n'+read('mechanisms.css')
        assembly_js+='\n'+read('mechanisms.js')
        if code=='71799':
            assembly_js+='\n'+read('market-cable.js')+'\n'+read('market-ride.js')
            assembly_style+='\n'+read('market-ride.css')
            assembly_panel=assembly_panel.replace('<div id="mech-list">',read('market-ride.html')+'<div id="mech-list">')
        assembly_setup = ('installDocks({model,camera,controls,renderer,render,floor},'
                          + json.dumps(config,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c') + ')')
    sticker_images,sticker_refs=assets(code)
    tokens=dict(TITLE=info['title'],CODE=code,ENGLISH=info['english'],
                ROSTER=json.dumps(info.get('roster',[]),ensure_ascii=False),CREDITS=html.escape(read('three/LICENSE')+'\n'+read(attribution)),
                IMPORTS=json.dumps(dict(imports=imports)),MODEL=base64.b64encode(gzip.compress(data,6,mtime=0)).decode(),
                STICKER_SURFACE=read('sticker_surface.js'),
                ASSEMBLY_STYLE=assembly_style,ASSEMBLY_PANEL=assembly_panel,ASSEMBLY_JS=assembly_js,
                ASSEMBLY_SETUP=assembly_setup,
                STICKER_REFS=json.dumps(sticker_refs,separators=(',',':')),
                STICKERS=json.dumps(sticker_images,separators=(',',':')))
    for k,v in tokens.items():doc=doc.replace('@'+k+'@',v)
    if code=='70620':
        doc=doc.replace('幻影忍者城市城市','幻影忍者城市')
    (HOME/(code+'.html')).write_text(doc,encoding='utf8')


if __name__ == '__main__':
    for code in sys.argv[1:] or ['70620','70657','71741','71799','71837','figures']:
        package(code)
