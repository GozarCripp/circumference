"""Shared modelling helpers for hero.py and weapons.py: ellipsoids, lofts, joining, remeshing, crease shading."""
import bpy, json, math, os, struct, random
from mathutils import Vector, Matrix, Euler, kdtree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
BONES = ['mid', 'hips', 'chest', 'neck', 'aL', 'fL', 'hL', 'aR', 'fR', 'hR', 'lL', 'kL', 'lR', 'kR', 'c1', 'c2']
SKIN, INK, WHITE = (.50, .31, .215, 0), (.035, .028, .03, 0), (.62, .57, .48, 0)
HAIRC, LEATHER, GOLD, RED, TINT, TINT2, MAIL = (.050, .032, .024, 0), (.13, .078, .045, 0), (.42, .30, .13, 0), (.20, .030, .030, 0), (1, 1, 1, 1), (.62, .62, .66, 1), (.07, .07, .09, 0)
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
def melt(parts, vox, tris, smooth=4, lo=.55):
    o = modify(join(parts), ('REMESH', dict(mode='VOXEL', voxel_size=vox)), ('SMOOTH', dict(factor=.5, iterations=smooth)))
    shade(o, 9, lo); n = len(o.data.polygons) * 2
    return modify(o, ('DECIMATE', dict(ratio=min(1, tris / n))))
def both(f): return [f(1), f(-1)]
def sculpt(rows, bumps, col, u=56, n=54):
    """A head: rows of (z, half width, front, back) from the top down, then soft pushes (x, z, spread x, spread z, amount) on the front."""
    def at(z, k):
        for a, b in zip(rows, rows[1:]):
            if z >= b[0]: t = (a[0] - z) / (a[0] - b[0]); return a[k] + (b[k] - a[k]) * t
        return rows[-1][k]
    vs = []; z0, z1 = rows[0][0], rows[-1][0]
    for i in range(n + 1):
        z = z1 + (z0 - z1) * (.5 + .5 * math.cos(math.pi * i / n)); w, f, b = (sum(at(z + e, k) for e in (-.007, -.003, 0, .003, .007)) / 5 for k in (1, 2, 3)); mid = b + (f - b) * .55
        for j in range(u):
            p = 2 * math.pi * j / u; c, q = math.cos(p), math.sin(p); g = .86; x = w * math.copysign(abs(c) ** g, c); y = mid + (f - mid if q > 0 else mid - b) * math.copysign(abs(q) ** g, q)
            if q > 0: y += min(1, q * 1.6) * sum(h * math.exp(-((x - bx) / sx) ** 2 - ((z - bz) / sz) ** 2) for bx, bz, sx, sz, h in bumps)
            vs.append(Vector((x, y, z)))
    fs = [(i * u + j, (i + 1) * u + j, (i + 1) * u + (j + 1) % u, i * u + (j + 1) % u) for i in range(n) for j in range(u)] + [tuple(range(u)), tuple(reversed(range(n * u, n * u + u)))]
    return obj(vs, fs, col)
def reshape(o, f):
    for v in o.data.vertices: v.co = f(v.co)
    o.data.update(); return o
def paint(o, f):
    """f(position, colour) -> colour, for stubble, dirt and the like."""
    for v, q in zip(o.data.vertices, o.data.color_attributes['Col'].data): q.color = f(v.co, tuple(q.color))
    return o
def mirror(o):
    n = obj([Vector((-v.co.x, v.co.y, v.co.z)) for v in o.data.vertices], [tuple(reversed(p.vertices)) for p in o.data.polygons], SKIN)
    for a, b in zip(n.data.color_attributes['Col'].data, o.data.color_attributes['Col'].data): a.color = b.color
    return n
def crease(p): return (.5 + .5 * math.sin(p.z * 95 + math.sin(p.x * 38 + p.y * 21) * 2.2)) ** 2 * (.5 + .5 * math.sin(p.x * 31 - p.y * 44 + p.z * 17))
def inflate(o, d, lo, hi, col, fold=0):
    """A garment: the skin itself, pushed out by d, between two heights, with a rolled edge; fold = depth of the creases."""
    keep = [p for p in o.data.polygons if lo < p.center.z < hi]; ids = sorted({i for p in keep for i in p.vertices}); at = {v: i for i, v in enumerate(ids)}
    n = obj([o.data.vertices[i].co + o.data.vertices[i].normal * (d + fold * crease(o.data.vertices[i].co)) for i in ids], [tuple(at[i] for i in p.vertices) for p in keep], col)
    for i, q in zip(ids, n.data.color_attributes['Col'].data): s = o.data.color_attributes['Col'].data[i].color[0] / SKIN[0]; s = (.4 + .6 * s) * (1 - (0.35 * (1 - crease(o.data.vertices[i].co)) if fold else 0)); q.color = (col[0] * s, col[1] * s, col[2] * s, col[3])
    return modify(n, ('SMOOTH', dict(factor=.5, iterations=2)))
def write(file, W, turn=False):
    """Writes the pieces W (name -> parts) to mp/assets/<file>.bin for render3d/bin.js. turn: they were built facing +y, and are to face +z in the game."""
    head, blob, total = {}, b'', 0
    def push(b):
        nonlocal blob
        at = len(blob); blob += b + b'\0' * (-len(b) % 4); return at
    to = (lambda q: (-q.x, q.z, q.y)) if turn else (lambda q: (q.x, q.z, -q.y))
    for name, parts in W.items():
        o = join(parts); o.name = name; me = o.data; me.shade_smooth(); me.set_sharp_from_angle(angle=.62); me.calc_loop_triangles()
        col = me.color_attributes['Col'].data; seen, P, N, C, T = {}, b'', b'', b'', []
        for t in me.loop_triangles:
            for li in t.loops:
                v = me.loops[li].vertex_index; n = tuple(int(max(-1, min(1, k)) * 127) for k in to(me.corner_normals[li].vector)); k = (v, n)
                if k not in seen: seen[k] = len(seen); P += struct.pack('<3f', *to(me.vertices[v].co)); N += struct.pack('<4b', *n, 0); C += bytes(int(max(0, min(1, x)) * 255) for x in col[v].color)
                T.append(seen[k])
        assert len(seen) < 65536
        head[name] = dict(v=len(seen), i=len(T), pos=push(P), nor=push(N), col=push(C), idx=push(struct.pack(f'<{len(T)}H', *T))); total += len(T) // 3
    j = json.dumps(dict(parts=head), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(os.path.join(ROOT, 'mp', 'assets', file + '.bin'), 'wb').write(struct.pack('<I', len(j)) + j + blob); return total, len(blob)
