"""Public model notes in each self-contained viewer."""
from html import escape

def origin(code):
    if code == '70620':
        author='Stephan（stephan3321）'
        when='2017-09-09 18:13:49（北京时间）'
        links=[('Eurobricks 原帖','https://www.eurobricks.com/forum/forums/topic/41226-key-topic-official-lego-sets-made-in-ldd/page/194/#comment-2852569'),('BrickSafe · 下载 LXF','https://bricksafe.com/files/stephan3321/LDD%20models/NINJAGO%20City.lxf')]
        detail='原文件含 4,952 个部件。筛选后保留 4,756 个，包括两具橱窗模特、清扫机器人及工具。原模型有替代件，未标贴纸位置。55 枚贴纸的位置根据手册和零件推定，备用海报的收纳顺序可变。'
    elif code == '70657':
        author='未核实'
        when='未核实'
        links=[('MOCS.APP 套装页','https://mocs.app/set/70657-ninjago-city-docks'),('MOCS.APP · 下载 LXF','https://mocs.app/get/ugj7cbxj_70657')]
        detail='下载页的 2018 年指实体套装。页面和文件均未提供可核实的模型署名及发布时间。保留七个分组中的 3,460 个部件，包括骷髅装饰。原模型未标贴纸位置。56 枚贴纸的位置根据手册和零件推定，备用海报的收纳顺序可变。'
    else:
        from studio import POSTS, links
        sid=code[:5]
        author='andromalin'
        when=POSTS[sid][1]+'（北京时间，论坛首发）'
        post,main=links(sid)
        links=[('Rebrickable 论坛原帖',post),('套装页 · Models',main)]
        detail=('2026-10-20 由 GodOfSlayer 上传到主站。已核对原帖附件标识。' if sid.startswith('71') else '从作者的论坛原帖导入。')
        detail+='保留建筑与装饰，场外人仔另放在五套合一网页的展示区。'
        detail+={'71741':'已恢复 66 张贴纸图案。采用场内飞行摩托，备用造型保存在原件中。','71799':'已恢复 70 张贴纸图案。原件未含缆车绳。','71837':'已恢复 70 张贴纸图案，另有一个可选贴纸标记未启用。保留已摆放的机甲，备用站姿保存在原件中。原件缺吊车绳。'}.get(sid,'')
    refs=''.join(f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">{escape(label)} ↗</a>' for label,url in links)
    return f'<dl><dt>数字模型作者</dt><dd>{author}</dd><dt>模型发布时间</dt><dd>{when}</dd></dl><p>{detail}</p><div class="refs">{refs}</div>'
