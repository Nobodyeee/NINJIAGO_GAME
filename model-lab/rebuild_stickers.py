"""Rebuild sticker assets and viewers from the local scans, PDFs and existing GLBs."""
import subprocess
import sys
from zipfile import ZipFile
from pack_single import package
from sticker_mapping import FOLDERS, ROOT
from sticker_outlines import DIES
import sticker_crop
import sticker_mapping
import sticker_review


if __name__ == '__main__':
    for code in FOLDERS:
        sticker_crop.build(code)
        sticker_mapping.build(code)
    subprocess.run(['node', ROOT/'check_stickers.mjs'], check=True)
    if '--views' in sys.argv:
        for scene in [*FOLDERS, 'figures']:
            package(scene)
        subprocess.run(['node', ROOT/'sticker_views.cjs'],check=True)
    sticker_review.build()
    subprocess.run([sys.executable, ROOT/'gallery.py',*(['--zip'] if '--zip' in sys.argv else [])],check=True)
    with ZipFile(ROOT.parent/'五套贴纸-透明PNG.zip') as z:
        expected={folder+'/'+key+'.png' for code,folder in FOLDERS.items() for key in DIES[code]}
        assert set(z.namelist())==expected and z.testzip() is None
    if '--zip' in sys.argv:
        with ZipFile(ROOT.parent/'五套街景-独立网页.zip') as z:
            assert len(z.namelist())==len(FOLDERS)+1 and z.testzip() is None
