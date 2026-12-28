"""Read the same art and verified node references for both viewer modes."""
import base64,json,io
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

LAB=Path(__file__).resolve().parent
def clear_film(rgb,code):
    # The stock itself is warm grey and the cut line casts a shallow shadow.
    # Suppress only the paper tint and that shadow. Chroma retains light inks
    # (including gold), while luminance retains the black drawing.
    paper=np.array({'70620':[234,231,226],'70657':[240,239,232],
                    '71741':[238,239,231],'71799':[245,246,232],
                    '71837':[219,214,209]}[code])
    delta=paper-rgb
    chroma=np.ptp(delta,axis=2)
    ink=np.maximum((delta.mean(2)-35)/60,(chroma-16)/45)
    alpha=np.clip(ink,0,1)
    # Ignore isolated specks in the first two scan pixels. Connected
    # strokes that reach the edge and interior punctuation stay intact.
    groups,n=ndi.label(alpha>.015,structure=np.ones((3,3)))
    keep=np.bincount(groups.ravel(),minlength=n+1)>=6
    keep[np.unique(groups[2:-2,2:-2])]=True
    alpha[~keep[groups]]=0
    # Undo the paper contribution on soft edges. Avoid bleaching or
    # darkening the opaque illustration and keep the source die alpha.
    print_rgb=np.clip(paper-delta/np.maximum(alpha[:,:,None],.36),0,255)
    return print_rgb,alpha

def preserve_light_ink(rgb,print_rgb,alpha,code,number):
    """Keep light printing on clear film within individual motifs.

    Positions are relative to the cropped die. Use the scan for colour, so
    the surrounding clear film stays transparent even on a dark brick.
    """
    y,x=np.indices(alpha.shape)
    gray=rgb.mean(2)
    restore=np.zeros_like(alpha)
    if code=='70657':
        if number=='15':
            # The small key panel is white. The hopper takes the brick colour.
            restore=(x>=10)&(x<24)&(y>=73)&(y<102)
        elif number=='16':
            # Lettering, armour and corner mark on both sides of the arcade.
            enclosed=ndi.binary_fill_holes(ndi.binary_closing(gray<155))
            restore=enclosed&((x<65)|((x>111)&(x<125)&(y<20)))
        elif number=='44':
            # White robe inside the gold rectangle, step 192.
            restore=(x>=22)&(x<=49)&(y>=6)&(y<=25)
        elif number=='24':
            # White lettering within the blue strip.
            restore=(x>=12)&(x<=26)&(y>=23)&(y<=71)
    elif code=='71799':
        if number=='65':
            # The envelope is white on the black letterbox (book 2, p.80).
            restore=(x>=32)&(x<=57)&(y>=16)&(y<=50)
        elif number=='63':
            # White sheet inside the parcel label, including its folded corner.
            restore=(x>=27)&(x<=62)&(y>=15)&(y<=40)&(x-y<=39)
        elif number=='60':
            # Bedspread emblem. Its white ink is only a few levels brighter
            # than the backing. Limit the extraction to the measured disc.
            d=np.hypot(x-97.4,y-44.4)
            coverage=np.clip((ndi.gaussian_filter(gray,.65)-242.6)/3.6,0,1)
            restore=coverage*np.clip(19.8-d,0,1)
    elif code=='71837':
        if number=='59':
            restore=(y>7)&(y<87)&(x>7)&(x<34)
        elif number=='64':
            # Only the letters and dots inside the dark outline are opaque.
            inside=ndi.binary_fill_holes(gray<155)
            restore=inside&(y>7)&(y<=31)&(x>7)&(x<108)
        elif number in ('69','70'):
            restore=np.clip((gray-225)/12,0,1)
            if number=='69':
                restore=np.maximum(restore,ndi.binary_fill_holes(gray<146)&(y<60))
    # Reuse original pixel colours in enclosed areas, including fine black
    # lines that the general transparency estimator would partly remove.
    restore=np.asarray(restore,float)
    out=np.maximum(alpha,restore)
    crop=restore>0
    print_rgb[crop]=rgb[crop]
    return print_rgb,out

def texture(path,code):
    # Preserve every pixel inside the die in the downloadable PNG. Only
    # separate ink from the backing on transparent stickers on the model.
    number=path.stem.removesuffix('b')
    white={'71837':{'63','65','66'},'71799':{'58','62','66'}}
    clear={'70620':{f'{k:02d}' for k in range(1,36)},
           '70657':{f'{k:02d}' for k in [*range(15,34),36,37,38,39,40,41,43,44,46,47,49,51,52,53]},
           '71741':{'58','59','60','62','63','64','65','66'},
           '71799':{'56','57','59','60','61','63','64','65','69'},
           '71837':{'59','60','61','62','64','67','68','69','70'}}
    if number not in (white.get(code,set())|clear.get(code,set())):
        return path.read_bytes()
    img=np.array(Image.open(path).convert('RGBA'))
    rgb=img[:,:,:3].astype(float)
    if number in white.get(code,set()):
        if code=='71837':
            ink=(rgb.mean(2)-229)/14
        else:
            # The three Markets whites are close to the paper tone, which
            # varies across each scan. Recover fine strokes by local contrast.
            g=ndi.gaussian_filter(rgb.mean(2),.57)
            contrast=g-ndi.gaussian_filter(g,2.2)
            ink=np.minimum((g-239.4)/4,(contrast+.15)/2.8)+np.clip(g-244,0,5)/9
            groups,_=ndi.label(ink>.06,structure=np.ones((3,3)))
            ink[np.bincount(groups.ravel())[groups]<4]=0
        ink=ndi.gaussian_filter(np.clip(ink,0,1),.36)
        img[:,:,:3]=255
    else:
        print_rgb,ink=clear_film(rgb,code)
        print_rgb,ink=preserve_light_ink(rgb,print_rgb,ink,code,number)
        img[:,:,:3]=np.rint(print_rgb).astype('uint8')
    img[:,:,3]=np.rint(img[:,:,3]*np.clip(ink,0,1)).astype('uint8')
    data=io.BytesIO()
    Image.fromarray(img).save(data,format='WEBP',lossless=True,method=4)
    return data.getvalue()

def assets(scene):
    code='71837' if scene=='figures' else scene
    folder=LAB/'stickers'/code
    doc=json.loads((folder/'mapping.json').read_text(encoding='utf8'))
    refs={}
    images={}
    for row in doc['stickers']:
        for item in row['targets']:
            if item['scene']!=scene or 'art' not in item: continue
            ref=item['ref']
            key=item['art']
            slots=refs.setdefault(ref,[])
            assert key not in slots
            slots.append(key)
            if key not in images:
                raw=texture(folder/(key+'.webp'),code)
                images[key]='data:image/webp;base64,'+base64.b64encode(raw).decode()
    return images,refs

