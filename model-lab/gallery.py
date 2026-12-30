"""Build the offline gallery from source without writing standalone pages."""
from pathlib import Path
from tempfile import TemporaryDirectory
from sticker_assets import assets
from player_asset import with_exploration
from pack_single import aligners, action_groups, render_page, with_lighting, interface_style
from PIL import Image, ImageOps
import json, re, io, base64, sys
from zipfile import ZipFile, ZIP_DEFLATED

lab=Path(__file__).resolve().parent
root=lab.parent
shots=lab/'previews'
codes=['70620','70657','71741','71799','71837']
names=['城市','码头','花园','集市','工坊']
eng=['CITY','DOCKS','GARDENS','MARKETS','WORKSHOPS']
imports=None
pages={}
catalog={}
cards=[]
sticker_assets={}
sticker_refs={}
for i,code in enumerate(codes):
    stickers=assets(code)
    sticker_assets[code],sticker_refs[code]=stickers
    doc=render_page(code,stickers=stickers)
    js=re.search(r'<script type="importmap">(.*?)</script>',doc).group(1)
    if imports is None:imports=js
    assert imports==js
    pages[code]=doc.replace(js,'@SHARED_IMPORTS@')
    img=Image.open(shots/(code+'.png')).convert('RGB')
    buf=io.BytesIO()
    ImageOps.fit(img,(468,630),method=Image.Resampling.LANCZOS).save(buf,'WEBP',quality=90)
    thumb=base64.b64encode(buf.getvalue()).decode()
    info=json.loads((lab/'districts'/(code+'.json')).read_text(encoding='utf8'))
    w,d=info['footprint']
    catalog[code]=dict(name=names[i],size=[w,d],parts=info['parts'])
    cards.append(f'''<a class="card" href="#{code}"><div class="pic"><img width="468" height="630" src="data:image/webp;base64,{thumb}" alt="{names[i]}三维预览"></div>
    <section><small>{code}　/　{eng[i]}</small><h2>{names[i]}<span aria-hidden="true">↗</span></h2></section></a>''')

def encode(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')

fig=render_page('figures')
assert imports in fig
pages['figures']=fig.replace(imports,'@SHARED_IMPORTS@')
gallery=(lab/'gallery.html').read_text(encoding='utf8')
builder=(lab/'builder.html').read_text(encoding='utf8')
layout='\n'.join((lab/path).read_text(encoding='utf-8-sig') for path in ('layout.js','drag-layout.js','water-board.js'))
builder=builder.lstrip('\ufeff').replace('@CATALOG@',encode(catalog)).replace('@LAYOUT@',layout).replace('@BUILDER@',(lab/'builder.js').read_text(encoding='utf-8-sig'))
for ext in ('js','html','css'):
    builder=builder.replace('@HOME_'+ext.upper()+'@',(lab/('home.'+ext)).read_text(encoding='utf8'))
builder=builder.replace('@HOME_LOGO@',base64.b64encode((lab/'home-brand.svg').read_bytes()).decode())
builder=with_lighting(with_exploration(builder))
builder=builder.replace('@STICKER_SURFACE@',(lab/'sticker_surface.js').read_text(encoding='utf8'))
# The builder uses the same checked groups and program implementations as the
# single-set pages. Programs use the same inert bindings for model-only playback.
def read(path):
    return (lab/path).read_text(encoding='utf-8-sig')

specs={}
programs=[]
bindings=[]
for code in codes:
    spec=json.loads(read('districts/'+code+'-modules.json'))
    glb=lab/('' if code=='70620' else 'districts')/(code+'.glb')
    spec['groups']=action_groups(lab/'districts'/(code+'-actions.json'),spec,glb.read_bytes())
    specs[code]=spec
    base=Path('sets')/code
    def optional(ext):
        path=base/('mechanisms.'+ext)
        return read(path) if (lab/path).is_file() else ''
    script=optional('js')
    if script:
        programs.append(encode(code)+':(function(){\n'+script+'\nreturn installSetMechanisms;})()')
    if code=='71799':
        bindings.append(read('market-ride.html'))
    bindings.append(optional('html'))

runtime=[aligners(codes), 'const setSpecs='+encode(specs)+';', 'const setPrograms={'+','.join(programs)+'};']
runtime.extend(read(name+'.js') for name in ('rope','crane-cable','market-cable','mechanics','market-ride',
                                             'mechanism-player','builder-mechanisms'))
builder=builder.replace('@MECHANISMS@','\n'.join(runtime))
builder=builder.replace('@PROGRAM_BINDINGS@',''.join(bindings))
# Share the large UI assets across the embedded pages, as with the import map.
theme=interface_style()
gallery=gallery.replace('@INTERFACE_STYLE@',theme)
pages={code:page.replace(theme,'@SHARED_THEME@') for code,page in pages.items()}
builder=builder.replace(theme,'@SHARED_THEME@')
gallery=gallery.replace('@CARDS@',''.join(cards)).replace('@LIBRARY@',encode(imports)).replace('@PAGES@',encode(pages)).replace('@ASSEMBLY@',encode(builder))
gallery=gallery.replace('@STICKERS@',encode(sticker_assets)).replace('@STICKER_REFS@',encode(sticker_refs))
archive=root/'五套街景.html'
# Replace the finished file in one step, even while the previous HTML is open.
with TemporaryDirectory(dir=root) as folder:
    output=Path(folder)/archive.name
    output.write_text(gallery,encoding='utf8',newline='\n')
    output.replace(archive)
if '--zip' in sys.argv:
    with ZipFile(root/'五套街景-独立网页.zip','w',compression=ZIP_DEFLATED) as out:
        for code,title in [*zip(codes,names), ('figures','皮肤选择')]:
            name=title if code=='figures' else code+'-'+title
            out.writestr(name+'.html',pages[code].replace('@SHARED_IMPORTS@',imports).replace('@SHARED_THEME@',theme))
print(archive,archive.stat().st_size)
