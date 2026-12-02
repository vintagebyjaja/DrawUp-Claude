"""Build the canonical model data and vector verification drawings. Python 3 stdlib."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
W = 94 + 7/12
L = 138.5
DECK = 829 + 7/12
# X east, Y north. Origin: southwest control corner of pool hall.
terrace_x = W - (22 + 10.25/12)
terrace_y = L - (39 + 10/12)
hall = [(0, 0), (W, 0), (W, terrace_y), (terrace_x, terrace_y),
        (terrace_x, L), (0, L)]
# A-2 registration: the center of the pool end wall and the west/east grid row
# stations align the dimensioned Smith plan with the shared A-3 plan.
a2_west, a2_east = 270, 890
def a2(px, py):
    return [round((py-a2_west)*W/(a2_east-a2_west), 4),
            round((px-837)*(45+4/12)/(837-527), 4)]

walls = []
def wall(key, a, b, kind, height, source, base=0, end_height=None):
    walls.append(dict(id=key, a=a, b=b, kind=kind, height=height,
                      endHeight=end_height if end_height is not None else height,
                      base=base, source=source))

roof_low = 19 + 1.125/12
roof_high = 29 + .625/12
pitch = (roof_high-roof_low)/L
t = 8/24
# Control polygon represents exterior faces. Inset wall axes by half a panel.
axis = [(t,t),(W-t,t),(W-t,terrace_y-t),(terrace_x-t,terrace_y-t),
        (terrace_x-t,L-t),(t,L-t)]
for i, (a,b) in enumerate(zip(axis,axis[1:]+axis[:1])):
    wall('P'+str(i+1), a,b,'Precast 8 in',roof_low+pitch*a[1],
         'A-2 A-3 A-8 Smith elevations',end_height=roof_low+pitch*b[1])

# A-2 photo stations, registered to the Smith-only control dimensions.
locker_corners = [a2(527,354),a2(527,861),a2(837,861),a2(837,354)]
for i in range(2):
    a,b=locker_corners[i:i+2]
    if i == 1:
        b = [b[0],t]
    wall('L'+str(i+1),a,b,'Brick and CMU 12 in',10+(a[1]+45+4/12)/96,
         'A-2 A-8 Smith elevations',end_height=10+(b[1]+45+4/12)/96)
wall('L3',locker_corners[0],(locker_corners[0][0],t),'Brick and CMU 12 in',10,
     'A-2 / A-8',end_height=10+(45+4/12)/96)
# The common locker/pool edge is supplied by P1.
partitions = [
 ('I01',527,389,656,389),('I02',656,389,837,389),
 ('I03',623,389,623,478),('I04',623,478,623,741),
 ('I05',527,741,623,741),('I06',527,488,623,488),
 ('I07',579,488,579,556),('I08',527,556,623,556),
 ('I09',656,389,656,693),('I10',656,693,688,693),
 ('I11',688,621,688,861),('I12',688,621,837,621),
 ('I13',688,730,837,730),('I14',688,800,837,800),
 ('I15',760,730,760,800),('I16',722,420,837,420),
 ('I17',722,420,722,621),('I18',722,492,837,492),
 ('I19',656,599,688,599),('I20',656,551,722,551),
 ('I21',656,493,722,493),('I22',579,521,623,521),
]
for key, px, py, qx,qy in partitions:
    wall(key,a2(px,py),a2(qx,qy),'CMU 8 in',10,'A-2 registered photo')
wall('O1',(t,L-10-t),(8+t,L-10-t),'Partition 4 in',8,'A-3 A-8')
wall('O2',(8+t,L-10-t),(8+t,L-t),'Partition 4 in',8,'A-3 A-8')

# Opening positions are distances along oriented host axes.
openings=[]
def opening(mark, host, station, width, height=7, sill=0, category='door',
            kind='Single', source='A-2 / A-4'):
    openings.append(dict(mark=str(mark),host=host,station=station,width=width,
                         height=height,sill=sill,category=category,kind=kind,source=source))

opening(1,'L1',66,12,7+3.5/12,kind='Entry storefront')
opening(2,'I04',36,3)
opening(3,'I09',42,3)
opening(4,'I11',14,3)
opening(5,'I04',10,3)
opening(6,'I03',5,3)
opening(8,'P1',15,3,source='A-2 / A-4')
opening(9,'P1',21,3,source='A-2 / A-4')
opening(10,'I14',9,3)
opening(11,'I14',20,3)
opening(12,'P1',84,3+8/12,source='A-2 / A-4')
opening(13,'P2',7,10,8,3,kind='Roll-up',source='A-2 / A-4 / east elevation')
opening(14,'P3',3,3+8/12,kind='Glazed',source='A-3 / A-4')
opening(15,'P4',5,8,7+3.5/12,kind='Terrace storefront',source='A-3 / A-4')
opening(16,'P4',34,8,7+3.5/12,kind='Terrace storefront',source='A-3 / A-4')
opening(17,'O2',6.5,3,source='A-3 / A-4')
opening(18,'P6',67,3+8/12,source='A-3 / A-4 / west elevation')
for i, at in enumerate([14,26,38,50,62,74], 1):
    opening('W1-'+str(i),'P1',at + 2 if i == 1 else at,4,2,14,'window','Fixed','A-3 / A-8 / south elevation')
for i,at in enumerate([13,25],1):
    opening('W2-'+str(i),'P4',at,4,7+3.5/12,0,'window','Fixed storefront','A-3 / A-4')
# A-3 dimensions control pool clear plan. Measure the west deck setback from
# the 9 ft dimension line. North end of diving bay remains 19 ft from shell.
p0, p1 = 9, 9 + 75+1/12
y0 = L-19-94
ys = y0+60
yn = y0+94
split = p0+42
pool = [(p0,y0),(p1,y0),(p1,ys),(split,ys),(split,yn),(p0,yn)]
terrace = [(terrace_x,terrace_y),(W,terrace_y),(W,L),(terrace_x,L)]
# A-8 Smith transverse section documents the lap cross slope. A-3 spot depths
# control the diving end. Interior transition stationing is a review item.
depth_x = [[p0,5],[p0+33+1/12,6],[p1,5]]
depth_y = [[y0,0],[ys,0],[ys+19,5.5],[ys+28,6.5],[yn,7]]
def value(stations, coordinate):
    for ((a,one),(b,two)) in zip(stations,stations[1:]):
        if coordinate <= b+1e-8:
            return one+(coordinate-a)/(b-a)*(two-one)
    return stations[-1][1]
def depth(x,y):
    if y <= ys:
        return value(depth_x,x)
    fraction = value(depth_y,y)/7
    return (1-fraction)*value(depth_x,x)+fraction*12

# Planar slabs with native slab shape editing. Split at break lines for a
# continuous, editable bottom. All elevations below are relative to deck.
bottom=[]
for a,b in zip(depth_x,depth_x[1:]):
    aa,bb=a[0],b[0]
    loop=[(aa,y0),(bb,y0),(bb,ys),(aa,ys)]
    bottom.append(dict(loop=loop,z=[-depth(x,y) for x,y in loop]))
dive_x=[p0,p0+33+1/12,split]
for a,b in zip(depth_y[1:],depth_y[2:]):
    for xa,xb in zip(dive_x,dive_x[1:]):
        pts=[(xa,a[0]),(xb,a[0]),(xb,b[0]),(xa,b[0])]
        for indices in [(0,1,2),(0,2,3)]:
            loop=[pts[i] for i in indices]
            bottom.append(dict(loop=loop,z=[-depth(x,y) for x,y in loop]))
# Flat upper pool shell segments carry the lower edge as a native wall profile.
for i,(a,b) in enumerate(zip(pool,pool[1:]+pool[:1])):
    cuts=[a,b]
    if a[0]==b[0]:
        cuts.extend((a[0], y) for y,_ in depth_y if min(a[1],b[1])<y<max(a[1],b[1]))
    else:
        cuts.extend((x,a[1]) for x in dive_x if min(a[0],b[0])<x<max(a[0],b[0]))
    cuts.sort(key=lambda p: (p[0]-a[0])**2+(p[1]-a[1])**2)
    for j,(c,d) in enumerate(zip(cuts,cuts[1:])):
        wall('B%d-%d'%(i+1,j+1),c,d,'Pool concrete 8 in',0,'A-3 A-8')
        walls[-1].update(bottomA=-depth(*c),bottomB=-depth(*d))

low = [locker_corners[0],locker_corners[1],locker_corners[2],
       (locker_corners[2][0],0),(locker_corners[3][0],0),locker_corners[3]]
# Simplify collinear points for slab/floor sketch boundaries.
low = [low[0],low[1],low[3],low[4]]
seat = [(7,1),(W-7,1),(W-7,15+1/12),(7,15+1/12)]
def roof_outline(loop, overhang):
    from math import hypot
    out=[]
    for i,b in enumerate(loop):
        a=loop[i-1]; c=loop[(i+1)%len(loop)]
        def normal(p,q):
            dx=q[0]-p[0]; dy=q[1]-p[1]
            return (dy/hypot(dx,dy),-dx/hypot(dx,dy))
        n,m=normal(a,b),normal(b,c)
        out.append((b[0]+overhang*(n[0]+m[0]),b[1]+overhang*(n[1]+m[1])))
    return out
# The historic notes show a separate chlorine room at an existing areaway.
# Its relative site registration is provisional.
chlorine=[(-17,-111),(-9,-111),(-9,-104),(-17,-104)]
for i,(a,b) in enumerate(zip(chlorine,chlorine[1:]+chlorine[:1])):
    wall('C'+str(i+1),a,b,'Brick and CMU 12 in',8,'A-2 chlorine inset / site plan')
opening(19,'C1',4,3,source='A-2 chlorine inset / A-4')
data=dict(units='feet',axes='X east, Y north, Z above deck',deckElevation=DECK,
          walls=walls,openings=openings,pool=pool,
          floors=[dict(id='Pool deck',loop=hall,hole=pool,z=0,thickness=.5),
                  dict(id='Locker slab',loop=low,z=0,thickness=.5),
                  dict(id='Terrace',loop=terrace,z=0,thickness=.5),
                  dict(id='Seating platform',loop=seat,z=3.5,thickness=.5),
                  dict(id='Chlorine slab',loop=chlorine,z=0,thickness=.5)],
          poolBottom=bottom,
          roofs=[dict(id='Pool roof',loop=roof_outline(hall,1.5),
                      z=roof_low-pitch*1.5,slope=pitch,edge=0,thickness=1.25),
                 dict(id='Locker roof',loop=roof_outline(low,.75),
                      z=10-.75/96,slope=1/96,edge=0,thickness=.75),
                 dict(id='Chlorine roof',loop=roof_outline(chlorine,.5),
                      z=8,slope=0,edge=0,thickness=.5)],
          ceilings=[dict(id='Locker ceiling',loop=low,z=9,thickness=.25),
                    dict(id='Office ceiling',loop=[(t,L-10-t),(8+t,L-10-t),
                          (8+t,L-t),(t,L-t)],z=8,thickness=.125)])
(ROOT/'geometry.json').write_text(json.dumps(data,indent=2)+'\n')
