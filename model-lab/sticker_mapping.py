"""Join printed sticker numbers with PDF callouts and exported part IDs."""
from pathlib import Path
import json, re, struct, fitz
from collections import defaultdict
from sticker_outlines import DIES
from sticker_legacy import MANUAL, UNORDERED
ROOT=Path(__file__).resolve().parent
FOLDERS={'70620':'70620 城市','70657':'70657 码头','71741':'71741 花园','71799':'71799 集市','71837':'71837 工坊'}

def manual_hits(code):
    out=defaultdict(list)
    for pdf in sorted((ROOT.parent/'doc'/FOLDERS[code]).glob('*.pdf')):
        with fitz.open(pdf) as doc:
            for page in doc:
                for b in page.get_text('dict',flags=0)['blocks']:
                    for line in b.get('lines',[]):
                        for s in line['spans']:
                            t=s['text'].strip()
                            sz=round(s['size'],1)
                            if not t.isdecimal() or sz not in (9.,15.): continue
                            out[str(int(t))].append(dict(book=int(pdf.stem),page=page.number+1,
                                size=sz,bbox=[round(v,2) for v in s['bbox']]))
    return out

def glb_nodes(code):
    path=(ROOT if code=='70620' else ROOT/'districts')/(code+'.glb')
    with path.open('rb') as f:
        magic,version,total,n,tag=struct.unpack('<4sIII4s',f.read(20))
        assert (magic,version,tag)==(b'glTF',2,b'JSON')
        return json.loads(f.read(n))['nodes']

def source_targets(code):
    by=defaultdict(list)
    def add(node,scene,marker):
        m=re.match(r'sticker-(\d+|choice)\b',marker)
        assert m,marker
        e=node['extras']
        rec={key:e.get(key) for key in ('ref','part','color','group','path','steps','bag','figure') if key in e}
        rec.update(targetNode=node['name'],scene=scene,marker=marker,
                   xyz=node['matrix'][12:15],matrix=node['matrix'])
        by[m.group(1)].append(rec)
    nodes=glb_nodes(code)
    if code in MANUAL:
        parts={int(n['extras']['ref']):n for n in nodes if 'mesh' in n}
        assert len(parts)==sum('mesh' in n for n in nodes)
        for number,(refs,part,location) in MANUAL[code].items():
            for ref in refs if isinstance(refs,tuple) else (refs,):
                node=parts[ref]
                assert node['extras']['part']==part,(code,number,ref,part)
                add(node,code,'sticker-'+str(number))
                target=by[str(number)][-1]
                target.pop('marker')
                target['location']=location
                if code=='70620' and number==43:
                    assert parts[4762]['extras']['part']=='3069b'
                    target['alsoCovers']=['4762']
        return by
    for node in nodes:
        marker=node.get('extras',{}).get('sticker')
        if marker: add(node,code,marker)
    if code=='71837':
        # Standalone figures keep the original Studio ref but omit its group tree.
        from studio import Studio
        source={p['ref']:p for p in Studio(code).leaves if p.get('sticker') and not p['spare']}
        for node in glb_nodes('figures'):
            e=node.get('extras',{})
            if e.get('set')==code and e['ref'] in source:
                leaf=source[e['ref']]
                assert leaf['part']==e['part']+'.dat'
                e.update(path=leaf['path'],steps=leaf['steps'])
                add(node,'figures',leaf['sticker'])
    return by

def build(code):
    out_dir=ROOT/'stickers'/code
    hits=manual_hits(code)
    targets=source_targets(code)
    keys=defaultdict(list)
    for key in sorted(DIES[code]):
        number=str(int(key[:2])) if key[:2].isdigit() else 'choice'
        keys[number].append(key)
    assert set(keys)-{'choice'}==set(hits),(code,set(keys)^set(hits))
    assert set(targets)==set(keys),(code,set(keys)^set(targets))
    rows=[]
    for num,images in keys.items():
        confidence='studio-marker-and-page'
        if num=='choice': confidence='optional'
        elif code in MANUAL:
            confidence='manual-unordered' if int(num) in UNORDERED[code] else 'manual-inferred'
        # The workshop shows the components in storage and on the assembled
        # mech. The two poses reuse the same pair of physical stickers.
        copies={'62':(('1438','3309'),('1441','3307')),
                '67':(('1251','3297'),('1253','3303')),
                '68':(('1046','3273'),('1392','3282'))} if code=='71837' else {}
        if num in copies:
            pairs={ref:art for art,refs in zip(images,copies[num]) for ref in refs}
            assert set(pairs)=={r['ref'] for r in targets[num]}
            for rec in targets[num]:
                rec['art']=pairs[rec['ref']]
                rec['location']='组装后的机甲' if rec['group']=='mecha-2' else '工坊内的机甲组件'
        elif num!='choice':
            assert len(images)==len(targets[num]),(code,num)
            for key,rec in zip(images,targets[num]): rec['art']=key
        rows.append(dict(sticker=num,art=images,instructionPages=hits[num],targets=targets[num],
            confidence=confidence))
    meta=dict(status='manual-inferred' if code in MANUAL else 'studio-marker',
              coordinates='local GLB transform, column-major, model units')
    out=dict(code=code,setFolder=FOLDERS[code],sourceModelStatus=meta,stickers=rows)
    (out_dir/'mapping.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf8')
    print(code,len(keys.keys()-{'choice'}),'numbers',sum(map(len,targets.values())),'nodes',flush=True)

if __name__=='__main__':
    for code in FOLDERS: build(code)

