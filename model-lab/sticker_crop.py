"""Extract the inside of each measured die, without erasing black artwork."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from sticker_outlines import DIES

ROOT = Path(__file__).resolve().parent / 'stickers'
SS = 8

def fillet(points, radius):
    """Circular tangencies at corners, including re-entrant corners."""
    vertices=np.array(points,float).reshape(-1,2)
    result=[]
    for i,(p,r) in enumerate(zip(vertices,np.broadcast_to(radius,len(vertices)))):
        a=vertices[i-1]-p
        b=vertices[(i+1)%len(vertices)]-p
        la,lb=np.linalg.norm(a),np.linalg.norm(b)
        a,b=a/la,b/lb
        half=np.arccos(np.clip(a@b,-1,1))/2
        tangent=min(la*.4999,lb*.4999,r/np.tan(half))
        if tangent<.01:
            result.append(p)
            continue
        center=p+(a+b)*tangent/(1+a@b)
        u=p+a*tangent-center
        v=p+b*tangent-center
        angle=np.arctan2(u[0]*v[1]-u[1]*v[0],u@v)
        theta=np.linspace(0,angle,30)
        result.extend(center+np.outer(np.cos(theta),u)+np.outer(np.sin(theta),[-u[1],u[0]]))
    return np.array(result)

def curve(points):
    a,b,c,d=np.asarray(points,float)
    t=np.linspace(0,1,100)[:,None]
    return a*(1-t)**3+b*3*t*(1-t)**2+c*3*t**2*(1-t)+d*t**3

def outline(path):
    if path[0]=='p':
        return fillet(path[2:],path[1])
    if path[0]=='curve':
        segments=[np.array([path[1]],float)]
        for cmd in path[2:]:
            xy=np.array(cmd,float).reshape(-1,2)
            segments.append(curve([segments[-1][-1],*xy])[1:] if len(xy)==3 else xy)
        assert np.allclose(segments[-1][-1],segments[0][0])
        return np.concatenate(segments)[:-1]
    if path[0]=='arc':
        # 71837 / 32. Fit both black boundaries to the unobstructed
        # portions of the scan. Continue the inner arc under the number tab.
        def arc(x0,x1,r):
            x=np.linspace(x0,x1,500)
            return np.column_stack((x,388.22+np.sqrt(r*r-(x-120.23)**2)))
        inner=arc(63,190,95.48)
        outer=arc(213,45,126.64)
        return np.concatenate([inner,
          curve([inner[-1],(192,451),(195,451),(197,453)]),
          curve([(197,453),(202,457),(208,462),(213,466)]),
          curve([(213,466),(216,469),(215,472),outer[0]]),outer,
          curve([outer[-1],(42,488),(41,484),(44,481)]),
          curve([(44,481),(48,476),(52,471),(56,466)]),
          curve([(56,466),(58,464),(61,464),inner[0]])])
    if path[0] in ('o','ring'):
        x,y,X,Y=path[1:5]
        t=np.linspace(0,np.pi*2,360,endpoint=False)
        return np.stack([np.cos(t),np.sin(t)],1)*[(X-x)/2,(Y-y)/2]+[(X+x)/2,(Y+y)/2]
    if path[0]=='shield':
        x,y,X,Y=path[1:]
        return np.vstack([fillet([x,y,X,y,X,60,x,60],[6,6,0,0])[:-1],
                          np.stack([(x+X)/2+34*np.cos(np.linspace(0,np.pi,105)),
                                    60+(Y-60)*np.sin(np.linspace(0,np.pi,105))],1)])
    x,y,X,Y,r=path
    return fillet((x,y,X,y,X,Y,x,Y),r)

def track_border(gray, points):
    # Sample normals along the measured outline. Only the narrow band around
    # the die line can affect the mask. Labels, dark interiors and nearby
    # outlines never become connected components of the crop.
    lengths=np.linalg.norm(np.diff(points,axis=0,append=points[:1]),axis=1)
    dist=np.r_[0,lengths.cumsum()]
    t=np.linspace(0,dist[-1],int(dist[-1]*3),endpoint=False)
    p=np.column_stack([np.interp(t,dist,np.r_[a,a[0]]) for a in points.T])
    tangent=np.roll(p,-3,0)-np.roll(p,3,0)
    normal=np.column_stack([-tangent[:,1],tangent[:,0]])
    normal/=np.linalg.norm(normal,axis=1)[:,None]
    assert np.sum(p[:,0]*tangent[:,1]-p[:,1]*tangent[:,0])>0
    def sample(distances):
        q=p[:,None,:]+normal[:,None,:]*distances[None,:,None]-.5
        return ndi.map_coordinates(gray,[q[:,:,1],q[:,:,0]],order=1,mode='nearest')
    offsets=np.arange(-1.5,1.51,.125)
    ink=sample(offsets)
    outer=sample(offsets-1.7)
    # Brightness minima and outside-to-inside transitions. When the tab or
    # the print is itself black across the profile, trust the measured path.
    score=(outer-ink)*.55-ink*.45-22*offsets**2
    shifts=offsets[score.argmax(1)]
    shifts[(ink.max(1)-ink.min(1)<38)|(ink.min(1)>162)]=0
    shifts=ndi.gaussian_filter1d(ndi.median_filter(shifts,7,mode='wrap'),5,mode='wrap')
    shifts=np.clip(shifts,-.32,1.2)
    return p+normal*shifts[:,None]

def extract(source,path,margin,track=True):
    guide=outline(path)
    line=track_border(source[1],guide) if track else guide
    lo=np.floor(line.min(0)).astype(int)-3
    hi=np.ceil(line.max(0)).astype(int)+3
    base=source[0].crop((*lo,*hi))
    bw=Image.new('L',tuple((hi-lo)*SS))
    draw=ImageDraw.Draw(bw)
    xy=[tuple(v) for v in np.rint((line-lo)*SS-.5).astype(int)]
    draw.polygon(xy,fill=255)
    # Draw the stroke inwards from the die at high resolution. This also
    # handles notches and rounded ends. Do not test colours inside the path.
    draw.line(xy+[xy[0]],fill=0,width=round(2*margin*SS)+1,joint='curve')
    if path[0]=='ring':
        x,y,r=path[5:]
        q=(np.array([x,y])-lo)*SS
        draw.ellipse((*tuple(q-r*SS),*tuple(q+r*SS)),fill=0)
    mask=bw.resize(base.size,Image.Resampling.BOX)
    a=np.array(mask)
    a[a<18]=0
    # Extend the nearest unblended print colour into the subpixel edge so
    # bilinear/mipmap filtering cannot re-introduce ink or white scan edges.
    rgb=np.array(base)
    ix=ndi.distance_transform_edt(a<246,return_distances=False,return_indices=True)
    rgb[a<246]=rgb[tuple(ix[:,a<246])]
    im=Image.fromarray(np.dstack([rgb,a]))
    bounds=im.getbbox()
    assert bounds and min(im.size)>12
    return im.crop(bounds),[int(v) for v in np.array(bounds)+np.tile(lo,2)]

def contact(code,assets,destination):
    w,h=150,128
    cols=8
    sheet=Image.new('RGB',(cols*w,((len(assets)+cols-1)//cols)*h),'#eef1f5')
    d=ImageDraw.Draw(sheet)
    try: font=ImageFont.truetype('arialbd.ttf',14)
    except OSError: font=ImageFont.load_default()
    for i,(key,img) in enumerate(sorted(assets.items())):
        x=i%cols*w
        y=i//cols*h
        d.rectangle((x+3,y+2,x+w-4,y+h-4),fill='#d2dbe3')
        for a in range(14):
            for b in range(10):
                if (a+b)%2: d.rectangle((x+5+10*a,y+23+10*b,x+14+10*a,y+32+10*b),fill='#b5c3d0')
        d.text((x+8,y+4),key,fill='#1a354c',font=font)
        ratio=min((w-18)/img.width,(h-35)/img.height)
        pic=img.resize(tuple(round(ratio*v) for v in img.size),Image.Resampling.LANCZOS)
        sheet.paste(pic,(x+(w-pic.width)//2,y+23+(h-29-pic.height)//2),pic)
    sheet.save(destination/'contact.png')

def build(code,dest=ROOT):
    output=dest/code
    output.mkdir(exist_ok=True,parents=True)
    sheets={}
    for file in (ROOT/code).glob('sheet-*.png'):
        image=Image.open(file).convert('RGB')
        sheets[int(file.stem[-2:])]=image,np.asarray(image.convert('L'),np.float32)
    masks={i:np.zeros_like(g,bool) for i,(_,g) in sheets.items()}
    assets={}
    records={}
    for key,(index,path) in sorted(DIES[code].items()):
        # Coloured edges on the City scan have no black keyline.
        colour=code=='70620' and key in {'38','48','50','51','52','53','54','55','56'}
        margin=1.5 if colour else {'70620':1.85,'70657':1.85,'71741':2.05,'71799':1.8,'71837':2.05}[code]
        if code=='71799' and index==3: margin=2.1
        if path[0]=='arc': margin=2.45
        if code=='71741' and index==3: margin=2.45
        # The city arrow has an unusually heavy annulus. Follow the
        # yellow/black transition, not a brightness minimum in the band.
        ring=code=='70620' and key=='46'
        if ring: margin=4.85
        # The 50 tab protrudes into the cloud on the upper right corner.
        if code=='70657' and key=='50': margin=2.55
        # On a circular sticker a dark number tab can bias local tracking.
        # Keep the measured ellipse continuous across the attachment.
        im,box=extract(sheets[index],path,margin,not colour and path[0] not in ('o','ring','arc'))
        alpha=np.asarray(im.getchannel('A'))
        mask=alpha>0
        x,y,X,Y=box
        occupied=masks[index][y:Y,x:X]
        assert not np.any(occupied & mask),(code,key,'overlapping prints')
        occupied|=mask
        assert mask.mean()>.31 and alpha.max()==255 and alpha.min()<255,(code,key)
        assert ndi.label(alpha>125)[1]==1,(code,key,'fragmented')
        assets[key]=im
        im.save(output/(key+'.png'))
        im.save(output/(key+'.webp'),lossless=True,method=4,exact=True)
        records[key]=dict(sheet=index,bounds=box,shape={'p':'polygon','ring':'ring','arc':'arc',
            'shield':'shield','o':'ellipse','curve':'curve'}.get(path[0],'rounded'),inset=margin,
            pixels=int(mask.sum()),alphaCoverage=round(float(alpha.mean()/255),4))
    contact(code,assets,output)
    (output/'outlines.json').write_text(json.dumps(records,indent=2),encoding='utf8')
    print(code,len(assets),'individual dies')

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--dest',type=Path,default=ROOT)
    args=parser.parse_args()
    for code in DIES: build(code,args.dest)

