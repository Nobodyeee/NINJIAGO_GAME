"""Build the offline gallery from source without writing standalone pages."""
from pathlib import Path
from tempfile import TemporaryDirectory
from sticker_assets import assets
from player_asset import with_exploration
from pack_single import aligners, action_groups, render_page, with_lighting, interface_style, import_map
from gallery_assets import block, model_blocks
from web_assets import publish
from PIL import Image, ImageOps
import json, io, base64, sys
from zipfile import ZipFile, ZIP_DEFLATED

lab=Path(__file__).resolve().parent
root=lab.parent
shots=lab/'previews'
codes=['70620','70657','71741','71799','71837']
names=['城市','码头','花园','集市','工坊']
eng=['CITY','DOCKS','GARDENS','MARKETS','WORKSHOPS']
catalog={}
cards=[]
sticker_assets={}
# The collection preview uses the live street viewer and the same five archives.
collection_thumb=base64.b64encode((shots/'collection.webp').read_bytes()).decode()
cards.append(f'''<a class="card" href="#collection"><div class="pic"><img loading="lazy" width="468" height="630" src="data:image/webp;base64,{collection_thumb}" alt="五套街景组合预览"></div>
    <section><small>01 — 05　/　CITY</small><h2>五件套<span aria-hidden="true">↗</span></h2></section></a>''')
for i,code in enumerate(codes):
    sticker_assets[code]=assets(code)
    img=Image.open(shots/(code+'.png')).convert('RGB')
    buf=io.BytesIO()
    ImageOps.fit(img,(468,630),method=Image.Resampling.LANCZOS).save(buf,'WEBP',quality=90)
    thumb=base64.b64encode(buf.getvalue()).decode()
    info=json.loads((lab/'districts'/(code+'.json')).read_text(encoding='utf8'))
    w,d=info['footprint']
    catalog[code]=dict(name=names[i],size=[w,d],parts=info['parts'])
    cards.append(f'''<a class="card" href="#{code}"><div class="pic"><img loading="lazy" width="468" height="630" src="data:image/webp;base64,{thumb}" alt="{names[i]}三维预览"></div>
    <section><small>{code}　/　{eng[i]}</small><h2>{names[i]}<span aria-hidden="true">↗</span></h2></section></a>''')

def encode(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')

gallery=(lab/'gallery.html').read_text(encoding='utf8')
builder=(lab/'builder.html').read_text(encoding='utf8')
layout='\n'.join((lab/path).read_text(encoding='utf-8-sig') for path in ('layout.js','drag-layout.js','water-board.js'))
builder=builder.lstrip('\ufeff').replace('@CATALOG@',encode(catalog)).replace('@LAYOUT@',layout).replace('@BUILDER@',(lab/'builder.js').read_text(encoding='utf-8-sig'))
for ext in ('js','html','css'):
    builder=builder.replace('@HOME_'+ext.upper()+'@',(lab/('home.'+ext)).read_text(encoding='utf8'))
logo=base64.b64encode((lab/'home-brand.svg').read_bytes()).decode()
builder=builder.replace('@HOME_LOGO@',logo).replace('@MENU_BACKGROUND@',base64.b64encode((shots/'mobile.webp').read_bytes()).decode())
builder=with_lighting(with_exploration(builder))
builder=builder.replace('@STICKER_SURFACE@',(lab/'sticker_surface.js').read_text(encoding='utf8'))
# The builder uses the same checked groups and program implementations as the
# single-set pages. Programs use the same inert bindings for model-only playback.
def read(path):
    return (lab/path).read_text(encoding='utf-8-sig')

models={'figures':(lab/'districts/figures.glb').read_bytes()}
specs={}
programs=[]
bindings=[]
for code in codes:
    spec=json.loads(read('districts/'+code+'-modules.json'))
    glb=lab/('' if code=='70620' else 'districts')/(code+'.glb')
    models[code]=glb.read_bytes()
    spec['groups']=action_groups(lab/'districts'/(code+'-actions.json'),spec,models[code])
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
gallery=gallery.replace('@CARDS@',''.join(cards)).replace('@CODES@',encode(codes))
gallery=gallery.replace('@ASSET_READER@',read('gallery-assets.js'))
# Keep the attachment's initial script small. Decode just the requested view.
blocks=[block('library',import_map()),block('builder',builder.replace(theme,'@SHARED_THEME@'))]
for code in models:
    page=render_page(code,shared=True).replace(theme,'@SHARED_THEME@')
    blocks.append(block('page-'+code,page))
    if code in sticker_assets:
        blocks.append(block('stickers-'+code,encode(sticker_assets[code])))
blocks.extend(model_blocks(models))
publish(root,gallery,blocks,read('web-assets.js'))
gallery=gallery.replace('@NETWORK@','const onlineAsset=null;').replace('@ASSETS@','\n'.join(blocks))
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
            out.writestr(name+'.html',render_page(code,stickers=sticker_assets.get(code)))
print(archive,archive.stat().st_size)
