"""Build independently addressable parts for the four additional districts.
Horizontal coordinates count studs from the back left. Height is in plates.
"""
import base64
import gzip
import html
import json
import math
import struct
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from functools import cache
from pathlib import Path
from zipfile import ZipFile
import numpy as np
from convert import STUD, FLIP, DATA, PAINT, PARTS, placement, geometry, palette, credits
from sticker_assets import assets
from studio import Studio, links

LAB = Path(__file__).resolve().parent
HOME = LAB.parent
DEST = LAB / 'districts'
DEST.mkdir(exist_ok=True)
SETS = {
    'figures': ('人仔展示区','FIGURES',0,0,[.01,.36,1]),
    '70620-A': ('城市','CITY',32,32,[.76,.44,1]),
    '70657-A': ('码头','DOCKS',48,32,[.4,.46,1]),
    '70657': ('码头','DOCKS',48,32,[.4,.46,1]),
    '71741': ('花园','GARDENS',48,32,[.52,.41,1]),
    '71799': ('集市','MARKETS',64,32,[-.32,.42,1]),
    '71837': ('工坊','WORKSHOPS',32,32,[.85,.48,1]),
}
I=np.eye(3)
def rot(deg=0,axis='y'):
    a=math.radians(deg)
    c,s=math.cos(a),math.sin(a)
    i='xyz'.index(axis)
    j,k=(i+1)%3,(i+2)%3
    m=I.copy()
    m[j,j]=m[k,k]=c
    m[j,k]=-s
    m[k,j]=s
    return m.round(9)

def begin(code):
    global W,D,layout,section,seq
    W,D=SETS[code][2:4]
    layout=[]
    seq=Counter()
    section='base'

def group(label):
    global section
    section=label

def add(part,color,x,y,z,a=0,tag=None):
    if isinstance(a,(int,float)):
        a=rot(a)
    seq[section]+=1
    name=str(part).removesuffix('.dat')+'.dat'
    pos=np.array([x-W/2,y*.4,z-D/2])*STUD
    layout.append((section,str(tag or seq[section]),name,str(color),a,pos))

def docks():
    src=DATA/'70657.lxf'
    if not src.exists():
        from urllib.request import urlopen
        with urlopen('https://mocs.app/get/ugj7cbxj_70657',timeout=30) as resp:
            src.write_bytes(resp.read())
    with ZipFile(src) as z:
        root=ET.fromstring(z.read('IMAGE100.LXFML'))
    ref={k:i for i,g in enumerate(root.iter('Group')) for k in g.get('partRefs','').split(',') if k}
    assert len(ref)==3461
    R=rot(-90)
    def origin(key):
        return placement(root.find(".//Part[@designID='"+key+"']"),PARTS.get(key,key+'.dat'))[1]
    mid=origin('3811')*2/3+origin('2748')/3
    for p in root.iter('Part'):
        k=p.get('refID')
        if k not in ref:continue
        # The skeleton on the plinth (3273–3276) is a permanent decoration.
        if len(p.findall('Bone'))>1:
            print('Excluded flexible element',p.get('designID'),k)
            continue
        group('source-'+str(ref[k]))
        name=PARTS.get(p.get('designID'),p.get('designID')+'.dat')
        a,pt=placement(p,name)
        v=R@(pt-mid)/.8
        if name in ('3811.dat','3857.dat'):
            v=np.round(v)
        add(name,PAINT[p.get('materials').split(',')[0]],v[0]+W/2,v[1]/.4,v[2]+D/2,R@a,k)
    assert set(range(3273,3277)) <= {int(p[1]) for p in layout}

def export(code,model=None,meta=None,figure_data=None):
    title,eng,w,d,cam=SETS[code]
    if figure_data:
        source='Stephan (70620) | MOCS.APP (70657) | andromalin (71741, 71799, 71837)'
        geo=figure_data['shape']
    elif model:
        source='andromalin | '+links(model.code)[0]
        geo=model.shape
    else:
        assert code=='70657'
        source='https://mocs.app/get/ugj7cbxj_70657'
        geo=geometry
    colors=palette()
    gl=dict(asset=dict(version="2.0", generator="district-builder",copyright=source+" | LDraw.org contributors CC BY 4.0"),
            scene=0,scenes=[dict(nodes=[],extras=dict(set=code,stud=STUD,footprint=[w,d],source=source))],
            nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[])
    data=bytearray()
    ldr=['0 '+code+' '+eng+' - '+source,'0 // See '+code+'-credits.txt']
    def put(key,entry):
        gl[key].append(entry)
        return len(gl[key])-1
    def buf(values,ispos):
        arr=np.ascontiguousarray(values,dtype='<f4' if ispos else '<u4')
        view=put('bufferViews',dict(buffer=0,byteLength=arr.nbytes,byteOffset=len(data),target=34962 if ispos else 34963))
        data.extend(arr.tobytes())
        info=dict(bufferView=view,count=len(arr),type='VEC3' if ispos else 'SCALAR',componentType=5126 if ispos else 5125)
        if ispos: info.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
        return put('accessors',info)
    @cache
    def shape(part):
        tri=geo(part)
        assert len(tri),part
        v,idx=np.unique(np.round(tri.reshape(-1,3),4),axis=0,return_inverse=True)
        v=v@FLIP*(STUD/20)
        return dict(attributes=dict(POSITION=buf(v,True)),indices=buf(idx.ravel(),False))
    @cache
    def mat(col):
        label,rgb,glass=colors[col]
        desc=dict(name=label,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=rgb+[.38 if glass else 1],roughnessFactor=.58,metallicFactor=.22 if col in ['297','179'] else 0))
        if glass:desc['alphaMode']='BLEND'
        return put('materials',desc)
    @cache
    def mesh(part,col):
        return put('meshes',dict(name=part,primitives=[dict(**shape(part),material=mat(col))]))
    groups={}
    ids=set()
    tris=0
    boards=[]
    for sec,key,part,col,a,pt in layout:
        if sec not in groups:
            groups[sec]=put('nodes',dict(name=sec,children=[]))
            gl['scenes'][0]['nodes'].append(groups[sec])
        uid=code+'_'+sec+'_'+key
        assert uid not in ids
        ids.add(uid)
        transform=np.eye(4)
        transform[:3,:3]=a
        transform[:3,3]=pt
        assert np.isfinite(transform).all() and abs(abs(np.linalg.det(a))-1)<.002,uid
        node=dict(mesh=mesh(part,col),name=uid,matrix=transform.T.round(7).ravel().tolist(),
                  extras=dict(part=part[:-4],color=col,group=sec,ref=key))
        if meta: node['extras'].update(meta[key])
        gl['nodes'][groups[sec]]['children'].append(put('nodes',node))
        tris+=len(geo(part))
        if part in ['3811.dat','3857.dat']:
            verts=geo(part).reshape(-1,3)@FLIP@a.T/20+pt/STUD
            boards.append(np.array([verts.min(0),verts.max(0)])[:,[0,2]])
        values=[*(FLIP@pt*(20/STUD)),*(FLIP@a@FLIP).ravel()]
        ldr.append('1 '+col+' '+' '.join(f'{n:.6f}'.rstrip('0').rstrip('.') for n in values)+' '+part)
    if not figure_data:
        lo=np.min([v[0] for v in boards],axis=0)
        hi=np.max([v[1] for v in boards],axis=0)
        assert np.allclose(hi-lo,[w,d],atol=.001) and np.allclose(hi+lo,[0,0],atol=.001),(lo,hi)
        assert abs(sum(np.prod(v[1]-v[0]) for v in boards)-w*d)<.02
    gl['buffers']=[dict(byteLength=len(data))]
    desc=json.dumps(gl,separators=(',',':'),allow_nan=False).encode()
    desc+=b' '*(-len(desc)%4)
    doc=struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+len(data),len(desc),b'JSON')+desc+struct.pack('<I4s',len(data),b'BIN\0')+data
    (DEST/(code+'.glb')).write_bytes(doc)
    if model:
        extra={name for _,_,name,*_ in layout if name in model.external}
        if extra:
            ldr.insert(0,'0 FILE '+code+'.ldr')
            for name in sorted(extra):
                ldr.extend(['0 NOFILE','0 FILE '+name,'0 Studio embedded part '+name])
                for tri in model.external[name]:
                    ldr.append('3 16 '+' '.join(f'{v:.5f}'.rstrip('0').rstrip('.') for v in tri.flat))
            ldr.append('0 NOFILE')
    if not figure_data: (DEST/(code+'.ldr')).write_text('\n'.join(ldr)+'\n',encoding='utf8')
    credit='\n'.join([source,'LDraw parts | https://library.ldraw.org/ | https://creativecommons.org/licenses/by/4.0/',
                       'Facets triangulated. Primary colors only.']+[k+' | '+v for k,v in sorted(credits.items())])
    (DEST/(code+'-credits.txt')).write_text(credit,encoding='utf8')
    info=dict(code=code,title=title,english=eng,stud=STUD,footprint=[w,d],boards=[v.round(4).tolist() for v in boards],
              parts=len(ids),triangles=tris,groups=dict(seq),source=source,view=cam)
    if model:
        info.update(model.summary())
        assert info['studioNodes']==info['parts']+info['figureParts']+sum(info['spares'].values())
    if figure_data: info.update(figure_data['info'])
    (DEST/(code+'.json')).write_text(json.dumps(info,indent=2,ensure_ascii=False),encoding='utf8')
    print(code,len(ids),len(groups),tris,'triangles',len(doc),'bytes',flush=True)
    return info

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
        config = json.loads(read('districts/'+code+'-modules.json'))
        assert config['set'] == code
        config.update(title=info['title'],view=info['view'])
        assembly_js=read('docks.js')+'\n'+read('mechanism-player.js')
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
    (HOME/(code+'-逐件版.html')).write_text(doc,encoding='utf8')

if __name__=='__main__':
    for code in sys.argv[1:] or ['70657','71741','71799','71837']:
        if code=='70620':
            package(code)
            continue
        begin(code)
        credits.clear()
        geometry.cache_clear()
        if code=='70657':
            docks()
            export(code)
        else:
            model=Studio(code[:5])
            meta=model.put(sys.modules[__name__])
            export(code,model,meta)
        package(code)
