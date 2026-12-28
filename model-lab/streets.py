"""Stud-based architectural approximations. All positions are editable LDraw parts."""
import math
import random
import numpy as np
black=0
wood=70
oak=84
tan=19
dark=308
grey=71
iron=72
white=15
red=4
gold=297
teal=3
blue=272
jade=288
coral=320
ice=43
pink=29
green=10
lime=27
violet=85
amber=191
orange=25

def build(code,api):
    global a,group,rot,W,D,rng
    a,group,rot,W,D=api.add,api.group,api.rot,api.W,api.D
    rng=random.Random(int(code))
    {'71741':garden,'71799':markets,'71837':workshops}[code]()

# Each run uses the left/back edge and the support level as the origin.
B={1:3005,2:3004,3:3622,4:3010,6:3009,8:3008,10:6111}
P={1:3024,2:'3023b',3:3623,4:3710,6:3666,8:3460,10:4477}
T={1:3070,2:'3069b',3:63864,4:2431,6:6636,8:4162}
def line(x,y,z,n,c,kind=B,side=False,cap=6):
    while n>0:
        m=max(k for k in kind if k<=min(cap,n))
        a(kind[m],c,x+(.5 if side else m/2),y+(3 if kind is B else 1),z+(m/2 if side else .5),90 if side else 0)
        n-=m
        if side:z+=m
        else:x+=m

plates={(1,1):3024,(2,1):'3023b',(3,1):3623,(4,1):3710,(6,1):3666,(8,1):3460,
        (2,2):3022,(3,2):3021,(4,2):3020,(6,2):3795,(8,2):3034,(4,4):3031,
        (6,4):3032,(8,4):3035,(6,6):3958,(8,6):3036,(8,8):41539}
def floor(x,y,z,w,d,c):
    while d:
        b=max(k for k in [1,2,4,6,8] if k<=d)
        h=0
        while h<w:
            l=max(k for k in [1,2,3,4,6,8] if k<=w-h and (max(k,b),min(k,b)) in plates)
            a(plates[max(l,b),min(l,b)],c,x+h+l/2,y+1,z+b/2,90 if b>l else 0)
            h+=l
        z+=b
        d-=b

def base(sizes):
    group('water')
    x=0
    for n in sizes:
        a(3811 if n==32 else 3857,iron,x+n/2,0,16,90 if n==16 else 0)
        x+=n
    for z in range(0,D,4):
        for x in range(0,W,4):
            a(3031,rng.choice([323,322,3,323,323,323]),x+2,1,z+2)
    for z in range(0,D,2):
        for x in range(0,W,4):
            if z in (0,28,30) or x in (0,W-4) or rng.random()<.17:
                for k in range(2):
                    for j in range(2):
                        a('3069b',rng.choice([43,43,43,43,43,43,43,43,43,42,47]),x+k*2+1,2,z+j+.5)
            else:a(87079,43,x+2,2,z+1)
def deck(x,y,z,w,d,c=iron,stone=grey):
    floor(x,y,z,w,d,c)
    floor(x,y+1,z,w,d,stone)
    for q in [z,z+d-1]:line(x,y+2,q,w,stone,T,cap=4)
    for q in [x,x+w-1]:line(q,y+2,z+1,d-2,stone,T,True,4)
def pillar(x,y,z,h,c=wood,big=False):
    for j in range(h):
        a(3941 if big else '3062b',gold if j in (0,h-1) and h>3 else c,x,y+3*j+3,z)
def rail(x,y,z,n,c=black,side=False):
    for i in range(0,n-3,4):
        a(3633,c,x+(.5 if side else i+2),y+3,z+(i+2 if side else .5),90 if side else 0)
    if n%4:line(x if side else x+n-n%4,y,z+n-n%4 if side else z,n%4,c,B,side)
    line(x,y+3,z,n,c,T,side)
def lamp(x,y,z,c=36):
    a(6141,gold,x,y+1,z)
    a('3062b',c,x,y+4,z)
    a(4740,black,x,y+5,z)
    a(6141,gold,x,y+6,z)
def board(x,y,z,c=coral,size=4):
    a(30414,dark,x,y,z)
    spin=rot(90,'x')
    a(87079,gold,x,y-1.5,z+.91,spin)
    a(2431,c,x,y-1.5,z+1.31,spin)
    for j in (-1.5,1.5):a(6141,297,x+j,y-1.5,z+1.71,spin)
def pot(x,y,z,c=red):
    a('3062b',wood,x,y+3,z)
    for i in range(3):a(2423,jade,x,y+4,z,120*i)
    a(24866,c,x,y+5,z)
def seat(x,y,z,c):
    a(3022,wood,x,y+1,z)
    a(4079,c,x,y+2,z)
def table(x,y,z,c):
    a(3941,dark,x,y+3,z)
    a(3020,c,x,y+4,z)
    for k in [-1.5,1.5]:
        a(6141,white,x+k,y+5,z)
        a(6141,red,x+k,y+6,z)
def wall(x,y,z,n,rows,c,beam,frame,glaze,side=False,door=False):
    # Four-stud window bays and a recessed entrance.
    def start(i):return (x if side else x+i,z+i if side else z)
    def course(i,r,length,col):
        sx,sz=start(i)
        line(sx,y+3*r,sz,length,col,B,side,4 if r%2 else 6)
    def window(i,r):
        xx,zz=start(i)
        xx+=.5 if side else 2
        zz+=2 if side else .5
        a(60594,frame,xx,y+3*(r+3),zz,90 if side else 0)
        a(60603,glaze,xx,y+3*(r+3)-1,zz,90 if side else 0)
    bays=max(0,(n-1)//5)
    margin=(n-(bays*5-1))//2 if bays else 0
    spans=[margin+5*k for k in range(bays)]
    if not bays:
        for r in range(rows):course(0,r,n,beam if r in [0,rows-1] else c)
        return
    for k,i in enumerate(spans):
        entry=door and k==0 and rows>=6
        if entry:
            xx,zz=start(i)
            a(60596,beam,xx+2,y+18,zz+.5)
        else:
            window(i,1)
            if rows>=8:window(i,4)
        for r in range(rows):
            if (entry and r<6) or (not entry and 1<=r<(7 if rows>=8 else 4)):continue
            course(i,r,4,beam if r in [0,rows-1] else c)
    for j in range(n):
        if any(i<=j<i+4 for i in spans):continue
        for r in range(rows):
            xx,zz=start(j)
            a(3005,beam if j in [0,n-1] or r in [0,rows-1] else c,xx+.5,y+3*r+3,zz+.5)
def house(name,x,y,z,w,d,rows,c,beam,frame,glaze=47,door=True,banner=red):
    group(name)
    floor(x,y,z,w,d,beam)
    floor(x,y+1,z,w,d,tan)
    top=y+2+3*rows
    front=z+d-1
    wall(x,y+2,front,w,rows,c,beam,frame,glaze,door=door)
    wall(x,y+2,z,w,rows,c,beam,frame,glaze)
    for xx in [x,x+w-1]:
        wall(xx,y+2,z+1,d-2,rows,c,beam,frame,glaze,True)
    floor(x,top,z,w,d,beam)
    line(x,top+1,front,w,gold if beam==black else oak,T)
    if banner is not None:
        board(x+w/2,top,front+1.5,banner)
        for xx in [x+.5,x+w-.5]:
            a(4070,beam,xx,top,front+1.5)
            lamp(xx,top-9,front+1.5,36 if beam!=blue else 43)
    if d>=7 and w>=8:
        table(x+w/2,y+2,z+3,wood)
        seat(x+w/2,y+2,z+5.5,banner or red)
        if w>10:
            for i in range(4):
                a(3022,wood,x+w-2,y+3+i*4,z+2)
                a('3062b',rng.choice([red,43,white]),x+w-2,y+6+i*4,z+2)
    return top+1

def roof(name,x,y,z,w,d,c=black,ridge=iron):
    group(name)
    assert d%2==0
    floor(x,y,z,w,d,c)
    for j in range(d//2):
        for side in [0,1]:
            zz=z+d-1.5-j if side else z+1.5+j
            for i in range(0,w,2):
                width=min(2,w-i)
                a(3298 if width==2 else 4286,c,x+i+width/2,y+4+j*1.5,zz+(-1 if side else 1),0 if side else 180)
    peak=y+4+(d//2-1)*1.5
    line(x,peak,z+d/2-1,w,ridge,P)
    line(x,peak,z+d/2,w,ridge,P)
    for i in range(w//2):
        a('4032a',ridge,x+1+i*2,peak+2,z+d/2)
    for xx in (x+.5,x+w-.5):
        for zz in (z+.5,z+d-.5):
            a(4589,ridge,xx,y+5,zz)
            a(6141,gold,xx,y+6,zz)
        a(3942,black,xx,peak+7,z+d/2)
        a(6141,gold,xx,peak+8,z+d/2)
    return peak+2

def awning(x,y,z,w,c=black,alt=iron):
    for i in range(w):
        a(4286,c if i%3 else alt,x+i+.5,y,z+.5)
        a('3069b',c,x+i+.5,y+1,z,90)
def tree(name,x,y,z,height,leaves,flower):
    group(name)
    for j in range(height):
        a(3941,wood if j%4 else dark,x,y+3*j+3,z)
    for branch in range(7):
        ang=(branch*137)%360
        h=y+3*height-11+branch*1.5
        for k in range(3):
            v=rot(ang)@np.array([0.,0.,1.2+k*1.4])
            a('3062b',wood,x+v[0],h+k*2,z+v[2],rot(ang)@rot(56,'x'))
        for j in range(3):
            v=rot(ang+20*(j-1))@np.array([0.,0.,3.6+j*.4])
            xx,zz=x+v[0],z+v[2]
            a(2417,rng.choice(leaves),xx,h+6+j,zz,ang+30*(j-1))
            if flower:
                for m,n in [(0,0),(1.3,1),(-1.3,-.6)]:
                    a(24866,rng.choice(flower),xx+m,h+7+j,zz+n)
def stairs(x,y,z,w,n,dx=0,h=2):
    for i in range(n):
        xx=x+(dx*i if dx else 0)
        zz=z if dx else z-i
        for t in range(h):
            line(xx,y+i*h+t,zz,w,grey if t else iron,P,dx!=0)
def ribbon(x,y,z,n,rise,c):
    for j in range(n):
        u=(j+.5)*2/n-1
        v=y+(1-u*u)*rise
        angle=math.degrees(math.atan(-4*rise*.4*u/n))
        a(3024,c,x+j+.5,v,z,rot(angle,'z'))
        if j%3==0:a(6141,gold,x+j+.5,v+1,z)

def garden():
    base([16,32])
    group('temple-island')
    deck(2,2,5,12,20,jade,10)
    for k in range(4):
        for j in range(3):a(4150,grey,4+4*j,5,7+5*k)
    for x in [5,11]:
        for z in [11,17]:pillar(x,4,z,5,red,True)
    for z in [11,17]:
        a(3307,red,8,19,z)
    roof('temple-eaves',3,19,9,10,10,black,iron)
    for x in [6.5,9.5]:
        for z in [12.5,15.5]:pillar(x,27,z,3,red)
    roof('temple-roof',5,36,11,6,6,iron,black)
    a('3942c',black,8,50,14)
    a('3957b',gold,8,51,14)
    for x in [2,13]:
        for z in [6,20,23]:pot(x+.5,5,z+.5,pink)
    for x in [1,12]:
        for i in [1,4]:a(98283,grey,x+1,5+i,23.5)
    group('island-link')
    for j in range(8):
        level=6+round(4*math.sin(math.pi*j/7))
        line(12+j,level,19,4,red,P,True)
        for z in [19.5,22.5]:a(6141,coral,12+j+.5,level+2,z)
    group('quay')
    deck(17,2,2,28,25)
    for i in range(9):
        line(18,4+2*i,29-i,4,iron,P)
        line(18,5+2*i,29-i,4,grey,P)
    group('old-town')
    h=house('tea-shop',21,4,14,12,10,6,white,dark,wood,43,False,blue)
    awning(21,h,24,12)
    h2=house('tea-balcony',20,h,13,14,12,6,tan,wood,dark,47,False,None)
    house('tree-house',34,4,3,10,10,6,white,wood,dark,47,True,teal)
    house('tree-house-upper',34,h,3,10,10,6,white,dark,wood,47,False,None)
    house('old-town-rear',20,4,3,12,10,6,oak,dark,wood,47,False,None)
    house('old-town-loft',20,h,3,12,10,6,white,wood,dark,47,False,None)
    group('tree-islet')
    deck(38,2,21,7,8,jade,iron)
    for x,z in [(39,27),(43,26),(43,22)]:pot(x+.5,5,z+.5,31)
    tree('bonsai',41,4,25,20,[lime,10,330,326],[lime,10])
    for k in range(5):
        v=rot(72*k)@np.array([0.,0.,1.1])
        pillar(41+v[0],4,25+v[2],5+k,wood)
    for j in range(3):
        tree('lower-foliage-'+str(j),[40,42,41][j],4,[25,24,26][j],
             [9,14,17][j],[jade,288,10,330],None)
    group('tree-link')
    for j in range(6):
        line(34+j,5,21,3,wood,P,True)
        for z in [21.5,23.5]:
            a('3062b',dark,34.5+j,9,z)
    for z in [21,23]:line(34,9,z,6,red,T)
    group('promenade')
    deck(16,h2,1,31,15)
    deck(16,h2,16,20,12)
    for x in [16,24,32]:
        rail(x,h2+3,27,4)
        board(x+2,h2+2,27.5,[teal,blue,red][(x-16)//8])
    rail(46,h2+3,2,12,iron,True)
    for k in range(5):lamp(17.5+4*k,h2+6,27.5,43)
    for z in [16,21]:
        for j in range(3):a(2417,jade,16.5,h2+2+j,z+j,90)
    group('promenade-signs')
    for i,c in enumerate([teal,red,amber,blue,coral]):
        x=19+i*3.5
        a('3062b',iron,x,h2+1,28.5)
        a(6141,gold,x,h2-2,28.5)
        a('3062b',c,x,h2-3,28.5)
        a(6141,gold,x,h2-6,28.5)
    y=h2+2
    h3=house('noodle-shop',19,y,13,14,11,7,white,coral,black,47,True,red)
    awning(18,h3,24,16)
    house('ice-cream',32,y,3,12,11,7,321,blue,white,43,False,pink)
    house('apartment',19,y,3,12,9,7,oak,wood,red,47,False,None)
    group('museum-balcony')
    deck(18,h3,2,27,13)
    deck(18,h3,15,16,10)
    for j in range(4):
        a(3003,red,33,h3+4+3*j,24)
    ribbon(23,h3+3,25,15,6,red)
    ribbon(23,h3+5,25,15,6,red)
    for j in range(0,15,2):
        a(3005,red,23+j+.5,h3+5+(1-((j-7)/7)**2)*6,25)
    y=h3+2
    h4=house('museum',30,y,3,14,11,7,amber,orange,teal,43,True,coral)
    house('museum-wing',20,y,4,10,10,7,amber,orange,teal,43,False,None)
    house('student-home',19,y,14,12,10,7,10,jade,378,47,False,teal)
    group('roof-garden')
    deck(18,h4,2,27,13)
    deck(18,h4,15,16,10)
    rail(18,h4+3,24,16)
    rail(18,h4+3,4,20,black,True)
    for z in (4,10,17,23):pot(18.5,h4+3,z+.5,pink)
    h5=house('zen-room',20,h4+2,14,10,9,6,31,dark,wood,47,False,None)
    roof('zen-roof',18,h5,13,14,12,black,iron)
    house('control-room',31,h4+2,3,12,11,6,iron,black,teal,43,False,None)
    tree('cherry',27,h4+2,8,7,[31,351,white],[29,31,white])
    group('round-gate')
    for i in range(24):
        ang=math.pi*i/23
        a(3005,amber,36+5*math.cos(ang),h4+4+12.5*math.sin(ang),15,rot(math.degrees(ang),'z'))
    group('spire')
    y=h5
    floor(30,y,2,14,13,iron)
    y=house('observation',32,y+1,4,10,9,6,teal,teal,black,43,False,None)
    y=house('lantern',32,y,4,10,9,6,blue,teal,black,40,False,None)
    group('tower-fins')
    for k in range(4):
        for sign in [-1,1]:
            for i in range(6):
                shift=rot(k*90)@np.array([sign*(i+.5)*.79,0,5.05])
                for step in [1,-1]:
                    a(3005,teal,37+shift[0],y-7+step*2.15*(5.5-i),8.5+shift[2],rot(k*90)@rot(41*sign*step,'z'))
        for step in [-1,1]:
            for i in range(5):
                v=rot(k*90)@np.array([step*(i+.5)*.95,0,4.93])
                a('60481a',teal,37+v[0],y-19-i*1.9,8.5+v[2],rot(k*90)@rot(-step*33,'z'))
    for i in range(3):
        floor(32+i,y+i*3,3.5+i,10-2*i,10-2*i,351)
        for j in range(10-2*i):
            a('3040b',351,32.5+i+j,y+i*3+3,11.5-i)
            a('3040b',351,32.5+i+j,y+i*3+3,5.5+i,180)
    floor(34,y+9,5.5,6,6,black)
    pillar(37,y+10,8.5,5,iron,True)
    for i in (0,90,180,270):
        v=rot(i)@np.array([0,0,1.4])
        a(4740,grey,37+v[0],y+14,8.5+v[2],rot(i)@rot(58,'x'))
    a(4589,black,37,y+28,8.5)
    a(30374,black,37,y+38,8.5)
    a('3957b',iron,37,y+39,8.5)

def markets():
    base([32,32])
    group('quays')
    deck(1,2,2,17,29)
    deck(33,2,2,30,29)
    deck(18,2,2,15,10)
    for x in (3,15,35,48,60):
        for z in (4,26):pot(x+.5,5,z+.5,red)
    group('red-bridge')
    for i in range(16):
        h=4+round(8*(1-((i-7.5)/7.5)**2))
        for j in [0,1]:
            line(17+i,h+j,20,6,red if not j else wood,P,True)
        for z in [20,25]:
            if i%3==0:pillar(17.5+i,h+2,z+.5,2,red)
    for z in [20.5,25.5]:
        ribbon(17,8,z,16,9,red)
        ribbon(17,10,z,16,9,red)
        for x in [17.5,32.5]:lamp(x,11,z,red)
    y=house('west-shop',3,4,15,12,11,6,oak,dark,wood,47,True,coral)
    h=house('west-house',3,y,15,12,11,6,white,wood,dark,47,False,wood)
    for j in [0,1]:
        house('west-station-'+str(j),4,4+j*(y-4),3,12,10,6,white,wood,black,43,False,None)
        house('east-courtyard-'+str(j),37,4+j*(y-4),4,10,12,6,tan,dark,coral,47,False,amber)
        house('east-shop-'+str(j),48,4+j*(y-4),4,12,11,6,white,dark,wood,47,False,blue)
    house('tea-kiosk',48,4,17,10,7,6,white,wood,coral,47,True,red)
    group('street-gate')
    for x in [48,59]:pillar(x,4,26,9,red,True)
    a(6108,wood,53.5,34,26)
    awning(47,38,25,14)
    for k in range(7):
        a(3004,iron,48+2*k,40,25)
    group('skywalk')
    deck(0,h,2,18,26)
    deck(35,h,2,29,19)
    deck(18,h,7,17,6)
    for z in [7.5,12.5]:
        ribbon(17,h-9,z,19,8,red)
        for i in range(6):
            lamp(19+i*3,h-6,z,43)
    for x in (1,9,36,44,52,60):
        z=27 if x<18 else 20
        rail(x,h+3,z,4,iron)
        lamp(x+.5,h+3,z,43)
    for i in [19,23,27,31]:rail(i,h+3,7,4)
    stairs(35,5,29,3,14,h=3)
    y=h+2
    h2=house('west-pavilion',2,y,13,13,11,7,white,dark,dark,47,False,wood)
    roof('west-eaves',1,h2,12,15,14)
    h3=house('west-lift',5,y,2,10,10,8,red,coral,lime,43,False,None)
    group('sign-mast')
    for j in range(8):
        a(3003,27 if j%2 else 326,11,h3+3*j+3,6)
    for x in [10,12]:
        for i in range(3):a(30374,black,x,h3+31+10*i,6)
    for s in [-1,1]:
        for j in range(9):
            a('3062b',lime,11+s*1.4,h3+4+3*j,6.5)
        a(4589,teal,11+s*1.4,h3+31,6.5)
    for z in [7,8]:
        for j in range(6):a('60481a',teal,11+j*.5,h3+8+3*j,z,rot(20,'z'))
    floor(3,h3,5,6,6,wood)
    tree('cherry',5,h3+1,9,6,[pink,31,351],[pink,white,351])
    h4=house('east-restaurant',45,y,6,16,13,8,violet,blue,teal,43,True,amber)
    house('ticket-booth',36,y,5,9,11,7,teal,blue,white,47,False,coral)
    awning(44,h4,19,18,black,iron)
    group('east-terrace')
    deck(42,h4,4,20,16)
    rail(42,h4+3,19,20,blue)
    rail(61,h4+3,5,14,blue,True)
    h5=house('rooftop-sushi',51,h4+2,5,9,10,6,coral,iron,teal,47,True,red)
    house('rooftop-corner',41,h4+2,6,9,9,6,amber,orange,white,47,False,None)
    roof('sushi-roof',50,h5,4,12,12)
    group('octopus')
    for j in range(4):
        a(3941,red,56,h5+14+j*3,10)
    a('30367c',red,56,h5+26,10)
    for x in (55,57):
        a(6141,white,x,h5+17,11.1,rot(90,'x'))
        a(6141,black,x,h5+17,11.5,rot(90,'x'))
    for i in range(6):
        v=rot(i*60)@np.array([0,0,1.8])
        a('3062b',red,56+v[0],h5+14,10+v[2],rot(i*60)@rot(65,'x'))
    for x in [43,49]:
        pillar(x,h5,10.5,5,blue)
    line(42,h5+15,10,11,black,P)
    ribbon(42,h5+12,11,13,9,lime)
    ribbon(42,h5+11,11,13,9,red)
    for j in range(4):
        a(87079,red,44+j*3,h5+15+(4 if j in [1,2] else 0),11.5,rot(90,'x')@rot(90))
        a(6141,gold,44+j*3,h5+15+(4 if j in [1,2] else 0),12,rot(90,'x'))
    group('aerial-cable')
    for x,y0 in [(14,69),(42,51)]:
        if x==42:
            floor(39,h,20,6,5,iron)
            floor(39,h+1,20,6,5,grey)
            for xx in [40,44]:pillar(xx,4,23,14,dark,True)
        for xx in [x-1.5,x+1.5]:
            for j in range((y0-h-2)//3):
                a(3005,iron,xx,h+5+3*j,23.5)
        floor(x-2,y0-2,22,4,2,iron)
        line(x-2,y0-1,23,4,black)
        a(3960,iron,x,y0,24,rot(90,'x'))
        a(4150,grey,x,y0,24.5,rot(90,'x'))
    for i in range(7):
        a(3710,black,16+4*i,69-(i+.5)*18/7,24,rot(-14.42,'z'))
    group('cable-car')
    a('4032a',black,27,60,24,rot(90,'x'))
    pillar(27,54,24,2,iron)
    floor(23,36,21,8,6,black)
    floor(23,37,21,8,6,amber)
    for x in (23.5,30.5):
        for z in (21.5,26.5):
            for r in range(5):a('3062b',amber,x,41+3*r,z)
        a(60594,amber,x,50,24,90)
        a(60603,43,x,49,24,90)
    for z in (21.5,26.5):
        a(60594,orange,27,50,z)
        a(60603,43,27,49,z)
        for x in (24.5,29.5):
            for r in range(5):a(3005,amber,x,41+r*3,z)
        line(25,38,z-.5,4,amber)
        line(25,50,z-.5,4,amber)
    floor(23,53,21,8,6,amber)
    floor(24,54,21,6,6,iron)
    for x in (24.5,29.5):
        a(6141,47,x,52,27.1,rot(90,'x'))
        a('3062b',black,x,52,27.5,rot(90,'x'))
    for x in [23.5,30.5]:
        line(x-.5,38,22,4,amber,B,True)
        line(x-.5,50,22,4,amber,B,True)
    board(27,41,26.5,teal)
    group('vendors')
    for x,z in [(22,9),(30,9),(40,27),(55,22)]:
        for xx in (x-2,x+2):pillar(xx,5,z,4,wood)
        table(x,5,z,tan)
        awning(x-3,19,z-1,6,red,white)
        for i in range(4):a(6141,[red,green,lime,orange][i],x-1.5+i,10,z+.5)
    group('market-quay')
    for x in [34,45,51,57]:
        floor(x,4,28,4,2,oak)
        for j in range(4):
            a('3062b',wood,x+j+.5,8,29.5)
            a(6141,rng.choice([orange,red,green,amber]),x+j+.5,9,29.5)
    for x in [18,32]:
        pillar(x,5,18,7,red,True)
        lamp(x,26,18)
    for j in range(5):
        a(3003,iron,21+j*2,3,14)
        a(4150,grey,21+j*2,4,14)

def workshops():
    base([32])
    group('landing')
    deck(1,2,1,30,13)
    deck(1,2,14,12,17)
    deck(13,2,14,17,3)
    for x in (5,10,15,20,25):
        a(4150,iron,x,5,15)
    y=house('garage',2,4,16,10,13,6,oak,wood,blue,40,True,coral)
    awning(1,y,29,12)
    house('repair',16,4,2,13,10,6,wood,dark,teal,43,True,red)
    house('storage',2,4,2,13,12,6,iron,dark,blue,40,False,None)
    group('shutter')
    for j in range(6):
        for i in range(3):a(2877,blue,12.5,7+3*j,18+2*i,90)
    for j in range(8):
        a(3005,wood,30.5,7+3*j,12.5)
        a(3005,wood,12.5,7+3*j,30.5)
    group('repair-walk')
    deck(1,y,1,30,13)
    deck(1,y,14,13,17)
    rail(13,y+3,15,16,iron,True)
    rail(14,y+3,13,16,iron)
    for x in (3,11):lamp(x+.5,y+2,30.5,36)
    for z in (5,10):lamp(30.5,y+2,z+.5,43)
    h=house('machine-shop',2,y+2,16,10,12,7,wood,dark,amber,47,True,amber)
    house('engineer',16,y+2,2,12,10,7,oak,wood,blue,43,False,red)
    group('alcove')
    for z in (17,26):
        pillar(12.5,y+2,z+.5,7,wood)
        for j in range(3):
            a(6141,gold,13,y+5+j*4,z+.5,rot(-90,'z'))
    stairs(2,5,15,3,10,h=2)
    stairs(15,y+2,12,3,12,1,2)
    group('overpass')
    deck(0,h,14,15,18)
    deck(14,h,0,18,14)
    for z in range(9,14):
        line(z,h,z,14-z,iron,P)
        line(z,h+1,z,14-z,grey,P)
    for z in range(14,19):
        line(15,h,z,19-z,iron,P)
        line(15,h+1,z,19-z,grey,P)
    for j in range(6):
        a(3005,black,18.5-j,h+5,14.5+j,45)
        a(6141,gold,18.5-j,h+6,14.5+j)
    rail(1,h+3,31,12,iron)
    rail(31,h+3,1,12,iron,True)
    for x in [2,6,10]:lamp(x+.5,h+3,31.5,36)
    h2=house('teal-studio',2,h+2,17,11,12,7,teal,black,teal,47,True,red)
    house('yellow-studio',17,h+2,2,12,11,7,amber,blue,coral,47,True,lime)
    roof('left-eaves',0,h2,15,15,16,black,iron)
    roof('right-eaves',15,h2,0,16,16,black,iron)
    group('roof-display')
    for k in range(2):
        for x in range(5):
            a(3004,red,3+2*x,h2+17+3*k,23)
    for x in [4,10]:a('3942c',gold,x,h2+26,23)
    a(3960,coral,7,h2+21,24,rot(80,'x'))
    group('crane')
    y=h2+16
    for j in range(3):
        a(3941,iron,23,y+3*j+3,8)
    floor(20,y+9,5,7,6,black)
    for i in range(3):
        line(20,y+10+i*3,5,7,amber)
        line(20,y+10+i*3,10,7,amber)
        for x in [20,26]:line(x,y+10+i*3,6,4,orange,B,True)
    floor(20,y+19,5,7,6,iron)
    for x in [19.5,27.5]:
        a(3960,iron,x,y+14,8,rot(-90,'z'))
        a(4150,black,x+.6,y+14,8,rot(-90,'z'))
    for z in (7,9):
        for j in range(4):
            a(3701,iron if j in (1,2) else black,21-3.2*j,y+22+6*j,z,rot(-36.87,'z'))
            a(3710,amber if j==3 else black,21.25-3.2*j,y+22.8+6*j,z,rot(-36.87,'z'))
    a(3002,iron,10,y+42,8,90)
    for j in range(4):a(30374,black,10,y+40-10*j,8)
    a('3942c',amber,10,y,8)
    a(4740,iron,10,y-6,8)
    group('gantry')
    for s in [-1,1]:
        for j in range(5):
            v=rot(-45)@np.array([4*j,0,s*1.5])
            a(3701,iron,15+v[0],5,15+v[2],-45)
            a(2431,grey,15+v[0],6,15+v[2],-45)
    for j in range(3):
        a(3032,iron,22+j*3,7,22+j*3,-45)
    a(3960,iron,22,8,22)
    for j in range(2):a(3941,iron,22,11+3*j,22)
    a(3960,grey,28,8,28)
    a(3941,iron,28,11,28)
    a(4150,black,28,12,28)
    group('mechanical-frame')
    # Articulated workpiece on the gantry, built with separate cylindrical joints.
    angle=rot(45)
    def put(part,c,x,y,z,r=0):
        shift=angle@np.array([x,0,z])
        a(part,c,21+shift[0],y,21+shift[2],angle@(rot(r) if isinstance(r,(int,float)) else r))
    for s in [-1,1]:
        put(3020,black,s*2.4,14,1,90)
        put(3002,iron,s*2.4,17,.5,90)
        for j in range(4):
            put(3003,iron if j in [0,3] else amber,s*2.4,20+j*3,0)
        for j in range(2):put(3003,teal,s*2,32+j*3,0)
        put(3001,iron,s*4,45,0)
        put(3003,black,s*7,29,0)
        put(4150,iron,s*7,28,1.5,rot(90,'x'))
        put(4150,grey,s*2.4,25,1.4,rot(90,'x'))
        for j in range(6):
            put(3941,amber if j in (2,3,5) else iron,s*(7-.35*j),30+3*j,0,rot(s*16,'z'))
        put(3960,amber,s*5,46,1,rot(90,'x'))
        put(4150,iron,s*5,46,2,rot(90,'x'))
    put(2456,black,0,38,0)
    for j in range(4):
        for i in [-1,1]:put(3001,iron if j%2 else black,0,39+j*3,i)
    put(3960,iron,0,42,2.4,rot(90,'x'))
    put(4150,gold,0,42,3,rot(90,'x'))
    put('30367c',black,0,51,0)
    put('3069b',43,0,50,1,rot(90,'x'))
    for s in (-1,1):
        put(4589,amber,s*1.25,52,0,rot(-s*23,'z'))
    group('roof-rail')
    for x in [17,21,25]:
        rail(x,h+3,13,4,blue)
        lamp(x+.5,h+7,13.5,43)
    for x in (4,10):
        for j in range(4):a(2423,jade,x,h2-4+j,29.5,90*j)
        a(24866,31,x,h2,29.5)
    for x,z in [(1,29),(29,1),(15,15),(2,15)]:pot(x+.5,5,z+.5,351)
