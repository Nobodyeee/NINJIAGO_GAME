"""Lay out independent characters. All member IDs point back to unchanged sources."""
from collections import defaultdict
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import numpy as np
import district as d
from studio import Studio, docs
from convert import geometry, placement, DATA, FILES, PARTS, PAINT, FLIP, credits

sets={'70620':'城市','70657':'码头','71741':'花园','71799':'集市','71837':'工坊'}
expected=[16,13,19,21,10]

def supplemental():
    # The accompanying MOCS.APP file has real triangles for these two designs.
    # Its other missing parts are "NullBrick" placeholders and must not be used.
    with ZipFile(DATA/'70657.io') as z:
        parts=docs(z,'model2.ldr')
    shapes={}
    for name in ['18855.dat','93217.dat']:
        lines=parts[name]
        assert not any(l.startswith('1 ') for l in lines)
        tri=[]
        for l in lines:
            if l.startswith(('3 ','4 ')):
                n=int(l[0])
                v=np.array(l.split()[2:2+3*n],float).reshape(n,3)
                tri.append(v[:3])
                if n==4:tri.append(v[[0,2,3]])
        shapes[name]=np.stack(tri)
        credits['MOCS.APP/70657.io/'+name]=lines[0][2:]
    for design in ('25411','25741','28664','28679','28716'):
        name=design+'.dat'
        lines=(DATA/'digital-bricks'/name).read_text(encoding='utf-8-sig').splitlines()
        assert not any(l.startswith(('1 ','4 ')) for l in lines)
        shapes[name]=np.array([l.split()[2:11] for l in lines if l.startswith('3 ')],float).reshape(-1,3,3)
        credits['Digital Bricks/'+name]='https://www.digital-bricks.de/file.php?part='+design+' | '+' | '.join(l[2:] for l in lines if l.startswith(('0 !LICENSE','0 !HISTORY','0 MINI')))
    return shapes

def legacy(code):
    filename='stephan.lxf' if code=='70620' else '70657.lxf'
    with ZipFile(DATA/filename) as z:
        root=ET.fromstring(z.read('IMAGE100.LXFML'))
    refs={k for group in root.iter('Group') for k in group.get('partRefs','').split(',') if k}
    basis,origin=placement(root.find(".//Part[@designID='3811']"),'3811.dat')
    points=[]
    for part in root.iter('Part'):
        k=part.get('refID')
        key=part.get('designID')
        name=PARTS.get(key,key+'.dat').lower()
        if name=='3818.dat':
            # The mapping table has a non-unit rotation axis for this arm.
            # Mirror the opposite arm's offset, retaining this arm's own pose.
            raw,p=placement(part,'unmapped')
            other,_=placement(part,'3819.dat')
            mirror=np.diag([-1.,1.,1.])
            a=raw@mirror@(raw.T@other)@mirror
        else:
            a,p=placement(part,name)
        p=basis.T@(p-origin)
        a=basis.T@a
        if code=='70620':
            if not (p[1]<6 and (p[0]>14.5 or p[2]>15 or p[2]<-14.2)):continue
            if k in ('4802','4806'):continue # bowsprit & tile belonging to the boat
        elif k in refs:continue
        points.append((k,name,p,a,PAINT[part.get('materials').split(',')[0]]))
    bodies=[p for p in points if p[1]=='973.dat']
    actors=defaultdict(list)
    for k,name,p,a,col in points:
        dist=lambda t:np.linalg.norm((p-t[2])[[0,2]])
        # Both ends of the long shoulder pole belong to the same porter.
        if code=='70657' and 3677<=int(k)<=3681:
            t=next(b for b in bodies if b[0]=='3684')
        else:
            t=min(bodies,key=dist)
            if dist(t)>3:continue
        actors[t[0]].append((k,name,p/.8,a,col))
    return actors

def standalone(s):
    groups={g:[] for g in s.actors}
    for p in s.leaves:
        if p['group'] in groups:
            groups[p['group']].append((p['ref'],p['part'],FLIP@p['xyz']/20,FLIP@p['matrix']@FLIP,p['color']))
    return groups

def main():
    d.begin('figures')
    extra=supplemental()
    byname={}
    meta={}
    roster=[]
    counts={}
    for row,code in enumerate(sets):
        studio=Studio(code) if row>=2 else None
        groups=standalone(studio) if studio else legacy(code)
        counts[code]=len(groups)
        assert counts[code]==expected[row]
        if studio: assert sum(map(len,groups.values()))==studio.summary()['figureParts']
        last=None
        for idx,(identity,parts) in enumerate(groups.items(),1):
            title=f'{code}-{idx:02d}'
            d.group(title)
            torso=next(p for p in parts if p[1].removeprefix('bl_').startswith('973'))
            R=torso[3].T
            assert np.allclose(R[1],[0,1,0],atol=1e-4),title
            data=[]
            missing=[]
            bounds=[]
            for ref,name,pos,axes,col in parts:
                rotation=R@axes
                offset=R@(pos-torso[2])
                key=name
                if studio and name in studio.external:
                    key=code+'-'+name
                    byname[key]=studio.shape(name)
                elif name in extra:
                    byname[key]=extra[name]
                elif 'ldraw/parts/'+name not in FILES:
                    missing.append({'ref':ref,'part':name,'color':col})
                    continue
                else: byname[name]=geometry(name)
                verts=byname[key].reshape(-1,3)@FLIP@rotation.T/20+offset
                bounds.extend([verts.min(0),verts.max(0)])
                data.append((ref,key,offset,rotation,col,name))
            low,high=np.min(bounds,0),np.max(bounds,0)
            # Some Studio torso assemblies have an offset internal origin.
            # Use the hip / leg centre for spacing while preserving the rigid pose.
            legs=[o for _,_,o,_,_,n in data if n.removeprefix('bl_').startswith(('73200','3815','41879','970c','21019'))]
            assert len(legs)==1,title
            x=5.65*(idx-1-(len(groups)-1)*.5)-legs[0][0]
            z=14*(row-2)-legs[0][2]
            assert last is None or x+low[0]>last,(title,last,x+low[0])
            last=x+high[0]
            assert low[2]-legs[0][2]>-7 and high[2]-legs[0][2]<7,(title,low,high)
            roster.append(dict(id=title,set=code,number=idx,actor=identity,parts=len(data),missing=missing,
                             refs=[r for r,*_ in parts]))
            for ref,key,offset,rotation,col,name in data:
                tag=code+'_'+ref
                assert tag not in meta
                meta[tag]=dict(part=name[:-4],ref=ref,set=code,actor=identity,figure=title,number=idx)
                p=offset+[x,-low[1],z]
                d.add(key,col,p[0],p[1]/.4,p[2],rotation,tag)
    info=dict(counts=counts,roster=roster,unrendered=sum(len(r['missing']) for r in roster))
    print(counts,'Unrendered:',[(f['id'],f['missing'])for f in roster if f['missing']])
    d.export('figures',meta=meta,figure_data=dict(shape=byname.__getitem__,info=info))
    d.package('figures')

if __name__=='__main__':main()

