"""Combine the five standalone viewers while sharing the embedded JS libraries."""
from pathlib import Path
from sticker_assets import assets
from player_asset import with_exploration
from pack_single import aligners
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
for i,code in enumerate(codes):
    doc=(root/(code+'.html')).read_text(encoding='utf8')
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

sticker_assets={}
sticker_refs={}
for code in codes:
    sticker_assets[code],sticker_refs[code]=assets(code)

fig=(root/'figures.html').read_text(encoding='utf8')
assert imports in fig
pages['figures']=fig.replace(imports,'@SHARED_IMPORTS@')
gallery=(lab/'gallery.html').read_text(encoding='utf8')
builder=(lab/'builder.html').read_text(encoding='utf8')
layout='\n'.join((lab/path).read_text(encoding='utf-8-sig') for path in ('layout.js','drag-layout.js'))
builder=builder.lstrip('\ufeff').replace('@CATALOG@',encode(catalog)).replace('@LAYOUT@',layout).replace('@BUILDER@',(lab/'builder.js').read_text(encoding='utf-8-sig'))
builder=with_exploration(builder)
builder=builder.replace('@STICKER_SURFACE@',(lab/'sticker_surface.js').read_text(encoding='utf8'))
builder=builder.replace('@CABLES@',aligners(codes)+'\n'+'\n'.join((lab/name).read_text(encoding='utf8') for name in ('rope.js','crane-cable.js','market-cable.js')))
gallery=gallery.replace('@CARDS@',''.join(cards)).replace('@LIBRARY@',encode(imports)).replace('@PAGES@',encode(pages)).replace('@ASSEMBLY@',encode(builder))
gallery=gallery.replace('@STICKERS@',encode(sticker_assets)).replace('@STICKER_REFS@',encode(sticker_refs))
archive=root/'五套街景.html'
archive.write_text(gallery,encoding='utf8',newline='\n')
if '--zip' in sys.argv:
    with ZipFile(root/'五套街景-独立网页.zip','w',compression=ZIP_DEFLATED) as out:
        for code,title in zip(codes,names):
            out.write(root/(code+'.html'),code+'-'+title+'.html')
        out.write(root/'figures.html','人仔展示区.html')
print(archive,archive.stat().st_size)
