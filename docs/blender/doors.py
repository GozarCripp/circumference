"""Carves the frames round the doors between dungeon floors, one for each kind of land, the way hero.py sculpts the hero.
Run:   pip install bpy ; python docs/blender/doors.py
Makes: mp/assets/doors.bin   what mp/src/render3d/dungeon3d.js loads
Axes: x along the wall, y out of the wall towards you, z up; the opening is 0.76 wide and 1.96 high. Colour alpha .5 = metal that shines, 1 = glows."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
rnd = random.Random(5)
def M(c): return (*c[:3], .5)
AU, STEELY, IRONY, BRASSY = M((.72, .46, .12)), M((.46, .48, .53)), M((.17, .17, .20)), M((.62, .40, .12))
KOHL = (.03, .025, .03, 0)
def cat(*q): return [x for o in q for x in (cat(*o) if isinstance(o, list) else [o])]
def tint(c, k): return (c[0] * k, c[1] * k, c[2] * k, c[3])
def slab(c, s, col, b=.02, rot=(0, 0, 0)):
    """A block, middle c and full size s, its edges cut off by b."""
    x, y, z = (q / 2 for q in s); b = min(b, x * .6, y * .6, z * .6); R = Euler([math.radians(q) for q in rot]).to_matrix(); v = []; f = []
    for d, (X, Y) in ((-z, (x - b, y - b)), (-z + b, (x, y)), (z - b, (x, y)), (z, (x - b, y - b))):
        for p, q in ((-X + b, -Y), (X - b, -Y), (X, -Y + b), (X, Y - b), (X - b, Y), (-X + b, Y), (-X, Y - b), (-X, -Y + b)): v.append(R @ Vector((p, q, d)) + Vector(c))
    for i in range(3): f += [(i * 8 + j, i * 8 + (j + 1) % 8, i * 8 + 8 + (j + 1) % 8, i * 8 + 8 + j) for j in range(8)]
    return obj(v, f + [tuple(reversed(range(8))), tuple(range(24, 32))], col)
def solid(pts, y0, y1, col):
    """A flat shape (x, z) standing out from y0 to y1; any outline."""
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0: pts = pts[::-1]
    n = len(pts); return obj([(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts], [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(j, n + j, n + (j + 1) % n, (j + 1) % n) for j in range(n)], col)
def tube(pts, r, col, u=6, r2=None):
    """A bar bent along points."""
    vs = []; n = len(pts); r2 = r if r2 is None else r2
    for i, p in enumerate(pts):
        d = (Vector(pts[min(i + 1, n - 1)]) - Vector(pts[max(i - 1, 0)])).normalized(); s = d.cross(Vector((.13, .97, .21))).normalized(); t = d.cross(s); k = r + (r2 - r) * i / (n - 1)
        vs += [Vector(p) + (s * math.cos(2 * math.pi * j / u) + t * math.sin(2 * math.pi * j / u)) * k for j in range(u)]
    return obj(vs, [(i * u + j, i * u + (j + 1) % u, i * u + u + (j + 1) % u, i * u + u + j) for i in range(n - 1) for j in range(u)] + [tuple(reversed(range(u))), tuple(range((n - 1) * u, n * u))], col)
def ring(c, r, t, col, n=20, a0=0, a1=2 * math.pi): return tube([(c[0] + r * math.cos(a0 + (a1 - a0) * i / n), c[1], c[2] + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)], t, col)
def ball(c, r, col, u=12): return ell(c, r if isinstance(r, tuple) else (r, r, r), (0, 0, 0), col, u, max(6, u - 4))
def rock(c, r, col, seed, squash=(1, 1, 1)):
    """A broken lump: a ball with flat cuts taken off it."""
    q = random.Random(seed); o = ell((0, 0, 0), (1, 1, 1), (0, 0, 0), col, 14, 9); cuts = [(Vector((q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))).normalized(), q.uniform(.55, .85)) for _ in range(11)]
    for v in o.data.vertices:
        for n, d in cuts:
            e = v.co.dot(n)
            if e > d: v.co -= n * (e - d)
    k = [q.uniform(.75, 1.1) for _ in o.data.vertices]
    for v, d, g in zip(o.data.vertices, o.data.color_attributes['Col'].data, k): d.color = (col[0] * g, col[1] * g, col[2] * g, col[3]); v.co = Vector((v.co.x * r * squash[0], v.co.y * r * squash[1], v.co.z * r * squash[2])) + Vector(c)
    return o
def rough(parts, vox, tris, amount, seed=0, smooth=1):
    """Hewn stone: melted into one piece, then chipped."""
    o = melt(parts, vox, tris * 4, smooth, .5)
    for v in o.data.vertices: p = v.co * 9; k = math.sin(p.x * 1.7 + 3 * math.sin(p.z + seed)) * math.sin(p.z * 2.3 + 2 * math.sin(p.x * .8 + seed)) * math.sin(p.y * 2 + p.z); v.co += v.normal * amount * k
    return modify(o, ('DECIMATE', dict(ratio=min(1, tris / (len(o.data.polygons) * 2 or 1)))))
def move(o, d, s=1, spin=0):
    R = Euler((0, 0, math.radians(spin))).to_matrix(); return reshape(o, lambda p: R @ (p * s) + Vector(d))
def skull(c, s, bone, turn=0, tilt=0):
    """A skull with its sockets, nose and teeth."""
    o = sculpt([(1.10, .05, -.02, -.22), (1.07, .20, .14, -.38), (1.01, .34, .29, -.50), (.90, .46, .42, -.61), (.70, .53, .48, -.66), (.52, .50, .46, -.60), (.38, .43, .47, -.42), (.26, .36, .47, -.22), (.12, .30, .45, -.08), (0, .27, .42, -.02), (-.10, .23, .38, .02), (-.17, .12, .28, .05)],
      [(.21, .50, .145, .115, -.34), (-.21, .50, .145, .115, -.34), (0, .32, .055, .085, -.17), (.20, .635, .16, .045, .07), (-.20, .635, .16, .045, .07), (.33, .36, .10, .07, .07), (-.33, .36, .10, .07, .07), (.33, .16, .08, .10, -.10), (-.33, .16, .08, .10, -.10)], bone, *((44, 40) if s > .4 else (26, 26)))
    paint(o, lambda p, q: tuple(k * (1 - .93 * max(math.exp(-(((abs(p.x) - .20) / .145) ** 4 + ((p.z - .50) / .118) ** 4)), math.exp(-((p.x / .05) ** 4 + ((p.z - .32) / .075) ** 4)), .8 * math.exp(-((p.z - .055) / .016) ** 2 - (p.x / .25) ** 6)) * (p.y > 0)) for k in q[:3]) + (q[3],))
    teeth = [slab((x * .062, .44 - abs(x) * .012, z), (.052, .05, .085), AU if (x, z) in ((1.5, .1), (-.5, .01)) else tint(bone, 1.25), .012) for x in (-2.5, -1.5, -.5, .5, 1.5, 2.5) for z in (.1, .01)]
    o = join([shade(o, 2, .5)] + teeth); R = Euler((math.radians(tilt), 0, math.radians(turn))).to_matrix(); return reshape(o, lambda p: R @ (p * s) + Vector(c))
def sides(f): return cat(f(1), f(-1))

W = {}
# ---- 0 jungle: the jaguar of the Aztecs. The door is its mouth; feathers behind, stepped stone and paws below -----------------------------------
STONE, JADE, TURQ, CLAY, PELT = (.40, .37, .28, 0), (.07, .33, .20, 0), (.05, .40, .42, 0), (.50, .11, .06, 0), (.62, .36, .10, 0)
def feather(a, L, col, w=.085, y=.05):
    d = Vector((math.sin(a), 0, math.cos(a))); s = Vector((d.z, 0, -d.x)); o = Vector((0, 0, 2.42)); P = lambda k, e: tuple(o + d * L * k + s * w * e)
    F = lambda pts, y0, y1, c: solid([(p[0], p[2]) for p in pts], y0, y1, c)
    return [F([P(.3, -.4), P(.3, .4), P(.72, .95), P(.93, .75), P(1, 0), P(.93, -.75), P(.72, -.95)], y, y + .035, col), F([P(.70, 0), P(.80, .52), P(.92, 0), P(.80, -.52)], y + .03, y + .055, AU), F([P(.3, -.06), P(.3, .06), P(.74, .05), P(.74, -.05)], y + .03, y + .05, tint(col, .45))]
def post(s):
    o = [slab((s * .64, .15, .98), (.40, .30, 1.96), STONE, .03), slab((s * .66, .20, .16), (.50, .40, .32), tint(STONE, .85), .03), slab((s * .67, .19, 1.86), (.54, .38, .16), tint(STONE, 1.1), .03), slab((s * .67, .17, 1.70), (.47, .34, .10), CLAY, .02)]
    for z in (.62, 1.06, 1.50):                                # the stepped spiral of the temples
        for x, zz, w, h in ((0, -.14, .30, .045), (.13, -.03, .045, .24), (.0, .085, .28, .045), (-.115, .02, .045, .13), (-.04, -.03, .14, .045)): o.append(slab((s * (.64 + x), .315, z + zz), (w, .05, h), TURQ if z != 1.06 else CLAY, .01))
    o += [slab((s * .64, .31, z), (.40, .03, .025), AU, .005) for z in (.40, .84, 1.28)]
    paw = melt([ell((s * .64, .40, .10), (.17, .20, .11))] + [ell((s * .64 + x, .56, .065), (.047, .075, .062)) for x in (-.115, -.038, .038, .115)] + [ell((s * .64, .28, .24), (.13, .13, .20))], .012, 700, 5)
    paint(paw, lambda p, q: tuple(k * (.25 if math.sin(p.x * 46 + 1) * math.sin(p.z * 40) * math.sin(p.y * 30) > .32 else 1) for k in PELT[:3]) + (0,))
    return o + [paw] + [tube([(s * .64 + x, .615, .08), (s * .64 + x, .665, .055), (s * .64 + x, .685, .012)], .017, (.7, .64, .48, 0), 5, .004) for x in (-.115, -.038, .038, .115)]
head = [ell((0, .20, 2.42), (.40, .28, .33)), ell((0, .44, 2.24), (.235, .29, .155)), ell((0, .54, 2.29), (.095, .24, .095)), ell((0, .33, 2.48), (.12, .24, .12))] \
  + both(lambda s: ell((s * .13, .60, 2.19), (.13, .14, .105))) + both(lambda s: ell((s * .29, .30, 2.28), (.14, .16, .15))) + both(lambda s: ell((s * .18, .42, 2.525), (.14, .10, .05), (0, -s * 22, 0))) + both(lambda s: ell((s * .31, .14, 2.71), (.115, .06, .13), (0, s * 18, 0)))
head = melt(head, .011, 6500, 4, .5)
def rosette(p, q):
    if p.z < 2.13 or (p.y > .60 and p.z < 2.25): return (.60, .50, .34, 0) if p.z < 2.24 else q
    u, v = p.x * 9.5, (p.z + p.y * .7) * 9.5; i, j = round(u), round(v + .5 * (round(u) % 2)); d = math.hypot(u - i, v + .5 * (i % 2) - j); near = math.exp(-((abs(p.x) - .17) / .1) ** 2 - ((p.z - 2.42) / .07) ** 2)
    if near > .6 or p.y > .70: return tuple(k * .9 for k in PELT[:3]) + (0,)
    s = q[0] / SKIN[0]; return tuple(k * s * (.12 if .24 < d < .42 else .75 if d <= .24 else 1.05) for k in PELT[:3]) + (0,)
head = paint(head, rosette)
face = both(lambda s: ball((s * .165, .455, 2.435), (.066, .05, .044), (.03, .02, .02, 0))) + both(lambda s: ball((s * .165, .472, 2.435), (.053, .046, .036), (1, .62, .06, 1))) + both(lambda s: ball((s * .165, .512, 2.435), (.012, .012, .032), (.01, .01, .01, 0), 8)) \
  + [ell((0, .785, 2.315), (.075, .04, .045), (0, 0, 0), (.12, .04, .035, 0), 12, 8)] + both(lambda s: tube([(s * .15, .62, 2.13), (s * .155, .655, 1.98), (s * .145, .645, 1.80)], .042, (.80, .74, .56, 0), 8, .005)) \
  + [tube([(x, .68 - abs(x) * .4, 2.12), (x, .69 - abs(x) * .4, 2.045)], .02, (.80, .74, .56, 0), 6, .006) for x in (-.075, -.025, .025, .075)] + both(lambda s: ell((s * .315, .185, 2.70), (.065, .035, .08), (0, s * 18, 0), CLAY, 10, 8)) \
  + [slab((0, .30, 2.79), (.50, .22, .09), AU, .02), ball((0, .43, 2.79), (.07, .04, .07), JADE)] + both(lambda s: ball((s * .17, .42, 2.79), .038, TURQ)) + both(lambda s: ring((s * .47, .24, 2.30), .085, .028, JADE, 14))
plume = cat(*[feather(i / 6 * 1.42, .92 if i % 2 else 1.0 - .1 * (abs(i) == 6), [JADE, CLAY, TURQ][abs(i) % 3], .095, .05 if i % 2 else .09) for i in range(-6, 7)])
W['0'] = cat(sides(post), [slab((0, .13, 2.07), (1.86, .26, .20), STONE, .03), slab((0, .25, 2.07), (1.80, .04, .06), CLAY, .01)], [slab((x, .27, 2.07), (.07, .05, .13), TURQ, .01) for x in (-.80, -.62, -.44, .44, .62, .80)], plume, [head], face)

# ---- 1 swamp: green bronze gone to verdigris. A great toad over the door lets slime run down round it, frogs sit about, a salamander climbs a post ------------
BRONZE, TOAD, BELLY, SLIME, NEWT = (.125, .172, .125, 0), (.17, .22, .10, 0), (.40, .40, .25, 0), (.115, .20, .04, .25), (.075, .085, .06, 0)
def frog(c, k, turn=0, tris=1500, mouth=False):
    """Squatting, throat out, eyes on top. mouth: wide open."""
    b = [ell((0, -.02, .17), (.20, .19, .17), (-18, 0, 0)), ell((0, .13, .27), (.18, .15, .105)), ell((0, .15, .17), (.14, .11, .10))] + both(lambda s: ell((s * .11, .13, .365), (.062, .062, .058)))
    b += both(lambda s: ell((s * .20, -.03, .11), (.085, .16, .10), (0, 0, s * 18))) + both(lambda s: ell((s * .23, .10, .03), (.055, .13, .03), (0, 0, -s * 20))) + both(lambda s: ell((s * .125, .19, .09), (.035, .035, .10))) + both(lambda s: ell((s * .14, .25, .02), (.055, .06, .02)))
    b += [ell((s * (.14 + a * .038), .30, .014), (.013, .035, .011), (0, 0, -a * 22)) for s in (1, -1) for a in (-1, 0, 1)] + [ell((s * (.23 + a * .035), .225, .016), (.013, .045, .012), (0, 0, -a * 20)) for s in (1, -1) for a in (-1, 0, 1)]
    r = random.Random(3); o = melt(b, .010, tris, 3, .5); warts = [(r.uniform(-.2, .2), r.uniform(-.2, .1), r.uniform(.1, .36), r.uniform(.016, .03)) for _ in range(26)]
    def skin(p, q):
        s = q[0] / SKIN[0]; pale = max(0, min(1, (p.y - .15) / .05)) * max(0, min(1, (.245 - p.z) / .03)) * (abs(p.x) < .13); spot = any((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < (w * 1.5) ** 2 for x, y, z, w in warts)
        return tuple((a * (.45 if spot else 1) * (1 - pale) + d * pale) * s for a, d in zip(TOAD[:3], BELLY[:3])) + (0,)
    paint(o, skin); lip = [(.172 * math.sin(a), .115 + .158 * math.cos(a), .258 + .020 * abs(math.sin(a)) ** 2) for a in [-1.35 + 2.7 * i / 12 for i in range(13)]]
    out = [o, tube(lip, .009, tint(TOAD, .25), 5)] + both(lambda s: ball((s * .118, .158, .375), (.047, .044, .044), (.52, .36, .05, 0), 14)) + both(lambda s: ell((s * .121, .196, .376), (.026, .010, .009), (0, 0, 0), KOHL, 10, 6))
    if mouth: out += [ell((0, .235, .235), (.125, .055, .040), (0, 0, 0), (.03, .012, .012, 0), 18, 8)]
    return [move(q, c, k, turn) for q in out]
def column(s):
    x = s * .66; o = [loft([((x, .16, z), r, r * .8) for z, r in ((2.0, .27), (1.93, .29), (1.86, .24), (1.80, .19), (1.2, .175), (.55, .185), (.32, .20), (.26, .27), (.10, .30), (0, .31))], BRONZE, 20)]
    o += [tube([(x + .205 * math.cos(a + t * 5.2), .16 + .165 * math.sin(a + t * 5.2), .30 + 1.5 * t) for t in [i / 22 for i in range(23)]], .022, tint(BRONZE, 1.35), 6) for a in (0, math.pi)]                              # ropes of root wound round it
    return [paint(shade(q, 3, .5), lambda p, c: tuple(k * (1 + .7 * max(0, math.sin(p.z * 7 + p.x * 9) * math.sin(p.x * 23 + p.z * 13))) for k in (c[0] * .85, c[1] * 1.05, c[2] * 1.05)) + (0,)) for q in o]
def drip(x, y, z0, L, r): return [ell((x, y, z0 - L * t), (r * (1 - .62 * t),) * 2 + (L * .16,)) for t in [i / 7 for i in range(8)]] + [ell((x, y, z0 - L), (r * .78, r * .78, r * 1.15))]
r1 = random.Random(8); runs = [(x, (.40 if abs(x) > .4 else .335) + r1.uniform(-.01, .02), 2.20, L, r) for x, L, r in ((-.86, .62, .055), (-.70, .40, .06), (-.52, .95, .06), (-.43, .78, .05), (-.27, .27, .045), (-.12, .42, .055), (.05, .30, .045), (.20, .36, .055), (.34, .22, .04), (.45, .66, .05), (.60, .35, .05), (.74, .75, .065), (.88, .42, .05))]
slime = melt(sum([drip(*q) for q in runs], []) + [ell((x, .29, 2.23), (.16, .13, .075)) for x in [-.88 + i * .16 for i in range(12)]] + [ell((x, .27, 2.27), (.13, .13, .05)) for x in (-.6, -.3, 0, .3, .6)] + [ell((q * .07, .40, 2.36), (.085, .05, .13)) for q in (-1, 0, 1)] + [ell((0, .41, 2.26), (.15, .06, .09))], .014, 3400, 5, .7)
pools = [melt([ell((s * .70, .42, .015), (.34, .26, .035)), ell((s * .95, .52, .01), (.17, .14, .03)), ell((s * .55, .60, .01), (.14, .11, .028)), ell((s * .78, .34, .06), (.12, .08, .09))], .014, 500, 3, .8) for s in (1, -1)]
for o in [slime] + pools: paint(o, lambda p, q: tuple(k * (.55 + .5 * q[0] / SKIN[0]) for k in SLIME[:3]) + (SLIME[3],))
def newt(m):
    """A salamander going up a post (m: 1 or -1, which one)."""
    climb = [(m * (.66 + .235 * math.cos(a)), .17 + .25 * math.sin(a), z) for a, z in [(-.25, .42), (.15, .52), (.6, .62), (1.05, .73), (1.45, .86), (1.72, 1.00), (1.75, 1.14), (1.58, 1.28), (1.42, 1.42), (1.45, 1.54)]]
    fat = [.012, .022, .034, .046, .058, .068, .070, .060, .052, .062]
    def along(t): i = min(len(climb) - 2, int(t)); f = t - i; return Vector(climb[i]).lerp(Vector(climb[i + 1]), f), fat[i] + (fat[i + 1] - fat[i]) * f
    n = [ell(tuple(along(t)[0]), (along(t)[1],) * 3) for t in [i / 6 for i in range(55)]] + [ell((m * .685, .425, 1.59), (.072, .042, .062))]
    for t, w in ((4.9, 1), (7.4, 1)):                              # four legs, splayed on the bronze
        p, _ = along(t)
        for s in (1, -1): n += [ell((p.x + s * .075, p.y - .012, p.z + .02), (.052, .024, .022), (0, -s * 24, 0)), ell((p.x + s * .125, p.y - .035, p.z + .06), (.021, .021, .042))] + [ell((p.x + s * (.13 + a * .022), p.y - .035, p.z + .105 - abs(a) * .012), (.008, .010, .022), (0, a * 22, 0)) for a in (-1, 0, 1)]
    n = melt(n, .008, 2600, 3, .6); blots = [(along(t)[0] + Vector((q * .028, .045, 0)), .023) for t, q in ((2.4, 1), (3.2, -1), (4, 1), (4.7, -1), (5.4, 1), (6.1, -1), (6.8, 1), (7.6, -1), (8.4, 1))] + [(Vector((m * .70, .465, 1.61)), .016), (Vector((m * .655, .462, 1.57)), .016)]
    paint(n, lambda p, q: ((.55, .30, .035, 0) if any((p - b).length < w * 1.35 for b, w in blots) else tuple(k * q[0] / SKIN[0] * 1.1 for k in NEWT[:3]) + (0,)))
    return [n] + both(lambda e: ball((m * .685 + e * .047, .455, 1.612), .014, KOHL, 8))
W['1'] = cat(sides(column), [shade(q, 3, .5) for q in (slab((0, .14, 2.08), (1.96, .34, .20), BRONZE, .04), slab((0, .13, 2.24), (2.06, .38, .13), tint(BRONZE, 1.3), .04))], [ball((x, .33, 2.08), (.045, .03, .045), tint(BRONZE, 1.5), 10) for x in (-.36, 0, .36)],
  frog((0, .10, 2.27), 1.45, 0, 3600, True), frog((-.70, .16, 2.29), .72, 18), frog((.76, .15, 2.29), .55, -24), frog((-.82, .50, .02), .62, 28), [slime], pools, sides(newt))      # one on each post: a torch hangs beside one of them

# ---- 2 castle: a zweihander on either side, pommel down, blade up, and a flat-topped great helm over the door -------------------------------------
ASHLAR = (.27, .27, .29, 0)
def zwei():
    b = open(os.path.join(ROOT, 'mp', 'assets', 'weapons.bin'), 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n])['parts']['Ultra Greatsword']; at = lambda k: 4 + n + h[k]
    P = struct.unpack_from(f"<{h['v'] * 3}f", b, at('pos')); C = struct.unpack_from(f"<{h['v'] * 4}B", b, at('col')); T = struct.unpack_from(f"<{h['i']}H", b, at('idx'))
    o = obj([(P[i * 3 + 2], P[i * 3], P[i * 3 + 1]) for i in range(h['v'])], [T[i:i + 3] for i in range(0, h['i'], 3)], STEELY)
    for i, d in enumerate(o.data.color_attributes['Col'].data): d.color = (*(k / 255 for k in C[i * 4:i * 4 + 3]), .5 if C[i * 4 + 3] > 99 else 0)
    return o
def guard(s):
    o = [slab((s * .66, .09, z + .245), (.50 - .04 * (i % 2), .18 + .03 * (i % 2), .47), tint(ASHLAR, .9 + .2 * rnd.random()), .025) for i, z in enumerate((0, .49, .98, 1.47))]
    o += [slab((s * .66, .24, .09), (.60, .48, .18), tint(ASHLAR, 1.2), .03), slab((s * .66, .16, 2.09), (.62, .32, .24), tint(ASHLAR, 1.25), .03)] + [slab((s * .66, .30, z), (.17, .24, .05), IRONY, .015) for z in (.98, 1.72)]
    return o + [move(zwei(), (s * .66, .42, .18 + .373 * 1.36), 1.36)]
def helm(c, k):
    w = lambda z: 1 if z > .02 else 1 + .1 * -z                # straight sided, coming to a ridge in front
    def ringat(z, r, col): return [(math.cos(a) * .26 * r, (math.sin(a) * .30 + .035 * max(0, math.sin(a)) ** 6) * r, z) for a in [2 * math.pi * j / 40 for j in range(40)]]
    zs = [(.66, .90), (.655, .955), (.64, .97), (.36, 1.0), (.345, 1.0), (.10, 1.03), (-.02, 1.05), (-.10, 1.04)]; vs = [p for z, r in zs for p in ringat(z, r, 0)]
    o = [obj(vs, [(i * 40 + j, (i + 1) * 40 + j, (i + 1) * 40 + (j + 1) % 40, i * 40 + (j + 1) % 40) for i in range(len(zs) - 1) for j in range(40)] + [tuple(range(40))], M((.27, .29, .34)))]
    front = lambda x, z, e=0: math.sqrt(max(0, 1 - (x / .265) ** 2)) * .30 * (1.0 if z > .3 else 1.03) + .035 * max(0, math.sqrt(max(0, 1 - (x / .265) ** 2))) ** 6 + e
    strip = lambda pts, h, col, e: tube([(x, front(x, z, e), z) for x, z in pts], h, col, 6)
    DARK = (.006, .006, .008, 0)
    for s in (1, -1): o += [strip([(s * (.035 + i * .03), .385) for i in range(7)], .017, DARK, .001)]                                 # the sights
    o += [strip([(-.24 + i * .04, z) for i in range(13)], .011, BRASSY, .004) for z in (.425, .345)] + [slab((0, front(0, z), z), (.05, .035, h), BRASSY, .01) for z, h in ((.27, .72),)]
    o += [ball((s * (.07 + .038 * (i % 4) + .019 * (i // 4 % 2)), front(.07 + .038 * (i % 4) + .019 * (i // 4 % 2), .2), .23 - .052 * (i // 4)), .0105, DARK, 7) for s in (1, -1) for i in range(16)]                        # breaths
    o += [ball((.262 * .97 * math.cos(a), .30 * .97 * math.sin(a), .60), .013, BRASSY, 7) for a in [math.pi * i / 9 for i in range(10)]]
    return [move(q, c, k) for q in o]
W['2'] = cat(sides(guard), [slab((x, .11, 2.09), (.255, .24, .25), tint(ASHLAR, .95 + .25 * rnd.random()), .02) for x in (-.26, 0, .26)], [slab((0, .14, 2.27), (2.0, .34, .10), tint(ASHLAR, 1.3), .025), slab((0, .17, 2.36), (.74, .40, .10), tint(ASHLAR, 1.1), .02)], helm((0, .27, 2.49), 1.12))

# ---- 3 mountains: old deep halls. Great angular stonework, still rough from the chisel, and the hill coming down through one shoulder of it -----------------
GRANITE = (.235, .25, .275, 0)
def pier(s):
    blocks = [slab((s * .68, .17, .20), (.62, .42, .42), GRANITE, .05), slab((s * .67, .13, 1.05), (.50, .30, 1.40), GRANITE, .06), slab((s * .69, .18, 1.86), (.60, .42, .34), GRANITE, .05)] + [slab((s * .67, .26, z), (.24, .10, .24), GRANITE, .02, (0, 45, 0)) for z in (.72, 1.08, 1.44)]
    return [rough(blocks, .016, 1500, .012, s)]
lintel = rough([solid([(-.98, 2.0), (.98, 2.0), (.98, 2.26), (.70, 2.50), (.34, 2.62), (0, 2.86), (-.34, 2.62), (-.70, 2.50), (-.98, 2.26)], 0, .30, GRANITE), solid([(-.42, 1.97), (.42, 1.97), (.30, 2.42), (0, 2.66), (-.30, 2.42)], .1, .42, GRANITE)], .018, 1800, .014, 4)
cut = tint(GRANITE, .30)
runes = [tube(p, .013, cut, 5) for p in ([(-.24, .425, 2.07), (-.17, .425, 2.36), (0, .425, 2.52), (.17, .425, 2.36), (.24, .425, 2.07)], [(-.13, .43, 2.10), (0, .43, 2.24), (.13, .43, 2.10)], [(-.13, .43, 2.24), (0, .43, 2.38), (.13, .43, 2.24)], [(0, .43, 2.10), (0, .43, 2.36)])] + sides(lambda s: [tube([(s * .50, .305, 2.10), (s * .62, .305, 2.24), (s * .74, .305, 2.10), (s * .86, .305, 2.24)], .014, cut, 5)])
slide = [rock((x, y, z), r, tint(GRANITE, .8 + .5 * rnd.random()), i, (1.1, 1, .85)) for i, (x, y, z, r) in enumerate([(.82, .20, 2.52, .27), (.52, .17, 2.68, .19), (1.02, .24, 2.24, .20), (.70, .32, 2.38, .13), (.30, .22, 2.78, .10), (.72, .14, 2.80, .12), (1.06, .30, .20, .27), (1.02, .22, .52, .20), (.92, .52, .13, .19), (.70, .62, .07, .10), (1.16, .60, .10, .14),
  (-.98, .42, .13, .19), (-1.08, .26, .30, .20), (-.74, .56, .07, .10), (-.86, .20, 2.46, .13), (-1.10, .56, .06, .09), (.52, .66, .04, .06), (.84, .78, .05, .07)])]
W['3'] = cat(sides(pier), [lintel], runes, slide)

# ---- 4 desert: Ramses on one side and Horus on the other, the Eye of Ra in a winged sun, and a sphinx lying along the top ------------------------
SAND, LAPIS, REDS = (.58, .42, .23, 0), (.035, .10, .36, 0), (.50, .11, .05, 0)
def nemes(c, k, small=False):
    """A pharaoh's head: striped cloth, gold face, false beard, cobra."""
    cloth = melt([ell((0, -.02, .20), (.185, .17, .15))] + both(lambda s: ell((s * .165, .02, .06), (.075, .09, .20), (0, -s * 14, 0))) + both(lambda s: ell((s * .125, .085, -.13), (.055, .05, .15))) + [ell((0, -.07, .02), (.15, .09, .20))], .010, 4200, 2, .8)
    paint(cloth, lambda p, q: LAPIS if math.sin((p.z + abs(p.x) * .55) * 78) > .1 else AU)
    f = sculpt([(.27, .05, .05, -.05), (.24, .10, .10, -.08), (.18, .118, .128, -.08), (.10, .115, .130, -.08), (.03, .10, .122, -.07), (-.03, .075, .110, -.05), (-.075, .04, .085, -.02)], [(0, .085, .017, .05, .034), (.045, .115, .026, .014, -.012), (-.045, .115, .026, .014, -.012), (.045, .145, .035, .010, .010), (-.045, .145, .035, .010, .010), (0, .018, .034, .010, .012), (0, .035, .028, .004, -.006)], AU, 36, 30)
    o = [cloth, shade(f, 3, .55), tube([(0, .095, -.06), (0, .115, -.13), (0, .135, -.21)], .024, LAPIS, 8, .032), slab((0, .06, .225), (.25, .17, .035), AU, .01), tube([(0, .145, .22), (0, .19, .25), (0, .185, .30), (0, .20, .345)], .02, AU, 7, .028)]
    for s in (1, -1): o += [ell((s * .046, .121, .113), (.021, .010, .0085), (0, s * 4, -s * 12), (.75, .72, .62, 0), 10, 6), ball((s * .045, .131, .113), .0075, KOHL, 7), tube([(s * .018, .133, .112), (s * .046, .136, .126), (s * .078, .115, .112), (s * .105, .085, .108)], .0045, KOHL, 5)]
    return [move(q, c, k) for q in o]
def horus(c, k):
    h = melt([ell((0, 0, .16), (.125, .14, .135)), ell((0, .08, .13), (.075, .09, .075)), ell((0, -.02, -.02), (.12, .11, .16))], .011, 900, 4, .7)
    paint(h, lambda p, q: LAPIS if p.z < .02 and math.sin(p.z * 110) > 0 else AU if p.z < .02 else (.50, .36, .20, 0) if p.z > .15 else (.72, .64, .48, 0))
    o = [h, tube([(0, .11, .165), (0, .20, .165), (0, .265, .125), (0, .27, .045)], .058, (.10, .09, .10, 0), 10, .006), slab((0, 0, .31), (.17, .17, .05), AU, .015), tube([(0, 0, .31), (0, 0, .37)], .085, REDS, 12, .10), tube([(0, 0, .33), (0, 0, .42), (0, 0, .47)], .06, (.75, .70, .58, 0), 12, .035)]
    for s in (1, -1): o += [ball((s * .088, .095, .175), (.02, .026, .026), (1, .60, .08, 1)), ball((s * .098, .108, .175), .012, KOHL, 7), tube([(s * .085, .118, .165), (s * .092, .11, .10), (s * .07, .10, .055)], .008, KOHL, 5), tube([(s * .10, .08, .175), (s * .122, .02, .18), (s * .115, -.04, .17)], .007, KOHL, 5)]
    return [move(q, c, k) for q in o]
def statue(s):
    o = [slab((s * .66, .17, .13), (.58, .40, .26), tint(SAND, .85), .025), slab((s * .66, .07, 1.05), (.52, .14, 1.90), SAND, .02), slab((s * .66, .385, .13), (.46, .03, .14), LAPIS, .008)] + [slab((s * .66 + x, .405, .13), (.05, .02, .09), AU, .008) for x in (-.16, -.05, .06, .17)]
    body = melt([ell((s * .66, .20, 1.16), (.19, .115, .17)), ell((s * .66, .20, .92), (.135, .10, .22)), ell((s * .66, .20, .62), (.15, .115, .24))] + both(lambda q: ell((s * .66 + q * .19, .19, 1.22), (.07, .08, .075))) + both(lambda q: ell((s * .66 + q * .07, .21, .42), (.065, .085, .24))) + both(lambda q: ell((s * .66 + q * .07, .29, .275), (.055, .11, .04)))
      + both(lambda q: ell((s * .66 + q * .205, .22, 1.05), (.048, .055, .15), (0, q * 8, 0))) + both(lambda q: ell((s * .66 + q * .11, .29, .985), (.12, .048, .045), (0, q * 28, 0))), .012, 3200, 3, .6)
    paint(body, lambda p, q: (LAPIS if math.sin(p.z * 60) > .2 else AU) if 1.17 < p.z < 1.30 and p.y > .2 else AU if .80 < p.z < .85 else (.72, .66, .52, 0) if .46 < p.z < .80 else tuple(k * q[0] / SKIN[0] for k in SAND[:3]) + (0,))
    x = s * .66; crook = [tube([(x + .06, .345, .90), (x - .10, .345, 1.22), (x - .13, .345, 1.30), (x - .19, .345, 1.31), (x - .205, .345, 1.25)], .014, AU, 6), tube([(x - .06, .355, .90), (x + .10, .355, 1.24), (x + .20, .345, 1.16)], .014, LAPIS, 6)]
    return cat(o, [body], crook, nemes((x, .20, 1.47), 1.05) if s < 0 else horus((x, .20, 1.44), 1.05))
eye = lambda: [ell((0, .315, 2.345), (.125, .03, .062), (0, 0, 0), (.80, .74, .60, 0), 16, 8), ball((0, .338, 2.35), (.05, .02, .052), (1, .50, .06, 1)), ball((0, .355, 2.35), (.02, .012, .022), KOHL, 8), tube([(-.15, .335, 2.335), (-.07, .345, 2.41), (.05, .345, 2.415), (.16, .33, 2.35)], .013, KOHL, 6), tube([(-.15, .335, 2.335), (-.05, .345, 2.285), (.07, .345, 2.29), (.16, .33, 2.35)], .011, KOHL, 6),
  tube([(-.17, .325, 2.42), (-.06, .335, 2.475), (.07, .335, 2.47), (.18, .32, 2.40)], .014, KOHL, 6), tube([(.02, .34, 2.285), (.035, .335, 2.20), (.02, .33, 2.16)], .012, KOHL, 6), tube([(-.05, .34, 2.285), (-.10, .335, 2.215), (-.165, .325, 2.19), (-.185, .325, 2.225), (-.155, .33, 2.24)], .010, KOHL, 6)]
wing = lambda s: [solid([(s * (.20 + .075 * i), 2.40 - .012 * i - .035 * j), (s * (.275 + .075 * i), 2.395 - .012 * i - .035 * j), (s * (.285 + .080 * i), 2.21 + .012 * i - .035 * j), (s * (.215 + .078 * i), 2.19 + .012 * i - .035 * j)], .10 + .03 * (2 - j), .15 + .03 * (2 - j), [(LAPIS, TURQ), (REDS, AU), (TURQ, LAPIS)][j][i % 2]) for j in (0, 1, 2) for i in range(9)] + [tube([(s * .16, .24, 2.44), (s * .5, .23, 2.41), (s * .92, .19, 2.31)], .03, AU, 7, .015)]
lion = melt([ell((0, -.02, 2.70), (.17, .13, .115)), ell((0, .13, 2.72), (.12, .13, .13))] + both(lambda s: ell((s * .12, .22, 2.62), (.05, .20, .045))) + both(lambda s: ell((s * .12, .40, 2.615), (.055, .05, .042))) + both(lambda s: ell((s * .19, -.06, 2.66), (.07, .13, .085))), .012, 1300, 3, .6)
paint(lion, lambda p, q: tuple(k * q[0] / SKIN[0] for k in SAND[:3]) + (0,))
W['4'] = cat(statue(-1), statue(1), [slab((0, .10, 2.10), (1.88, .22, .26), SAND, .02), slab((0, .07, 2.36), (1.94, .16, .34), tint(SAND, .85), .02), slab((0, .16, 2.55), (2.02, .36, .08), SAND, .02), slab((0, .215, 2.03), (1.80, .03, .05), LAPIS, .006)], [ell((0, .26, 2.345), (.215, .05, .215), (0, 0, 0), AU, 24, 10), ring((0, .29, 2.345), .20, .018, REDS, 24)], eye(), sides(wing), [lion], nemes((0, .17, 2.89), .92))

# ---- 5 hellscape: burnt rock, heads on spikes, and a members-only club with more money than taste ---------------------------------------------
BURNT, BONE, MARBLE, VELVET = (.055, .045, .045, 0), (.60, .52, .38, 0), (.62, .58, .54, 0), (.36, .012, .03, 0)
def pillar(s):
    x = s * .64; o = [rough([slab((x, .12, .85), (.46, .28, 1.75), BURNT, .05), slab((x, .16, .13), (.58, .38, .26), BURNT, .04), rock((x + s * .24, .16, .5), .2, BURNT, 40 + s), rock((x + s * .22, .12, 1.4), .18, BURNT, 42 + s)], .017, 1100, .02, s)]
    o += [slab((x, .19, z), (.55, .42, .05), AU, .012) for z in (.29, 1.76)] + [tube([(x - .10, .275, .36), (x + .07, .285, .62), (x - .05, .285, .90), (x + .10, .28, 1.20), (x, .275, 1.68)], .011, (1, .24, .02, 1), 5)]
    o += [tube([(x, .24, 1.70), (x, .26, 2.10)], .022, IRONY, 6), tube([(x, .26, 2.08), (x, .27, 2.80)], .03, IRONY, 6, .002)] + [tube([(x + a * .05, .25, 1.80), (x + a * .20, .29, 1.90), (x + a * .22, .29, 2.05)], .017, IRONY, 6, .003) for a in (1, -1)]
    o += [skull((x, .25, 2.14), .36, BONE, -s * 12, 6)] + [skull((x + s * a, .36, .37 + b), k, tint(BONE, c), t, 0) for a, b, k, c, t in ((-.10, 0, .19, .8, 14), (.13, -.01, .17, .65, -20))]
    for q in (.56, 1.12): p = (s * q, .86); o += [loft([((*p, .05), .03, .03), ((*p, .03), .10, .10), ((*p, 0), .11, .11)], AU, 14), tube([(*p, .03), (*p, .62)], .018, AU, 8), ball((*p, .67), .042, AU)]
    o += [tube([(s * (.56 + .56 * t), .86, .60 - .17 * math.sin(math.pi * t)) for t in [i / 9 for i in range(10)]], .03, VELVET, 8)]
    return o + [tube([(s * .84, .16, 1.52), (s * 1.02, .22, 1.52), (s * 1.02, .22, 1.62)], .022, IRONY, 6), loft([((s * 1.02, .22, 1.78), .13, .13), ((s * 1.02, .22, 1.74), .12, .12), ((s * 1.02, .22, 1.66), .07, .07), ((s * 1.02, .22, 1.62), .03, .03)], AU, 14), ell((s * 1.02, .22, 1.785), (.10, .10, .02), (0, 0, 0), (1, .28, .03, 1), 12, 6)]      # fire bowls (dungeon3d.js lights them)
def words(t, size, x, y, z, col, depth=.012):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = depth; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 1; q = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(q)
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); o = obj([(x - v.co.x, y + v.co.z, z + v.co.y) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], col); bpy.data.objects.remove(q); return o
def club(s):                                                  # crossed golf clubs behind the skull
    a = (s * .52, .20, 2.42); b = (-s * .46, .20, 3.10); return [tube([a, b], .014, STEELY, 6), tube([(-s * .30, .20, 2.94), b], .024, (.03, .03, .035, 0), 7), melt([ell((s * .57, .22, 2.385), (.09, .05, .045), (0, -s * 24, 0), IRONY)], .012, 200, 2)]
boss = skull((0, .22, 2.62), .46, tint(BONE, 1.1), 0, 4); cigar = [tube([(-.05, .43, 2.655), (-.15, .62, 2.64)], .025, (.13, .06, .03, 0), 8), tube([(-.15, .62, 2.64), (-.165, .65, 2.638)], .026, (1, .30, .03, 1), 8), tube([(-.075, .478, 2.6525), (-.09, .506, 2.65)], .028, AU, 8)]
visor = [loft([((0, .15, 3.075), .222, .25), ((0, .16, 2.985), .25, .285)], (.70, .68, .62, 0), 24), sheet(lambda u, v: ((-.23 + .46 * u, .37 + (.17 + .06 * math.cos((u - .5) * math.pi)) * v - .35 * (u - .5) ** 2, 2.985 - .05 * v), (0, 0, 1)), 12, 3, (.05, .22, .12, 0), .02)]
horns = both(lambda s: tube([(s * .20, .12, 2.92), (s * .38, .12, 2.98), (s * .48, .14, 3.12), (s * .46, .18, 3.30)], .055, KOHL, 9, .006))
W['5'] = cat(sides(pillar), [rough([slab((0, .14, 2.14), (1.02, .28, .34), BURNT, .04), slab((0, .14, 2.36), (.92, .34, .12), BURNT, .03)], .017, 700, .014, 9), slab((0, .30, 2.17), (.92, .06, .27), MARBLE, .015), slab((0, .31, 2.17), (.86, .055, .21), (.02, .016, .018, 0), .01)], [slab((0, .325, z), (.94, .045, .022), AU, .006) for z in (2.045, 2.295)] + both(lambda s: slab((s * .46, .325, 2.17), (.022, .045, .27), AU, .006)),
  [words('MEMBERS ONLY', .118, 0, .35, 2.20, (1, .66, .16, .6)), words('EST. LAST QUARTER', .055, 0, .35, 2.105, (1, .66, .16, .6), .008)], cat(club(1), club(-1)), [boss], cigar, visor, horns, [ell((x, y, 2.435 + h), (.045, .045, .010), (0, 0, 0), AU, 10, 6) for x, y, h in ((-.30, .26, 0), (-.27, .27, .018), (-.33, .24, .015), (.29, .26, 0), (.32, .25, .017), (.27, .24, .02), (.36, .22, 0), (-.38, .22, 0))])

if len(sys.argv) > 1: W = {k: v for k, v in W.items() if k in sys.argv[1:]}
total, size = write('doors', W, True); print({o.name: len(o.data.loop_triangles) for o in bpy.data.objects if o.name in W}, total, 'tris', size // 1024, 'KB')
