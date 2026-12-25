"""Sculpts the 3D hero in Blender and writes what the game loads.
Run:   pip install bpy ; python docs/blender/hero.py          (or: blender -b -P docs/blender/hero.py)
Makes: mp/assets/hero.bin   the parts, skinned to the joints in mp/src/render3d/hero3d.js
       docs/blender/hero.blend   the same parts to look at, or sculpt on, in Blender
Every muscle is an ellipsoid; a voxel remesh melts them into one skin. Blender axes: x right, y forward, z up (metres-ish,
hero 1.45 tall). A part's colour is rgb + a: a = 1 means "tint with the armour's own colour in the game"."""
import bpy, json, math, os, struct, random
from mathutils import Vector, Matrix, Euler, kdtree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
BONES = ['mid', 'hips', 'chest', 'neck', 'aL', 'fL', 'hL', 'aR', 'fR', 'hR', 'lL', 'kL', 'lR', 'kR', 'c1', 'c2']
SKIN, INK, WHITE = (.62, .33, .20, 0), (.03, .02, .04, 0), (.95, .93, .88, 0)
HAIRC, LEATHER, GOLD, RED, TINT, TINT2, MAIL = (.10, .055, .10, 0), (.20, .11, .06, 0), (.75, .5, .16, 0), (.42, .035, .06, 0), (1, 1, 1, 1), (.62, .62, .66, 1), (.07, .07, .09, 0)
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(7)

def obj(verts, faces, col, name='p'):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for d in a.data: d.color = col
    return o
def ell(c, r, rot=(0, 0, 0), col=SKIN, u=16, v=10):
    R = Euler([math.radians(q) for q in rot]).to_matrix(); vs = [Vector((0, 0, 1))]; fs = []
    for i in range(1, v):
        t = math.pi * i / v
        for j in range(u): p = 2 * math.pi * j / u; vs.append(Vector((math.sin(t) * math.cos(p), math.sin(t) * math.sin(p), math.cos(t))))
    vs.append(Vector((0, 0, -1))); n = len(vs) - 1
    for j in range(u): k = (j + 1) % u; fs.append((0, 1 + j, 1 + k)); fs.append((n, n - u + k, n - u + j))
    for i in range(v - 2):
        for j in range(u): k = (j + 1) % u; a = 1 + i * u; fs.append((a + j, a + u + j, a + u + k, a + k))
    return obj([R @ Vector((q.x * r[0], q.y * r[1], q.z * r[2])) + Vector(c) for q in vs], fs, col)
def loft(rings, col, u=16, cap=True):
    """Rings of (centre, rx, ry) from top to bottom joined into a tube."""
    vs, fs = [], []
    for c, rx, ry in rings:
        for j in range(u): p = 2 * math.pi * j / u; vs.append(Vector(c) + Vector((rx * math.cos(p), ry * math.sin(p), 0)))
    for i in range(len(rings) - 1):
        for j in range(u): k = (j + 1) % u; fs.append((i * u + j, (i + 1) * u + j, (i + 1) * u + k, i * u + k))
    if cap: fs.append(tuple(range(u))); fs.append(tuple(reversed(range(len(vs) - u, len(vs)))))
    return obj(vs, fs, col)
def lock(pts, r0, col, u=6, flat=.6):
    """A tapering lock of hair or cloth along points."""
    vs, fs = [], []; n = len(pts)
    for i, p in enumerate(pts):
        d = (Vector(pts[min(i + 1, n - 1)]) - Vector(pts[max(i - 1, 0)])).normalized(); s = d.cross(Vector((0, .3, 1))).normalized(); t = s.cross(d); r = r0 * max(.04, (1 - i / (n - 1)) ** .7)
        for j in range(u): a = 2 * math.pi * j / u; vs.append(Vector(p) + s * math.cos(a) * r + t * math.sin(a) * r * flat)
    for i in range(n - 1):
        for j in range(u): k = (j + 1) % u; fs.append((i * u + j, (i + 1) * u + j, (i + 1) * u + k, i * u + k))
    fs.append(tuple(range(u)))
    return obj(vs, fs, col)
def sheet(f, nu, nv, col, thick=.012):
    vs, fs = [], []
    for sd in (0, 1):
        for i in range(nv + 1):
            for j in range(nu + 1): p, n = f(j / nu, i / nv); vs.append(Vector(p) + Vector(n) * thick * sd)
    W = nu + 1; N = W * (nv + 1)
    for i in range(nv):
        for j in range(nu): a = i * W + j; fs.append((a, a + W, a + W + 1, a + 1)); fs.append((N + a, N + a + 1, N + a + W + 1, N + a + W))
    edge = [j for j in range(W)] + [i * W + nu for i in range(1, nv + 1)] + [nv * W + j for j in range(nu - 1, -1, -1)] + [i * W for i in range(nv - 1, 0, -1)]
    for a, b in zip(edge, edge[1:] + edge[:1]): fs.append((a, b, N + b, N + a))
    return obj(vs, fs, col)
def join(os_):
    vs, fs, cs = [], [], []
    for o in os_:
        b = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [tuple(b + i for i in p.vertices) for p in o.data.polygons]; cs += [tuple(d.color) for d in o.data.color_attributes['Col'].data]
        bpy.data.objects.remove(o)
    n = obj(vs, fs, SKIN)
    for d, c in zip(n.data.color_attributes['Col'].data, cs): d.color = c
    return n
def modify(o, *mods):
    """Apply modifiers; colours are looked up again from the nearest old vertex."""
    kd = kdtree.KDTree(len(o.data.vertices)); cs = [tuple(d.color) for d in o.data.color_attributes['Col'].data]
    for i, v in enumerate(o.data.vertices): kd.insert(v.co, i)
    kd.balance()
    for t, kw in mods:
        m = o.modifiers.new(t, t)
        for k, v in kw.items(): setattr(m, k, v)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    n = obj([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons], SKIN); bpy.data.objects.remove(o)
    for v, d in zip(n.data.vertices, n.data.color_attributes['Col'].data): d.color = cs[kd.find(v.co)[1]]
    return n
def shade(o, k=9, lo=.45):
    """Paint creases darker and ridges lighter, the way an inker would."""
    me = o.data; nb = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    c = []
    for v in me.vertices:
        s = 0
        for q in nb[v.index]: d = me.vertices[q].co - v.co; s += v.normal.dot(d) / max(1e-6, d.length)
        c.append(s / max(1, len(nb[v.index])))
    for _ in range(2): c = [(c[i] + sum(c[q] for q in nb[i]) / max(1, len(nb[i]))) / 2 for i in range(len(c))]
    for d, q in zip(me.color_attributes['Col'].data, c): f = max(lo, min(1.18, 1 - (q + .02) * k)); r = d.color; d.color = (r[0] * f, r[1] * f, r[2] * f, r[3])
    return o
def melt(parts, vox, tris, smooth=4):
    o = modify(join(parts), ('REMESH', dict(mode='VOXEL', voxel_size=vox)), ('SMOOTH', dict(factor=.5, iterations=smooth)))
    shade(o, 16, .3); n = len(o.data.polygons) * 2
    return modify(o, ('DECIMATE', dict(ratio=min(1, tris / n))))
def both(f): return [f(1), f(-1)]
def mirror(o):
    n = obj([Vector((-v.co.x, v.co.y, v.co.z)) for v in o.data.vertices], [tuple(reversed(p.vertices)) for p in o.data.polygons], SKIN)
    for a, b in zip(n.data.color_attributes['Col'].data, o.data.color_attributes['Col'].data): a.color = b.color
    return n
def inflate(o, d, lo, hi, col):
    """A garment: the skin itself, pushed out by d, between two heights, with a rolled edge."""
    keep = [p for p in o.data.polygons if lo < p.center.z < hi]; ids = sorted({i for p in keep for i in p.vertices}); at = {v: i for i, v in enumerate(ids)}
    n = obj([o.data.vertices[i].co + o.data.vertices[i].normal * d for i in ids], [tuple(at[i] for i in p.vertices) for p in keep], col)
    for i, q in zip(ids, n.data.color_attributes['Col'].data): s = o.data.color_attributes['Col'].data[i].color[0] / SKIN[0]; s = .4 + .6 * s; q.color = (col[0] * s, col[1] * s, col[2] * s, col[3])
    return modify(n, ('SMOOTH', dict(factor=.5, iterations=2)))

# ---- the body ---------------------------------------------------------------------------------------------------------
E = ell
def m(c, r, rot=(0, 0, 0)): return both(lambda s: E((c[0] * s, c[1], c[2]), r, (rot[0], rot[1] * s, rot[2] * s)))
torso = [E((0, 0, .80), (.132, .092, .085)), E((0, 0, .90), (.108, .078, .1)), E((0, -.005, 1.045), (.168, .102, .125)), E((0, .01, 1.13), (.185, .066, .045)),
  E((0, -.092, 1.07), (.042, .026, .1)), E((0, -.005, 1.21), (.060, .058, .08))]
torso += m((.062, -.062, .752), (.078, .072, .082)) + m((.10, .012, .885), (.042, .06, .085), (0, 14, 0)) + m((.082, .080, 1.078), (.094, .046, .062), (0, 14, -12))
for z in (.822, .876, .930, .982): torso += m((.033, .074 + (z - .82) * .1, z), (.033, .024, .027))
for i in range(3): torso += m((.142 - i * .012, .052, 1.0 - i * .038), (.026, .036, .017), (0, 30, 0))
torso += m((.140, -.040, 1.035), (.062, .066, .135), (0, 17, 0)) + m((.032, -.082, .91), (.028, .030, .13)) + m((.075, -.052, 1.158), (.105, .042, .042), (0, 24, 0)) + m((.105, -.088, 1.075), (.062, .03, .05), (0, -28, 0)) + m((.030, .030, 1.20), (.018, .02, .075), (0, -16, 0))
torso = melt(torso, .0085, 4200, 10)
head = melt([E((0, -.008, 1.365), (.076, .092, .082)), E((0, .030, 1.312), (.060, .060, .05)), E((0, .078, 1.283), (.032, .02, .02)), E((0, .078, 1.372), (.062, .02, .014)), E((0, .102, 1.338), (.012, .02, .028), (-14, 0, 0)), E((0, .094, 1.303), (.026, .010, .007)), E((0, -.01, 1.25), (.056, .055, .05))]
  + m((.047, .058, 1.333), (.026, .028, .018)) + m((.054, .032, 1.292), (.018, .034, .018)) + m((.078, -.008, 1.345), (.012, .02, .028)), .0062, 1500, 2)
face = both(lambda s: E((.031 * s, .0855, 1.352), (.0185, .010, .0085), (0, -8 * s, -14 * s), WHITE, 10, 6)) + both(lambda s: E((.029 * s, .094, 1.352), (.0065, .005, .0075), (0, 0, 0), (.05, .22, .36, 0), 8, 6)) \
  + both(lambda s: E((.034 * s, .093, 1.373), (.027, .008, .0062), (0, -20 * s, -16 * s), INK, 10, 6)) + both(lambda s: E((.034 * s, .0925, 1.3615), (.021, .007, .003), (0, -8 * s, -16 * s), INK, 10, 6))
armR = melt([E((.238, 0, 1.128), (.070, .072, .068)), E((.262, .024, 1.095), (.042, .046, .07), (0, -8, 0)), E((.262, -.03, 1.095), (.042, .044, .07), (0, -8, 0)), E((.244, .032, .995), (.043, .044, .078)), E((.250, -.034, 1.0), (.046, .042, .09)), E((.262, -.012, .985), (.032, .036, .06)),
  E((.262, .010, .862), (.042, .042, .08), (0, 4, 0)), E((.228, .002, .845), (.036, .040, .085)), E((.250, -.026, .855), (.03, .028, .09)), E((.246, -.030, .895), (.026, .02, .024)), E((.246, 0, .74), (.027, .032, .09)), E((.246, .004, .625), (.030, .046, .042)), E((.226, .032, .64), (.016, .026, .02), (30, 0, 0))]
  + [E((.262, .036 - i * .024, .603), (.017, .013, .026)) for i in range(4)] + [E((.232, .036 - i * .024, .592), (.022, .0125, .014)) for i in range(4)], .0068, 1900, 9)
legR = melt([E((.128, .018, .610), (.056, .060, .135), (0, 3, 0)), E((.100, .044, .600), (.042, .042, .145)), E((.072, .030, .515), (.040, .046, .07)), E((.130, .032, .50), (.034, .040, .075)), E((.100, -.040, .60), (.066, .050, .14)), E((.066, .0, .69), (.052, .06, .075)),
  E((.100, .036, .405), (.034, .032, .036)), E((.100, 0, .41), (.045, .046, .06)), E((.120, -.032, .290), (.034, .044, .088)), E((.080, -.034, .280), (.034, .044, .092)), E((.100, .014, .25), (.032, .036, .14)), E((.100, -.012, .10), (.028, .034, .07)), E((.100, .050, .035), (.042, .090, .034)), E((.100, -.030, .035), (.034, .036, .034)), E((.104, .11, .026), (.044, .04, .024))], .0082, 1900, 9)
armL, legL = mirror(armR), mirror(legR)

def cat(*o): return [x for q in o for x in (q if isinstance(q, list) else [q])]
def dup(o):
    n = obj([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons], SKIN)
    for a, b in zip(n.data.color_attributes['Col'].data, o.data.color_attributes['Col'].data): a.color = b.color
    return n
parts = {}                                                   # name -> [(object, weight rule)]

# ---- hair: thick swept locks -----------------------------------------------------------------------------------------
hair = [E((0, -.018, 1.378), (.083, .094, .083), (0, 0, 0), HAIRC)]
for row, (y0, z0, L, n) in enumerate([(.075, 1.415, .16, 5), (.02, 1.45, .19, 6), (-.05, 1.43, .20, 6), (-.085, 1.37, .17, 6), (-.08, 1.32, .13, 5)]):
    for i in range(n):
        a = (i / (n - 1) - .5) * 2; x = a * .072; up = [.09, .07, .02, -.03, -.06][row]; bk = [.04, -.14, -.15, -.11, -.07][row]; L2 = L * rnd.uniform(.8, 1.15) / .18
        hair.append(lock([(x, y0, z0 - abs(a) * .03), (x * 1.25, y0 + bk * .3 * L2 + (.035 if row == 0 else 0), z0 + up * .7 * L2 - abs(a) * .03), (x * 1.5 + rnd.uniform(-.01, .01), y0 + bk * .75 * L2, z0 + up * L2 - abs(a) * .045), (x * 1.75 + rnd.uniform(-.02, .02), y0 + bk * 1.15 * L2, z0 + up * .75 * L2 - abs(a) * .07)], .032, HAIRC))
parts['hair'] = [(shade(join(hair), 4), 'neck')]
parts['body'] = [(torso, 'torso'), (armR, 'armR'), (armL, 'armL'), (legR, 'legR'), (legL, 'legL')]
parts['head'] = [(join([head] + face), 'neck')]

# ---- cloth: the black loincloth (once a censor bar), a scarf with two long tails, and a torn cape -----------------------
def tail(x0, w, z0, z1, y0, back, seed, col, rag=.05):
    r = random.Random(seed); jag = [r.uniform(0, rag) for _ in range(30)]
    def f(u, v):
        z = z0 + (z1 - z0) * v - (jag[int(u * 12)] if v == 1 else 0)
        return (x0 + (u - .5) * w * (1 + .25 * v), y0 - back * v - .014 * math.sin(u * 17 + v * 3) * (.3 + v), z), (0, -1, 0)
    return f
parts['cloth'] = [(shade(join([loft([((0, 0, .835), .135, .098), ((0, -.002, .80), .150, .112), ((0, -.004, .755), .146, .118), ((0, -.004, .735), .13, .10)], INK, 20), sheet(tail(0, .13, .80, .52, .118, -.02, 3, INK), 12, 6, INK), sheet(tail(0, .15, .80, .50, -.108, .03, 4, INK), 12, 6, INK), E((.10, .085, .80), (.026, .03, .022), (0, 0, 40), GOLD, 10, 8)]), 3), 'hips'), (inflate(torso, .007, .60, .835, INK), 'torso'), (inflate(legR, .007, .585, .85, INK), 'legR'), (inflate(legL, .007, .585, .85, INK), 'legL')]
parts['scarf'] = [(shade(join([loft([((0, -.004, 1.262), .068, .070), ((0, 0, 1.250), .092, .094), ((0, .004, 1.215), .108, .104), ((0, .004, 1.185), .104, .1), ((0, 0, 1.17), .08, .08)], RED, 18), E((0, -.092, 1.20), (.045, .03, .032), (0, 0, 0), RED)]), 4), 'chest'),
  ]
parts['tails'] = [(shade(join([sheet(tail(-.045, .085, 1.20, .60, -.10, .16, 5, RED), 8, 12, RED), sheet(tail(.05, .075, 1.20, .70, -.10, .19, 6, RED), 8, 12, RED)]), 5), 'cape')]
def capef(u, v):
    r = random.Random(int(u * 22) * 7 + 1); a = (u - .5) * 2; w = .19 + .11 * v; z = 1.19 - .92 * v - .03 * a * a * (1 - v) - (r.uniform(0, .15) if v == 1 else 0)
    return (a * w, -.185 - .05 * v + .075 * a * a * (1 - v * .4) - .020 * math.cos(u * 34) * (.25 + v), z), (0, -1, 0)

# ---- plate: heavy armour, all lapped lames and ridges --------------------------------------------------------------------
def lames(s): return [E((.262 * s, 0, 1.158), (.092, .100, .062), (0, 26 * s, 0), TINT), E((.290 * s, 0, 1.118), (.080, .094, .046), (0, 34 * s, 0), TINT2), E((.300 * s, 0, 1.075), (.066, .085, .040), (0, 38 * s, 0), TINT), E((.215 * s, 0, 1.205), (.016, .085, .040), (0, 14 * s, 0), TINT2)]
def tasset(s): return [E((.125 * s, .035, .735), (.040, .075, .085), (0, -12 * s, -20 * s), TINT2, 14, 8), E((.120 * s, -.045, .735), (.040, .07, .085), (0, -12 * s, 20 * s), TINT2, 14, 8)]
cuir = [loft([((0, 0, 1.205), .095, .085), ((0, 0, 1.185), .165, .115), ((0, .004, 1.12), .208, .142), ((0, .008, 1.04), .204, .152), ((0, .006, .96), .176, .146), ((0, .004, .90), .148, .126)], TINT, 22),
  loft([((0, .012, 1.19), .012, .1), ((0, .016, 1.10), .014, .152), ((0, .018, 1.0), .013, .15), ((0, .01, .91), .01, .12)], TINT2, 10), loft([((0, 0, 1.285), .098, .094), ((0, 0, 1.24), .090, .088), ((0, 0, 1.185), .118, .104)], TINT2, 18, False),
  loft([((0, 0, .925), .138, .112), ((0, 0, .865), .156, .128)], TINT2, 20), loft([((0, 0, .875), .150, .122), ((0, 0, .815), .170, .142)], TINT, 20), loft([((0, 0, .828), .163, .135), ((0, 0, .765), .186, .156)], TINT2, 20),
  loft([((0, 0, .905), .146, .121), ((0, 0, .885), .150, .125)], LEATHER, 20), E((0, .124, .895), (.024, .012, .02), (0, 0, 0), GOLD, 10, 8)] + both(lambda s: E((.085 * s, .118, 1.095), (.078, .045, .058), (0, 12 * s, -12 * s), TINT)) + both(lambda s: E((.10 * s, -.10, 1.09), (.075, .05, .075), (0, -20 * s, 0), TINT))
parts['cape'] = [(shade(join([sheet(capef, 22, 14, RED)]), 5, .35), 'cape')]
parts['body_h'] = [(shade(join(cuir + tasset(1) + tasset(-1)), 2.2), 'torso'), (shade(join(lames(1)), 2), 'aR'), (shade(join(lames(-1)), 2), 'aL'), (inflate(armR, .010, .86, 1.2, MAIL), 'armR'), (inflate(armL, .010, .86, 1.2, MAIL), 'armL'), (inflate(torso, .008, .78, 1.2, MAIL), 'torso')]
def gaunt(s): return [E((.248 * s, -.008, .885), (.050, .055, .036), (0, 0, 0), TINT2), E((.262 * s, -.05, .89), (.02, .035, .03), (0, 0, 0), TINT), loft([((.246 * s, 0, .83), .066, .068), ((.246 * s, 0, .80), .056, .058), ((.246 * s, 0, .70), .040, .044), ((.246 * s, 0, .675), .043, .047)], TINT, 14), E((.268 * s, .004, .63), (.024, .055, .042), (0, 0, 0), TINT2, 12, 8)] + [E((.276 * s, .038 - i * .024, .60), (.014, .012, .02), (0, 0, 0), TINT, 8, 6) for i in range(4)]
parts['arms_h'] = [(shade(join(gaunt(1)), 2), 'armR'), (shade(join(gaunt(-1)), 2), 'armL')]
def greave(s): return [loft([((.100 * s, .004, .70), .083, .088), ((.103 * s, .004, .58), .080, .086), ((.100 * s, .004, .45), .062, .064)], TINT2, 16), E((.100 * s, .032, .408), (.052, .046, .050), (0, 0, 0), TINT), E((.150 * s, .012, .41), (.014, .042, .045), (0, 0, 0), TINT2),
  loft([((.100 * s, -.006, .375), .066, .074), ((.100 * s, -.014, .29), .068, .078), ((.100 * s, -.004, .15), .042, .050), ((.100 * s, .0, .075), .050, .056)], TINT, 16), E((.100 * s, .056, .27), (.010, .02, .12), (4, 0, 0), TINT2)] + [E((.102 * s, .02 + i * .034, .045 - i * .006), (.050 - i * .003, .036, .036 - i * .004), (0, 0, 0), TINT if i % 2 else TINT2, 12, 8) for i in range(4)] + [E((.1 * s, -.035, .04), (.042, .042, .04), (0, 0, 0), TINT)]
parts['legs_h'] = [(inflate(legR, .012, -.1, .31, TINT2), 'legR'), (inflate(legL, .012, -.1, .31, TINT2), 'legL'), (inflate(legR, .009, .30, .76, MAIL), 'legR'), (inflate(legL, .009, .30, .76, MAIL), 'legL'), (shade(join(greave(1)), 2), 'legR'), (shade(join(greave(-1)), 2), 'legL')]
plume = [lock([(x, .01, 1.475), (x * 1.6, -.07, 1.56), (x * 2.4, -.17, 1.54), (x * 3, -.25 - rnd.uniform(0, .04), 1.40 + rnd.uniform(-.03, .03)), (x * 3.4, -.27, 1.27 + rnd.uniform(-.04, .04))], .034, RED) for x in (-.022, -.008, .008, .022)]
parts['head_h'] = [(shade(join([loft([((0, 0, 1.488), .010, .014), ((0, -.002, 1.478), .045, .056), ((0, 0, 1.445), .083, .100), ((0, 0, 1.39), .098, .118), ((0, .002, 1.33), .097, .120), ((0, .006, 1.275), .088, .112), ((0, .004, 1.235), .102, .118)], TINT, 22),
  E((0, 0, 1.44), (.011, .125, .066), (0, 0, 0), TINT2), E((0, .104, 1.31), (.014, .032, .085), (8, 0, 0), TINT2), loft([((0, .004, 1.392), .103, .124), ((0, .004, 1.376), .103, .124)], TINT2, 22)] + both(lambda s: E((.044 * s, .104, 1.358), (.034, .020, .0085), (0, -6 * s, -24 * s), INK, 12, 6)) + both(lambda s: E((.099 * s, 0, 1.36), (.014, .02, .02), (0, 0, 0), GOLD, 10, 6))
  + [E((s * (.034 + .017 * i), .108 - .008 * i, 1.30 - .012 * j), (.0045, .012, .0045), (0, 0, 0), INK, 6, 5) for s in (1, -1) for i in range(2) for j in range(3)] + plume), 2), 'neck')]

# ---- light gear: a jerkin, a hood, wraps and boots ------------------------------------------------------------------------
strap = [E((0, 0, 1.03), (.030, .137, .185), (0, 42, 0), LEATHER, 20, 14), loft([((0, 0, .875), .134, .106), ((0, 0, .835), .140, .112)], LEATHER, 20), E((0, .108, .855), (.022, .012, .018), (0, 0, 0), GOLD, 10, 8), E((-.10, .07, .82), (.03, .03, .035), (0, 0, 0), LEATHER, 10, 8)]
skirt = [loft([((0, 0, .855), .137, .108), ((0, -.01, .76), .178, .158), ((0, -.01, .66), .200, .176)], TINT2, 22, False)]
parts['body_l'] = [(shade(join([inflate(torso, .013, .66, 1.195, TINT)] + strap + skirt), 2.5), 'torso'), (inflate(armR, .011, .985, 1.2, TINT), 'aR'), (inflate(armL, .011, .985, 1.2, TINT), 'aL'), (shade(join([E((-.268, 0, 1.15), (.084, .092, .052), (0, -28, 0), LEATHER), E((-.292, 0, 1.112), (.072, .085, .038), (0, -36, 0), LEATHER)]), 2), 'aL')]
parts['arms_l'] = [(join([inflate(armR, .010, .68, .87, TINT)] + [loft([((.247, 0, z + .008), r, r * 1.05), ((.247, 0, z - .008), r, r * 1.05)], LEATHER, 14) for z, r in ((.84, .062), (.78, .054), (.71, .044))]), 'armR'), (join([inflate(armL, .010, .68, .87, TINT)] + [loft([((-.247, 0, z + .008), r, r * 1.05), ((-.247, 0, z - .008), r, r * 1.05)], LEATHER, 14) for z, r in ((.84, .062), (.78, .054), (.71, .044))]), 'armL')]
def boots(l, s): return [inflate(l, .010, .33, .84, TINT), inflate(l, .014, -.1, .34, LEATHER), loft([((.1 * s, -.008, .365), .070, .076), ((.1 * s, -.008, .325), .068, .074)], LEATHER, 16), E((.1 * s, .036, .41), (.044, .034, .042), (0, 0, 0), TINT2)]
parts['legs_l'] = [(join(boots(legR, 1)), 'legR'), (join(boots(legL, -1)), 'legL')]
hood = E((0, -.012, 1.352), (.108, .125, .125), (0, 0, 0), TINT, 24, 18)
keep = [p for p in hood.data.polygons if not (p.center.y > .052 and p.center.z < 1.425)]
hood2 = modify(obj([v.co.copy() for v in hood.data.vertices], [tuple(p.vertices) for p in keep], TINT), ('SOLIDIFY', dict(thickness=.014, offset=1))); bpy.data.objects.remove(hood)
parts['head_l'] = [(shade(join([hood2, lock([(0, -.10, 1.42), (0, -.16, 1.43), (0, -.21, 1.38), (0, -.225, 1.31)], .05, TINT, 8, .8), loft([((0, 0, 1.262), .098, .100), ((0, 0, 1.222), .128, .118), ((0, 0, 1.18), .165, .125)], TINT2, 20, False)]), 2.5), 'neck')]

# ---- weights and export -----------------------------------------------------------------------------------------------------
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
def weight(rule, p):
    if rule == 'torso':
        t = sm(.80, .94, p.z); n = sm(1.18, 1.24, p.z); return [('hips', (1 - t)), ('chest', t * (1 - n)), ('neck', n)]
    if rule == 'cape': t = sm(1.02, 1.17, p.z); b = 1 - sm(.62, .88, p.z); return [('chest', t), ('c1', (1 - t) * (1 - b)), ('c2', (1 - t) * b)]
    if rule in ('armR', 'armL'): s = rule[3]; f = 1 - sm(.855, .925, p.z); h = 1 - sm(.65, .69, p.z); return [('a' + s, 1 - f), ('f' + s, f * (1 - h)), ('h' + s, f * h)]
    if rule in ('legR', 'legL'): s = rule[3]; f = 1 - sm(.355, .455, p.z); return [('l' + s, 1 - f), ('k' + s, f)]
    return [(rule, 1)]
head_j, blob = {}, b''
def push(b):
    global blob
    at = len(blob); blob += b + b'\0' * (-len(b) % 4); return at
total = 0
for name, items in parts.items():
    P, N, C, I, W, T = b'', b'', b'', b'', b'', []; base = 0; keepo = []
    for o, rule in items:
        me = o.data; me.calc_loop_triangles(); col = me.color_attributes['Col'].data
        for v in me.vertices:
            P += struct.pack('<3f', v.co.x, v.co.z, -v.co.y); q = v.normal; N += struct.pack('<4b', *[int(max(-1, min(1, k)) * 127) for k in (q.x, q.z, -q.y)], 0)
            C += bytes(int(max(0, min(1, k)) * 255) for k in col[v.index].color)
            w = [q for q in weight(rule, v.co) if q[1] > .004][:4]; s = sum(q[1] for q in w); b = [round(q[1] / s * 255) for q in w]; b[0] += 255 - sum(b)
            I += bytes([BONES.index(q[0]) for q in w] + [0] * (4 - len(w))); W += bytes(b + [0] * (4 - len(b)))
        T += [base + i for t in me.loop_triangles for i in t.vertices]; base += len(me.vertices); o.name = name + '_' + rule; keepo.append(o)
        g = {}
        for v in me.vertices:
            for b, w in weight(rule, v.co): g.setdefault(b, o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([v.index], w, 'REPLACE')
        mt = bpy.data.materials.get('Paint') or bpy.data.materials.new('Paint'); me.materials.append(mt); me.shade_smooth()
    assert base < 65536
    head_j[name] = dict(v=base, i=len(T), pos=push(P), nor=push(N), col=push(C), si=push(I), sw=push(W), idx=push(struct.pack(f'<{len(T)}H', *T))); total += len(T) // 3
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    for o in keepo: bpy.context.scene.collection.objects.unlink(o); c.objects.link(o)
    print(name, base, 'verts', len(T) // 3, 'tris')
mt = bpy.data.materials['Paint']; mt.use_nodes = True; nt = mt.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
j = json.dumps(dict(bones=BONES, parts=head_j), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
os.makedirs(os.path.join(ROOT, 'mp', 'assets'), exist_ok=True)
open(os.path.join(ROOT, 'mp', 'assets', 'hero.bin'), 'wb').write(struct.pack('<I', len(j)) + j + blob)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'hero.blend'), compress=True)
print('total', total, 'tris', len(blob) // 1024, 'KB')
