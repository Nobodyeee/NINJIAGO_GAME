"""Import the published Studio MPDs. No generated building layouts."""
from collections import Counter
from functools import cache
from pathlib import Path
from zipfile import ZipFile
import hashlib, re, string
import numpy as np
from convert import DATA, FILES, FLIP, STUD, geometry, credits

# Discourse links encode each uploaded file's SHA-1 in base 62.
POSTS = {
 '70620': ('1093','2025-10-24','city','z6lVraQxCKsURxJ0y8j9wG48ggs'),
 '70657': ('1108','2025-10-30','city-docks','im0AZpnGaB9qoypkQV0R1AKC4SN'),
 '71741': ('1194','2025-11-20','city-gardens','AqzsP8ycjgaQJ0pYLQKl9wzs5kX'),
 '71799': ('1260','2025-12-07','city-markets','rokgIvR61WbgL3sAqpZtN1qSZwO'),
 '71837': ('1222','2025-11-23','city-workshops','qCeT9t8Y5CntvtLw2DQALztdHnp'),
}
def links(code):
    post,_,slug,_=POSTS[code]
    return ('https://forum.rebrickable.com/t/lego-sets-in-studio-ldd-etc/7078/'+post,
            f'https://rebrickable.com/sets/{code}-1/ninjago-{slug}/#models')

def original(code):
    return (DATA / 'andromalin' if code.startswith('70') else DATA) / (code+'.io')

def attachment(data):
    n=int.from_bytes(hashlib.sha1(data).digest(),'big')
    digits=string.digits+string.ascii_letters
    out=''
    while n:
        n,i=divmod(n,62)
        out=digits[i]+out
    return out

def docs(z,entry):
    text=z.read(entry).decode('utf-8-sig')
    return {name.strip().lower().replace('\\','/'):body.splitlines()
            for name,body in re.findall(r'^0 FILE ([^\r\n]+)\r?\n(.*?)(?=^0 FILE |\Z)',text,re.M|re.S)}

def parse(line):
    s=line.split(maxsplit=14)
    return s[14].lower().replace('\\','/'),s[1],np.array(s[2:5],float),np.array(s[5:14],float).reshape(3,3)

class Studio:
    def __init__(self,code):
        self.code=code
        path=original(code)
        data=path.read_bytes()
        assert attachment(data)==POSTS[code][-1], 'Unexpected file version '+code
        with ZipFile(path) as z:
            assert z.testzip() is None
            self.mpd=docs(z,'model.ldr')
            self.library=docs(z,'model2.ldr')
        self.root=next(iter(self.mpd))
        assert self.root.startswith(code)
        self.names={}
        self.sections={}
        self.external={}
        self.flex={}
        for name,lines in self.mpd.items():
            studio=[l for l in self.library[name] if l.startswith('1 ')]
            placements=[l for l in lines if l.startswith('1 ')]
            assert len(studio)==len(placements)
            if '0 ModelForGeneratedMesh' in lines:
                key='flex-'+re.sub('[^0-9]','',name)+'.dat'
                self.flex[name]=key
                self.external[key]=np.array([l.split()[2:11] for l in lines if l.startswith('3 ')],float).reshape(-1,3,3)
            for l,r in zip(placements,studio):
                part=l.split(maxsplit=14)[-1].lower()
                if part.endswith('.dat') and 'ldraw/parts/'+part not in FILES:
                    alias=r.split(maxsplit=14)[-1].lower()
                    assert np.allclose(list(map(float,l.split()[2:14])),list(map(float,r.split()[2:14])),atol=.0002)
                    assert self.names.setdefault(part,alias)==alias
        self.leaves=[]
        self.visit(self.root,np.zeros(3),np.eye(3),'16',[],[])
        self.actors=sorted(set(p['group'] for p in self.leaves if p['group'].startswith('minifig')))
        self.spares=Counter(p['group'] for p in self.leaves if p['spare'])
        self.prepare()

    def visit(self,name,v,a,col,path,steps):
        if name in self.flex or name not in self.mpd:
            sec=path[1]
            sticker=next((g for g in path if g.startswith('sticker-')),None)
            part=self.flex.get(name,name)
            self.leaves.append(dict(group=sec,ref=str(len(self.leaves)+1),
                part=part,xyz=v,matrix=a,color={'100167':'402','100040':'376'}.get(col,col),
                path=path[1:],steps=steps,sticker=sticker,
                spare='neutral pose' in sec or sec=='vehicle(alternative)'))
            return
        assert name not in path
        pending=[]
        step=1
        for line in self.mpd[name]:
            if line.startswith('1 '):
                sub,color,t,m=parse(line)
                if name==self.root:pending.append(sub)
                self.visit(sub,v+a@t,a@m,col if color=='16' else color,path+[name],steps+[step])
            elif line.startswith('0 STUDIOSTEPDESC ') and name==self.root:
                self.sections.update({g:line[17:].strip() for g in pending})
            elif line.strip()=='0 STEP':
                step+=1
                pending.clear()

    def prepare(self):
        # Only supplement parts absent from the LDraw library with embedded Studio shapes.
        @cache
        def embedded(name):
            if name not in self.library:
                return geometry(name)
            lines=self.library[name]
            credits['Studio/'+self.code+'/'+name]=' | '.join(l[2:].strip() for l in lines[:12] if l.startswith(('0 Author:', '0 !LICENSE')))+' | '+lines[0][2:]
            tri=[]
            for line in lines:
                if line.startswith('1 '):
                    ref,c,pt,m=parse(line)
                    child=embedded(ref)@m.T+pt
                    if np.linalg.det(m)<0: child=child[:,::-1]
                    tri.append(child)
                elif line.startswith(('3 ','4 ')):
                    n=int(line[0])
                    q=np.array(line.split()[2:2+3*n],float).reshape(n,3)
                    tri.append(q[[[0,1,2]]] if n==3 else q[[[0,1,2],[0,2,3]]])
            return np.concatenate(tri) if tri else np.empty((0,3,3))
        for name,alias in self.names.items():
            try:
                self.external[name]=embedded(alias)
            except KeyError as e:
                raise KeyError((name,alias,e.args)) from e
            assert len(self.external[name]),name
        embedded.cache_clear()

    def shape(self,name):
        return self.external[name] if name in self.external else geometry(name)

    def put(self,d,figures=False):
        boards=[p for p in self.leaves if p['part'] in ('3811.dat','3857.dat')]
        center=np.average([p['xyz'] for p in boards],axis=0,weights=[2 if p['part']=='3811.dat' else 1 for p in boards])
        R=d.rot(90 if self.code=='71837' else 0)
        meta={}
        for p in self.leaves:
            g,key,name,col=p['group'],p['ref'],p['part'],p['color']
            if p['spare'] or (g in self.actors)!=figures:continue
            t=R@FLIP@(p['xyz']-center)/20
            m=R@FLIP@p['matrix']@FLIP
            # Gardens, book 3 steps 771 and 792. Studio anchors the V at
            # a rear corner. LDraw 22390 starts midway between the face studs.
            if self.code=='71741' and name=='22390.dat':
                t+=m@np.array([3.5,1.2,0.])
                m=m@d.rot(180)
            if name in ['3811.dat','3857.dat']:
                t=np.round(t)
                m=np.round(m)
            d.group(g)
            d.add(name,col,t[0]+d.W/2,t[1]/.4,t[2]+d.D/2,m,key)
            meta[key]=dict(path=p['path'],steps=p['steps'],bag=self.sections.get(g,''))
            if p['sticker']:meta[key]['sticker']=p['sticker']
        return meta

    def summary(self):
        return dict(attachment=POSTS[self.code][-1],sections=self.sections,
                    studioNodes=len(self.leaves),figures=self.actors,spares=self.spares,
                    figureParts=sum(p['group'] in self.actors for p in self.leaves),
                    stickers=sorted(set(p['sticker'] for p in self.leaves if p['sticker'])),
                    embedded=self.names)

