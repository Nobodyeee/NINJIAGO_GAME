"""Check delivered cut masks against the original sheets and the viewer."""
from io import BytesIO
from pathlib import Path
import json
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'model-lab'))
from pack_single import render_page
from sticker_assets import texture
from sticker_mapping import FOLDERS
from sticker_outlines import DIES


def check():
    count = 0
    film_count = 0
    stamps = {}
    with ZipFile(ROOT / '五套贴纸-透明PNG.zip') as archive:
        assert len(archive.infolist()) == 333 and archive.testzip() is None
        for code, folder in FOLDERS.items():
            base = ROOT / 'model-lab' / 'stickers' / code
            records = json.loads((base / 'outlines.json').read_text())
            assert set(records) == set(DIES[code])
            sheets = {int(f.stem[-2:]):np.array(Image.open(f).convert('RGB'))
                      for f in base.glob('sheet-*.png')}
            taken = {i:np.zeros(a.shape[:2],bool) for i,a in sheets.items()}
            for key,r in records.items():
                count += 1
                p = base / (key+'.png')
                assert archive.read(folder+'/'+p.name) == p.read_bytes()
                rgba = np.array(Image.open(p))
                x,y,X,Y = r['bounds']
                sheet = r['sheet']
                assert sheet == DIES[code][key][0] and rgba.shape == (Y-y,X-x,4)
                a = rgba[:,:,3]
                assert a.min()<255 and a.max()==255
                assert ndi.label(a>127)[1]==1
                original = sheets[sheet][y:Y,x:X]
                assert np.array_equal(rgba[a==255,:3],original[a==255]),(code,key)
                mask = taken[sheet][y:Y,x:X]
                assert not np.any(mask & (a>0)),(code,key)
                mask |= a>0
                raw = texture(p.with_suffix('.webp'),code)
                model = np.array(Image.open(BytesIO(raw)).convert('RGBA'))
                assert np.all(model[:,:,3]<=a) and model[:,:,3].max()>0,(code,key)
                if not np.array_equal(a,model[:,:,3]):
                    film_count += 1
                stamps[code,key] = (a,model[:,:,3])
    assert count == 333
    # Independent points on the original sheets. Exclude the black line,
    # number tab, record hole, concave cutouts and empty ends of slopes.
    for code,key,clear,printed in [
        ('70620','46',[(320,136),(320,175),(320,179)],[(320,155),(310,146)]),
        ('70657','03',[(209,427),(124,341),(160,346)],[(127,420),(204,378)]),
        ('71741','62',[(180,541),(241,545),(208,446)],[(209,539),(225,472)]),
        ('71799','03',[(444,237),(476,272),(444,193)],[(444,210),(414,237)]),
        ('71799','06',[(644,548),(622,553),(628,471)],[(606,547),(649,482)]),
        ('71799','07',[(554,411),(565,446),(530,414)],[(510,414),(556,483)]),
        ('71837','08',[(365,88),(426,88)],[(395,83)]),
        ('71837','32',[(123,480),(123,484),(123,514)],[(121,492),(68,485),(193,474)]),
        ('71837','39',[(518,469),(518,497),(501,470)],[(518,519),(475,469)]),
        ('71837','65',[(490,160),(490,184),(464,161)],[(490,192),(402,144)])]:
        r = json.loads((ROOT/'model-lab'/'stickers'/code/'outlines.json').read_text())[key]
        x,y,X,Y = r['bounds']
        a = stamps[code,key][0]
        def sample(u,v):
            return a[v-y,u-x] if x<=u<X and y<=v<Y else 0
        for uv in clear:
            assert sample(*uv)==0,(code,key,uv,sample(*uv))
        for uv in printed:
            assert sample(*uv)==255,(code,key,uv,sample(*uv))
    # Check light inks against real model texture alpha, independently of PNG.
    for code,key,x,y in [('70657','44',35,18),('71799','65',38,30),
                          ('71799','60',98,45),('71837','59',22,38)]:
        assert stamps[code,key][1][y,x]>170,(code,key)
    with ZipFile(ROOT/'五套街景-独立网页.zip') as pages:
        assert len(pages.infolist()) == 6 and pages.testzip() is None
        for name in pages.namelist():
            code = name[:5] if name[:5] in FOLDERS else 'figures'
            assert pages.read(name).decode('utf8') == render_page(code)
    print(count, 'crops,',film_count,'film separations, contour probes and both archives passed')


if __name__=='__main__':
    check()
