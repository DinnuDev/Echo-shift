"""Models every polygon asset in ECHO SHIFT with Blender (pip install bpy, no window needed).
Style: chiselled, flat-shaded stone; crisp bevelled metal; faceted foliage. Coordinates are Three.js axes (Y up, +Z front).
Writes .cache/raw.json, which build-models.mjs finishes (ambient occlusion, UVs, skinning, compression)."""
import bpy, bmesh, json, math, os, random, base64
import numpy as np
from mathutils import Vector as V, Matrix as M, noise
PI, TAU = math.pi, math.tau
R = random.Random(41)
OUT = {}

# ---------------------------------------------------------------- mesh helpers
def new(): return bmesh.new()
def bevel(bm, b, seg=1, ang=20):
    if b > 0:
        e = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(ang)]
        bmesh.ops.bevel(bm, geom=e, offset=b, offset_type='OFFSET', segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return bm
def xf(bm, p=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1)):
    s = (s, s, s) if isinstance(s, (int, float)) else s
    m = M.Translation(V(p)) @ (M.Rotation(r[1], 4, 'Y') @ M.Rotation(r[0], 4, 'X') @ M.Rotation(r[2], 4, 'Z')) @ M.Diagonal((*s, 1))
    bm.transform(m); return bm
def box(w, h, d, b=.03, seg=1, jit=0, taper=1):
    bm = new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if v.co.y > 0 else 1
        v.co = V((v.co.x * w * t, v.co.y * h, v.co.z * d * t)) + V([R.uniform(-jit, jit) for _ in range(3)])
    return bevel(bm, min(b, w * .3, h * .3, d * .3), seg)
def poly(pts, d, b=.02, seg=1):
    bm = new(); f = bm.faces.new([bm.verts.new((x, y, -d / 2)) for x, y in pts]); r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in r['geom']:
        if isinstance(v, bmesh.types.BMVert): v.co.z += d
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bevel(bm, b, seg, 25)
def arc(r, a0, a1, n): return [(math.cos(a0 + (a1 - a0) * i / n) * r, math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]
def sector(r0, r1, a0, a1, d, b=.02, n=None):
    n = n or max(1, round((a1 - a0) * r1 / .32)); return poly(arc(r1, a0, a1, n) + arc(r0, a1, a0, n), d, b)
def lathe(prof, n=16, twist=0, r=0):
    bm = new(); rings = []
    for i, (rad, y) in enumerate(prof): rings.append([bm.verts.new((0, y, 0))] if rad < 1e-4 else [bm.verts.new((math.cos(TAU * j / n + r + twist * i) * rad, y, math.sin(TAU * j / n + r + twist * i) * rad)) for j in range(n)])
    for a, b in zip(rings, rings[1:]):
        for j in range(n):
            k = (j + 1) % n
            q = [a[j % len(a)], b[j % len(b)], b[k % len(b)], a[k % len(a)]]; q = [v for i, v in enumerate(q) if v not in q[:i]]
            if len(q) > 2: bm.faces.new(q)
    for ring, flip in ((rings[0], 0), (rings[-1], 1)):
        if len(ring) > 1: bm.faces.new(ring if not flip else ring[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def band(rad, h, n=16, r=0):
    """An open hoop: light strips should ring a stone, not cover it."""
    bm = new(); a = [bm.verts.new((math.cos(TAU * j / n + r) * rad, 0, math.sin(TAU * j / n + r) * rad)) for j in range(n)]; b = [bm.verts.new((v.co.x, h, v.co.z)) for v in a]
    for j in range(n): bm.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
    bm.normal_update(); return bm
def tube(path, rad, n=6, cap=True):
    bm = new(); P = [V(p) for p in path]; rings = []; up = V((0, 1, .01))
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = t.cross(up); u = (t.cross(V((1, 0, 0))) if u.length < .05 else u).normalized(); w = u.cross(t); rr = rad(i / (len(P) - 1)) if callable(rad) else rad
        rings.append([bm.verts.new(p + (u * math.cos(TAU * j / n) + w * math.sin(TAU * j / n)) * rr) for j in range(n)])
    for a, b in zip(rings, rings[1:]):
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def torus(Rm, r, n=32, m=6, a0=0, a1=TAU, sq=False):
    full = abs(a1 - a0 - TAU) < 1e-4; bm = new(); rows = []
    for i in range(n if full else n + 1):
        a = a0 + (a1 - a0) * i / n; rows.append([bm.verts.new(((Rm + r * math.cos(TAU * j / m + (PI / 4 if sq else 0))) * math.cos(a), (Rm + r * math.cos(TAU * j / m + (PI / 4 if sq else 0))) * math.sin(a), r * math.sin(TAU * j / m + (PI / 4 if sq else 0)))) for j in range(m)])
    for i in range(n):
        a, b = rows[i], rows[(i + 1) % len(rows)]
        for j in range(m): bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
    if not full: bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def ico(r, sub=1, jit=0): bm = new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); [setattr(v, 'co', v.co * (1 + R.uniform(-jit, jit))) for v in bm.verts]; return bm
def gem(r, h, n=6, waist=.35): return lathe([(0, 0), (r, h * waist), (r * .8, h * .62), (0, h)], n, r=R.random())
def rock(r, sq=.75, pts=20, b=.05):
    """Convex hull of scattered points: big flat facets, like broken stone."""
    bm = new()
    for i in range(pts):
        y = 1 - 2 * (i + .5) / pts; q = math.sqrt(1 - y * y); a = i * 2.39996 + R.uniform(-.4, .4); k = r * R.uniform(.82, 1.08); bm.verts.new((math.cos(a) * q * k, y * k * sq, math.sin(a) * q * k))
    h = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[g for g in h['geom_interior'] + h['geom_unused'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(14), verts=bm.verts, edges=bm.edges); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bevel(bm, b * r, 1, 24)

# ---------------------------------------------------------------- collecting pieces
def emit(name, mat, bm, smooth=0, tint=(1, 1, 1), bind=None):
    """smooth = the angle under which faces share normals: 0 is fully faceted. tint may be a function(centre, normal)."""
    bm.normal_update(); fs = [f for f in bm.faces if f.calc_area() > 1e-9]; lim = math.cos(math.radians(smooth)); pos, nor, col = [], [], []
    link = {v: [f for f in v.link_faces if f.calc_area() > 1e-9] for v in bm.verts}
    for f in fs:
        c = tint(f.calc_center_median(), f.normal) if callable(tint) else tint; L = list(f.verts); N = []
        for v in L:
            if smooth <= 0: N.append(f.normal); continue
            n = V((0, 0, 0))
            for g in link[v]:
                if g.normal.dot(f.normal) >= lim: n += g.normal * g.calc_area()
            N.append(n.normalized() if n.length > 1e-9 else f.normal)
        if len(L) == 3: T = [(0, 1, 2)]
        else:
            from mathutils.geometry import tessellate_polygon
            T = tessellate_polygon([[v.co for v in L]])
        for a, b, d in T:
            if (L[b].co - L[a].co).cross(L[d].co - L[a].co).dot(f.normal) < 0: b, d = d, b
            for i in (a, b, d): pos.extend(L[i].co); nor.extend(N[i]); col.extend(c)
    bm.free(); OUT.setdefault(name, {}).setdefault(mat, []).append(dict(p=pos, n=nor, c=col, bind=bind))
class Piece:
    def __init__(s, name): s.n = name
    def stone(s, bm, v=None, moss=0, hue=0):
        k = v if v is not None else R.uniform(.8, 1.06); h = hue or R.uniform(-.05, .05); base = (k * (1 + h), k, k * (1 - h))
        emit(s.n, 'stone', bm, 0, (lambda c, n: (base[0] * .62, base[1] * 1.02, base[2] * .5) if n.y > .6 and moss and noise.noise(c * 1.3) > moss - 1 else base)); return s
    def metal(s, bm, t=(1, 1, 1), a=32): emit(s.n, 'metal', bm, a, t); return s
    def glow(s, bm): emit(s.n, 'glow', bm, 30); return s
    def leaf(s, bm, t=(1, 1, 1), a=0): emit(s.n, 'leaf', bm, a, t); return s
def blocks(P, x0, x1, y0, y1, z, d, rows, cols, hole=None, b=.035, moss=0, out=.05):
    """A coursed wall of separate cut stones. hole(x, y) says where stones are left out."""
    hs = [R.uniform(.8, 1.2) for _ in range(rows)]; t = sum(hs); y = y0
    for r, h in enumerate(hs):
        h = h / t * (y1 - y0); n = max(1, cols + (r % 2)); ws = [R.uniform(.7, 1.3) for _ in range(n)]; q = sum(ws); x = x0
        for w in ws:
            w = w / q * (x1 - x0); cx, cy = x + w / 2, y + h / 2
            if not (hole and hole(cx, cy)): o = R.uniform(0, out); P.stone(xf(box(w - .02, h - .02, d + o, b, jit=.008), (cx, cy, z + o / 2)), moss=moss)
            x += w
        y += h
def voussoirs(P, r0, r1, a0, a1, n, d, cx=0, cy=0, z=0, b=.03, moss=0):
    st = (a1 - a0) / n
    for i in range(n): o = R.uniform(0, .05); P.stone(xf(sector(r0, r1 + o, a0 + st * i + .008, a0 + st * (i + 1) - .008, d + R.uniform(0, .06), b, 2), (cx, cy, z)), moss=moss)

# ================================================================ architecture
P = Piece('wallA')   # arched niche in coursed stone, bronze echo arcs, light slots
blocks(P, -2, 2, 0, .75, -.1, .72, 1, 4, moss=1.0)
hole = lambda x, y: abs(x) < 1.32 and y < 4.2 or math.hypot(x, y - 3.5) < 1.5
blocks(P, -2, 2, .75, 5.9, -.3, .5, 7, 5, hole)
voussoirs(P, 1.16, 1.6, 0, PI, 9, .62, 0, 3.5, -.24)
for s in (-1, 1):
    for i in range(4): P.stone(xf(box(.42, .68, .62, .035, jit=.01), (s * 1.38, .75 + .34 + i * .69, -.24)))
P.stone(xf(box(4, 6.6, .2, 0), (0, 3.3, -.72)), .5)
P.stone(xf(box(2.3, .2, .5, .04), (0, .85, -.3)), 1.0)
for i in range(3): P.stone(xf(box(1.36, .5, .78, .06, jit=.012), (-1.33 + i * 1.33, 6.16, -.12)), moss=.9)
P.stone(xf(box(4, .3, .95, .06), (0, 6.55, -.1)), 1.04, moss=.85)
for r in (.34, .6, .86): P.metal(xf(sector(r, r + .1, .04, PI - .04, .12, .018), (0, 3.45, -.56)))
P.metal(xf(box(2.0, .1, .12, .02), (0, 3.36, -.56))); P.metal(xf(box(4, .08, .8, .02), (0, .79, -.1)))
P.glow(xf(lathe([(0, 0), (.13, .02), (.13, .08), (0, .1)], 6), (0, 3.42, -.52), (PI / 2, 0, 0)))
for s in (-1, 1): P.metal(xf(box(.2, 2.6, .08, .02), (s * 1.78, 3.1, -.02))).glow(xf(box(.06, 2.3, .06, .015), (s * 1.78, 3.1, .02)))

P = Piece('wallB')   # organ case: standing stone pipes of different heights
blocks(P, -2, 2, 0, .8, -.05, .8, 1, 3, moss=1.0); P.stone(xf(box(4, 6.4, .2, 0), (0, 3.2, -.72)), .45)
for i in range(9):
    h = 2.6 + 2.6 * abs(math.sin(i * .83 + .5)); x = -1.76 + i * .44; w = .19 + .03 * (i % 2); z = -.28 + .12 * (i % 2)
    P.stone(xf(lathe([(w, 0), (w, h * .72), (w * .86, h * .74), (w * .86, h - .2), (w * 1.1, h - .16), (w * 1.1, h)], 6, r=PI / 6), (x, .8, z)), R.uniform(.86, 1.05))
    P.metal(xf(lathe([(w * 1.12, 0), (w * 1.12, .09)], 6, r=PI / 6), (x, .8 + h * .72, z))); P.glow(xf(poly([(-.05, 0), (.05, 0), (.03, .34), (-.03, .34)], .03, .006), (x, 1.15, z + w * .9)))
for i in range(4): P.stone(xf(box(1.02, .52, .9, .06, jit=.012), (-1.5 + i, 6.26, -.15)), moss=.9)
P.metal(xf(box(4, .09, .92, .02), (0, .84, -.05)))

P = Piece('wallC')   # machinery bay: a half-buried toothed wheel
blocks(P, -2, 2, 0, .75, -.08, .74, 1, 4, moss=1.0); blocks(P, -2, 2, .75, 5.95, -.34, .46, 7, 5, lambda x, y: math.hypot(x, y - 3.4) < 1.3)
P.stone(xf(box(4, 6.4, .2, 0), (0, 3.2, -.72)), .45); voussoirs(P, 1.3, 1.68, 0, TAU, 14, .6, 0, 3.4, -.24)
for i in range(4): P.stone(xf(box(1.02, .6, .85, .06, jit=.012), (-1.5 + i, 6.28, -.12)), moss=.9)
P.metal(xf(sector(.86, 1.1, 0, TAU * .9999, .16, .02, 24), (0, 3.4, -.3)))
for i in range(12): P.metal(xf(box(.16, .2, .18, .03), (math.cos(i * TAU / 12) * 1.17, 3.4 + math.sin(i * TAU / 12) * 1.17, -.3), (0, 0, i * TAU / 12)))
for i in range(6): P.metal(xf(box(.12, .62, .1, .02), (math.cos(i * TAU / 6) * .6, 3.4 + math.sin(i * TAU / 6) * .6, -.34), (0, 0, i * TAU / 6 - PI / 2)))
P.metal(xf(lathe([(0, 0), (.34, 0), (.3, .16), (.18, .22), (0, .22)], 8), (0, 3.4, -.38), (PI / 2, 0, 0))); P.glow(xf(torus(.42, .035, 24, 5), (0, 3.4, -.2)))
for s in (-1, 1): P.metal(xf(tube([(s * 1.8, .8, 0), (s * 1.8, 2.2, 0), (s * 1.62, 2.7, 0), (s * 1.62, 4.1, 0), (s * 1.8, 4.6, 0), (s * 1.8, 5.9, 0)], .07, 6), (0, 0, .05)))

for nm in ('wallA', 'wallB', 'wallC'): blocks(Piece(nm), -2, 2, 0, 6.6, -.86, .14, 6, 3, None, .03, 0, .04)   # the outside is stonework too
P = Piece('pier')
for i, (w, h, d) in enumerate([(1.12, .7, 1.3), (.98, .62, 1.14), (.8, .9, .94), (.78, 1.0, .92), (.76, .92, .9), (.76, 1.04, .9), (.84, .6, 1.0), (1.06, .52, 1.2)]): P.stone(xf(box(w, h - .02, d, .06, jit=.014), (0, sum([.7, .62, .9, 1.0, .92, 1.04, .6, .52][:i]) + h / 2, 0)), moss=.95)
P.stone(xf(lathe([(.62, 0), (.5, .22), (.0, .62)], 4, r=PI / 4), (0, 6.3, 0)), 1.0, moss=.9); P.metal(xf(box(.34, 3.4, .1, .03), (0, 3.1, .47))).glow(xf(box(.09, 3.0, .06, .02), (0, 3.1, .52)))
P.metal(xf(poly([(-.17, 0), (0, -.24), (.17, 0), (0, .24)], .12, .02), (0, 5.0, .5)))

P = Piece('doorFrame')   # a great ring of wedge stones
Rr, cy = 1.72, 1.55; a = math.asin(cy / Rr); voussoirs(P, Rr + .14, 2.62, -a + .02, PI + a - .02, 15, 1.15, 0, cy, 0, .05, .9)
for s in (-1, 1):
    y = 0
    for h, w in ((.95, 1.0), (.85, .86), (.9, .92), (.8, .8)): P.stone(xf(box(w, h - .02, 1.1, .06, jit=.012), (s * (3.05 - w / 2 + .1), y + h / 2, 0)), moss=.95); y += h
P.stone(xf(poly([(-.42, 0), (.42, 0), (.6, .95), (-.6, .95)], 1.4, .06), (0, cy + 2.2, 0)), 1.05, moss=.8)
for z in (-.5, .5): P.metal(xf(sector(Rr - .02, Rr + .16, -a + .02, PI + a - .02, .16, .025, 30), (0, cy, z)))
for z in (-.62, .62): P.glow(xf(sector(Rr + .2, Rr + .25, -a + .06, PI + a - .06, .05, .01, 30), (0, cy, z)))
P.metal(xf(poly([(-.2, 0), (0, -.3), (.2, 0), (0, .3)], 1.52, .03), (0, cy + 2.68, 0))); P.glow(xf(poly([(-.08, 0), (0, -.14), (.08, 0), (0, .14)], 1.6, .01), (0, cy + 2.68, 0)))
for nm, a0 in (('doorTop', 0), ('doorBottom', PI)):
    P = Piece(nm); n = 5
    for i in range(n): P.stone(sector(.62, Rr + .04, a0 + PI * i / n + .012, a0 + PI * (i + 1) / n - .012, .3, .035, 4), .82 + .1 * (i % 2))
    P.metal(sector(.36, .6, a0 + .01, a0 + PI - .01, .42, .03, 12)); P.metal(sector(1.12, 1.24, a0 + .02, a0 + PI - .02, .4, .02, 18))
    for i in range(n): m = a0 + PI * (i + .5) / n; P.metal(xf(poly([(-.07, 0), (0, -.24), (.07, 0), (0, .24)], .42, .02), (math.cos(m) * 1.46, math.sin(m) * 1.46, 0), (0, 0, m - PI / 2)))
    for z in (-.2, .2): P.glow(xf(sector(.26, .32, a0 + .05, a0 + PI - .05, .05, .008, 10), (0, 0, z)))
    P.glow(sector(1.28, 1.31, a0 + .04, a0 + PI - .04, .34, .004, 18))

P = Piece('column'); y = 0
for r0, r1, h, n in [(.84, .84, .28, 8), (.72, .62, .24, 8)]: P.stone(xf(bevel(lathe([(r0, 0), (r1, h)], n, r=PI / 8), .04), (0, y, 0)), 1.0, moss=.9); y += h
for i in range(6): h = .88; r = .5 - .018 * i; P.stone(xf(bevel(lathe([(r, 0), (r - .014, h - .02)], 10, r=i * .2), .03, 1, 30), (R.uniform(-.015, .015), y, R.uniform(-.015, .015))), R.uniform(.88, 1.06)); y += h
for r0, r1, h, n in [(.44, .66, .3, 8), (.8, .8, .3, 8)]: P.stone(xf(bevel(lathe([(r0, 0), (r1, h)], n, r=PI / 8), .04), (0, y, 0)), 1.02, moss=.8); y += h
for yy, r in ((.52, .56), (2.28, .5), (5.72, .46)): P.metal(xf(lathe([(r + .02, 0), (r + .07, .03), (r + .07, .1), (r + .02, .13)], 10), (0, yy, 0)), a=20)
P.glow(xf(band(.485, .05, 10), (0, 2.44, 0))); P.glow(xf(band(.45, .05, 10), (0, 5.64, 0)))
P = Piece('stump'); y = 0   # the same column, long since broken
P.stone(xf(bevel(lathe([(.84, 0), (.84, .28)], 8, r=PI / 8), .04)), 1.0, moss=.8); P.stone(xf(bevel(lathe([(.72, 0), (.62, .24)], 8, r=PI / 8), .04), (0, .28, 0)), moss=.8); P.stone(xf(bevel(lathe([(.5, 0), (.48, .86)], 10), .03, 1, 30), (0, .52, 0)))
b = bevel(lathe([(.48, 0), (.47, .7)], 10, r=.3), .03, 1, 30); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, .45, 0), plane_no=(.5, 1, .2), clear_outer=True); bmesh.ops.holes_fill(b, edges=b.edges); P.stone(xf(b, (0, 1.38, 0)), moss=.7); P.stone(xf(bevel(lathe([(.46, 0), (.46, 1.1)], 10), .03, 1, 30), (1.1, .46, .5), (PI / 2, .7, 0)), moss=.7)

P = Piece('arch')   # corridor arch of wedge stones on two posts, spanning 4.9 m
for s in (-1, 1):
    y = 0
    for i, h in enumerate((.62, .74, .7, .72)): P.stone(xf(box(.74 - .06 * min(i, 1), h - .02, .8 - .06 * min(i, 1), .05, jit=.012), (s * 2.5, y + h / 2, 0)), moss=.95); y += h
    P.metal(xf(box(.86, .12, .86, .025), (s * 2.5, 2.84, 0)))
voussoirs(P, 2.15, 2.85, 0, PI, 11, .72, 0, 2.9, 0, .05, .7); P.stone(xf(poly([(-.2, 0), (.2, 0), (.3, .95), (-.3, .95)], .9, .04), (0, 4.95, 0)), 1.05, moss=.7); P.glow(xf(poly([(-.07, 0), (0, -.13), (.07, 0), (0, .13)], .98, .01), (0, 5.42, 0)))
P = Piece('parapet'); blocks(P, -2, 2, 0, 1.5, 0, .5, 3, 4, moss=.9); P.stone(xf(box(4, .24, .68, .05), (0, 1.6, 0)), 1.03, moss=.75); P.metal(xf(box(3.6, .08, .56, .02), (0, .5, 0))); P.glow(xf(box(3.4, .03, .6, .01), (0, .6, 0)))
P = Piece('rib')     # one sprung rib of the lost vault, unit radius, broken near the top
for i in range(6): t0, t1 = i * .15, i * .15 + .144; p = [(math.cos(t0) * 1.03, math.sin(t0) * 1.03), (math.cos(t1) * 1.03, math.sin(t1) * 1.03), (math.cos(t1) * .955, math.sin(t1) * .955), (math.cos(t0) * .955, math.sin(t0) * .955)]; P.stone(poly(p, .062 - .004 * i, .006), moss=.6)

# ================================================================ machines and props
P = Piece('pedestal'); P.stone(bevel(lathe([(.66, 0), (.66, .12)], 8, r=PI / 8), .03), 1.0, moss=.9); P.stone(xf(bevel(lathe([(.46, 0), (.24, .34), (.22, .5), (.42, .74), (.5, .84)], 8, r=PI / 8), .025), (0, .12, 0)), .95); P.metal(xf(lathe([(.27, 0), (.31, .05), (.27, .1)], 8, r=PI / 8), (0, .5, 0)), a=0)
P.metal(xf(bevel(lathe([(.36, 0), (.53, 0), (.53, .06), (.36, .06)], 16), .012), (0, .95, 0)))
for i in range(8): t = i * TAU / 8; P.metal(xf(poly([(-.1, 0), (.1, 0), (.075, .28), (0, .46), (-.075, .28)], .05, .014), (math.cos(t) * .4, .78, math.sin(t) * .4), (.6, PI / 2 - t, 0)))
P.glow(xf(torus(.32, .016, 24, 4), (0, 1.0, 0), (PI / 2, 0, 0))); P.glow(xf(band(.6, .03, 8, r=PI / 8), (0, .135, 0)))
P = Piece('pylonBase'); P.stone(bevel(lathe([(.8, 0), (.8, .16)], 6), .035), 1.0, moss=.9); P.stone(xf(bevel(lathe([(.58, 0), (.34, .3), (.32, .78)], 6), .03), (0, .16, 0))); P.stone(xf(bevel(lathe([(.36, 0), (.42, .12), (.42, .2)], 6), .02), (0, .92, 0))); P.metal(xf(lathe([(.36, 0), (.4, .04), (.36, .08)], 6), (0, .46, 0)), a=0).metal(xf(lathe([(.3, 0), (.34, .02), (.34, .06), (.3, .08)], 12), (0, 1.08, 0)), a=0)
for i in range(6): t = (i + .5) * TAU / 6; P.glow(xf(box(.24, .035, .03, .006), (math.cos(t) * .69, .165, math.sin(t) * .69), (0, PI / 2 - t, 0)))
P = Piece('pylonHead'); P.metal(xf(box(.4, .16, .46, .04), (0, 1.22, 0)), (.8, .8, .8))
for s in (-1, 1): P.stone(xf(poly([(-.2, 0), (.2, 0), (.26, .4), (.1, .72), (-.14, .66), (-.24, .3)], .13, .025), (s * .33, 1.26, 0), (0, PI / 2, 0)), 1.05); P.metal(xf(lathe([(0, 0), (.09, 0), (.07, .05), (0, .05)], 6), (s * .4, 1.6, 0), (0, 0, -s * PI / 2)))
P.metal(xf(sector(.17, .28, 0, TAU * .9999, .14, .02, 12), (0, 1.6, -.2))); P.metal(xf(poly([(-.1, -.28), (.1, -.28), (0, -.46)], .08, .015), (0, 1.62, -.2))); P.glow(xf(ico(.17, 1), (0, 1.6, 0)))
P = Piece('fork'); P.stone(bevel(lathe([(.76, 0), (.76, .16)], 6), .035), 1.0, moss=.9); P.stone(xf(bevel(lathe([(.54, 0), (.26, .36)], 6), .03), (0, .16, 0)))
P.metal(xf(lathe([(.1, 0), (.13, .3), (.09, .62)], 8), (0, .5, 0))); P.metal(xf(sector(.24, .46, PI, TAU, .2, .04, 10), (0, 1.5, 0)))
for s in (-1, 1): P.metal(xf(box(.21, 2.1, .2, .045, taper=.82), (s * .35, 2.52, 0))); P.metal(xf(gem(.13, .34, 4, .4), (s * .35, 3.52, 0)), a=0); P.glow(xf(box(.03, 1.5, .03, .006), (s * .35, 2.5, .1)))
P.glow(xf(band(.72, .03, 6), (0, .165, 0)))
P = Piece('obelisk'); P.stone(xf(box(2.0, .3, 1.3, .05), (0, .15, 0)), 1.0, moss=.9); P.stone(xf(box(1.6, .24, 1.0, .05), (0, .42, 0)), .95, moss=.9); y = .54
for i, h in enumerate((1.5, 1.0, .9)): w = 1.16 - .15 * i; b = box(w, h - .02, .62 - .02 * i, .05, taper=.92); P.stone(xf(b, (0, y + h / 2, 0)), .98 + .03 * i); y += h
P.metal(xf(lathe([(.5, 0), (0, .66)], 4, r=PI / 4), (0, y, 0), s=(1, 1, .7)), a=0); P.metal(xf(sector(.27, .36, 0, TAU * .9999, .06, .012, 20), (0, 1.75, .31)))
for i in range(3): P.metal(xf(box(.62 - .06 * i, .04, .04, .01), (0, 2.34 + .3 * i, .295))); P.glow(xf(sector(.05 + .02 * i, .075 + .02 * i, .3 * i, 2.4 + i, .03, .004, 8), (0, 2.5 + .3 * i, .3)))
P = Piece('engine'); P.stone(bevel(lathe([(1.6, 0), (1.6, .3)], 8, r=PI / 8), .05), 1.0, moss=.9); P.stone(xf(bevel(lathe([(1.2, 0), (.95, .5), (.9, 1.2), (1.12, 1.45)], 8, r=PI / 8), .04), (0, .3, 0)), .9)
for i in range(8): t = i * TAU / 8 + PI / 8; P.metal(xf(poly([(0, 0), (.42, 0), (.3, .5), (.12, 1.3), (0, 1.3)], .16, .025), (math.cos(t) * .92, .32, math.sin(t) * .92), (0, -t, 0)))
P.metal(xf(sector(1.12, 1.34, .15, TAU - .15, .18, .03, 24), (0, 2.6, 0), (.4, 0, 0))); P.metal(xf(sector(.86, 1.0, .5, TAU + .2, .12, .02, 20), (0, 2.6, 0), (.4, .7, 0))); P.glow(xf(ico(.42, 1), (0, 2.6, 0))); P.glow(xf(band(1.5, .03, 8, r=PI / 8), (0, .31, 0)))
P = Piece('island'); n = 11; top = [(math.cos(i * TAU / n) * (1 - .05 * (i % 3 == 1)), math.sin(i * TAU / n) * (1 - .05 * (i % 3 == 1))) for i in range(n)]
P.stone(xf(poly(top, .16, .03), (0, -.08, 0), (PI / 2, 0, 0)), 1.0, moss=.75)
prof = [(.94, -.15), (.8, -.42), (.52, -.8), (.24, -1.2), (0, -1.55)]; b = lathe(prof[::-1], 9)
for v in b.verts:
    if v.co.y < -.2: v.co += V((R.uniform(-.09, .09), R.uniform(-.1, .1), R.uniform(-.09, .09)))
P.stone(b, .82, hue=.06)
for i in range(4): t = i * 1.7; P.stone(xf(rock(.2, 1.7, 14), (math.cos(t) * .55, -.62, math.sin(t) * .55)), .78, hue=.06)
P.metal(xf(sector(.62, .66, 0, TAU * .9999, .03, .004, 28), (0, .0, 0), (PI / 2, 0, 0))); P.glow(xf(sector(.72, .735, 0, TAU * .9999, .02, .002, 28), (0, .002, 0), (PI / 2, 0, 0))); P.glow(xf(band(.965, .025, n), (0, -.17, 0)))
P = Piece('ring')
for i in range(6): t0 = .14 + i * (TAU - .28) / 6; P.metal(sector(.86, 1, t0 + .012, t0 + (TAU - .28) / 6 - .012, .12, .018, 7))
for i in range(12): t = (i + .5) * TAU / 12; P.metal(xf(box(.07, .1, .17, .015), (math.cos(t) * .93, math.sin(t) * .93, 0), (0, 0, t - PI / 2)), (.75, .75, .75))
for z in (-.064, .064): P.glow(xf(sector(.92, .94, .2, TAU - .2, .012, .002, 48), (0, 0, z)))
P.glow(xf(lathe([(0, -.13), (.075, 0), (0, .13)], 4), (.93, 0, 0), (0, 0, PI / 2)))
P = Piece('heart'); P.stone(bevel(lathe([(2.2, 0), (2.2, .24)], 12), .05), 1.0, moss=.95); P.stone(xf(bevel(lathe([(1.86, 0), (1.8, .24)], 12), .04), (0, .24, 0)), .92); P.stone(xf(bevel(lathe([(1.3, 0), (.66, .36), (.62, .6), (.8, .74)], 12), .03), (0, .48, 0)), 1.0)
for i in range(6): t = i * TAU / 6; P.metal(xf(poly([(-.16, 0), (.26, 0), (.44, .8), (.42, 1.6), (.2, 2.7), (.2, 1.5), (.06, .7)], .2, .035), (math.cos(t) * 1.3, .44, math.sin(t) * 1.3), (0, -t, 0))); P.glow(xf(poly([(.3, .5), (.34, .5), (.36, 1.5), (.32, 1.5)], .22, .004), (math.cos(t) * 1.3, .44, math.sin(t) * 1.3), (0, -t, 0)))
P.metal(xf(bevel(lathe([(.58, 0), (.78, 0), (.78, .1), (.58, .1)], 12), .02), (0, 1.2, 0))); P.glow(xf(band(2.03, .035, 12), (0, .245, 0))); P.glow(xf(torus(.5, .03, 24, 4), (0, 1.26, 0), (PI / 2, 0, 0)))
P = Piece('cradle')
for i in range(12): t0, t1 = i * TAU / 12 + .01, (i + 1) * TAU / 12 - .01; P.stone(xf(poly([(math.cos(t0) * .84, math.sin(t0) * 1.5), (math.cos(t1) * .84, math.sin(t1) * 1.5), (math.cos(t1) * .56, math.sin(t1) * 1.18), (math.cos(t0) * .56, math.sin(t0) * 1.18)], .42, .035), (0, .21, 0), (PI / 2, 0, 0)))
P.metal(xf(poly([(math.cos(i * TAU / 24) * .6, math.sin(i * TAU / 24) * 1.22) for i in range(24)], .1, .01), (0, .1, 0), (PI / 2, 0, 0)), (.5, .5, .5)); P.glow(xf(torus(.5, .02, 28, 4), (0, .17, 0), (PI / 2, 0, 0), (1, 2.1, 1)))
for s in (-1, 1):
    for i in range(3): P.metal(xf(sector(.98, 1.14, .15, 1.75 - .22 * i, .14, .025), (0, .25, -.8 + .7 * i), (0, 0 if s > 0 else PI, 0)))
P = Piece('drum'); P.stone(bevel(lathe([(.86, 0), (.86, .14)], 10), .03), 1.0, moss=.9); P.stone(xf(bevel(lathe([(.6, 0), (.62, .3), (.78, .58)], 10), .03), (0, .14, 0)), .92); P.metal(xf(bevel(lathe([(.62, 0), (.84, 0), (.84, .13), (.62, .13)], 20), .02), (0, .73, 0)))
for i in range(10): t = i * TAU / 10; P.metal(xf(poly([(-.05, 0), (.05, 0), (0, .5)], .05, .012), (math.cos(t) * .72, .2, math.sin(t) * .72), (.14, PI / 2 - t, 0)))
P.glow(xf(torus(.56, .018, 28, 4), (0, .87, 0), (PI / 2, 0, 0)))
P = Piece('cage'); P.stone(bevel(lathe([(1.18, 0), (1.18, .2)], 8, r=PI / 8), .04), 1.0, moss=.9); P.stone(xf(bevel(lathe([(.92, 0), (.74, .4)], 8, r=PI / 8), .03), (0, .2, 0))); P.stone(xf(bevel(lathe([(.74, 0), (.92, .3), (.5, .62), (0, .8)], 8, r=PI / 8), .03), (0, 4.3, 0)), 1.0, moss=.7)
for i in range(8): t = i * TAU / 8; P.metal(xf(poly([(.54, .5), (.68, .5), (1.12, 1.4), (1.24, 2.4), (1.12, 3.4), (.7, 4.4), (.58, 4.4), (.98, 3.35), (1.08, 2.4), (.98, 1.45)], .1, .02), r=(0, -t, 0)))
for yy, r in ((.62, .7), (4.26, .7)): P.glow(xf(band(r, .04, 16), (0, yy, 0)))
P.metal(xf(sector(1.16, 1.3, 0, TAU * .9999, .1, .02, 16), (0, 2.4, 0), (PI / 2, 0, 0)))
P = Piece('eye'); P.stone(xf(box(1.7, .3, 1.2, .05), (0, .15, 0)), 1.0, moss=.9); P.stone(xf(box(1.05, 1.1, .56, .06, taper=.62), (0, .82, 0)), .95)
for i in range(8): t0 = i * TAU / 8; P.stone(xf(sector(.56, .76, t0 + .015, t0 + TAU / 8 - .015, .3, .03, 3), (0, 2, 0)), .9 + .1 * (i % 2))
P.metal(xf(sector(.44, .55, 0, TAU * .9999, .26, .025, 24), (0, 2, 0)))
for i in range(8): t = i * TAU / 8; P.metal(xf(poly([(-.14, .43), (.05, .44), (.14, .2), (.02, .19)], .035, .008), (0, 2, .02 + .006 * (i % 2)), (0, 0, t)))
for i in range(5): t = PI * (i + .5) / 5; P.metal(xf(poly([(-.08, 0), (.08, 0), (0, .5)], .1, .02), (math.cos(t) * .74, 2 + math.sin(t) * .74, 0), (0, 0, t - PI / 2)))
P.glow(xf(sector(.565, .59, 0, TAU * .9999, .32, .004, 24), (0, 2, 0)))
for i, (r, q) in enumerate(((.5, .8), (.52, .55), (.46, 1.1))): Piece(f'rock{i}').stone(rock(r, q), 1.0, moss=.7)
P = Piece('plinth'); P.stone(xf(box(1.9, .22, 1.6, .04), (0, .11, 0)), 1.0, moss=.9); P.stone(xf(box(1.6, .4, 1.3, .04), (0, .41, 0)), .92, moss=.8)
P = Piece('spire'); y = 0
for r0, r1, h in ((3.2, 2.7, 5), (2.2, 1.9, 1), (2.3, 1.7, 8), (1.2, 1.1, 1.2), (1.5, 1.0, 8), (.7, .6, 1), (.8, .0, 12)): P.stone(xf(lathe([(r0, 0), (max(r1, .02), h)], 6, r=y), (0, y, 0)), R.uniform(.85, 1.0)); y += h
for yy, r in ((5.4, 2.3), (14.6, 1.5)): P.glow(xf(band(r, .16, 6), (0, yy, 0)))
P.metal(xf(sector(3.2, 3.55, 0, TAU * .9999, .3, .05, 24), (0, 18, 0), (PI / 2 + .2, 0, 0)))
P = Piece('isle')    # a whole drifting garden, for the distance
b = lathe([(0, -9), (1.6, -6.4), (3.6, -3.6), (5.6, -1.2), (6.2, 0), (5.4, .5), (0, 1.0)], 10)
for v in b.verts: v.co += V((R.uniform(-.7, .7), R.uniform(-.4, .4), R.uniform(-.7, .7)))
emit('isle', 'stone', b, 0, lambda c, n: (.52, .95, .5) if n.y > .55 else (.95, .9, .88))
for i in range(4): P.stone(xf(bevel(lathe([(.34, 0), (.3, R.uniform(1.4, 4))], 6), .04), (R.uniform(-3, 3), .7, R.uniform(-3, 3))), 1.05)
P.stone(xf(sector(1.0, 1.4, 0, PI, .6, .05, 9), (0, 2.6, 0)), 1.05); [P.stone(xf(box(.42, 2.2, .6, .04), (s * 1.2, 1.6, 0)), 1.0) for s in (-1, 1)]

# ================================================================ living things
def blade(h, w, lean, a, px, pz, seg=3):
    bm = new(); L = []
    for i in range(seg + 1): t = i / seg; k = w * (1 - t) ** .8; q = lean * t * t; c = V((px + math.cos(a) * q, h * t * (1 - .12 * lean * t), pz + math.sin(a) * q)); s = V((-math.sin(a), 0, math.cos(a))) * k; L.append([bm.verts.new(c)] if i == seg else [bm.verts.new(c - s), bm.verts.new(c + s)])
    for i in range(seg): p, q = L[i], L[i + 1]; bm.faces.new([p[0], p[1], q[1], q[0]] if len(q) == 2 else [p[0], p[1], q[0]])
    return bm
up = lambda lo, hi, h: (lambda c, n: tuple(lo[i] + (hi[i] - lo[i]) * min(1, max(0, c.y / h)) for i in range(3)))
P = Piece('grass')
for i in range(8): h = R.uniform(.3, .62); P.leaf(blade(h, .03, R.uniform(.08, .3), R.uniform(0, TAU), R.uniform(-.2, .2), R.uniform(-.2, .2)), up((.32, .42, .36), (1.0, 1.08, .8), .5))
P = Piece('fern')
for i in range(8):
    a = i * TAU / 8 + R.uniform(-.2, .2); bm = new(); prev = None
    for j in range(6):
        t = j / 5; d = .85 * t; c = V((math.cos(a) * d, .5 * math.sin(t * 2.5) + .02, math.sin(a) * d)); s = V((-math.sin(a), 0, math.cos(a))) * (.15 * math.sin(t * PI * .92 + .2)); w = [bm.verts.new(c - s - V((0, .04, 0))), bm.verts.new(c + V((0, .02, 0))), bm.verts.new(c + s - V((0, .04, 0)))]
        if prev: bm.faces.new((prev[0], prev[1], w[1], w[0])); bm.faces.new((prev[1], prev[2], w[2], w[1]))
        prev = w
    P.leaf(bm, up((.4, .5, .44), (.95, 1.0, .7), .5))
P = Piece('shroom')
for x, z, s in ((0, 0, 1), (.42, .2, .62), (-.3, .34, .45), (.1, -.4, .52)):
    P.stone(xf(lathe([(.11, 0), (.07, .3), (.09, .62)], 6), (x, 0, z), (0, 0, x * .3), s), 1.25); P.leaf(xf(lathe([(.1, -.02), (.46, -.08), (.42, .1), (.24, .25), (0, .3)], 9), (x, .62 * s, z), (.1, 0, x * .3), s), (.9, 1.05, 1.1)); P.glow(xf(band(.4, .02, 9), (x, .54 * s, z), (.1, 0, x * .3), s))
P = Piece('crystal')
for x, z, h, r, tx, tz in ((0, 0, 1.5, .2, .06, -.05), (.3, .1, .95, .15, .1, -.35), (-.28, .14, 1.1, .16, .15, .3), (.05, .32, .7, .12, .45, 0), (-.05, -.28, .8, .13, -.4, .05)): P.glow(xf(gem(r, h, 5, .15), (x, -.05, z), (tx, 0, tz)))
P.stone(xf(rock(.42, .4), (0, .02, 0)), .9)
P = Piece('tree')    # wind-bent trunk with star-shaped, faceted crowns
def crown(x, y, z, r):
    for k in range(2):
        n = 9 - 2 * k; bm = new(); rr = r * (1 - .32 * k); c = bm.verts.new((x, y + .42 * r + .3 * r * k, z)); ring = []
        for i in range(n * 2): a = i * PI / n + k * .4; q = rr * (1 if i % 2 == 0 else .5) * R.uniform(.88, 1.1); ring.append(bm.verts.new((x + math.cos(a) * q, y + .3 * r * k - (.3 * r if i % 2 == 0 else -.1 * r), z + math.sin(a) * q)))
        for i in range(n * 2): bm.faces.new((c, ring[(i + 1) % (n * 2)], ring[i]))
        P.leaf(bm, lambda f, nn: (.7 + .4 * max(0, nn.y) + R.uniform(-.06, .06), .74 + .4 * max(0, nn.y), .66 + .3 * max(0, nn.y)))
bark = (.62, .5, .46); trunk = [(0, -.1, 0), (.06, .9, .05), (-.08, 1.9, .1), (.12, 2.9, 0), (.45, 3.8, -.1)]
emit('tree', 'stone', tube(trunk, lambda t: .3 * (1 - t) ** .7 + .07, 7), 0, bark); crown(.45, 3.85, -.1, 1.5)
for pts, r in (([(-.06, 1.9, .1), (-.7, 2.6, .3), (-1.3, 3.1, .45)], 1.05), ([(.05, 2.5, 0), (.3, 3.0, .7), (.5, 3.3, 1.25)], .9), ([(.1, 2.8, 0), (.7, 3.2, -.7), (1.2, 3.35, -1.0)], .85)): emit('tree', 'stone', tube(pts, lambda t: .11 * (1 - t) + .04, 5), 0, bark); crown(*pts[-1], r)
for i in range(5): t = i * TAU / 5; emit('tree', 'stone', tube([(math.cos(t) * .12, .35, math.sin(t) * .12), (math.cos(t) * .4, .06, math.sin(t) * .4), (math.cos(t + .2) * .75, -.06, math.sin(t + .2) * .75)], lambda q: .12 * (1 - q) + .02, 5), 0, bark)
P = Piece('vine')    # hangs from y = 0
for k in range(5):
    L = R.uniform(1.0, 2.8); x = (k - 2) * .24; path = [(x + math.sin(i * .9 + k) * .07, -L * i / 6, math.cos(i * 1.3 + k) * .05) for i in range(7)]; P.leaf(tube(path, .014, 3), (.4, .46, .36))
    for i in range(int(L * 5)):
        t = i / (L * 5); y = -L * t; a = R.uniform(0, TAU); s = R.uniform(.09, .16); bm = new(); c = V((x + math.sin(t * 5.4 + k) * .07, y, 0)); d = V((math.cos(a), -.5, abs(math.sin(a)) * .9)).normalized() * s; w = d.cross(V((0, 1, 0))).normalized() * s * .5; bm.faces.new([bm.verts.new(c), bm.verts.new(c + d * .5 + w), bm.verts.new(c + d), bm.verts.new(c + d * .5 - w)]); g = R.uniform(.75, 1.1); P.leaf(bm, (.85 * g, g, .72 * g))

# ================================================================ AURA
J = dict(hips=(0, .93, 0), spine=(0, 1.08, 0), chest=(0, 1.24, 0), head=(0, 1.5, .01), armU=(.17, 1.385, -.005), armF=(.315, 1.165, -.01), hand=(.445, .975, .01), legU=(.088, .9, 0), legL=(.1, .49, .008), foot=(.106, .09, -.015)); J = {k: V(v) for k, v in J.items()}
def se(a, rx, rz, p): c, s = math.cos(a), math.sin(a); return math.copysign(abs(c) ** (2 / p), c) * rx, math.copysign(abs(s) ** (2 / p), s) * rz
def loft(rings, n=14, p=2.4, cap=True, a0=0, a1=TAU, off=0):
    """Rings of (y, rx, rz, z, keel): superellipse sections; keel pushes the front centre line out into a ridge."""
    bm = new(); rows = []; full = abs(a1 - a0 - TAU) < 1e-4
    for q in rings:
        y, rx, rz, z, k = (*q, 0, 0)[:5] if len(q) < 5 else q; row = []
        for i in range(n if full else n + 1): a = a0 + (a1 - a0) * i / n + off; x, w = se(a, rx, rz, p); row.append(bm.verts.new((x, y, z + w + (k * max(0, math.sin(a)) ** 6))))
        rows.append(row)
    m = n
    for a, b in zip(rows, rows[1:]):
        for i in range(m): j = (i + 1) % len(a); bm.faces.new((a[i], b[i], b[j], a[j]))
    if cap and full: bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def limb(a, b, rings, n=10, p=2.4, fwd=(0, 0, 1), keel=0):
    """Loft along a bone. rings: (t, width, depth, forward offset)."""
    a, b = V(a), V(b); d = (b - a); D = d.normalized(); u = D.cross(V(fwd)).normalized(); w = u.cross(D); w = w if w.dot(V(fwd)) > 0 else -w; bm = new(); rows = []
    for q in rings:
        t, r1, r2, o = (*q, q[1], 0)[:4] if len(q) == 2 else (*q, 0)[:4]; row = []
        for i in range(n): x, z = se(TAU * i / n + PI / 2, r1, r2, p); z += keel * (1 if i == 0 else 0); row.append(bm.verts.new(a + d * t + u * x + w * (z + o)))
        rows.append(row)
    for r, s in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((r[i], s[i], s[(i + 1) % n], r[(i + 1) % n]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def orient(bm, a, b, fwd=(0, 0, 1)):
    """Places a part modelled along -Y (front +Z) so that it hangs from a toward b."""
    a, b = V(a), V(b); y = -(b - a).normalized(); x = y.cross(V(fwd)).normalized(); z = x.cross(y); m = M((x, y, z)).transposed().to_4x4(); m.translation = a; bm.transform(m); return bm
def A(mat, bm, bind, s=34, tint=(1, 1, 1), mir=False):
    if mir:
        c = bm.copy(); c.transform(M.Diagonal((-1, 1, 1, 1))); bmesh.ops.reverse_faces(c, faces=c.faces); emit('aura', mat, c, s, tint, bind if bind in ('auto', 'coat') or bind in ('hips', 'spine', 'chest', 'head') else bind + 'R'); bind = bind if bind in ('auto', 'coat', 'hips', 'spine', 'chest', 'head') else bind + 'L'
    emit('aura', mat, bm, s, tint, bind)
CREAM, SHADE, DARK = (1, 1, 1), (.72, .74, .76), (.45, .5, .55)
# undersuit
A('suit', loft([(.84, .07, .07), (.89, .125, .1), (.95, .138, .108), (1.03, .112, .09), (1.1, .1, .083), (1.18, .108, .088), (1.3, .14, .1), (1.4, .1, .075), (1.45, .06, .058), (1.55, .055, .056)], 16, 2.3), 'auto', 50)
for y, r in ((1.075, .108), (1.115, .106), (1.155, .11)): A('suit', bevel(loft([(y - .016, r, r * .84), (y + .016, r, r * .84)], 14, 2.6), .006), 'spine', 30, (1.7, 1.7, 1.75))
A('suit', limb(J['armU'], J['armF'], [(-.12, .045), (.05, .054), (.35, .054), (.75, .045), (1.05, .043)]), 'auto', 50, mir=True); A('suit', limb(J['armF'], J['hand'], [(-.08, .043), (.25, .045), (1.05, .03)]), 'auto', 50, mir=True)
A('suit', limb(J['legU'], J['legL'], [(-.06, .07), (.06, .088), (.35, .083), (.75, .062), (1.05, .056)], 12), 'auto', 50, mir=True); A('suit', limb(J['legL'], J['foot'], [(-.08, .055), (.25, .058), (.7, .046), (1.05, .038)], 12), 'auto', 50, mir=True)
for t in (.9, 1.0): A('suit', bevel(limb(J['legU'], J['legL'], [(t - .025, .066), (t + .025, .064)], 10), .006), 'legU', 30, (1.7, 1.7, 1.75), True)
# cuirass: a faceted shell with a centre ridge, stepped collar and side vents
A('plate', bevel(loft([(1.165, .112, .096, .002, .01), (1.2, .13, .112, .004, .016), (1.285, .162, .13, .008, .026), (1.35, .17, .122, .004, .016), (1.405, .135, .1, -.004, .004), (1.43, .1, .08, -.008, 0)], 12, 2.7, off=PI / 12 * 0), .007, 1, 28), 'chest', 22)
A('plate', xf(poly([(-.062, .06), (.062, .06), (.075, .0), (.035, -.075), (-.035, -.075), (-.075, .0)], .03, .009), (0, 1.325, .148), (-.1, 0, 0)), 'chest', 20, SHADE)
A('trim', xf(sector(.03, .045, 0, TAU * .9999, .03, .005, 8), (0, 1.33, .165), (-.1, 0, 0)), 'chest'); A('light', xf(lathe([(0, 0), (.029, 0), (.022, .014), (0, .018)], 8), (0, 1.33, .165), (PI / 2 - .1, 0, 0)), 'chest', 0)
A('plate', xf(poly([(-.012, .06), (.05, .085), (.085, .045), (.075, -.03), (.02, -.065)], .02, .007), (.088, 1.32, .118), (-.08, .5, 0)), 'chest', 20, mir=True)
for i in range(3): A('trim', xf(box(.03, .008, .012, .003), (.128 - i * .003, 1.235 - i * .02, .075 - i * .002), (0, .9, 0)), 'chest', 20, mir=True)
# backpack and the echo ring
A('plate', xf(box(.17, .2, .06, .018, taper=.86), (0, 1.33, -.128)), 'chest', 22, SHADE); A('trim', xf(sector(.078, .104, .35, TAU - .35, .024, .006, 16), (0, 1.35, -.17), (0, PI, PI / 2)), 'chest', 24); A('light', xf(sector(.064, .074, 0, TAU * .9999, .014, .002, 16), (0, 1.35, -.166)), 'chest', 20); A('trim', xf(lathe([(0, 0), (.036, 0), (.026, .02), (0, .02)], 6), (0, 1.35, -.158), (-PI / 2, 0, 0)), 'chest', 0)
for s in (0,): A('trim', xf(tube([(0, 0, 0), (.02, .05, -.02), (.03, .1, .01), (.015, .13, .05)], .009, 5), (.06, 1.24, -.13)), 'chest', 30, mir=True)
A('plate', bevel(loft([(1.415, .088, .078, -.008), (1.46, .083, .08, -.012), (1.475, .076, .073, -.012)], 12, 2.4), .005), 'chest', 22, SHADE)
# pauldrons: three overlapping angular lames
c = J['armU']
for i, (r, dy, dx, tl) in enumerate(((.083, .02, .006, .0), (.079, -.022, .03, .35), (.07, -.062, .05, .6))):
    b = lathe([(r * 1.02, -.012), (r, .012), (r * .82, .045), (r * .4, .066), (0, .07)] if i == 0 else [(r * .98, -.02), (r, 0), (r * .93, .03)], 9, r=.2); A('plate', xf(bevel(b, .004, 1, 40), (c.x + dx, c.y + dy, c.z), (0, 0, -.42 - tl * .35), (1.0, 1, 1.02)), 'armU' if i else 'armU', 18, CREAM if i != 1 else SHADE, True)
A('trim', xf(lathe([(.086, 0), (.091, .006), (.086, .012)], 9, r=.2), (c.x + .006, c.y + .004, c.z), (0, 0, -.42)), 'armU', 0, mir=True); A('light', xf(poly([(-.02, 0), (0, -.034), (.02, 0), (0, .034)], .012, .003), (c.x + .068, c.y + .05, .018), (.2, 1.1, .5)), 'armU', 0, mir=True)
# arms
a, b = J['armU'], J['armF']; A('plate', bevel(limb(a, b, [(.56, .054), (.62, .057), (.82, .054), (.88, .05)], 8, 3), .005), 'armU', 18, SHADE, True)
a, b = J['armF'], J['hand']; A('plate', bevel(limb(a, b, [(.08, .052), (.16, .063), (.3, .064), (.62, .053), (.96, .042), (1.03, .046)], 8, 3), .006), 'armF', 18, CREAM, True); A('trim', bevel(limb(a, b, [(.96, .046), (1.04, .049), (1.1, .044)], 8, 3), .003), 'armF', 18, mir=True)
A('plate', orient(xf(poly([(0, -.02), (.034, .035), (.03, -.05), (0, -.15)], .022, .006), (.052, 0, 0)), a, b), 'armF', 20, SHADE, True); A('light', orient(xf(box(.012, .12, .01, .003), (0, -.11, .057)), a, b), 'armF', 0, mir=True); A('trim', orient(xf(lathe([(0, 0), (.026, 0), (.02, .018), (0, .018)], 6), (.05, 0, 0), (0, 0, -PI / 2)), a, b), 'armF', 0, mir=True)
# hands
a, b = J['hand'], V((.5, .89, .03)); A('suit', orient(xf(box(.034, .078, .062, .012, taper=1.0), (0, -.045, 0)), a, b), 'hand', 24, (1.3, 1.3, 1.3), True); A('plate', orient(xf(box(.02, .05, .056, .008), (.016, -.04, 0)), a, b), 'hand', 20, mir=True)
for i in range(4): z = .025 - i * .0165; A('suit', orient(xf(box(.017, .036, .0145, .004), (-.002, -.098, z), (0, 0, -.25)), a, b), 'hand', 24, (1.1, 1.1, 1.1), True); A('suit', orient(xf(box(.015, .032, .013, .004), (-.014, -.126, z), (0, 0, -.7)), a, b), 'hand', 24, (1.3, 1.3, 1.3), True)
A('suit', orient(xf(box(.017, .044, .017, .005), (-.012, -.055, .042), (-.6, 0, -.2)), a, b), 'hand', 24, (1.3, 1.3, 1.3), True)
# belt, hip plates
A('trim', bevel(loft([(1.02, .125, .1), (1.055, .121, .097)], 14, 2.6), .006), 'hips', 24); A('trim', xf(poly([(-.034, 0), (-.017, -.03), (.017, -.03), (.034, 0), (.017, .03), (-.017, .03)], .03, .007), (0, 1.036, .102)), 'hips', 20); A('light', xf(poly([(-.012, 0), (0, -.016), (.012, 0), (0, .016)], .012, .002), (0, 1.036, .118)), 'hips', 0)
A('suit', xf(box(.05, .055, .032, .009), (.088, 1.02, .078), (0, .7, 0)), 'hips', 22, (2.1, 1.7, 1.3), True); A('plate', xf(poly([(-.05, .05), (.05, .05), (.058, -.03), (.02, -.09), (-.04, -.07)], .018, .006), (.143, .965, .02), (.0, PI / 2 - .15, .0)), 'hips', 20, CREAM, True)
# legs
a, b = J['legU'], J['legL']; A('plate', bevel(limb(a, b, [(.3, .084, .084, .004), (.36, .09, .09, .006), (.62, .08, .082, .008), (.76, .068, .068, .01)], 8, 2.8, keel=.008), .006), 'legU', 18, CREAM, True)
A('plate', orient(xf(poly([(-.046, .01), (-.034, .052), (.034, .052), (.046, .01), (.024, -.05), (0, -.068), (-.024, -.05)], .034, .012), (0, 0, .066)), b, J['foot']), 'legL', 18, SHADE, True); A('light', orient(xf(poly([(-.014, 0), (0, -.026), (.014, 0), (0, .02)], .01, .002), (0, 0, .085)), b, J['foot']), 'legL', 0, mir=True)
a, b = J['legL'], J['foot']; A('plate', bevel(limb(a, b, [(.14, .062, .064, .002), (.2, .073, .074, .003), (.42, .07, .072, .002), (.8, .054, .056, .004), (.95, .057, .06, .006)], 8, 2.9, keel=.012), .006), 'legL', 18, CREAM, True); A('trim', bevel(limb(a, b, [(.17, .076, .078, .003), (.225, .077, .079, .003)], 8, 2.9), .003), 'legL', 18, mir=True)
A('light', orient(xf(box(.009, .13, .012, .002), (.0, -.21, .083), (.05, 0, 0)), a, b), 'legL', 0, mir=True); A('plate', orient(xf(poly([(0, .03), (-.045, .075), (-.02, -.03), (0, -.1)], .02, .006), (0, -.13, -.07), (0, PI / 2, 0)), a, b), 'legL', 20, SHADE, True)
prof = [(-.062, .0), (.15, .0), (.172, .02), (.165, .045), (.115, .068), (.058, .1), (.05, .15), (-.058, .15), (-.072, .06)]; x = J['foot'].x + .003
A('plate', xf(poly([(-z, y) for z, y in prof], .098, .018), (x, .012, 0), (0, PI / 2, 0)), 'foot', 20, CREAM, True); A('suit', xf(box(.108, .026, .252, .009), (x, .013, .055)), 'foot', 20, (.9, .9, .9), True); A('trim', xf(box(.106, .02, .05, .006), (x, .085, .045), (-.55, 0, 0)), 'foot', 20, mir=True)
# helmet: angular skull, brow, cheek guards, wrap-round visor, swept crest
A('plate', bevel(loft([(1.475, .058, .06, .0), (1.5, .086, .098, .004, .006), (1.545, .11, .128, .004, .008), (1.6, .121, .139, 0, .004), (1.655, .115, .134, -.006), (1.7, .088, .105, -.013), (1.728, .045, .058, -.018)], 14, 2.5), .004, 1, 30), 'head', 24)
A('glass', loft([(1.556, .117, .139, .004, .01), (1.6, .125, .146, .003, .01), (1.64, .121, .142, -.001, .006)], 12, 2.5, False, PI / 2 - 1.12, PI / 2 + 1.12), 'head', 40)
A('light', loft([(1.589, .1275, .1485, .003, .01), (1.607, .1275, .1485, .003, .01)], 12, 2.5, False, PI / 2 - 1.0, PI / 2 + 1.0), 'head', 40)
A('plate', bevel(loft([(1.638, .125, .147, -.001, .008), (1.655, .124, .15, .0, .014), (1.672, .108, .128, -.006, .008)], 12, 2.5), .004), 'head', 20, SHADE)
A('plate', xf(poly([(-.075, .03), (.035, .045), (.045, -.0), (.02, -.05), (-.055, -.03)], .02, .007), (.106, 1.53, .035), (0, PI / 2 - .18, 0)), 'head', 20, CREAM, True); A('trim', xf(lathe([(0, 0), (.04, 0), (.036, .016), (.022, .024), (0, .024)], 8), (.113, 1.602, -.018), (0, 0, -PI / 2)), 'head', 0, mir=True); A('light', xf(lathe([(0, 0), (.013, 0), (0, .006)], 6), (.137, 1.602, -.018), (0, 0, -PI / 2)), 'head', 0, mir=True)
A('plate', xf(box(.05, .03, .03, .009), (0, 1.513, .108), (.3, 0, 0)), 'head', 20, SHADE); [A('suit', xf(box(.036, .004, .006, .001), (0, 1.508 + i * .009, .124 + i * .001)), 'head', 0) for i in range(2)]
A('coat', xf(poly([(-.13, -.005), (-.06, .034), (.03, .045), (.13, .03), (.205, -.012), (.12, .0), (.03, .006), (-.06, .0)], .02, .005), (0, 1.713, -.015), (0, PI / 2, 0)), 'head', 20)
A('trim', xf(poly([(0, .012), (.085, .006), (.13, .03), (.085, -.018), (0, -.012)], .008, .002), (.116, 1.625, -.03), (0, PI / 2 + .12, .35)), 'head', 0, mir=True)
# coat: split tails cut to points, with a dark hem and a raised collar
def sheet(a0, a1, y0, hem, r0, flare, n, m, th=.009, pleat=.008):
    bm = new(); F, B = [], []
    for j in range(m + 1):
        f, k = [], []
        for i in range(n + 1): u = i / n; a = a0 + (a1 - a0) * u; h = hem(u); y = y0 + (h - y0) * j / m; t = (y0 - y); r = r0 + flare * t + pleat * (i % 2) * min(1, t * 6); f.append(bm.verts.new((math.cos(a) * r, y, math.sin(a) * r * .86))); k.append(bm.verts.new((math.cos(a) * (r - th), y, math.sin(a) * (r - th) * .86)))
        F.append(f); B.append(k)
    for j in range(m):
        for i in range(n): bm.faces.new((F[j][i], F[j][i + 1], F[j + 1][i + 1], F[j + 1][i])); bm.faces.new((B[j][i], B[j + 1][i], B[j + 1][i + 1], B[j][i + 1]))
        for i, o in ((0, 0), (n, 1)): q = (F[j][i], F[j + 1][i], B[j + 1][i], B[j][i]); bm.faces.new(q if not o else q[::-1])
    for i in range(n): bm.faces.new((F[0][i], B[0][i], B[0][i + 1], F[0][i + 1])); bm.faces.new((F[m][i], F[m][i + 1], B[m][i + 1], B[m][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def hemmed(h): return lambda c, n: (.42, .4, .42) if c.y < h(c) else (1, 1, 1)
tail = lambda u: .56 + .26 * abs(u - .62) ** 1.1
A('coat', sheet(-PI / 2 + .05, -.12, 1.035, tail, .128, .3, 6, 8), 'coat', 16, mir=True); A('coat', sheet(.0, 1.02, 1.035, lambda u: .78 + .12 * u, .13, .2, 4, 5), 'coat', 16, (.86, .86, .9), True)
A('trim', sheet(-PI / 2 + .05, -.12, .0, lambda u: -.001, .1, 0, 1, 1), 'hips') if False else None
A('coat', bevel(loft([(1.43, .1, .092, -.012), (1.5, .135, .128, -.03), (1.512, .128, .12, -.03), (1.445, .092, .084, -.012)], 14, 2.2, False, PI / 2 + .75, PI / 2 + TAU - .75), 0), 'chest', 24)

os.makedirs('.cache', exist_ok=True); enc = lambda a: base64.b64encode(np.asarray(a, np.float32).tobytes()).decode(); tot = 0
for n, ms in OUT.items():
    for m, l in ms.items():
        for q in l: tot += len(q['p']) // 9; q.update(p=enc(q['p']), n=enc(q['n']), c=enc(q['c']))
    print(n, sum(len(base64.b64decode(q['p'])) // 36 for l in ms.values() for q in l), end='  ')
json.dump(OUT, open('.cache/raw.json', 'w')); print('\ntotal triangles', tot)
