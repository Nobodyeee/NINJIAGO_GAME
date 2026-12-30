"""Package existing GLBs into independent offline pages without the raw LDraw library."""
import base64
import gzip
import html
import json
import math
from pathlib import Path
import struct
import sys
from sticker_assets import assets
from player_asset import with_exploration, with_walker

LAB = Path(__file__).resolve().parent
HOME = LAB.parent
DEST = LAB / 'districts'
SETS = LAB / 'sets'


def action_groups(path, config, glb):
    """Check the exported v3 groups against the actual GLB, including gaps in refs."""
    if not path.is_file():
        if config['set']=='70657':
            raise FileNotFoundError(path)
        return []
    def check(ok, why):
        if not ok:
            raise ValueError(f'{path.name} · {why}')
    data=json.loads(path.read_text(encoding='utf-8-sig'))
    check(isinstance(data,dict) and data.get('set')==config['set'] and data.get('parts')==config['parts']
          and data.get('version')==3 and data.get('space')=='assembled-studs','套装、零件数或动作版本不符')
    groups=data.get('groups')
    check(isinstance(groups,list) and groups and 'draft' not in data,'请使用非空的已保存机关导出，不含草稿')
    size=struct.unpack_from('<I',glb,12)[0]
    nodes=json.loads(glb[20:20+size])['nodes']
    refs={int(n['extras']['ref']) for n in nodes if 'mesh' in n and 'ref' in n.get('extras',{})}
    check(len(refs)==config['parts'],'GLB 零件数量不符')
    names=set()
    def number(v):
        return type(v) in (int,float) and math.isfinite(v)
    def vector(v):
        return isinstance(v,list) and len(v)==3 and all(number(x) and abs(x)<=500 for x in v)
    for g in groups:
        name=g.get('name') if isinstance(g,dict) else None
        check(isinstance(name,str) and name.strip() and name.strip() not in names and len(name)<=36,'动作组名无效或重复')
        names.add(name.strip())
        actions=g.get('actions')
        check(isinstance(actions,list) and actions and all(isinstance(a,dict) for a in actions),name+' 缺少动作')
        check(g.get('triggerMode') in ('part','both','button') and g.get('playbackMode','alternate') in ('alternate','once'),name+' 触发或播放方式无效')
        if any(a.get('type')=='continuous' for a in actions):
            check(g['triggerMode']!='button' and all(a.get('type')=='continuous' for a in actions),name+' 无级调节须单独成组并允许拖动')
        for i,a in enumerate(actions):
            label=f'{name} [{i}] '
            ids=a.get('refs')
            check(isinstance(ids,list) and ids and all(type(r) is int and r in refs for r in ids)
                  and len(ids)==len(set(ids)),label+'零件编号缺失、无效或重复')
            check(a.get('type') in ('toggle','spin','continuous') and a.get('transform') in ('rotate','translate'),label+'动作类型无效')
            rotation=a['transform']=='rotate'
            limit=360 if rotation else 100
            amount=a.get('angleDeg' if rotation else 'distance')
            check(number(amount) and abs(amount)<=limit and (not rotation or amount!=0),label+'角度或距离无效')
            if a.get('unbounded'):
                check(a.get('unbounded') is True and rotation and a['type']=='continuous',label+'仅无级旋转允许不限角度')
            elif a['type']=='continuous':
                lo,hi=a.get('minValue'),a.get('maxValue')
                check(number(lo) and number(hi) and -limit<=lo<=0<=hi<=limit and lo<hi,label+'行程范围无效')
            check(type(a.get('step',1)) is int and 1<=a.get('step',1)<=99 and
                  number(a.get('delayMs',0)) and 0<=a.get('delayMs',0)<=60000,label+'步骤或等待时间无效')
            axis,pivot,direction=a.get('axis'),a.get('pivot'),a.get('direction')
            check(vector(pivot) and vector(axis) and direction in ('x','y','z','ab'),label+'转轴无效')
            if direction=='ab':
                check(vector(a.get('b')) and math.dist(a['b'],pivot)>.0001,label+'方向点无效')
                length=math.dist(a['b'],pivot)
                expected=[(b-p)/length for b,p in zip(a['b'],pivot)]
            else:
                expected=[int(direction==d) for d in 'xyz']
            check(math.dist(axis,expected)<.00001,label+'轴向与方向不符')
            coupling=a.get('coupling')
            if coupling is None:
                continue
            check(isinstance(coupling,dict) and a['type']=='continuous',label+'配合方式无效')
            src=coupling.get('source')
            check(type(src) is int and 0<=src<len(actions) and src!=i and actions[src].get('transform')=='rotate',label+'主动动作无效')
            value=coupling.get('ratio' if rotation else 'circumference')
            check(coupling.get('mode')==('sync-rotate' if rotation else 'rotate-translate')
                  and number(value) and 0<abs(value)<=(100 if rotation else 1000),label+'传动参数无效')
    return groups


def aligners(codes, sets=SETS):
    """Use identical rest corrections in the standalone viewer and layout builder."""
    entries=[]
    for code in codes:
        source=sets/code/'align.js'
        if source.is_file():
            entries.append(json.dumps(code)+':(function(){\n'+source.read_text(encoding='utf-8-sig')+'\nreturn alignSetParts;})()')
    return 'const setAligners={'+','.join(entries)+'};'


def interface_style():
    """Inline the common typeface, stroke mask and controls in an offline page."""
    brush=base64.b64encode((LAB/'home-brush.png').read_bytes()).decode()
    theme=(LAB/'theme.css').read_text(encoding='utf8').replace('@BRUSH@',brush)
    font=base64.b64encode((LAB/'menu.woff').read_bytes()).decode()
    license=(LAB/'menu-font-license.txt').read_text(encoding='utf8')
    return (f'/* {license} */\n'+"@font-face{font-family:'City Menu SC';font-weight:900;"
            +"src:url(data:font/woff;base64,"+font+") format('woff');font-display:swap}\n"+theme)


def with_lighting(doc):
    doc=doc.replace('</style>',interface_style()+'\n</style>',1)
    for key, ext in [('STYLE','css'),('JS','js')]:
        doc=doc.replace('@LIGHTING_'+key+'@',(LAB/('lighting.'+ext)).read_text(encoding='utf8'))
    return doc.replace('@RAIN_JS@',(LAB/'rain.js').read_text(encoding='utf8'))


def import_map():
    def mod(path):
        data=(LAB/'three'/path).read_text(encoding='utf8').replace('../utils/BufferGeometryUtils.js','three/addons/utils/BufferGeometryUtils.js')
        return 'data:text/javascript;base64,'+base64.b64encode(data.encode()).decode()
    imports={'three':mod('build/three.module.js')}
    for key in ['controls/OrbitControls.js','loaders/GLTFLoader.js','utils/BufferGeometryUtils.js']:
        imports['three/addons/'+key]=mod('examples/jsm/'+key)
    return json.dumps(dict(imports=imports))


def render_page(code, *, sets=SETS, actions_dir=DEST, stickers=None, shared=False):
    """Render directly from project inputs, keeping intermediate HTML in memory."""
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
    doc=with_lighting(read('figures.html' if code=='figures' else 'district.html'))
    if code=='figures':
        doc=with_walker(doc)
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
        config['groups']=action_groups(actions_dir/(code+'-actions.json'),config,data)
        assembly_js='\n'.join([aligners([code],sets),read('rope.js'),read('mechanics.js'),read('docks.js'),read('mechanism-player.js')])
        if code in ('70657','71837'):
            assembly_js+='\n'+read('crane-cable.js')
        assembly_style=read('docks.css')
        assembly_panel=read('docks.html')
        # Some programs update status and slider values even in model-only
        # playback. Bind those to an inert template outside the live controls.
        bindings=''
        if code=='71799':
            assembly_js+='\n'+read('market-cable.js')+'\n'+read('market-ride.js')
            bindings=read('market-ride.html')
        folder=sets/code
        def optional(ext):
            path=folder/('mechanisms.'+ext)
            return path.read_text(encoding='utf-8-sig') if path.is_file() else ''
        script=optional('js')
        if script:
            assembly_js+='\nconst setProgram=(function(){\n'+script+'\nreturn installSetMechanisms;})();'
            bindings+=optional('html')
        if bindings:
            assembly_panel+='<template id="program-bindings">'+bindings+'</template>'
        assembly_setup = ('installDocks({model,camera,controls,renderer,render,floor,lighting},'
                          + json.dumps(config,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c') + ')')
    if shared:
        sticker_data=f'await parent.districtStickers("{code}")'
    else:
        sticker_data=json.dumps(assets(code) if stickers is None else stickers,separators=(',',':'))
    tokens=dict(TITLE=info['title'],CODE=code,ENGLISH=info['english'],
                ROSTER=json.dumps(info.get('roster',[]),ensure_ascii=False),CREDITS=html.escape(read('three/LICENSE')+'\n'+read(attribution)),
                IMPORTS='@SHARED_IMPORTS@' if shared else import_map(),
                MODEL='' if shared else base64.b64encode(gzip.compress(data,6,mtime=0)).decode(),
                STICKER_SURFACE=read('sticker_surface.js'),
                ASSEMBLY_STYLE=assembly_style,ASSEMBLY_PANEL=assembly_panel,ASSEMBLY_JS=assembly_js,
                ASSEMBLY_SETUP=assembly_setup,
                STICKER_DATA=sticker_data)
    for k,v in tokens.items():doc=doc.replace('@'+k+'@',v)
    if code=='70620':
        doc=doc.replace('幻影忍者城市城市','幻影忍者城市')
    return doc


def package(code, *, output=HOME, sets=SETS, actions_dir=DEST):
    """Write an optional standalone page for development and single-set tests."""
    doc=render_page(code,sets=sets,actions_dir=actions_dir)
    (output/(code+'.html')).write_text(doc,encoding='utf8',newline='\n')


if __name__ == '__main__':
    for code in sys.argv[1:] or ['70620','70657','71741','71799','71837','figures']:
        package(code)
