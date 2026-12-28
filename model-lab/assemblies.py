"""Rebuild the four assembly manifests against the existing, filtered GLBs.

Input sets are in their original coordinate system. Each list is by stable ref,
not by mesh index or part design. Distances below are display travel in studs.
"""
from pathlib import Path
from itertools import groupby
from xml.etree import ElementTree
import json
import struct
import zipfile

LAB = Path(__file__).resolve().parent
DEST = LAB / 'districts'


def parse(spans):
    ids = set()
    for token in spans.split():
        first, _, last = token.partition('-')
        ids.update(range(int(first), int(last or first) + 1))
    return ids


def pack(ids):
    result = []
    for _, seq in groupby(enumerate(sorted(ids)), lambda pair: pair[1] - pair[0]):
        a = [n for i, n in seq]
        result.append(f'{a[0]}-{a[-1]}' if len(a)>1 else str(a[0]))
    return ' '.join(result)


class Plan:
    def __init__(self, code, total, overview, columns):
        self.code = str(code)
        with ((LAB if code == 70620 else DEST) / f'{code}.glb').open('rb') as fp:
            fp.seek(12)
            length, kind = struct.unpack('<I4s',fp.read(8))
            assert kind == b'JSON'
            meshes = [n['extras'] for n in json.loads(fp.read(length))['nodes'] if 'mesh' in n]
        self.parts = {int(n['ref']):n for n in meshes}
        assert len(self.parts) == len(meshes) == total
        self.used = set()
        self.modules = {}
        self.config = dict(set=self.code, stud=.32, parts=total, overviewText=overview, columns=columns)

    def group(self, *names):
        keys = {'building'+s if s not in ('vehicle','mecha-1','mecha-2') else s for s in names}
        assert keys <= {n['group'] for n in self.parts.values()}
        return {i for i,n in self.parts.items() if n['group'] in keys}

    def add(self, key, name, ids, source, move, description, parent=None, **options):
        if isinstance(ids,str):
            ids = parse(ids)
        assert key not in self.modules and ids and ids <= self.parts.keys(), (key,ids-self.parts.keys())
        assert not self.used & ids, (key,self.used & ids)
        self.used |= ids
        book, start, end, step = source
        m = dict(id=key,name=name,book=book,pages=[start,end],step=step,count=len(ids),
                 refs=pack(ids),parent=parent,description=description,**options)
        if move is not None:
            m['offset']=move
        self.modules[key]=m

    def save(self, fixed=None):
        base=self.parts.keys()-self.used
        if fixed is not None:
            assert base == fixed,pack(base ^ fixed)
        buttons = [key for label,keys in self.config['columns'] for key in keys.split()]
        assert sorted(buttons)==sorted(self.modules)
        def walk(key,path):
            assert key not in path
            entry=self.modules[key]
            for dep in [entry['parent'],*entry.get('requires',[])]:
                if dep:
                    walk(dep,path+[key])
        for key in self.modules:
            walk(key,[])
        self.config.update(baseCount=len(base),baseRefs=pack(base),modules=list(self.modules.values()))
        (DEST/f'{self.code}-modules.json').write_text(json.dumps(self.config,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
        print(self.code,len(buttons),len(base),len(self.used))


def city():
    p=Plan(70620,4756,'沿河两间房、商业街、屋顶与小船',[
        ('沿河','blossom white wood skiff'),('商业街','tiles flat fashion street'),
        ('楼顶','sign tower puffer sushi')])
    with zipfile.ZipFile(LAB/'inputs/stephan.lxf') as z:
        src=ElementTree.fromstring(z.read('IMAGE100.LXFML'))
    groups=[{int(k) for k in g.get('partRefs','').split(',') if k} & p.parts.keys()
            for g in src.iter('Group')]
    assert [len(g) for g in groups]==[161,142,1107,586,139,239,535,81,44]
    # Window panels, tiles, shop signs and the upper half of the tower are
    # ungrouped in the LXF. Keep each with its corresponding assembly step.
    add=p.add
    add('skiff','小船',groups[8],(1,67,70,42),[0,0,17],'沿河面驶出，船篷和桨留在船上。',mode='slide')
    add('white','白墙房',groups[0]|parse('1950 1985-1986'),(1,204,215,205),[17,6,-8],
        '商业街先抬起，再移开带灰色窗檐的白墙房。',requires=['street'])
    add('wood','木窗房',groups[1]|parse('1581 1583 1613-1614 1627 1629'),(1,216,223,224),[-1,6,16],
        '上方平台让开后，木窗、黑瓦和室内陈设一同移出。',requires=['street'])
    add('street','商业街',groups[2]|parse(
        '208-209 470 474 2058 2068 2082-2083 2089 2091 2151 2153 2171 2187 2194 2249 2251-2252 '
        '2262 2265 2273 2277 2283 2285 2287 2298 2301-2302 2320 2372 2396-2397 2400 2409 2464 2468 '
        '3070-3072 3117 3375 3380 3383 3452-3453 3787 3804 4061 4197 4208-4216 4237-4238 4247 4536'),
        (2,10,128,213),[0,16,0],'螃蟹餐厅、商铺和环形步道一起抬升，带动所有上层。')
    add('fashion','服装店',groups[3]|parse('131-132 164 2728 2734-2735 2737 2739 2758 2786 3436 3564 4860'),
        (2,130,211,321),[0,10,0],'连同后方楼体和电梯井上段一起抬升。','street',extraStep=326)
    add('blossom','樱花枝','3475-3540',(2,205,209,325),[12,1,-10],
        '沿外墙向外取下花枝，保留树枝上的花朵。','fashion',mode='slide')
    add('flat','黄墙公寓',groups[5]|parse('2853 2855-2856 2916 2918 2952 2967'),
        (3,10,35,74),[16,8,-6],'带黑瓦斜顶的公寓从服装店后侧分离。','fashion')
    add('tiles','公寓屋顶',groups[4],(3,28,34,73),[8,10,-3],
        '两片黑瓦连同屋脊和卫星天线一起抬起。','flat')
    add('sushi','寿司台',groups[6]|parse(
        '212 219 235 441 443 445 1366 1397 1418 1423 1466-1467 1469 1871 1873 3210 3212 3619-3640 3711-3715 4301-4304'),
        (3,38,84,154),[-10,11,5],'整座屋顶餐厅连着弧形屋檐，塔楼随平台移动。','fashion')
    add('tower','塔楼下层',groups[7]|parse('3227 3229 3231 3233'),(3,89,96,176),[1,10,0],
        '抬起八角塔身，露出寿司台后方的安装位置。','sushi')
    add('sign','招牌塔顶','190-195 3234-3336 3393-3432 3451 3454-3456 3579-3585 3588-3590 3592 3595-3599 3610 3615 3790 4068-4094 4758-4759',
        (3,97,108,208),[3,10,-1],'圆形招牌、弧形墙面和塔尖一同取下。','tower')
    add('puffer','河豚灯','4372-4417',(3,111,114,219),[-11,6,6],
        '取下屋顶转角的河豚灯和支杆。','sushi')
    p.save()


def gardens():
    p=Plan(71741,5612,'双翼店屋、博物馆、忍者塔和神庙岛',[
        ('左翼','zen noodles fan shop spire island'),('主岛','dome museum craft canopy walk'),
        ('右翼','control hidden ninja ice balcony treat')])
    g,add=p.group,p.add
    add('treat','底层店铺',g('b-1'),(1,90,110,153),[17,5,-7],
        '先升起公共步道，再连同上面的茶室一起移到岛外。',requires=['walk'])
    add('balcony','茶室',g('b-2'),(1,132,152,254),[10,7,-4],
        '圆窗和阳台随茶室移动，公共步道自动让位。','treat',requires=['walk'])
    add('fan','粉丝公寓',g('c-2'),(1,153,172,300),[-7,7,10],
        '抬起带灰瓦窗檐的小公寓，露出下方店面。','shop',requires=['walk'])
    add('shop','临河小店',g('c-1'),(1,111,131,202),[-6,5,18],
        '整间移出，二楼公寓随动，河岸和底板留在原处。',requires=['walk'])
    add('walk','环岛步道',g('a-6','a-8'),(1,173,208,364),[0,16,0],
        '跨两栋店屋的步道和外侧弧形阳台一起抬升。')
    add('ice','冰淇淋店',g('d'),(2,3,47,435),[19,6,-5],
        '博物馆先让开，蓝色店面、招牌和座椅一起移出。','walk',requires=['museum'])
    add('noodles','面馆',g('e'),(2,48,80,495),[-13,6,12],
        '连同红门和弧形黑瓦，从步道上移开。','walk',requires=['museum'])
    add('museum','博物馆',g('f-1','f-2','f-3','f-4','f-5'),(2,81,180,646),[0,16,0],
        '红拱、展厅和学生公寓共用底板，外侧走廊随整层抬起。','walk')
    add('zen','禅园',g('g'),(3,4,24,690),[-14,8,5],
        '从公寓上方移开屋顶禅园，黑瓦、立柱和花木随动。','museum')
    add('ninja','忍者基地',g('h'),(3,25,58,753),[16,8,-3],
        '从展厅上方取下基地，密室和控制室跟随塔身。','museum')
    add('hidden','密室',g('i'),(3,59,67,772),[8,9,0],
        '青色密室连着上方控制室，可继续分开塔顶。','ninja')
    add('control','控制室',g('j'),(3,68,81,804),[5,10,0],
        '粉色塔顶和细长的天线阵列一同抬起。','hidden')
    add('dome','展馆穹顶',g('k'),(3,82,104,855),[0,12,7],
        '移开带花枝的拱形天窗，俯视博物馆内部。','museum')
    add('canopy','树冠',g('a-7'),(3,106,110,'856–857'),[13,1,15],
        '从步道中央移出树冠，下面的主树干保留在主岛。','walk')
    add('craft','飞行器',g('vehicle'),(3,111,112,858),[0,0,15],
        '蓝色飞行器和透明支撑杆一起从展馆前移出。','museum',mode='slide')
    add('island','神庙岛',g('l-1','l-2','l-3')|parse('5637-5761'),(3,126,161,963),[-19,0,0],
        '沿底板连接方向分开两岛，桥、雕像和神庙都随小岛移动。',mode='slide')
    add('spire','神庙塔顶','5762-5806',(3,157,159,'950–961'),[-5,10,1],
        '从下层飞檐上移开红色小塔和尖顶。','island')
    p.save(g('a-1','a-2','a-3','a-4','a-5'))


def markets():
    p=Plan(71799,6035,'两间抽屉内室、跨河连廊和两岸商铺',[
        ('左岸','spire storetop store smith bed baker'),
        ('河道','track cabin station sky bridge'),
        ('右岸','sushi club bar karaoke home shop')])
    g,add=p.group,p.add
    add('baker','烘焙坊',g('b'),(1,73,87,100),[-15,0,0],
        '从左侧平拉出烘焙台和柜架，外框保持原位。',mode='slide')
    add('bed','楼上卧室',g('c'),(1,117,128,164),[-15,0,0],
        '沿烘焙坊上方的开口抽出床铺和外墙。',mode='slide')
    add('smith','铁匠铺楼上',g('a-6'),(1,155,189,269),[-3,6,-16],
        '车站与高架连廊先让位，再移开铁匠铺上方的房间。',requires=['station','sky'])
    add('station','缆车站',g('a-8','a-9')|parse('4125-4172'),(1,190,303,359),[-11,10,5],
        '轨道先脱开，再抬起车站平台、楼梯、顶棚和樱花。',requires=['track'])
    add('shop','夏米尔商店',g('d'),(2,75,100,565),[16,6,-8],
        '高架走道抬升后，店屋带着楼上公寓向外移开。',requires=['sky'])
    add('home','双人公寓',g('e'),(2,101,125,612),[6,8,-12],
        '阿林和索拉的公寓从商店上方取下，床铺和外墙随动。','shop',requires=['sky'])
    add('bridge','红拱桥','3922-4049',(2,210,218,755),[0,5,17],
        '两侧红色扶手和桥面一起移出，河岸上的桥座留在原处。')
    add('track','缆车轨道','4062-4115',(3,3,14,773),[0,15,18],
        '取出跨河斜轨和上站树干，吊厢可继续分开。')
    add('cabin','缆车厢','4173-4305',(3,25,37,808),[0,0,16],
        '沿轨道侧面移出黄色吊厢、挂架和固定片。','track',mode='slide')
    add('sky','高架连廊',g('a-19','a-20'),(3,38,102,878),[0,17,0],
        '横跨两岸的步道、门架与护栏一同抬升，两端店屋随动。')
    add('store','博格商店',g('f-1'),(3,103,127,933),[-12,9,-8],
        '整座白色商店移开，楼上展厅和塔尖随动。','sky')
    add('storetop','楼上展厅',g('f-2')|parse('5174-5220'),(3,128,156,960),[-3,8,-4],
        '上层展厅与红色外架一起抬升，露出商店室内。','store')
    add('spire','绿色穹顶','5124-5173',(3,146,152,974),[2,9,0],
        '绿色穹顶和天线从博格商店顶端分离。','storetop')
    add('karaoke','歌厅',g('g-1'),(3,157,229,1063),[12,10,1],
        '紫色卡拉 OK 俱乐部带动蓝色露台和寿司吧。','sky')
    add('bar','屋顶露台',g('g-2'),(3,230,289,1135),[5,10,0],
        '移开蓝色围栏、露台和黄色塔楼，露出歌厅。','karaoke')
    add('sushi','寿司吧','6047-6197 6229-6252',(3,290,315,1171),[9,7,3],
        '寿司吧亭和红色章鱼标志一起取下，跨楼招牌先移开。','bar',requires=['club'])
    add('club','弧形招牌','6198-6228',(3,308,311,1183),[-6,11,1],
        '取下两座小楼间的弧形招牌和支架。','bar')
    p.save(g('a-1','a-2','a-3','a-4','a-5','a-10','a-11','a-12','a-13','a-14','a-15','a-16')|
           parse('3896-3921 4116-4124'))


def workshops():
    p=Plan(71837,3232,'四间抽屉内室、工坊背墙、吊机和机甲',[
        ('工坊侧','magicRoof magicFrame magic flat zane wall'),
        ('拉面店侧','crane modelRoof modelFrame model storage ramen'),
        ('中庭','sky lift mech platform')])
    g,add=p.group,p.add
    add('ramen','拉面店',g('b'),(1,168,178,226),[0,0,-14],
        '从背面抽出吧台、红凳和整片木窗，门框原地保留。',mode='slide')
    add('wall','工坊背墙',g('d'),(1,238,245,312),[-7,0,0],
        '按安装图的反方向，沿下沿向外抽出整面窗墙。',mode='slide',soloView=[-.45,1.2,1])
    add('storage','零件库',g('c'),(1,179,237,301),[7,6,-5],
        '先抬起上方步道，再连同维修臂和零件架移开。',requires=['sky'])
    add('lift','升降梯',g('e-1'),(1,258,284,372),[12,6,-1],
        '拆下侧塔的上段和平台，底部支撑留在原位。',requires=['sky'])
    add('flat','公寓外框',g('e-2'),(1,285,327,449),[-6,6,6],
        '带走廊的绿色公寓整体抬起，内室可单独抽出。',requires=['sky'])
    add('zane','赞的公寓',g('f'),(2,3,11,473),[-13,0,0],
        '沿左侧开口水平抽出床和书桌，留下公寓外框。','flat',mode='slide')
    # Fixed motor, lead screw and handwheel stay put. Only the platform carriage
    # travels on the screw, with the mech attached to its foot mounts.
    add('platform','移动平台','1909-1989',(2,18,27,505),[0,0,-8],
        '沿水面上的斜向丝杆滑向外侧，支座和手轮不动。',mode='slide')
    add('mech','机甲',g('mecha-1','mecha-2'),(2,220,256,930),[12,7,12],
        '双脚先脱离平台，机体和已装上的护甲一起移出。','platform',soloView=[.85,.55,1])
    add('sky','上层步道',g('h-1'),(2,33,68,574),[0,16,0],
        '两侧店屋和吊机随弧形步道整体抬升。')
    add('modelFrame','模型店外框',g('h-2'),(2,69,84,595),[10,7,-3],
        '带着内室和屋顶移走红色店面，步道留在原位。','sky')
    add('modelRoof','模型店顶',g('h-3','h-6'),(2,85,110,649),[5,10,0],
        '取下黑瓦顶和两侧檐饰，吊机随屋顶移动。','modelFrame')
    add('model','模型店',g('i'),(2,111,127,685),[0,0,-14],
        '向后抽出模型展示柜和橙色墙面，店面和屋顶保留。','modelFrame',mode='slide')
    add('magicFrame','魔法店外框',g('h-4'),(2,128,157,740),[-4,7,10],
        '绿色店面、内室和黑瓦顶作为一组离开上层步道。','sky')
    add('magicRoof','魔法店顶',g('h-5'),(2,158,171,754),[0,9,5],
        '连同红色屋脊装饰取下飞檐屋顶。','magicFrame')
    add('magic','魔法店',g('j'),(2,172,187,801),[-15,0,0],
        '从侧面平拉出青绿色房间和柜台，展示里面的道具。','magicFrame',mode='slide')
    add('crane','屋顶吊机',g('k'),(2,188,215,856),[5,11,1],
        '从模型店屋顶的安装座抬起吊机、吊臂和挂钩。','modelRoof')
    p.save(g('a-1','a-2','a-3','a-4','a-5','a-6','a-7','a-8','a-9')|parse('1886-1908 1990-2018'))


if __name__ == '__main__':
    city()
    gardens()
    markets()
    workshops()
