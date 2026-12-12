"""DrawUp v34 sample building: a three-storey civic / library building with a terracotta fin facade,
a glass podium and a cantilevered glass reading room. One model, rendered in several styles so the
plan, line, clay and photoreal images all show the SAME building.

Usage: python3.13 civic.py <mode> <view> <out.png> <w> <h> <samples>
  mode: render | night | clay | line
  view: hero | aerial | street | detail | lobby
Also: python3.13 civic.py plan - <out.svg>   (writes the ground floor plan as an SVG from the same wall list)
"""
import sys, math, random
sys.path.insert(0, sys.path[0])

MODE, VIEW, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

# ------------------------------------------------------------ the design, in metres (front faces -y)
L, D = 48.0, 18.0            # main block
FH = [0.0, 4.6, 8.8, 13.0]   # floor levels; roof at 13.0
PAR = 1.1                    # parapet
CANT = dict(x0=33.0, x1=46.0, y0=-5.0, y1=10.0, z0=4.6, z1=13.6)   # cantilevered glass reading room
CORE = (20.0, 9.0, 27.0, 16.0)  # stair + lifts
# ground-floor partitions: (x0, y0, x1, y1) centre-lines, 0.2 m thick; doors are gaps
WALLS = [
    (20.0, 9.0, 27.0, 9.0), (20.0, 9.0, 20.0, 16.0), (27.0, 9.0, 27.0, 16.0), (20.0, 16.0, 27.0, 16.0),   # core box
    (23.5, 9.0, 23.5, 16.0),                                                                               # stair | lifts
    (0.0, 11.0, 9.0, 11.0), (11.0, 11.0, 20.0, 11.0),                                                      # back-of-house line (door 9-11)
    (8.0, 11.0, 8.0, 18.0), (14.0, 11.0, 14.0, 18.0),                                                      # workroom | restrooms | storage
    (27.0, 12.0, 31.0, 12.0), (33.0, 12.0, 48.0, 12.0),                                                    # meeting rooms line (door 31-33)
    (37.0, 12.0, 37.0, 18.0), (42.5, 12.0, 42.5, 18.0),
]
ROOMS = [('LOBBY', 101, 14.0, 4.5), ('STACKS', 102, 38.0, 5.0), ('WORKROOM', 103, 4.0, 14.5), ('RESTROOMS', 104, 11.0, 14.5),
         ('STORAGE', 105, 17.0, 14.5), ('STAIR', 106, 21.75, 12.5), ('LIFTS', 107, 25.25, 12.5), ('MEETING', 108, 34.5, 15.0),
         ('MEETING', 109, 39.75, 15.0), ('STUDIO', 110, 45.25, 15.0)]
COLS = [(x, y) for x in (0, 8, 16, 24, 32, 40, 48) for y in (0, 9, 18)]
MULL = 1.6                   # podium mullion spacing
FIN = 1.2                    # upper fin spacing

if MODE == 'plan':
    # ------------------------------------------------------------ ground floor plan SVG (1 m = 18 px)
    S, PADX, PADY = 18.0, 130, 120
    W_, H_ = int(L * S + 2 * PADX), int((D + 5) * S + 2 * PADY + 40)
    X = lambda x: PADX + x * S
    Y = lambda y: PADY + (D - y) * S + 5 * S * 0  # +y goes up the sheet; front (y=0) at the bottom
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W_} {H_}" width="{W_}" height="{H_}" font-family="Arial, Helvetica, sans-serif">',
         f'<rect width="{W_}" height="{H_}" fill="#FFFDFB"/>',
         '<defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#111" stroke-width="1"/></pattern></defs>']
    # grid
    for i, x in enumerate((0, 8, 16, 24, 32, 40, 48)):
        o.append(f'<line x1="{X(x)}" y1="{Y(D)-70}" x2="{X(x)}" y2="{Y(0)+60}" stroke="#9aa" stroke-width="0.8" stroke-dasharray="14 4 2 4"/>')
        o.append(f'<circle cx="{X(x)}" cy="{Y(D)-84}" r="13" fill="#fff" stroke="#111" stroke-width="1.2"/><text x="{X(x)}" y="{Y(D)-79}" font-size="13" text-anchor="middle">{i+1}</text>')
    for j, (y, lab) in enumerate(((18, 'C'), (9, 'B'), (0, 'A'))):
        o.append(f'<line x1="{X(0)-70}" y1="{Y(y)}" x2="{X(L)+40}" y2="{Y(y)}" stroke="#9aa" stroke-width="0.8" stroke-dasharray="14 4 2 4"/>')
        o.append(f'<circle cx="{X(0)-84}" cy="{Y(y)}" r="13" fill="#fff" stroke="#111" stroke-width="1.2"/><text x="{X(0)-84}" y="{Y(y)+5}" font-size="13" text-anchor="middle">{lab}</text>')
    # exterior walls: back + sides solid (0.35), front = curtain wall line
    t = 0.35
    for (x0, y0, x1, y1) in [(0, D - t, L, D), (0, 0, t, D), (L - t, 0, L, D)]:
        o.append(f'<rect x="{X(x0)}" y="{Y(y1)}" width="{(x1-x0)*S}" height="{(y1-y0)*S}" fill="#111"/>')
    # curtain wall at the front with mullions, entry doors at 12-16
    o.append(f'<line x1="{X(0)}" y1="{Y(0.1)}" x2="{X(L)}" y2="{Y(0.1)}" stroke="#111" stroke-width="1.2"/><line x1="{X(0)}" y1="{Y(0.25)}" x2="{X(L)}" y2="{Y(0.25)}" stroke="#111" stroke-width="0.8"/>')
    x = 0.0
    while x <= L + 1e-6:
        o.append(f'<rect x="{X(x)-2}" y="{Y(0.3)}" width="4" height="{0.3*S}" fill="#111"/>'); x += MULL
    for dx in (12.8, 14.4):
        o.append(f'<path d="M{X(dx)} {Y(0.2)} A {1.5*S} {1.5*S} 0 0 1 {X(dx+1.5)} {Y(1.7)}" fill="none" stroke="#111" stroke-width="0.8"/><line x1="{X(dx)}" y1="{Y(0.2)}" x2="{X(dx)}" y2="{Y(1.7)}" stroke="#111" stroke-width="1"/>')
    # interior partitions
    for (x0, y0, x1, y1) in WALLS:
        if x0 == x1: o.append(f'<rect x="{X(x0)-0.1*S}" y="{Y(max(y0,y1))}" width="{0.2*S}" height="{abs(y1-y0)*S}" fill="url(#h)" stroke="#111" stroke-width="1"/>')
        else: o.append(f'<rect x="{X(min(x0,x1))}" y="{Y(y0)-0.1*S}" width="{abs(x1-x0)*S}" height="{0.2*S}" fill="url(#h)" stroke="#111" stroke-width="1"/>')
    # columns
    for (cx, cy) in COLS:
        if 0 < cy < D and 0 < cx < L or cy == 0:
            o.append(f'<rect x="{X(cx)-0.25*S}" y="{Y(cy)-0.25*S}" width="{0.5*S}" height="{0.5*S}" fill="#111"/>')
    # stair treads + lift boxes
    for i in range(13):
        yy = 9.6 + i * 0.5
        o.append(f'<line x1="{X(20.4)}" y1="{Y(yy)}" x2="{X(23.1)}" y2="{Y(yy)}" stroke="#111" stroke-width="0.7"/>')
    for k in range(2):
        x0 = 24.0 + k * 1.6
        o.append(f'<rect x="{X(x0)}" y="{Y(15.4)}" width="{1.3*S}" height="{1.6*S}" fill="none" stroke="#111"/><line x1="{X(x0)}" y1="{Y(15.4)}" x2="{X(x0+1.3)}" y2="{Y(13.8)}" stroke="#111" stroke-width="0.6"/><line x1="{X(x0+1.3)}" y1="{Y(15.4)}" x2="{X(x0)}" y2="{Y(13.8)}" stroke="#111" stroke-width="0.6"/>')
    # cantilever above (dashed)
    o.append(f'<rect x="{X(CANT["x0"])}" y="{Y(CANT["y1"]) if CANT["y1"] < D else Y(D)}" width="{(CANT["x1"]-CANT["x0"])*S}" height="{(min(CANT["y1"],D)-CANT["y0"])*S}" fill="none" stroke="#FF8D72" stroke-width="1.4" stroke-dasharray="10 6"/>')
    o.append(f'<text x="{X(CANT["x0"])+8}" y="{Y(CANT["y0"])-8}" font-size="11" fill="#c45a3f">READING ROOM ABOVE</text>')
    # furniture: reading tables and lobby desk
    for i in range(4):
        for j in range(2):
            x0, y0 = 34.0 + i * 3.2, 2.5 + j * 4.0
            o.append(f'<rect x="{X(x0)}" y="{Y(y0+1.2)}" width="{2.2*S}" height="{1.2*S}" fill="none" stroke="#666" stroke-width="0.8"/>')
    o.append(f'<path d="M{X(10)} {Y(7.5)} h {6*S} v {1.0*S} h {-6*S} z" fill="none" stroke="#666" stroke-width="0.8"/>')
    # room tags
    for (n, num, rx, ry) in ROOMS:
        o.append(f'<text x="{X(rx)}" y="{Y(ry)}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#111" paint-order="stroke" stroke="#FFFDFB" stroke-width="4">{n}</text><text x="{X(rx)}" y="{Y(ry)+14}" font-size="10" text-anchor="middle" fill="#444" paint-order="stroke" stroke="#FFFDFB" stroke-width="4">{num}</text>')
    # dimension strings along the bottom: column bays and overall
    def dim(x0, x1, yy, label):
        o.append(f'<line x1="{X(x0)}" y1="{yy}" x2="{X(x1)}" y2="{yy}" stroke="#111" stroke-width="0.8"/>')
        for xx in (x0, x1): o.append(f'<line x1="{X(xx)}" y1="{yy-8}" x2="{X(xx)}" y2="{yy+8}" stroke="#111" stroke-width="0.6"/><line x1="{X(xx)-5}" y1="{yy+5}" x2="{X(xx)+5}" y2="{yy-5}" stroke="#111" stroke-width="1.4"/>')
        o.append(f'<text x="{(X(x0)+X(x1))/2}" y="{yy-5}" font-size="11" text-anchor="middle">{label}</text>')
    ft = lambda m: f"{int(m*3.28084)}'-{round((m*3.28084 % 1)*12)}\""
    by = Y(0) + 40
    for x in (0, 8, 16, 24, 32, 40): dim(x, x + 8, by, ft(8))
    dim(0, L, by + 30, ft(L))
    o.append(f'<line x1="{X(L)+40}" y1="{Y(0)}" x2="{X(L)+40}" y2="{Y(D)}" stroke="#111" stroke-width="0.8"/><text x="{X(L)+56}" y="{(Y(0)+Y(D))/2}" font-size="11" transform="rotate(90 {X(L)+56} {(Y(0)+Y(D))/2})" text-anchor="middle">{ft(D)}</text>')
    # title
    o.append(f'<text x="{PADX}" y="{H_-24}" font-size="15" font-weight="700" fill="#111">A101  GROUND FLOOR PLAN</text><text x="{PADX+250}" y="{H_-24}" font-size="12" fill="#555">SCALE 1/8" = 1\'-0"  ·  DRAWUP SAMPLE PROJECT</text>')
    o.append(f'<g transform="translate({W_-90},{H_-60})"><circle r="22" fill="none" stroke="#111"/><path d="M0 -20 L7 8 L0 3 L-7 8 Z" fill="#111"/><text y="-28" font-size="12" text-anchor="middle">N</text></g>')
    o.append('</svg>')
    open(OUT, 'w').write('\n'.join(o)); print('plan', OUT); sys.exit(0)

import bpy
from mathutils import Vector
from dulib import *

W, H, SAMPLES = int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6])
sc = reset()
C = collection('civic')
random.seed(7)

terra = mat('terracotta', (0.52, 0.24, 0.14), 0.7, noise=(30, 0.8), bump=0.08)
terra2 = mat('terracotta_dk', (0.38, 0.17, 0.1), 0.7, noise=(30, 0.85), bump=0.08)
concrete = mat('concrete', (0.62, 0.6, 0.57), 0.8, noise=(6, 0.85), bump=0.15)
white = mat('white', (0.86, 0.85, 0.83), 0.45)
dark = mat('dark_metal', (0.04, 0.045, 0.05), 0.35, metal=0.8)
bronze = mat('bronze', (0.28, 0.2, 0.13), 0.35, metal=0.9)
glass = mat('glass', (0.7, 0.78, 0.82), 0.03, transmission=1.0, ior=1.45)
paving = mat('paving', (0.55, 0.53, 0.5), 0.7, noise=(3, 0.9), bump=0.05)
asphalt = mat('asphalt', (0.06, 0.06, 0.065), 0.85, noise=(40, 0.7), bump=0.1)
grass = mat('grass', (0.12, 0.2, 0.07), 0.9, noise=(60, 0.6), bump=0.3)
leaf = mat('leaf', (0.1, 0.2, 0.06), 0.7, noise=(15, 0.6))
bark = mat('bark', (0.22, 0.17, 0.12), 0.9)
wood = mat('wood', (0.5, 0.32, 0.18), 0.45, noise=(40, 0.7), bump=0.04)
floor_in = mat('floor_in', (0.55, 0.47, 0.38), 0.35, noise=(25, 0.85))
ceiling = mat('ceiling', (0.85, 0.83, 0.8), 0.9)
neigh = mat('neighbour', (0.35, 0.36, 0.38), 0.8)
lamp = emit_mat('lamp', (1.0, 0.78, 0.55), 12 if MODE != 'night' else 25)
strip = emit_mat('strip', (1.0, 0.82, 0.6), 6 if MODE != 'night' else 14)
books = [mat(f'book{i}', c, 0.7) for i, c in enumerate([(0.5, 0.2, 0.15), (0.15, 0.25, 0.4), (0.6, 0.5, 0.3), (0.2, 0.35, 0.25)])]

# ------------------------------------------------------------ site
box('ground', -200, -200, -0.3, 250, 250, -0.2, grass, coll=C)
box('street', -200, -30, -0.25, 250, -18, -0.15, asphalt, coll=C)
box('curb', -200, -18.2, -0.25, 250, -17.8, 0.0, concrete, coll=C)
box('plaza', -12, -17.8, -0.25, 62, 22, 0.0, paving, coll=C)
for i in range(-10, 26):  # paving joints
    box(f'pj{i}', i * 2.4, -17.8, -0.001, i * 2.4 + 0.03, 0, 0.002, concrete, coll=C)
for k in range(9):        # street lane marks
    box(f'lane{k}', -30 + k * 12, -24.1, -0.15, -26 + k * 12, -23.9, -0.14, white, coll=C)

# ------------------------------------------------------------ podium (ground floor): glass with bronze mullions
z0, z1 = FH[0], FH[1]
box('slab0', 0, 0, -0.05, L, D, 0.05, floor_in, coll=C)
box('gf_glass', 0, 0.15, 0.05, L, 0.2, z1 - 0.4, glass, coll=C)
x = 0.0
while x <= L + 1e-6:
    box(f'mull{x:.1f}', x - 0.05, 0.05, 0.05, x + 0.05, 0.3, z1 - 0.4, bronze, coll=C); x += MULL
box('gf_transom', 0, 0.05, z1 - 0.5, L, 0.3, z1 - 0.38, bronze, coll=C)
box('gf_back', 0, D - 0.35, 0, L, D, z1, concrete, coll=C)
box('gf_left', 0, 0, 0, 0.35, D, z1, concrete, coll=C)
box('gf_right', L - 0.35, 0, 0, L, D, z1, concrete, coll=C)
for (x0, y0, x1, y1) in WALLS:
    if x0 == x1: box(f'w{x0}{y0}', x0 - 0.1, y0, 0.05, x0 + 0.1, y1, z1 - 0.4, white, coll=C)
    else: box(f'w{x0}{y0}', x0, y0 - 0.1, 0.05, x1, y0 + 0.1, z1 - 0.4, white, coll=C)
for (cx, cy) in COLS:
    if cy < D: box(f'col{cx}_{cy}', cx - 0.25, cy - 0.25 + (0.6 if cy == 0 else 0), 0, cx + 0.25, cy + 0.25 + (0.6 if cy == 0 else 0), z1, concrete, coll=C)
# lobby desk, reading tables, shelves
box('desk', 10, 7.5, 0.05, 16, 8.5, 1.05, wood, coll=C)
for i in range(4):
    for j in range(2):
        x0, y0 = 34.0 + i * 3.2, 2.5 + j * 4.0
        box(f'tbl{i}{j}', x0, y0, 0.75, x0 + 2.2, y0 + 1.2, 0.8, wood, coll=C)
        cyl(f'tl{i}{j}', x0 + 1.1, y0 + 0.6, 1.9, 2.0, 0.25, lamp, coll=C)
for i in range(6):
    box(f'shelf{i}', 28.2 + i * 0.0, 1.5 + i * 1.6, 0.05, 29.0, 2.8 + i * 1.6, 2.2, books[i % 4], coll=C)
for i in range(7):
    box(f'gfl{i}', 2 + i * 6.6, 1.0, z1 - 0.45, 6 + i * 6.6, 15, z1 - 0.42, ceiling, coll=C)
    box(f'gfstrip{i}', 3 + i * 6.6, 3.0, z1 - 0.46, 5 + i * 6.6, 3.15, z1 - 0.45, strip, coll=C)
    box(f'gfstrip2{i}', 3 + i * 6.6, 7.0, z1 - 0.46, 5 + i * 6.6, 7.15, z1 - 0.45, strip, coll=C)
# entry canopy
box('canopy', 10, -5.5, z1 - 0.9, 18, 0.4, z1 - 0.6, white, bevel=0.02, coll=C)
box('canopy_light', 10.4, -5.3, z1 - 0.92, 17.6, -5.1, z1 - 0.9, strip, coll=C)
for x in (10.3, 17.7): box(f'cpost{x}', x - 0.08, -5.3, 0, x + 0.08, -5.14, z1 - 0.9, dark, coll=C)

# ------------------------------------------------------------ upper floors: terracotta fins + recessed glass
for f in (1, 2):
    a, b = FH[f], FH[f + 1]
    box(f'slab{f}', -0.2, -0.4, a - 0.4, L + 0.2, D, a, concrete, coll=C)
    box(f'up_glass{f}', 0.3, 0.6, a, CANT['x0'], 0.65, b - 0.4, glass, coll=C)
    box(f'up_floor{f}', 0.3, 0.7, a, L - 0.3, D - 0.3, a + 0.02, floor_in, coll=C)
    box(f'up_ceil{f}', 0.3, 0.7, b - 0.45, L - 0.3, D - 0.3, b - 0.42, ceiling, coll=C)
    for i in range(6):
        box(f'up_strip{f}{i}', 2 + i * 5.2, 2.5, b - 0.47, 4.5 + i * 5.2, 2.65, b - 0.45, strip, coll=C)
    for i in range(10):  # interior life: desks + people-height shelving silhouettes
        box(f'up_desk{f}{i}', 1.5 + i * 3.1, 3.0, a, 3.5 + i * 3.1, 4.0, a + 0.75, wood, coll=C)
    box(f'up_back{f}', 0, D - 0.35, a, L, D, b, terra2, coll=C)
    box(f'up_left{f}', -0.1, 0, a, 0.4, D, b, terra, coll=C)
    box(f'up_right{f}', L - 0.4, 0, a, L + 0.1, D, b, terra, coll=C)
    # spandrel band
    box(f'spandrel{f}', -0.1, -0.1, b - 0.4, L + 0.1, 0.6, b, terra2, coll=C)
    # vertical fins, slightly varied depth for rhythm
    x = 0.6
    k = 0
    while x < CANT['x0'] - 0.3:
        dep = 0.55 + 0.25 * ((k % 3) == 0)
        box(f'fin{f}_{k}', x - 0.12, 0.6 - dep, a, x + 0.12, 0.6, b - 0.4, terra if k % 2 else terra2, bevel=0.01, coll=C)
        x += FIN; k += 1
# roof, parapet, rooftop screen
box('roof', -0.1, -0.1, FH[3] - 0.4, L + 0.1, D, FH[3], concrete, coll=C)
box('par_f', -0.1, -0.1, FH[3], L + 0.1, 0.25, FH[3] + PAR, terra2, coll=C)
box('par_b', -0.1, D - 0.25, FH[3], L + 0.1, D, FH[3] + PAR, terra2, coll=C)
box('par_l', -0.1, 0, FH[3], 0.25, D, FH[3] + PAR, terra2, coll=C)
box('par_r', L - 0.25, 0, FH[3], L + 0.1, D, FH[3] + PAR, terra2, coll=C)
box('mech', 12, 7, FH[3], 26, 15, FH[3] + 2.6, neigh, coll=C)
for i in range(29): box(f'louv{i}', 12 + i * 0.5, 6.9, FH[3] + 0.2, 12.06 + i * 0.5, 7.0, FH[3] + 2.5, dark, coll=C)
box('pv', 28, 4, FH[3] + 0.3, 46, 14, FH[3] + 0.35, mat('pv', (0.03, 0.05, 0.1), 0.15, metal=0.4), coll=C)

# ------------------------------------------------------------ cantilevered glass reading room
c = CANT
box('cant_floor', c['x0'], c['y0'], c['z0'] - 0.5, c['x1'], c['y1'], c['z0'], white, bevel=0.02, coll=C)
box('cant_roof', c['x0'], c['y0'], c['z1'] - 0.5, c['x1'], c['y1'], c['z1'], white, bevel=0.02, coll=C)
box('cant_glass_f', c['x0'] + 0.2, c['y0'] + 0.15, c['z0'], c['x1'] - 0.2, c['y0'] + 0.2, c['z1'] - 0.5, glass, coll=C)
box('cant_glass_l', c['x0'] + 0.15, c['y0'] + 0.2, c['z0'], c['x0'] + 0.2, 0.6, c['z1'] - 0.5, glass, coll=C)
box('cant_glass_r', c['x1'] - 0.2, c['y0'] + 0.2, c['z0'], c['x1'] - 0.15, D, c['z1'] - 0.5, glass, coll=C)
box('cant_frame_l', c['x0'], c['y0'], c['z0'], c['x0'] + 0.2, c['y0'] + 0.2, c['z1'] - 0.5, white, coll=C)
box('cant_frame_r', c['x1'] - 0.2, c['y0'], c['z0'], c['x1'], c['y0'] + 0.2, c['z1'] - 0.5, white, coll=C)
box('cant_mid', c['x0'], c['y0'], FH[2] - 0.25, c['x1'], c['y0'] + 0.25, FH[2] + 0.05, white, coll=C)
for i in range(1, 8):
    xx = c['x0'] + i * (c['x1'] - c['x0']) / 8
    box(f'cant_m{i}', xx - 0.04, c['y0'] + 0.1, c['z0'], xx + 0.04, c['y0'] + 0.25, c['z1'] - 0.5, dark, coll=C)
for f in (1, 2):  # double-height stacks inside
    for i in range(5): box(f'stack{f}{i}', c['x0'] + 1 + i * 2.4, 2, FH[f], c['x0'] + 2.6 + i * 2.4, 2.6, FH[f] + 2.2, books[(i + f) % 4], coll=C)
    for i in range(4): box(f'cstrip{f}{i}', c['x0'] + 1 + i * 3, -3.0, FH[f + 1] - 0.5 if f == 1 else c['z1'] - 0.56, c['x0'] + 3 + i * 3, -2.85, (FH[f + 1] - 0.48) if f == 1 else c['z1'] - 0.54, strip, coll=C)
box('cant_soffit_glow', c['x0'] + 0.3, c['y0'] + 0.3, c['z0'] - 0.52, c['x1'] - 0.3, c['y0'] + 0.45, c['z0'] - 0.5, strip, coll=C)

# ------------------------------------------------------------ landscape + street furniture
for i, (x, y) in enumerate([(-7, -10), (-9, 2), (54, -10), (57, 0), (-9, 13), (56, 12)]):
    tree(f'tree{i}', x, y, random.uniform(7.5, 10), random.uniform(2.4, 3.2), leaf, bark, seed=i, coll=C)
    box(f'pit{i}', x - 1.2, y - 1.2, -0.02, x + 1.2, y + 1.2, 0.02, mat(f'grate{i}', (0.1, 0.1, 0.1), 0.6, metal=0.6), coll=C)
for i in range(6):
    box(f'bench{i}', 20 + i * 4.2, -8.0, 0, 22.4 + i * 4.2, -7.4, 0.45, wood, coll=C)
for i in range(8):
    xx = -4 + i * 8.5
    if VIEW == 'hero' and i < 5: continue   # keep the facade clear in the hero shot
    cyl(f'pole{i}', xx, -17.0, 0, 6.5, 0.07, dark, coll=C)
    box(f'head{i}', xx - 0.5, -17.2, 6.4, xx + 0.5, -16.6, 6.55, dark, coll=C)
    box(f'headl{i}', xx - 0.45, -17.15, 6.38, xx + 0.45, -16.65, 6.4, lamp if MODE == 'night' else dark, coll=C)
    if MODE == 'night': area((xx, -16.9, 6.2), (0, 0, 0), 1.0, 900, (1, 0.8, 0.55))
for i in range(12):
    if VIEW == 'hero' and i < 8: continue
    cyl(f'bollard{i}', 2 + i * 3.6, -16.2, 0, 0.9, 0.1, dark, coll=C)
box('planter', 26, -3.5, 0, 33, -1.5, 0.6, concrete, coll=C)
box('planter_soil', 26.2, -3.3, 0.5, 32.8, -1.7, 0.62, grass, coll=C)
# neighbours for context
for i, (x0, y0, x1, y1, h) in enumerate([(-110, 50, -75, 80, 22), (75, 35, 110, 65, 30), (-30, 70, 15, 95, 36), (25, 75, 70, 100, 24)]):
    box(f'nb{i}', x0, y0, 0, x1, y1, h, neigh, coll=C)
    for r in range(int(h // 3.6)):
        box(f'nbw{i}{r}', x0 + 0.5, y0 - 0.02, 1.2 + r * 3.6, x1 - 0.5, y0, 2.6 + r * 3.6, lamp if (MODE == 'night' and (r + i) % 3) else glass, coll=C)

# ------------------------------------------------------------ interior light so the glass reads warm
for f in range(3):
    area((24, 8, FH[f + 1] - 0.6), (0, 0, 0), 30, (4200 if MODE == 'render' else 5000 if MODE == 'night' else 0), (1, 0.72, 0.48), size_y=12)
area((39.5, 2.5, CANT['z1'] - 0.8), (0, 0, 0), 10, (3200 if MODE == 'render' else 4200 if MODE == 'night' else 0), (1, 0.75, 0.5), size_y=10)

# ------------------------------------------------------------ cameras
CAMS = {
    'hero':   ((-12, -33, 4.2), (21, 5, 8.0), 25, 0.0, 0.06),
    'aerial': ((-14, -52, 34), (24, 4, 5), 32, 0.0, 0.0),
    'street': ((52, -34, 1.7), (30, 2, 8.0), 24, 0.0, 0.12),
    'detail': ((8, -16, 9.0), (22, 0.5, 10), 40, 0.0, 0.0),
    'lobby':  ((4, 2.0, 1.6), (40, 6, 2.2), 18, 0.0, 0.0),
}
loc, look, lens, sx, sy = CAMS[VIEW]
cam = camera(loc, look, lens=lens, shift_x=sx, shift_y=sy)

def all_meshes(): return [o for o in bpy.data.objects if o.type == 'MESH']
if MODE == 'render':
    sky(sun_elev=1.5, sun_rot=-50, strength=0.55, air=1.6, dust=7.0)
    sun(3, -140, strength=4.5, color=(1.0, 0.52, 0.3), angle=1.0)
    sc.view_settings.exposure = 0.15
elif MODE == 'night':
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.022, 0.05, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    sun(-8, -135, strength=0.02, color=(0.6, 0.7, 1.0))
    sc.view_settings.exposure = 0.9
elif MODE == 'clay':
    claym = mat('clay', (0.82, 0.8, 0.77), 0.85)
    clayg = mat('clay_glass', (0.75, 0.8, 0.84), 0.15, transmission=0.6, ior=1.2)
    for o in all_meshes():
        g = any(m and m.name.startswith(('glass', 'cant_glass')) for m in o.data.materials) or o.name.startswith(('gf_glass', 'up_glass', 'cant_glass'))
        o.data.materials.clear(); o.data.materials.append(clayg if g else claym)
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT' and o.data.type == 'AREA']: o.data.energy = 0
    sky(sun_elev=38, sun_rot=-30, strength=0.9, air=1.0, dust=1.0)
    sun(38, -150, strength=3.5, color=(1, 0.97, 0.92), angle=2.5)
    sc.view_settings.exposure = -2.0
    try: sc.view_settings.look = 'AgX - Base Contrast'
    except Exception: pass
elif MODE == 'line':
    # Architectural line drawing in Cycles: flat paper-white surfaces, black edges from wireframe copies.
    paper = emit_mat('paper', (1.0, 0.975, 0.955), 1.0)
    shade = emit_mat('paper_shade', (0.93, 0.9, 0.88), 1.0)
    ink = emit_mat('ink', (0.03, 0.03, 0.03), 1.0)
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: o.data.energy = 0
    for o in list(all_meshes()):
        if o.name.startswith(('pole', 'head', 'bollard', 'tree', 'bench')): bpy.data.objects.remove(o, do_unlink=True)
    for o in list(all_meshes()):
        skip = o.name.startswith(('ground', 'street', 'pj', 'lane')) or '_c' in o.name and o.name.startswith('tree')
        top = o.name.startswith(('roof', 'plaza', 'slab', 'cant_roof', 'canopy'))
        o.data.materials.clear(); o.data.materials.append(shade if top else paper)
        if skip: continue
        d = o.copy(); d.data = o.data.copy(); sc.collection.objects.link(d)
        for m in list(d.modifiers):
            if m.type == 'DISPLACE': d.modifiers.remove(m)
        m = d.modifiers.new('wf', 'WIREFRAME'); m.thickness = 0.05 if not o.name.startswith('tree') else 0.01; m.use_replace = True; m.use_even_offset = True
        d.data.materials.clear(); d.data.materials.append(ink)
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1.0, 0.975, 0.955, 1)
    sc.view_settings.view_transform = 'Standard'
    try: sc.view_settings.look = 'None'
    except Exception: pass
    sc.cycles.max_bounces = 0
render(OUT, W, H, SAMPLES)
print('done', OUT)
