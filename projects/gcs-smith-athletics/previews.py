"""Generate SVGs from the exact coordinate file embedded in the Revit add-in."""
import itertools
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
M = json.loads((ROOT/'geometry.json').read_text())
W = {item['id']: item for item in M['walls']}
OUT = ROOT/'previews'
OUT.mkdir(exist_ok=True)
S = 12/96  # physical inches per model foot, for orthographic print views
INK = '#172a39'
BLUE = '#227799'
PAPER = '#ffffff'

def write(name, title, subtitle, features, projector, scaled=True):
    projected = [projector(*p) for _, ps, _ in features for p in ps]
    left, right = min(p[0] for p in projected)-9, max(p[0] for p in projected)+9
    top, bottom = min(p[1] for p in projected)-17, max(p[1] for p in projected)+11
    width, height = right-left, bottom-top
    unit = S if scaled else .066
    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width*unit:.3f}in" height="{height*unit:.3f}in" viewBox="{left:.5f} {top:.5f} {width:.5f} {height:.5f}">',
             f'<title>{title}</title>',
             f'<rect x="{left}" y="{top}" width="{width}" height="{height}" fill="{PAPER}"/>',
             f'<text x="{left+3}" y="{top+6}" fill="{INK}" font-family="Arial" font-size="3.4" font-weight="bold">{title}</text>',
             f'<text x="{left+3}" y="{top+10}" fill="{INK}" font-family="Arial" font-size="1.75">{subtitle}</text>']
    for kind, pts, style in features:
        xy = [projector(*p) for p in pts]
        if kind == 'label':
            x,y = xy[0]
            lines.append(f'<text x="{x:.3f}" y="{y:.3f}" fill="{INK}" font-family="Arial" font-size="1.35" text-anchor="middle">{style}</text>')
        else:
            coords = ' '.join(f'{x:.4f},{y:.4f}' for x,y in xy)
            lines.append(f'<{kind} points="{coords}" {style}/>')
    if scaled:
        x,y=left+4,bottom-4
        lines.append(f'<path d="M{x},{y-1}v1h10h10v-1m-10,1v-1" fill="none" stroke="{INK}" stroke-width=".22"/>')
        lines.append(f'<text x="{x}" y="{y-1.7}" font-family="Arial" font-size="1.6">0</text><text x="{x+9}" y="{y-1.7}" font-family="Arial" font-size="1.6">10</text><text x="{x+18}" y="{y-1.7}" font-family="Arial" font-size="1.6">20 ft</text>')
    lines.append('</svg>')
    (OUT/name).write_text('\n'.join(lines)+'\n')

def polygon(points, fill, stroke=INK, width=.16, extra=''):
    return ('polygon', points, f'fill="{fill}" stroke="{stroke}" stroke-width="{width}" {extra}')

def line(points, color=INK, width=.28, extra=''):
    return ('polyline', points, f'fill="none" stroke="{color}" stroke-width="{width}" {extra}')

def xyz(points, z=0):
    return [(x,y,z) for x,y in points]

def label(x,y,text):
    return ('label',[(x,y,0)],text)

def wall_face(w):
    a,b=w['a'],w['b']
    return [(*a,w['base']+w['bottomA'] if 'bottomA' in w else w['base']),
            (*b,w['base']+w['bottomB'] if 'bottomB' in w else w['base']),
            (*b,w['base']+w['endHeight']),(*a,w['base']+w['height'])]

def opening_frame(o):
    w=W[o['host']]
    a,b=w['a'],w['b']
    length=math.dist(a,b)
    d=[(b[i]-a[i])/length for i in (0,1)]
    s,h=o['station'],o['width']/2
    p,q=[[a[i]+d[i]*u for i in (0,1)] for u in (s-h,s+h)]
    z=o['sill']
    return [(*p,z),(*q,z),(*q,z+o['height']),(*p,z+o['height'])]

def validate():
    assert len(W)==len(M['walls'])
    marks=set()
    for item in M['openings']:
        assert item['mark'] not in marks, item
        marks.add(item['mark'])
        w=W[item['host']]
        length=math.dist(w['a'],w['b'])
        start,end=item['station']-item['width']/2,item['station']+item['width']/2
        assert start>0 and end<length,item
        for station in (start,end):
            height=w['height']+(w['endHeight']-w['height'])*station/length+w['base']
            assert item['sill']+item['height'] < height+.001,item
    for a,b in itertools.combinations(M['openings'],2):
        if a['host'] != b['host']:
            continue
        horizontal=abs(a['station']-b['station']) < (a['width']+b['width'])/2
        vertical=min(a['sill']+a['height'],b['sill']+b['height'])>max(a['sill'],b['sill'])
        assert not (horizontal and vertical), (a,b)
    def area(points):
        return sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(points,points[1:]+points[:1]))/2
    for s in [*M['floors'],*M['roofs'],*M['ceilings'],*M['poolBottom']]:
        assert area(s['loop']) > 0, s
    assert math.isclose(sum(area(s['loop']) for s in M['poolBottom']),area(M['pool']))
    assert min(min(s['z']) for s in M['poolBottom'])==-12
    print(f"Validated {len(W)} walls, {len(marks)} hosted openings and the pool bottom coverage.")

validate()
plan = [polygon(xyz(s['loop'],s['z']), '#eef2f4') for s in M['floors']]
plan += [polygon(xyz(M['pool']), '#b3ddeb', BLUE)]
for slab in M['poolBottom']:
    plan.append(polygon(xyz(slab['loop']), 'none', BLUE, .09, 'stroke-dasharray=".5 .45"'))
for w in M['walls']:
    if w['id'].startswith('B'):
        continue
    width=.62 if w['kind'].endswith('8 in') else .85 if w['kind'].endswith('12 in') else .29
    plan.append(line(xyz([w['a'],w['b']]),width=width))
for o in M['openings']:
    a,b,*_=opening_frame(o)
    plan.append(line([a,b], BLUE, .48))
    if o['category']=='door':
        plan.append(label((a[0]+b[0])/2+.8, (a[1]+b[1])/2-.8, o['mark']))
plan += [label(49,61,'LAP POOL'),label(25,103,'DIVING BAY'),
         label(82,119,'TERRACE'), label(50,-47,'LOCKER-ROOM ADDITION'),label(-13,-114,'CHLORINE ROOM'),
         label(100,140,'NORTH ↑')]
write('floor-plan.svg','Smith existing floor plan',
      '1/8 in = 1 ft at 100% print size • Door marks in blue • Dashed lines show pool slab breaks',
      plan,lambda x,y,z:(x,-y))

def roof_face(r):
    origin_y=r['loop'][r['edge']][1]
    return [(x,y,r['z']+(y-origin_y)*r['slope']+r['thickness']) for x,y in r['loop']]

roof_plan=[polygon(roof_face(r),'#dce9ee') for r in M['roofs']]
roof_plan += [label(44,59,'POOL ROOF'),label(48,-23,'LOCKER ROOF'),label(-13,-107,'CHLORINE ROOF')]
write('roof-plan.svg','Smith existing roof plan',
      '1/8 in = 1 ft at 100% print size • Roof edges include provisional overhangs',
      roof_plan,lambda x,y,z:(x,-y))

for side, projection, sort, exterior in [
    ('east',lambda x,y,z:(y,-z),lambda p:p[0],{'P2','P4','L2','C2'}),
    ('west',lambda x,y,z:(-y,-z),lambda p:-p[0],{'P6','L3','C4'}),
    ('north',lambda x,y,z:(-x,-z),lambda p:p[1],{'P3','P5','C3'}),
    ('south',lambda x,y,z:(x,-z),lambda p:-p[1],{'P1','L1','C1'}),
]:
    elevation=[]
    faces=[]
    for w in (W[key] for key in sorted(exterior)):
        faces.append((sort(wall_face(w)[0]),polygon(wall_face(w),'#e3e9ed')))
        for o in [o for o in M['openings'] if o['host']==w['id']]:
            frame=opening_frame(o)
            faces.append((sort(frame[0])+.001,polygon(frame,'#aacbdb' if o['category']=='window' or 'storefront' in o['kind'] else '#bed0da')))
    elevation.extend(feature for _,feature in sorted(faces,key=lambda item:item[0]))
    for r in M['roofs']:
        top=roof_face(r)
        for a,b in zip(top,top[1:]+top[:1]):
            if projection(*a)[0] != projection(*b)[0]:
                elevation.append(line([a,b],BLUE,.3))
    write(f'elevation-{side}.svg','Smith '+side+' exterior elevation',
          '1/8 in = 1 ft at 100% print size • Z = 0 at drawing F.F. 829 ft 7 in',
          elevation,projection)

def iso(x,y,z):
    return (.8660254*(x-y),.5*(x+y)-z)

for roof_enabled in (True,False):
    features=[]
    for f in M['floors']:
        features.append(polygon(xyz(f['loop'],f['z']),'#e8edef'))
        if f.get('hole'):
            features.append(polygon(xyz(f['hole'],f['z']),'#a6d4e3',BLUE))
    for b in M['poolBottom']:
        features.append(polygon([(x,y,z) for (x,y),z in zip(b['loop'],b['z'])],'#a6d4e3',BLUE,.09))
    ordered = sorted(W.values(), key=lambda w: -sum(w['a']+w['b'])/2)
    for w in ordered:
        if w['id'].startswith('B') or (not roof_enabled and w['id'] in {'P1','P6','L1','L3'}):
            continue
        features.append(polygon(wall_face(w),'#dae4e9' if w['id'].startswith(('P','L','C')) else '#f7f4ed'))
        for o in M['openings']:
            if o['host']==w['id']:
                features.append(polygon(opening_frame(o),'#9fc7da'))
    if roof_enabled:
        features.extend(polygon(roof_face(r),'#c8d7df') for r in M['roofs'])
    write('isometric.svg' if roof_enabled else 'cutaway.svg',
          'Smith existing isometric' if roof_enabled else 'Smith existing cutaway',
          'Orthographic geometry preview • Model units are feet',
          features,iso,scaled=False)
