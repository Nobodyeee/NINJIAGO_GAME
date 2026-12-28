"""71741. Read the numbered callouts, then rectify the original PDF images.
Crop points are in intrinsic image pixels, clockwise from the artwork's upper left.
Shared images (such as the quilt and posters) are deliberately reused.
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LAB = Path(__file__).resolve().parent
OUT = LAB/'stickers'/'71741'
# manual step, image object, source corners in reading order.
# A string instead of a quadrilateral indicates a non-planar or shaped print.
RISING = [40,65, 165,10, 190,29, 61,86]
FALLING = [37,10, 166,65, 145,86, 13,30]
PORTRAIT = [15,42, 93,11, 181,81, 104,114]
PORTRAIT_R = [104,11, 182,42, 94,114, 16,82]
TOP = [22,46, 102,79, 102,157, 22,125]
BOTTOM = [22,139, 102,172, 102,250, 22,218]
ART = {
 1:(476,1758,'awning'), 2:(476,1758,'awning'), 3:(476,1758,'awning'),
 4:(149,2562,[80,76,119,92,94,130,55,115]),
 5:(357,5191,RISING), 6:(715,1009,[222,12,369,70,168,237,22,178]),
 7:(466,1583,[136,10, 214,41, 93,141, 15,109]),
 8:(485,1919,[158,11, 235,42, 115,141, 38,110]),
 9:(276,4378,[57,92, 131,61, 131,221, 57,252]),
 10:(625,4262,[32,49,111,16,195,89,118,120]),
 11:(868,3448,RISING), 12:(867,3423,RISING), 13:(867,3405,FALLING),
 14:(48,869,[68,10, 149,43, 98,88, 16,54]),
 15:(558,3084,[21,81,185,12,268,80,103,147]),
 16:(788,2252,[71,13,232,79,185,121,22,54]),
 17:(382,366,PORTRAIT),
 18:(770,2057,[222,12,370,70,168,237,22,178]),
 19:(559,3074,[136,13,298,79,217,145,56,79]),
 20:(719,1212,[40,97,201,31,201,94,40,160]),
 21:(421,843,PORTRAIT),
 22:(399,593,[166,16,230,18,228,95,164,93]),
 23:(868,3494,FALLING),24:(360,5398,FALLING),
 25:(603,3945,[30,48,111,82,111,128,30,95]),
 26:(400,623,[16,81,187,10,241,55,69,126]),
 27:(370,150,[16,61,139,10,161,29,38,79]),
 28:(586,3474,PORTRAIT_R),29:(466,1571,[16,81,187,10,241,55,69,126]),
 30:(586,3475,PORTRAIT_R),31:(586,3509,PORTRAIT_R),
 32:(539,2777,[13,105,126,151,126,221,13,175]),
 33:(121,2246,PORTRAIT_R),34:(149,2565,[13,62,142,9,196,54,67,107]),
 35:(718,1094,[16,62,141,10,195,54,69,106]),
 36:(108,1991,[69,11,101,24,48,67,16,55]),
 37:(108,2044,[69,11,101,24,48,67,16,55]),
 38:(209,3476,TOP),39:(209,3476,BOTTOM),40:(210,3526,TOP),41:(210,3526,BOTTOM),
 42:(527,2531,[20,23,48,11,95,52,67,64]),
 43:(133,2397,[41,86,216,15,216,58,41,129]),
 44:(182,3156,PORTRAIT),45:(194,3232,PORTRAIT),
 46:(527,2487,[20,23,48,11,95,52,67,64]),
 47:(770,2039,[21,70,169,11,370,178,222,237]),
 48:(739,1663,[12,62,143,9,197,54,68,107]),
 49:(739,1684,[1,39,27,18,65,34,39,55]),
 50:(734,1610,[68,9,197,62,143,107,12,54]),
 51:(356,5099,RISING),52:(360,5413,RISING),53:(427,926,RISING),
 54:(269,4251,'bed'),55:(269,4251,[102,10,278,80,222,123,49,54]),
 56:(281,4488,[46,78,125,45,216,117,135,150]),
 57:(544,2868,'flag'),
 58:(526,2393,[49,78,126,109,126,196,49,164]),
 59:(735,1611,[84,12,162,42,95,96,17,66]),
 60:(381,334,[51,88,128,120,128,215,51,183]),
 61:(356,5130,FALLING),62:(355,5041,'arrow'),63:(355,5046,'arrow'),
 64:(357,5188,FALLING),65:(359,5326,'arch'),66:(358,5240,RISING)
}

def locate():
    import fitz
    paths=sorted((LAB.parent/'doc').glob('71741*/*.pdf'))
    assert len(paths)==3
    records={}
    for path in paths:
        with fitz.open(path) as doc:
            for page in doc:
                for block in page.get_text('dict',flags=0)['blocks']:
                    for line in block.get('lines',[]):
                        for span in line['spans']:
                            s=span['text'].strip()
                            if round(span['size'],1) not in (9.,15.) or not s.isdecimal():continue
                            n=int(s)
                            assert n in ART and n not in records
                            step,xref,crop=ART[n]
                            assert xref in {r[0] for r in page.get_images()},(n,xref)
                            pix=fitz.Pixmap(doc,xref)
                            if pix.colorspace.n!=3:pix=fitz.Pixmap(fitz.csRGB,pix)
                            image=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
                            records[n]=(dict(book=int(path.stem),page=page.number+1,step=step,xref=xref,crop=crop),image)
    assert set(records)==set(ART)==set(range(1,67))
    return records

def warp(im, corners, size):
    # Pillow's QUAD uses UL, LL, LR, UR. Instructions use parallel projection.
    points=np.array(corners,float).reshape(4,2)[[0,3,2,1]]
    return im.transform(size,Image.Transform.QUAD,tuple(points.flatten()),Image.Resampling.BICUBIC)

def strips(im,left,right,size,vertical=False):
    w,h=size
    dst=Image.new('RGB',size)
    end=h if vertical else w
    edges=np.linspace(0,end,len(left)).round().astype(int)
    for i,(a,b) in enumerate(zip(edges,edges[1:])):
        if vertical:
            quad=[left[i],right[i],right[i+1],left[i+1]]
            dst.paste(warp(im,quad,(w,b-a)),(0,a))
        else:
            quad=[left[i],left[i+1],right[i+1],right[i]]
            dst.paste(warp(im,quad,(b-a,h)),(a,0))
    return dst

def extract(n,im,size):
    crop=ART[n][2]
    if crop=='awning':
        x,y=[(0,0),(93,38),(186,76)][n-1]
        left=[(70,10),(55,25),(40,42),(26,60),(13,77)]
        right=[(147,42),(132,57),(117,74),(103,92),(90,109)]
        def off(pts):return [(a+x,b+y) for a,b in pts]
        tex=strips(im,off(left),off(right),size,True)
    elif crop=='arch':
        top=[(15,77),(26,66),(38,56),(51,46),(65,37),(80,29),(95,22),(110,16),(125,12),(141,9),(156,7),(170,7),(183,8)]
        bottom=[(36,96),(47,85),(59,75),(72,65),(86,56),(101,48),(116,41),(131,35),(146,31),(162,28),(177,26),(191,26),(204,27)]
        tex=strips(im,top,bottom,size)
    elif crop=='bed':
        left=[(35,65),(23,79),(15,94),(10,111),(9,131),(9,153)]
        right=[(208,134),(196,148),(188,163),(183,180),(182,200),(182,222)]
        tex=strips(im,left,right,size,True)
    elif crop=='flag':
        # The two clips lie along the screen-left edge. Fit the six printed vertices.
        polygon=np.array([[.18,1],[0,.82],[0,.18],[.18,0],[1,.335],[1,.665]])
        xy=np.array([[31,143],[45,112],[213,43],[275,47],[312,176],[235,209]])
        a=np.linalg.lstsq(np.c_[polygon*np.array(size),np.ones(6)],xy,rcond=None)[0]
        tex=im.transform(size,Image.Transform.AFFINE,tuple(a.T.flatten()),Image.Resampling.BICUBIC)
    elif crop=='arrow':
        # Rectify the two opposing pentagonal panels to a common bounding box.
        points=[(41,72),(53,40),(127,10),(175,46),(100,77)] if n==62 else [(22,46),(68,10),(142,40),(154,72),(95,77)]
        shape=[(0,.5),(.335,0),(1,0),(1,1),(.335,1)] if n==62 else [(0,1),(0,0),(.665,0),(1,.5),(.665,1)]
        a=np.linalg.lstsq(np.c_[np.array(shape)*size,np.ones(5)],points,rcond=None)[0]
        tex=im.transform(size,Image.Transform.AFFINE,tuple(a.T.flatten()),Image.Resampling.BICUBIC)
    else:
        tex=warp(im,crop,size)
    tex=tex.filter(ImageFilter.GaussianBlur(.62)).convert('RGBA')
    if n in (22,25,58,59,60):
        mask=Image.new('L',size,0)
        draw=ImageDraw.Draw(mask)
        box=(0,0,size[0]-1,size[1]-1)
        if n==22:draw.ellipse(box,fill=255)
        if n==25:draw.rounded_rectangle(box,radius=size[1]*.18,fill=255)
        if n in (58,59,60):
            pix=np.asarray(tex)[:,:,:3].astype(float)
            # The arcade screen is clear. Keep only the coloured artwork.
            if n==59:
                mask=Image.fromarray(np.where(np.ptp(pix,axis=2)>34,255,0).astype('uint8'))
            else:
                mask=Image.fromarray(np.where(pix.min(axis=2)<187,255,0).astype('uint8')).filter(ImageFilter.MaxFilter(3))
        tex.putalpha(mask)
    return tex
