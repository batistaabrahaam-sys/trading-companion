"""Gold chrome medal with the penguin of the logo. Needs bpy, numpy and Pillow:
   python scripts/medal.py   ->  public/iglu/medal.webp"""
import math, os, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'frames'))
import bpy
from lib3 import mat, studio, render, reset
PX, HALF, CZ = 1400, 1.78, .44
TMP = os.environ.get('OUT', '/tmp') + '/coin.png'

def lathe(profile, m, name, n=360):
    """profile: (radius, depth towards the viewer)"""
    v, f = [], []
    for r, d in profile:
        v += [(r * math.cos(a), -d, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    for i in range(len(profile) - 1):
        for j in range(n):
            k = (j + 1) % n; f.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def torus(r, t, at, m, rx=math.pi / 2):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=160, minor_segments=32, location=at, rotation=(rx, 0, 0))
    o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o

reset(); studio(PX, HALF, CZ, samples=128, strength=1.05)
gold = mat('gold', (1.0, .62, .17), 1, .07, .4); satin = mat('satin', (.95, .55, .13), 1, .26); deep = mat('deep', (.55, .27, .045), 1, .2)
# rounded rim, a step, and a slightly domed field
rim = [(0, .0)] + [(r, .05 * (1 - (r / .93) ** 2)) for r in np.linspace(.05, .93, 24)]
lathe(rim, satin, 'field')
lathe([(.92 + .075 * (1 - math.cos(a)), .02 + .16 * math.sin(a)) for a in np.linspace(0, math.pi, 40)], gold, 'inner')
lathe([(1.06 + .0, .0), (1.06, .05), (1.14, .05)], deep, 'gap')
lathe([(1.13 + .085 * (1 - math.cos(a)), .0 + .2 * math.sin(a)) for a in np.linspace(0, math.pi, 48)], gold, 'rim')
for i in range(72):
    a = i / 72 * 2 * math.pi
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.034, location=(1.1 * math.cos(a), -.06, 1.1 * math.sin(a)), segments=24, ring_count=16); o = bpy.context.object; o.data.materials.append(gold); bpy.ops.object.shade_smooth()
torus(.13, .035, (0, 0, 1.4), gold)
# ribbon: two bands that meet at the ring
navy, blue = mat('navy', (.012, .02, .06), 0, .55), mat('blue', (.05, .2, .75), 0, .5)
def band(x0, x1, w, y, parts):
    for (u0, u1), m in parts:
        z0, z1 = 1.47, 2.2
        P = [(x0 + (u0 - .5) * w, y, z0), (x0 + (u1 - .5) * w, y, z0), (x1 + (u1 - .5) * w, y, z1), (x1 + (u0 - .5) * w, y, z1)]
        me = bpy.data.meshes.new('b'); me.from_pydata(P, [], [(0, 1, 2, 3)]); me.materials.append(m); o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o)
        s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .02
S = [((0, .2), navy), ((.2, .32), blue), ((.32, .68), navy), ((.68, .8), blue), ((.8, 1), navy)]
band(.06, .52, .34, .1, S); band(-.06, -.52, .34, .05, S)
if not os.path.exists(TMP): render(TMP)

coin = Image.open(TMP).convert('RGBA'); px = PX / (2 * HALF); cx, cy = PX / 2, PX / 2 + CZ * px
# one gold for the coin and the chrome head: from dark brown to almost white
ramp = np.array([[.09, .03, .0], [.36, .16, .02], [.76, .42, .06], [1, .72, .22], [1, .9, .56], [1, .985, .9]]); at = [0, .25, .5, .7, .87, 1]
def golden(l): return np.dstack([np.interp(np.clip(l, 0, 1), at, ramp[:, i]) for i in range(3)])
c = np.asarray(coin).astype(float) / 255; y, x = np.mgrid[0:PX, 0:PX]; r = np.hypot(x - cx, y - cy) / px
l = c[..., :3] @ [.3, .59, .11]; metal = c[..., 0] > c[..., 2] + .01
l = np.where(r < .9, (l - .2) * .78, (l - .1) * 1.08)
c[..., :3] = np.where((metal | (r < 1.3))[..., None], golden(l), c[..., :3] ** 1.5 * .8)
coin = Image.fromarray((c * 255).clip(0, 255).astype(np.uint8), 'RGBA')
h = Image.open(os.path.join(HERE, '../public/iglu/head.webp')).convert('RGBA'); w = int(1.72 * px); h = h.resize((w, int(h.height * w / h.width)), Image.LANCZOS)
a = np.asarray(h).astype(float) / 255
head = Image.fromarray((np.dstack([golden((a[..., :3] @ [.3, .59, .11] - .08) / .84), a[..., 3]]) * 255).astype(np.uint8), 'RGBA')
layer = Image.new('RGBA', coin.size); layer.paste(head, (int(cx - w * .52), int(cy + .9 * px - head.height)))
inside = np.clip((.915 - r) * px, 0, 1)
al = np.asarray(layer.getchannel('A')) / 255 * inside; layer.putalpha(Image.fromarray((al * 255).astype(np.uint8)))
sh = Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(12)); sh = np.roll(np.asarray(sh) / 255, (10, 8), (0, 1)) * inside * .6
shadow = Image.fromarray(np.dstack([np.full((PX, PX), v, np.uint8) for v in (50, 20, 0)] + [(sh * 255).astype(np.uint8)]), 'RGBA')
out = Image.alpha_composite(Image.alpha_composite(coin, shadow), layer)
out.resize((700, 700), Image.LANCZOS).save(os.path.join(HERE, '../public/iglu/medal.webp'), quality=90, method=6)
