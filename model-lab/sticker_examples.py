"""Compare representative non-rectangular cuts to the unscaled scans."""
from PIL import Image, ImageDraw, ImageFont
import json
from pathlib import Path
root=Path(__file__).resolve().parent/'stickers'
items=[('70620','城市','46'),('70657','码头','03'),('71741','花园','25'),('71741','花园','62'),('71799','集市','03'),('71799','集市','06'),('71837','工坊','32'),('71837','工坊','65')]
out=Image.new('RGB',(1360,1116),'#f0f4f2')
draw=ImageDraw.Draw(out)
def title(x,y,t,sz=21,col='#173e36',bold=True):
    draw.text((x,y),t,font=ImageFont.truetype('msyhbd.ttc' if bold else 'msyh.ttc',sz),fill=col)
title(36,20,'贴纸内轮廓核对',32)
title(37,73,'每组从左到右为底图、绿色保留区域和透明裁片。三图比例相同，灰蓝格表示透明。',19,'#3c655d',False)
for i,(c,n,k) in enumerate(items):
    folder=root/c
    a=json.loads((folder/'outlines.json').read_text())[k]
    x=30+i%2*662;y=119+i//2*247
    draw.rounded_rectangle((x,y,x+638,y+231),13,fill='#ffffff')
    title(x+15,y+10,f'{n}   {c}    /    {k} 号',19)
    img=Image.open(folder/(k+'.png'))
    l,t,r,b=a['bounds']
    pad=9 if k!='46' else 7
    old=Image.open(folder/('sheet-%02d.png'%a['sheet'])).convert('RGB').crop((l-pad,t-pad,r+pad,b+pad))
    s=min(200/old.width,165/old.height)
    size=tuple(round(v*s) for v in old.size)
    old=old.resize(size,Image.Resampling.BICUBIC)
    new=Image.new('RGBA',(r-l+2*pad,b-t+2*pad))
    new.paste(img,(pad,pad))
    new=new.resize(size,Image.Resampling.BICUBIC)
    green=old.copy()
    green.paste((0,240,158),(0,0,*size),new.getchannel('A').point(lambda v:v*.48))
    check=Image.new('RGB',size,'#c3d1da')
    d=ImageDraw.Draw(check)
    for u in range(0,size[0],10):
        for v in range(0,size[1],10):
            if (u+v)%20:d.rectangle((u,v,u+9,v+9),fill='#93aabc')
    check.paste(new,(0,0),new)
    for j,tile in enumerate((old,green,check)):
        out.paste(tile,(x+11+j*209+(200-size[0])//2,y+53+(165-size[1])//2))
out.save(root.parent.parent/'贴纸裁切-原图对照.png')
