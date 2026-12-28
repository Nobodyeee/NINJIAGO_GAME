"""Prepare a self-contained comparison of each source scan, PNG and callout."""
from pathlib import Path
import base64, json, io
from zipfile import ZipFile, ZIP_DEFLATED
import fitz
from PIL import Image
from sticker_mapping import FOLDERS, ROOT
from sticker_outlines import DIES
from sticker_assets import texture

def data(raw,fmt):
    return 'data:image/'+fmt+';base64,'+base64.b64encode(raw).decode()

def build():
    results={}
    cache=ROOT.parent/'tmp'/'pdfs'/'art'
    cache.mkdir(parents=True,exist_ok=True)
    with ZipFile(ROOT.parent/'五套贴纸-透明PNG.zip','w',compression=ZIP_DEFLATED) as archive:
        for code,folder in FOLDERS.items():
            path=ROOT/'stickers'/code
            info=json.loads((path/'mapping.json').read_text(encoding='utf8'))
            outlines=json.loads((path/'outlines.json').read_text(encoding='utf8'))
            books={int(p.stem):fitz.open(p) for p in (ROOT.parent/'doc'/folder).glob('*.pdf')}
            pages={}
            items=[]
            sheets={int(p.stem[-2:]):data(p.read_bytes(),'png') for p in path.glob('sheet-*.png')}
            for row in info['stickers']:
                hits={}
                for h in row['instructionPages']:
                    b,k=h['book'],h['page']
                    page=books[b][k-1]
                    tag=f'{b}-{k}'
                    if tag not in pages:
                        file=cache/f'{code}-{tag}.webp'
                        if not file.is_file() or file.stat().st_mtime < Path(books[b].name).stat().st_mtime:
                            a=page.get_pixmap(matrix=fitz.Matrix(1.55,1.55))
                            Image.frombytes('RGB',(a.width,a.height),a.samples).save(file,quality=83)
                        pages[tag]=data(file.read_bytes(),'webp')
                    x,y,X,Y=h['bbox']
                    hits.setdefault(tag,[]).append([round(50*(x+X)/page.rect.width,2),round(50*(y+Y)/page.rect.height,2)])
                for key in row['art']:
                    # Distinguish identical copies called out on separate pages
                    # by the storage module and building step in the Studio model.
                    page_hits=hits
                    if code=='71837' and row['sticker'] in ('43','62','68'):
                        tags=sorted(hits,key=lambda t:tuple(map(int,t.split('-'))))
                        assert len(tags)==2
                        tag=tags[int(key.endswith('b'))]
                        page_hits={tag:hits[tag]}
                    file=path/(key+'.png')
                    archive.write(file,folder+'/'+file.name)
                    model_file=file.with_suffix('.webp')
                    model_art=texture(model_file,code)
                    film=data(model_art,'webp') if model_art!=model_file.read_bytes() else None
                    target=[dict(part=t['part'],ref=t['ref'],bag=t.get('bag',''),figure=t.get('figure',''),
                                 location=t.get('location',''),also=t.get('alsoCovers',[]))
                            for t in row['targets'] if row['sticker']=='choice' or t.get('art')==key]
                    for t in target:
                        shot=path/'views'/f"{key}-{t['ref']}.webp"
                        if shot.exists():
                            t['view']=data(shot.read_bytes(),'webp')
                    items.append(dict(id=key,number=row['sticker'],png=data(file.read_bytes(),'png'),film=film,
                                      sheet=outlines[key]['sheet'],bounds=outlines[key]['bounds'],hits=page_hits,
                                      confidence=row['confidence'],targets=target))
            for book in books.values(): book.close()
            assert len(items)==len(DIES[code])
            results[code]=dict(title=folder.split()[1],sheets=sheets,pages=pages,items=items)
            print(code,len(items),'crops',len(pages),'pages',flush=True)
    template=(ROOT/'sticker_review.html').read_text(encoding='utf8')
    text=template.replace('@SETS@',json.dumps(results,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c'))
    (ROOT.parent/'五套贴纸-逐号核对.html').write_text(text,encoding='utf8')

if __name__=='__main__': build()

