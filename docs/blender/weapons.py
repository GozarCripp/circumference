"""Forges the 3D weapons in Blender, each after a real historical type.
Run:   pip install bpy ; python docs/blender/weapons.py
Makes: mp/assets/weapons.bin   what mp/src/render3d/hero3d.js loads
       docs/blender/weapons.blend   the same pieces to look at
Axes: grip at the origin, blade up (+z), leading edge toward +y. One unit is about 1.25 m (the hero is 1.45 tall).
Colour alpha 1 marks steel: it glints and it can get bloody."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
EDGE, STEEL, DARK, IRON = (.80, .82, .86, 1), (.42, .44, .49, 1), (.20, .21, .25, 1), (.10, .10, .12, 1)
BRASS, WOOD, ASH, WRAP, HIDE, BONE, CORD = (.62, .40, .12, 0), (.16, .075, .035, 0), (.36, .22, .11, 0), (.055, .03, .025, 0), (.23, .10, .05, 0), (.62, .54, .40, 0), (.62, .56, .42, 0)
BLUE, FIRE, EMBER = (.10, .55, .95, 0), (1, .42, .05, 0), (1, .78, .25, 0)
rnd = random.Random(11)

def ringed(rings, cols):
    """Rings of points joined into a closed solid; cols[i] colours point i of every ring."""
    n = len(rings[0]); o = obj([p for r in rings for p in r], [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(len(rings) - 1) for j in range(n)] + [tuple(range(n)), tuple(reversed(range((len(rings) - 1) * n, len(rings) * n)))], STEEL)
    for i, d in enumerate(o.data.color_attributes['Col'].data): d.color = cols[i % n]
    return o
def blade(path, back=False, nick=0, bevel=.45):
    """path: (z, y centre, half width toward the edge, half width toward the back, half thickness). back: a blunt spine."""
    R = []
    for z, y, f, b, t in path:
        j = rnd.uniform(0, nick); f2 = f - j
        R.append([(0, y + f2, z), (t, y + f * bevel, z), (t * (1 if back else .8), y - b * (.9 if back else bevel), z), (0, y - b, z), (-t * (1 if back else .8), y - b * (.9 if back else bevel), z), (-t, y + f * bevel, z)])
    return ringed(R, [EDGE, STEEL, DARK if not back else STEEL, STEEL if back else EDGE, DARK if not back else STEEL, STEEL])
def rod(z0, z1, r0, r1, col, y=0, u=10, sq=1, bands=0, wrap=None):
    """A round (or oval, sq < 1) bar; bands > 0 gives it a corded grip."""
    n = max(1, bands * 2); rs = []
    for i in range(n + 1): k = i / n; r = r0 + (r1 - r0) * k; r *= 1.10 if bands and i % 2 else 1; rs.append(((0, y, z1 + (z0 - z1) * k), r * sq, r))
    o = loft(rs, col, u)
    if wrap:
        for i, d in enumerate(o.data.color_attributes['Col'].data): d.color = wrap if (i // u) % 2 else col
    return o
def bar(p, q, r, col, r2=None, u=8):
    """A straight bar between any two points."""
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); s = d.cross(Vector((.13, .21, .97))).normalized(); t = d.cross(s); r2 = r if r2 is None else r2
    vs = [c + (s * math.cos(2 * math.pi * j / u) + t * math.sin(2 * math.pi * j / u)) * k for c, k in ((p, r), (q, r2)) for j in range(u)]
    return obj(vs, [(j, (j + 1) % u, u + (j + 1) % u, u + j) for j in range(u)] + [tuple(reversed(range(u))), tuple(range(u, 2 * u))], col)
def arc(pts, r, col, r2=None, u=7): return [bar(pts[i], pts[i + 1], r + ((r2 if r2 is not None else r) - r) * i / (len(pts) - 1), col, r + ((r2 if r2 is not None else r) - r) * (i + 1) / (len(pts) - 1), u) for i in range(len(pts) - 1)]
def plate(outline, t, cols=None, col=STEEL):
    """A flat piece in the y-z plane, thick in the middle and thinning to a sharp edge where cols says EDGE."""
    n = len(outline); cy = sum(p[0] for p in outline) / n; cz = sum(p[1] for p in outline) / n; inner = [(cy + (y - cy) * .72, cz + (z - cz) * .72) for y, z in outline]
    vs = [(t, y, z) for y, z in inner] + [(-t, y, z) for y, z in inner] + [(0, y, z) for y, z in outline]
    fs = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n): k = (i + 1) % n; fs += [(i, 2 * n + i, 2 * n + k, k), (n + i, n + k, 2 * n + k, 2 * n + i)]
    o = obj(vs, fs, col)
    for i, d in enumerate(o.data.color_attributes['Col'].data):
        if i >= 2 * n: d.color = (cols[i - 2 * n] if cols else col)
    return o
def spike(p, q, r, col=STEEL, u=4): return bar(p, q, r, col, .001, u)
def disc(z, r, t, col, sq=1, u=16, y=0): return loft([((0, y, z + t), r * sq * .9, r * .9), ((0, y, z + t * .5), r * sq, r), ((0, y, z - t * .5), r * sq, r), ((0, y, z - t), r * sq * .9, r * .9)], col, u)
def ball(p, r, col, u=10): return ell(p, (r, r, r) if not isinstance(r, tuple) else r, (0, 0, 0), col, u, max(6, u - 3))
def rivets(ps, col=IRON): return [ball(p, .009, col, 6) for p in ps]
def straight(z0, L, w, t, taper=.35, tip=.12, n=8, nick=0, y=0):
    P = [(z0 + L * (1 - tip) * i / n, y, w * (1 - (1 - taper) * i / n * .75), w * (1 - (1 - taper) * i / n * .75), t * (1 - .5 * i / n)) for i in range(n + 1)]
    return blade(P + [(z0 + L * (1 - tip * .4), y, w * taper * .62, w * taper * .62, t * .4), (z0 + L, y, .001, .001, .001)], nick=nick)
def curved(z0, L, w, t, bend, n=14, tip=.16, belly=0, nick=0):
    """A single-edged blade that bends back (bend > 0: the edge leads, as on a sabre)."""
    P = []
    for i in range(n + 1):
        k = i / n; y = -bend * k * k; ww = w * (1 - .25 * k + belly * math.sin(min(1, k * 1.15) * math.pi) ** 2); e = max(0, (k - (1 - tip)) / tip); P.append((z0 + L * k, y - ww * e * .75, ww * (1 - e) + .001, ww * .6 * (1 - e * .8) + .001, t * (1 - .5 * k) * (1 - e * .85)))
    return blade(P, True, nick, .1)
def cat(*q): return [x for o in q for x in (cat(*o) if isinstance(o, list) else [o])]

W = {}
# Rondel dagger, c. 1400: two discs guard the hand, a stiff spike of a blade finds the gaps in plate.
W['Dagger'] = cat(straight(.055, .36, .020, .011, .5, .3), disc(.05, .042, .010, STEEL), disc(-.075, .042, .010, STEEL), rod(-.07, .045, .017, .017, WOOD, bands=4), ball((0, 0, -.09), .014, BRASS))
# Arming sword, Oakeshott type XIV, c. 1300.
W['Straight Sword'] = cat(straight(.06, .72, .034, .009, .30, .16), bar((0, -.105, .05), (0, .105, .05), .013, STEEL, .011), ball((0, .108, .05), .015, STEEL), ball((0, -.108, .05), .015, STEEL), rod(-.085, .042, .016, .018, WRAP, bands=5), ell((0, 0, -.112), (.016, .033, .033), (0, 0, 0), STEEL), ell((0, 0, -.112), (.020, .014, .014), (0, 0, 0), BRASS))
# Hand-and-a-half longsword, type XVIIIb, c. 1450.
W['Greatsword'] = cat(straight(.07, .98, .036, .011, .22, .14, 10), arc([(0, -.155, .078), (0, -.08, .058), (0, 0, .055), (0, .08, .058), (0, .155, .078)], .014, STEEL), rod(-.20, .045, .016, .020, HIDE, bands=8), disc(-.075, .021, .008, BRASS), ell((0, 0, -.232), (.021, .025, .040), (0, 0, 0), STEEL))
# Zweihander, Landsknecht two-hander, c. 1530: parrying hooks above a leather-wrapped ricasso, side rings on the guard.
W['Ultra Greatsword'] = cat(straight(.09, 1.36, .058, .016, .62, .10, 14, .006), plate([(.03, .30), (.13, .37), (.045, .39)], .010, [STEEL, EDGE, STEEL]), plate([(-.03, .30), (-.045, .39), (-.13, .37)], .010, [STEEL, STEEL, EDGE]), rod(.10, .27, .036, .034, HIDE, sq=.6, bands=5),
  arc([(0, -.24, .10), (0, -.20, .075), (0, -.10, .062), (0, 0, .06), (0, .10, .062), (0, .20, .075), (0, .24, .10)], .017, IRON), arc([(0, -.24, .10), (0, -.255, .125), (0, -.235, .14)], .012, IRON), arc([(0, .24, .10), (0, .255, .125), (0, .235, .14)], .012, IRON),
  arc([(.066 * math.sin(math.pi * i / 6), .06 * math.cos(math.pi * i / 6), .062) for i in range(7)], .009, IRON), arc([(-.066 * math.sin(math.pi * i / 6), .06 * math.cos(math.pi * i / 6), .062) for i in range(7)], .009, IRON), rod(-.30, .05, .018, .024, WRAP, bands=12, wrap=HIDE), disc(-.13, .027, .010, BRASS), ell((0, 0, -.335), (.030, .034, .038), (0, 0, 0), IRON))
# Kilij, Ottoman sabre: deep curve, the last third flares into a yelman.
W['Curved Sword'] = cat(curved(.05, .70, .026, .008, .20, 14, .20, .35), bar((0, -.085, .045), (0, .085, .045), .011, BRASS, .011), ball((0, .088, .045), .014, BRASS), ball((0, -.088, .045), .014, BRASS), rod(-.075, .035, .016, .018, BONE, sq=.75), ell((0, .022, -.09), (.017, .035, .022), (35, 0, 0), BONE), arc([(0, .02, -.10), (.0, .05, -.13), (0, .045, -.18)], .005, RED))
# Katana, uchigatana mounting: hamon line, iron tsuba, diamond-wrapped hilt.
def tsuka(): return rod(-.225, .03, .016, .019, WRAP, sq=.75, bands=10, wrap=BONE)
W['Katana'] = cat(curved(.05, .88, .020, .0075, .10, 16, .07), disc(.040, .046, .007, IRON), disc(.050, .024, .010, BRASS, .6), tsuka(), ell((0, 0, -.232), (.015, .020, .014), (0, 0, 0), IRON), ell((.013, 0, -.06), (.006, .008, .025), (0, 0, 0), BRASS))
# Kriegsmesser, German two-handed war knife, c. 1500.
W['Curved Greatsword'] = cat(curved(.06, 1.06, .046, .011, .19, 16, .15, .12, .003), bar((0, -.12, .05), (0, .13, .05), .014, IRON, .014), ell((.03, 0, .055), (.022, .024, .012), (0, 0, 0), IRON), [ringed([[(.015, .026, z), (.015, -.022, z), (-.015, -.022, z), (-.015, .026, z)] for z in (.04, -.10, -.25)], [WOOD] * 4)], ell((0, .018, -.262), (.017, .038, .022), (25, 0, 0), IRON), rivets([(x, .002, z) for x in (.015, -.015) for z in (-.01, -.09, -.17, -.23)], BRASS))
# Swept-hilt rapier, c. 1600.
def hoop(a, b, x, r=.0055): return arc([(x * math.sin(math.pi * i / 7), a[0] + (b[0] - a[0]) * i / 7, a[1] + (b[1] - a[1]) * i / 7 - .012 * math.sin(math.pi * i / 7)) for i in range(8)], r, STEEL, None, 6)
W['Thrusting Sword'] = cat(straight(.05, 1.0, .0145, .008, .45, .10, 8), bar((0, -.12, .035), (0, .11, .045), .008, STEEL), ball((0, -.122, .035), .012, STEEL), ball((0, .112, .045), .012, STEEL), hoop((-.06, .045), (.07, .05), .062), hoop((-.06, .045), (.07, .05), -.062), hoop((-.045, .085), (.045, .085), .052), hoop((-.045, .085), (.045, .085), -.052),
  arc([(0, .085, .045), (0, .092, 0), (0, .075, -.055), (0, .02, -.098)], .006, STEEL), rod(-.085, .035, .013, .016, IRON, bands=8, wrap=BRASS), ell((0, 0, -.108), (.019, .019, .025), (0, 0, 0), STEEL))
# Skeggox, the Norse bearded axe.
def axehead(z, reach, up, beard, t, back=.03): return plate([(-back, z + .032), (.02, z + .030), (reach * .62, z + up * .55), (reach, z + up), (reach * 1.07, z + (up - beard) * .5), (reach * .98, z - beard), (reach * .70, z - beard * .85), (reach * .42, z - .035), (.02, z - .034), (-back, z - .032)], t, [IRON, IRON, STEEL, EDGE, EDGE, EDGE, STEEL, IRON, IRON, IRON], DARK)
W['Axe'] = cat(rod(-.16, .56, .017, .015, ASH, sq=.75), axehead(.50, .165, .055, .135, .020), rod(.465, .535, .028, .028, IRON, sq=.85), rod(-.10, .02, .0185, .019, HIDE, sq=.8, bands=6), ball((0, 0, -.165), (.015, .022, .014), ASH))
# Dane axe, the two-handed axe of the huscarls: a huge, thin, crescent edge.
W['Greataxe'] = cat(rod(-.42, .94, .019, .017, ASH, sq=.8), axehead(.84, .27, .165, .185, .020, .036), rod(.795, .885, .031, .031, IRON, sq=.85), spike((0, -.03, .84), (0, -.13, .83), .018, IRON), rod(-.24, .02, .021, .021, HIDE, sq=.85, bands=12), rod(-.43, -.39, .023, .023, IRON), arc([(0, -.006, .78), (.014, .012, .70), (0, -.012, .62)], .008, RED))
# Horseman's war hammer, c. 1450: square face one side, raven's beak the other, made for crushing plate.
W['Hammer'] = cat(rod(-.15, .56, .015, .015, IRON), [ringed([[(s * w, y, z0 + r * w) for s, r in ((1, 1), (1, -1), (-1, -1), (-1, 1))] for y, w, z0 in ((.0, .022, .52), (.05, .020, .52), (.062, .034, .52), (.115, .036, .52), (.12, .030, .52))], [STEEL] * 4)], arc([(0, -.01, .52), (0, -.07, .515), (0, -.12, .49)], .021, STEEL, .012, 4), spike((0, -.12, .49), (0, -.165, .445), .012, EDGE), spike((0, 0, .55), (0, 0, .68), .016, EDGE), rod(.485, .56, .028, .026, DARK, u=8), rod(-.15, .02, .019, .019, HIDE, bands=7), disc(.03, .034, .007, IRON), disc(-.155, .026, .010, IRON))
# The archers' lead maul of Agincourt, grown up: iron-bound, spiked.
def maul():
    L = [ringed([[(r * math.cos(a), y, .88 + r * math.sin(a)) for a in [math.pi / 4 * i + math.pi / 8 for i in range(8)]] for y, r in ((-.20, .095), (-.185, .108), (-.10, .108), (-.095, .096), (.095, .096), (.10, .108), (.185, .108), (.20, .095))], [DARK, STEEL] * 4)]
    for s in (1, -1): L += [spike((x, s * .195, .88 + z), (x * 1.15, s * .255, .88 + z * 1.15), .022, EDGE) for x, z in ((0, 0), (.055, .055), (-.055, .055), (.055, -.055), (-.055, -.055))]
    return L
W['Great Hammer'] = cat(rod(-.40, .98, .022, .020, WOOD), maul(), rod(.74, .78, .032, .036, IRON), rod(.98, 1.01, .034, .026, IRON), rod(-.28, .02, .025, .025, WRAP, bands=13, wrap=HIDE), rod(-.42, -.38, .029, .029, IRON), [bar((s * .022, 0, .60), (s * .022, 0, .80), .007, IRON) for s in (1, -1)])
# A miner's pick, forged heavy.
W['Pickaxe'] = cat(rod(-.18, .60, .019, .017, ASH, sq=.8), arc([(0, 0, .56), (0, .10, .552), (0, .19, .52), (0, .26, .465)], .025, DARK, .011, 4), spike((0, .26, .465), (0, .295, .425), .011, EDGE), arc([(0, 0, .56), (0, -.10, .552), (0, -.17, .53)], .025, DARK, .017, 4), plate([(-.165, .545), (-.235, .515), (-.215, .478), (-.155, .515)], .016, [STEEL, EDGE, EDGE, STEEL]), rod(.515, .60, .032, .030, IRON, sq=.9), rod(-.14, .0, .021, .021, HIDE, sq=.85, bands=6))
# Winged spear, Carolingian: the lugs stop it going in too far.
W['Spear'] = cat(rod(-.72, .86, .016, .015, ASH), blade([(.95, 0, .012, .012, .012), (1.0, 0, .040, .040, .012), (1.05, 0, .046, .046, .011), (1.17, 0, .028, .028, .008), (1.28, 0, .001, .001, .001)]), rod(.80, .97, .021, .014, STEEL), plate([(.015, .85), (.075, .875), (.082, .855), (.015, .815)], .008, [STEEL, EDGE, STEEL, STEEL]), plate([(-.015, .85), (-.015, .815), (-.082, .855), (-.075, .875)], .008, [STEEL, STEEL, STEEL, EDGE]), rod(-.10, .10, .019, .019, HIDE, bands=8), spike((0, 0, -.72), (0, 0, -.80), .017, IRON), arc([(0, .01, .80), (.03, .02, .72), (.012, .035, .64)], .009, RED))
# Swiss halberd, c. 1480: axe to cleave, hook to unhorse, spike to finish.
W['Halberd'] = cat(rod(-.70, .92, .017, .016, WOOD, sq=.9), plate([(.015, 1.03), (.10, 1.045), (.185, 1.09), (.165, .97), (.175, .84), (.09, .875), (.015, .87)], .014, [DARK, STEEL, EDGE, EDGE, EDGE, STEEL, DARK], DARK), plate([(-.015, 1.0), (-.015, .92), (-.08, .915), (-.165, .86), (-.11, .965)], .012, [DARK, DARK, STEEL, EDGE, EDGE], DARK), straight(1.02, .36, .021, .012, .4, .3, 5), rod(.84, 1.06, .024, .022, IRON), [bar((s * .017, 0, .60), (s * .017, 0, .86), .007, IRON) for s in (1, -1)], rod(-.10, .10, .020, .020, WRAP, bands=8), spike((0, 0, -.70), (0, 0, -.79), .018, IRON), rivets([(s * .021, 0, z) for s in (1, -1) for z in (.64, .74, .82)], BRASS))
# The reaper's scythe: a hooked crescent of black iron at a right angle to a crooked snath, coming out of a skull's jaws.
def reaper(n=22):
    """The blade: cross-sections along a crescent toward +y. Its spine is dull and chipped, the inside of the curve is honed and ends bloody."""
    P = [Vector((0, -.02 + .93 * k, .93 + .13 * math.sin(math.pi * min(1, k * 1.25)) - .36 * k ** 2.6)) for k in [i / n for i in range(n + 1)]]; R, spine = [], []
    for i, p in enumerate(P):
        k = i / n; d = (P[min(i + 1, n)] - P[max(i - 1, 0)]).normalized(); q = Vector((0, d.z, -d.y)); w = .215 * (1 - k ** 1.9) * (.72 + .28 * math.sin(min(1, k * 3) * math.pi / 2)) + .001; t = .017 * (1 - k * .8)
        chip = (0, .012, 0, .022, .004)[i % 5] * (1 - k); s = p + q * chip; m, h = p + q * w * .48, p + q * w * .82; X = Vector((1, 0, 0)); spine.append(s)
        R.append([s, m + X * t, h + X * t * .55, p + q * w, h - X * t * .55, m - X * t])
    o = ringed(R, [ROT, COAL, DARK, EDGE, DARK, COAL])
    o = paint(o, lambda v, c: (.30, .012, .010, .6) if v.y > .74 + .10 * math.sin(v.z * 70) else c)
    return [o] + [spike(spine[i] - Vector((0, 0, .012)), spine[i] + Vector((0, -.055, .085 * (1 - i / 26))), .020 * (1 - i / 30), COAL) for i in (4, 8, 12, 16)]
def skull(y, z, r):
    """Facing +y, with embers for eyes (the 3D view lights any colour as hot as EYES)."""
    S = [ell((0, y - r * .15, z + r * .12), (r * .80, r * 1.12, r * .86), (12, 0, 0), BONE, 14, 10), ell((0, y + r * .62, z - r * .45), (r * .50, r * .56, r * .52), (0, 0, 0), BONE, 12, 8), ell((0, y + r * .42, z - r * 1.42), (r * .46, r * .84, r * .20), (-24, 0, 0), BONE, 12, 8), ell((0, y + r * 1.13, z - r * .38), (r * .13, r * .10, r * .22), (0, 0, 0), INK, 8, 6)]
    for s in (1, -1): S += [ell((s * r * .42, y + r * .80, z - r * .02), (r * .33, r * .30, r * .30), (0, 0, s * 25), INK, 10, 8), ball((s * r * .46, y + r * 1.01, z - r * .04), r * .15, EYES, 8), bar((s * r * .08, y + r * 1.10, z + r * .16), (s * r * .82, y + r * .62, z + r * .46), r * .15, BONE), bar((s * r * .50, y + r * .85, z - r * .42), (s * r * .78, y - r * .1, z - r * .40), r * .12, BONE), bar((s * r * .66, y - r * .1, z - r * .3), (s * r * .44, y + r * .0, z - r * 1.25), r * .14, BONE),
        arc([(s * r * .55, y - r * .3, z + r * .6), (s * r * 1.15, y - r * .7, z + r * 1.1), (s * r * 1.05, y - r * .9, z + r * 1.9)], r * .24, COAL, r * .02)]
    return S + [spike((x * r, y + r * 1.08, z - r * .84), (x * r, y + r * 1.16, z - r * 1.2), r * .09, BONE) for x in (-.36, -.12, .12, .36)]
COAL, ROT, EYES = (.022, .021, .028, 0), (.060, .085, .040, 0), (1, .10, .02, 0)
snath = [(0, .03, -.68), (0, .012, -.45), (0, 0, -.2), (0, 0, .1), (0, -.022, .34), (0, -.03, .56), (0, -.012, .76), (0, 0, .93)]
W['Scythe'] = cat(arc(snath, .021, WRAP, .023, 9), reaper(), skull(-.015, .945, .088), [[ell((0, y, z), (.040, .040, .021), (0, 0, 0), BONE, 10, 6), spike((0, y - .03, z), (0, y - .095, z - .03), .015, BONE), spike((.03, y, z), (.078, y - .01, z - .012), .012, BONE), spike((-.03, y, z), (-.078, y - .01, z - .012), .012, BONE)] for y, z in ((-.030, .56), (-.027, .62), (-.021, .68), (-.014, .74), (-.007, .80))],
  arc([(0, 0, .26), (0, .06, .27), (0, .115, .30)], .014, BONE, .017), rod(-.12, .12, .025, .025, HIDE, bands=9), spike((0, .03, -.67), (0, .06, -.84), .024, COAL), rod(-.67, -.63, .029, .029, COAL, y=.028),
  [lock([(x, y, .85), (x * 1.8, y - .05, .74), (x * 1.2, y - .04, .62), (x * 2.2, y - .09, .46 + d)], .036, RED, 6, .25) for x, y, d in ((.028, -.04, 0), (-.028, -.05, .07))])
# Bullwhip with a barbed iron tail, mid-crack.
lash = [(0, .0, .12), (0, -.03, .24), (0, -.09, .36), (.01, -.13, .49), (.01, -.10, .62), (0, -.01, .71), (0, .11, .74), (-.01, .23, .69), (-.01, .32, .59), (0, .42, .53), (0, .53, .55), (0, .61, .62)]
W['Whip'] = cat(rod(-.10, .12, .017, .014, HIDE, bands=9, wrap=WRAP), ball((0, 0, -.11), .021, BRASS), disc(.115, .02, .008, BRASS), arc(lash, .013, HIDE, .005), [spike(lash[i], (lash[i][0] + s * .02, lash[i][1] + .012, lash[i][2] + .03), .006, EDGE) for i in range(7, 12) for s in (1, -1)], spike(lash[-1], (0, .66, .70), .010, EDGE))
# Cestus: a boxer's leather and iron, with a spiked plate. Sits over the fist, one on each hand.
W['Fist Weapons'] = cat(ell((0, 0, .0), (.040, .054, .044), (0, 0, 0), HIDE), [bar((s * .042, -.045, 0), (s * .042, .045, 0), .014, IRON) for s in (1, -1)], plate([(-.052, -.01), (.052, -.01), (.050, -.046), (-.050, -.046)], .036, [STEEL] * 4, DARK), [spike((x, y, -.04), (x * 1.3, y * 1.15, -.095), .013, EDGE) for x in (-.018, .018) for y in (-.034, 0, .034)], [loft([((0, 0, z + .008), .042, .044), ((0, 0, z - .008), .042, .044)], WRAP, 12) for z in (.05, .08)])
# Bagh nakh, the "tiger's claws" of India, here with long hooked talons.
W['Claws'] = cat(ell((0, 0, .0), (.036, .050, .040), (0, 0, 0), HIDE), bar((0, -.055, -.035), (0, .055, -.035), .012, BRASS), [arc([(.0, y, -.035), (.030, y * 1.1, -.095), (.034, y * 1.2, -.165), (.008, y * 1.3, -.225)], .011, STEEL, .005, 4) for y in (-.042, -.014, .014, .042)], [spike((.008, y * 1.3, -.225), (-.022, y * 1.35, -.262), .006, EDGE) for y in (-.042, -.014, .014, .042)], loft([((0, 0, .062), .042, .044), ((0, 0, .046), .042, .044)], BRASS, 12))
# Haladie, the double-bladed knife of the Rajputs, at battlefield size.
def hal(s):
    o = curved(.10, .56, .030, .009, .15, 12, .22, .25)
    if s < 0:
        n = obj([(-v.co.x, -v.co.y, -v.co.z) for v in o.data.vertices], [tuple(reversed(p.vertices)) for p in o.data.polygons], STEEL)
        for a, b in zip(n.data.color_attributes['Col'].data, o.data.color_attributes['Col'].data): a.color = b.color
        bpy.data.objects.remove(o); return n
    return o
W['Twinblade'] = cat(hal(1), hal(-1), rod(-.10, .10, .018, .018, WRAP, bands=8, wrap=RED), disc(.105, .036, .008, BRASS), disc(-.105, .036, .008, BRASS), arc([(0, .03, .10), (0, .072, .05), (0, .078, 0), (0, .072, -.05), (0, .03, -.10)], .008, BRASS))
# English longbow of yew: pale sapwood on the back, horn nocks.
def bow(H, up, low, belly, r, col, nock):
    P = [(0, .02 - belly * (abs(k) ** 1.9), (up if k > 0 else low) * k) for k in [i / 9 for i in range(-9, 10)]]; L = [bar(P[i], P[i + 1], r * (1 - .6 * abs(i - 8.5) / 9), col, r * (1 - .6 * abs(i + 1 - 8.5) / 9)) for i in range(18)]
    return L + [spike(P[0], (0, P[0][1] + .015, P[0][2] - .03), r * .5, nock), spike(P[-1], (0, P[-1][1] + .015, P[-1][2] + .03), r * .5, nock), bar(P[0], P[-1], .0028, CORD, None, 5), rod(-.055, .055, r * 1.25, r * 1.25, HIDE, y=.02, bands=5)]
W['Bow'] = cat(bow(1, .72, .72, .17, .016, ASH, BONE))
# Yumi, the Japanese war bow: over two metres, gripped below the middle.
W['Greatbow'] = cat(bow(1, 1.15, .68, .22, .021, IRON, RED), [rod(z - .012, z + .012, .021, .021, RED, y=.02 - .22 * (abs(z / (1.15 if z > 0 else .68)) ** 1.9)) for z in (.25, .5, .75, -.25, -.45)])
# Crossbow with a steel prod and foot stirrup, c. 1450. Points along the stock.
W['Crossbow'] = cat([ringed([[(.020, .022, z), (.020, -d, z), (-.020, -d, z), (-.020, .022, z)] for z, d in ((.50, .022), (.10, .026), (-.05, .030), (-.12, .045), (-.32, .060))], [WOOD] * 4)], arc([(x, .0, .47 - .13 * (abs(x) / .33) ** 1.7) for x in [i * .33 / 6 for i in range(-6, 7)]], .014, STEEL, None, 6), bar((-.33, 0, .34), (0, .026, .13), .003, CORD), bar((.33, 0, .34), (0, .026, .13), .003, CORD), arc([(.0 + .045 * math.sin(a), 0, .53 + .05 * -math.cos(a)) for a in [2 * math.pi * i / 10 for i in range(11)]], .006, IRON), ell((0, .022, .13), (.013, .016, .016), (0, 0, 0), BONE), arc([(0, -.03, .06), (0, -.07, .0), (0, -.075, -.12)], .007, IRON), bar((0, .034, .15), (0, .034, .54), .006, ASH), spike((0, .034, .54), (0, .034, .61), .012, EDGE), [plate([(0, .20), (0, .27), (.0, .27), (.001, .20)], .02, None, BONE)])
# A crozier: carved ash curling round a shard of blue glass.
curl = [(0, .10 * math.sin(a) * (1 - a / 9), .86 + .10 * (1 - math.cos(a)) * (1 - a / 14)) for a in [i * .52 for i in range(10)]]
W['Sorcery Staff'] = cat(rod(-.62, .80, .017, .016, WOOD, bands=0), arc([(0, 0, .78)] + curl, .018, WOOD, .008), [ringed([[(.0 + r * math.cos(a), .02 + r * math.sin(a), z) for a in [math.pi / 3 * i for i in range(6)]] for z, r in ((.885, .004), (.925, .034), (.99, .030), (1.045, .003))], [BLUE] * 6)], [disc(z, .025, .010, BRASS) for z in (.76, .70, -.60)], rod(-.10, .10, .021, .021, HIDE, bands=8), arc([(0, -.012, .70), (.022, -.02, .62), (.01, -.03, .55)], .008, BLUE))
# Cresset: the iron fire basket of a castle wall, torn off its bracket.
W['Pyromancy Flame'] = cat(rod(-.16, .34, .015, .017, IRON), rod(-.13, .03, .019, .019, HIDE, bands=7), disc(.35, .045, .010, IRON), [arc([(.04 * math.cos(a), .04 * math.sin(a), .35), (.078 * math.cos(a), .078 * math.sin(a), .42), (.070 * math.cos(a), .070 * math.sin(a), .50), (.088 * math.cos(a), .088 * math.sin(a), .54)], .008, IRON) for a in [math.pi / 3 * i for i in range(6)]], arc([(.076 * math.cos(math.pi / 6 * i), .076 * math.sin(math.pi / 6 * i), .46) for i in range(13)], .007, IRON), lock([(0, 0, .37), (.02, 0, .50), (-.02, .01, .62), (.015, 0, .76)], .070, FIRE, 7, 1), lock([(.02, .02, .37), (.05, .03, .50), (.03, .05, .62)], .045, FIRE, 6, 1), lock([(-.02, -.02, .38), (-.045, -.03, .50), (-.03, -.03, .60)], .045, FIRE, 6, 1), lock([(0, 0, .38), (0, .01, .50), (.01, 0, .60)], .040, EMBER, 6, 1))

head, blob, total = {}, b'', 0
def push(b):
    global blob
    at = len(blob); blob += b + b'\0' * (-len(b) % 4); return at
for i, (name, parts) in enumerate(W.items()):
    o = join(parts); o.name = name; me = o.data; me.shade_smooth(); me.set_sharp_from_angle(angle=.62); me.calc_loop_triangles()
    col = me.color_attributes['Col'].data; seen, P, N, C, T = {}, b'', b'', b'', []
    for t in me.loop_triangles:
        for li in t.loops:
            v = me.loops[li].vertex_index; q = me.corner_normals[li].vector; n = tuple(int(max(-1, min(1, k)) * 127) for k in (q.x, q.z, -q.y)); k = (v, n)
            if k not in seen:
                seen[k] = len(seen); c = me.vertices[v].co; P += struct.pack('<3f', c.x, c.z, -c.y); N += struct.pack('<4b', *n, 0); C += bytes(int(max(0, min(1, x)) * 255) for x in col[v].color)
            T.append(seen[k])
    assert len(seen) < 65536
    head[name] = dict(v=len(seen), i=len(T), pos=push(P), nor=push(N), col=push(C), idx=push(struct.pack(f'<{len(T)}H', *T))); total += len(T) // 3
    o.location = ((i % 13) * .55, 0, -(i // 13) * 2.4)
mt = bpy.data.materials.new('Paint'); mt.use_nodes = True; nt = mt.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; bs = nt.nodes['Principled BSDF']; nt.links.new(at.outputs['Color'], bs.inputs['Base Color']); nt.links.new(at.outputs['Alpha'], bs.inputs['Metallic']); bs.inputs['Roughness'].default_value = .38
for o in bpy.data.objects: o.data.materials.append(mt)
j = json.dumps(dict(parts=head), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(os.path.join(ROOT, 'mp', 'assets', 'weapons.bin'), 'wb').write(struct.pack('<I', len(j)) + j + blob)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'weapons.blend'), compress=True)
print(len(W), 'weapons', total, 'tris', len(blob) // 1024, 'KB')
