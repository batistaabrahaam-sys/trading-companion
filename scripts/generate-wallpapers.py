# Procedural wallpaper generator for Penguin Companion (original artwork, no external images).
# Usage: python3 scripts/generate-wallpapers.py public/wallpapers [scale] [ids...]   (needs numpy and Pillow)
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
ONLY = set(sys.argv[3:])
W, H = int(2560 * SCALE), int(1440 * SCALE)
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "thumbs"), exist_ok=True)


def rng(seed):
    return np.random.default_rng(seed)


def smooth_noise(seed, gw, gh, w=W, h=H):
    """Value noise: a gw x gh random grid upscaled with bicubic interpolation (fast, smooth)."""
    g = rng(seed).random((gh, gw)).astype(np.float32)
    im = Image.fromarray(g, "F").resize((w, h), Image.BICUBIC)
    return np.clip(np.asarray(im, np.float32), 0, 1)


def fbm(seed, base=4, octaves=5, w=W, h=H, gain=0.5):
    total = np.zeros((h, w), np.float32)
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        gw = int(base * 2 ** o * w / max(w, h)) + 2
        gh = int(base * 2 ** o * h / max(w, h)) + 2
        total += amp * smooth_noise(seed + o * 101, gw, gh, w, h)
        norm += amp
        amp *= gain
    return total / norm


def blur1d(a, sigma, axis):
    n = a.shape[axis]
    pad = int(3 * sigma) + 1
    a = np.pad(a, [(pad, pad) if i == axis else (0, 0) for i in range(a.ndim)], mode="reflect")
    N = a.shape[axis]
    g = np.exp(-2 * (np.pi * np.fft.rfftfreq(N) * sigma) ** 2)
    shape = [1] * a.ndim
    shape[axis] = -1
    out = np.fft.irfft(np.fft.rfft(a, axis=axis) * g.reshape(shape), n=N, axis=axis)
    return np.take(out, range(pad, pad + n), axis=axis).astype(np.float32)


def gblur(a, sigma):
    return blur1d(blur1d(a, sigma, 0), sigma, 1)


def grid():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    return x / W, y / H


def lerp(a, b, t):
    return a + (b - a) * t


def ramp(t, stops):
    """Piecewise-linear color ramp. stops: [(pos, (r,g,b)), ...]"""
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        m = (t >= p0) & (t <= p1)
        k = ((t - p0) / max(p1 - p0, 1e-6))[..., None]
        out = np.where(m[..., None], np.array(c0, np.float32) + (np.array(c1, np.float32) - np.array(c0, np.float32)) * k, out)
    return out


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def save(img, name):
    img = np.clip(img + rng(7).normal(0, 1.2, img.shape).astype(np.float32), 0, 255).astype(np.uint8)  # dither, avoids banding
    im = Image.fromarray(img, "RGB")
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=80, method=6)
    im.resize((480, 270), Image.LANCZOS).save(os.path.join(OUT, "thumbs", name + ".webp"), "WEBP", quality=78, method=6)
    print("saved", name, flush=True)


# ------------------------------------------------------------------ liquid chrome
def liquid(name, seed, base, tint, hi, env_dark, bands=5, warp=0.35, spec_pow=60.0):
    x, y = grid()
    ax = x * W / H
    f1 = fbm(seed, base=2, octaves=3)
    f2 = fbm(seed + 9, base=2, octaves=3)
    u = ax + warp * (f1 - 0.5) * 2
    v = y + warp * (f2 - 0.5) * 2
    field = np.sin(u * 2.2 + v * 3.1 + 1.3) * 0.5 + np.sin(u * 1.1 - v * 2.4 + 0.4) * 0.35 + (fbm(seed + 3, base=2, octaves=2) - 0.5)
    # ribbons: bright where the field crosses a few levels
    h = np.zeros_like(field)
    for i in range(bands):
        c = -0.9 + i * 1.8 / max(bands - 1, 1)
        h += np.exp(-((field - c) / 0.11) ** 2)
    h = gblur(np.clip(h / h.max(), 0, 1), 10 * SCALE)
    gy, gx = np.gradient(h)
    s = 180.0 * SCALE
    nx, ny, nz = -gx * s, -gy * s, np.ones_like(h)
    n = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nx, ny, nz = nx / n, ny / n, nz / n
    L = np.array([-0.45, -0.6, 0.66]); L /= np.linalg.norm(L)
    diff = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    # chrome environment: stripes from the normal direction
    envv = 0.5 + 0.5 * np.sin(nx * 7.0 + ny * 4.0)
    env = env_dark + (1 - env_dark) * envv ** 3
    hx, hy, hz = L[0], L[1], L[2] + 1
    hn = math.sqrt(hx * hx + hy * hy + hz * hz)
    spec = np.clip((nx * hx + ny * hy + nz * hz) / hn, 0, 1) ** spec_pow
    mask = np.clip(h * 1.6, 0, 1)
    rim = np.clip(np.sqrt(gx ** 2 + gy ** 2) * 60 * SCALE, 0, 1)
    bg = ramp(y + 0.15 * (x - 0.5), [(0, base[0]), (1, base[1])])
    glow = np.exp(-(((ax - ax.max() * 0.62) / 0.9) ** 2 + ((y - 0.35) / 0.6) ** 2))[..., None]
    bg = bg + np.array(tint, np.float32) * 0.10 * glow
    metal = (np.array(tint, np.float32) * (0.25 + 0.75 * env * diff)[..., None]) + np.array(hi, np.float32) * (spec[..., None] * 1.2 + rim[..., None] * 0.35)
    img = bg * (1 - mask[..., None]) + metal * mask[..., None]
    save(img, name)


# ------------------------------------------------------------------ abstract
def abstract_flow(name, seed, cols):
    x, y = grid()
    f = fbm(seed, base=2, octaves=3)
    t = y + 0.25 * np.sin(x * 5 + f * 4) + 0.15 * (f - 0.5)
    band = 0.5 + 0.5 * np.sin(t * 9 + x * 2)
    img = ramp(t * 0.8 + 0.1, cols)
    shade = 0.75 + 0.35 * band ** 2
    sheen = np.exp(-((band - 0.98) / 0.04) ** 2) * 60
    save(img * shade[..., None] + sheen[..., None], name)


def mesh(name, seed, bg, blobs):
    x, y = grid()
    ax = x * W / H
    img = np.zeros((H, W, 3), np.float32) + np.array(bg, np.float32)
    for (cx, cy, r, col) in blobs:
        d = ((ax - cx * W / H) ** 2 + (y - cy) ** 2) / r ** 2
        img += np.array(col, np.float32) * np.exp(-d)[..., None]
    f = fbm(seed, base=3, octaves=3)
    save(img * (0.92 + 0.16 * f[..., None]), name)


# ------------------------------------------------------------------ landscapes
def ridge(seed, base_y, amp, rough, w=W):
    r = rng(seed)
    n = 2 ** 12 + 1
    arr = np.zeros(n, np.float32)
    arr[0], arr[-1] = r.random(), r.random()
    step, scale = n - 1, 1.0
    while step > 1:
        half = step // 2
        mids = (arr[0 : n - 1 : step] + arr[step::step]) / 2
        arr[half::step] = mids + (r.random(mids.shape[0]) - 0.5) * scale
        scale *= rough
        step = half
    y = np.interp(np.linspace(0, n - 1, w), np.arange(n), arr)
    y = (y - y.min()) / (y.max() - y.min() + 1e-6)
    return (base_y - y * amp).astype(np.float32)


def landscape(name, seed, sky, layers, sun=None, water=None, snow=False, stars=0, moon=None, haze=(255, 255, 255), rocky=1.0):
    x, y = grid()
    img = ramp(y / 0.75, sky)
    if stars:
        r = rng(seed + 5)
        st = np.zeros((H, W), np.float32)
        n = int(stars * SCALE * SCALE)
        px, py = r.integers(0, W, n), r.integers(0, int(H * 0.6), n)
        st[py, px] = r.random(n) ** 3
        st = np.asarray(Image.fromarray(np.uint8(st * 255), "L").filter(ImageFilter.GaussianBlur(0.6 * SCALE)), np.float32) / 255 * 3
        img += st[..., None] * 255 * (1 - y[..., None] / 0.6).clip(0, 1)
    for body in (sun, moon):
        if body:
            cx, cy, rad, col, glow = body
            d = np.sqrt(((x - cx) * W / H) ** 2 + (y - cy) ** 2)
            disc = ss(rad, rad * 0.92, d)
            img = img * (1 - disc[..., None]) + np.array(col, np.float32) * disc[..., None]
            img += np.array(col, np.float32) * glow * np.exp(-(d / (rad * 6)) ** 2)[..., None]
            if moon is body:
                crater = fbm(seed + 77, base=24, octaves=3)
                img -= (disc * (crater - 0.5) * 50)[..., None]
    horizon = layers[-1][0] if water else 1.0
    for i, (by, amp, rough, col, mix) in enumerate(layers):
        ry = ridge(seed + i * 13, by, amp, rough)
        m = (y > ry[None, :]).astype(np.float32)
        m = np.asarray(Image.fromarray(np.uint8(m * 255), "L").filter(ImageFilter.GaussianBlur(1.0 * SCALE)), np.float32) / 255
        tex = fbm(seed + i * 31, base=18, octaves=4)
        rock = fbm(seed + i * 37, base=14, octaves=5, gain=0.55)
        relief = np.gradient(gblur(rock, 1.2 * SCALE), axis=1) * W * 0.02 * rocky
        slope = gblur(np.gradient(ry)[None, :].repeat(1, 0), 2 * SCALE)[0] * W
        depth = np.clip((y - ry[None, :]) / 0.25, 0, 1)
        lit = 1 + np.tanh(-slope * 0.8)[None, :] * 0.22 * np.exp(-depth * 4) - relief * 0.35
        c = np.array(col, np.float32)[None, None, :] * (0.85 + 0.2 * tex[..., None]) * lit[..., None] * (1 - 0.2 * depth[..., None])
        if snow and i < len(layers) - 1:
            alt = (by - y) / (amp + 1e-6)
            streak = fbm(seed + i * 41, base=40, octaves=3, w=W, h=H)
            streak = np.asarray(Image.fromarray(streak, "F").resize((W // 3 + 1, 40)).resize((W, H), Image.BICUBIC), np.float32)
            sn = ss(0.45, 0.62, alt + 0.12 * (streak - 0.5) + 0.1 * (tex - 0.5)) * ss(0.9, 1.0, lit)
            sn = np.clip(sn + ss(0.6, 0.75, alt) * 0.8, 0, 1)
            c = c * (1 - sn[..., None]) + np.array([236, 242, 250], np.float32) * np.clip(0.7 + 0.35 * (lit[..., None] - 0.8), 0.55, 1.05) * sn[..., None]
        c = c * (1 - mix) + np.array(haze, np.float32) * mix
        img = img * (1 - m[..., None]) + c * m[..., None]
    if water:
        wy, wcol = water
        top = int(wy * H)
        refl = img[top - 1::-1][: H - top].copy()
        if refl.shape[0] < H - top:
            refl = np.concatenate([refl, np.repeat(refl[-1:], H - top - refl.shape[0], 0)], 0)
        rip = fbm(seed + 3, base=40, octaves=2, w=W, h=H - top)
        shift = ((rip - 0.5) * 18 * SCALE).astype(np.int32)
        cols = (np.arange(W)[None, :] + shift) % W
        refl = refl[np.arange(H - top)[:, None], cols]
        k = np.linspace(0.55, 0.85, H - top)[:, None, None]
        water_img = refl * (1 - k) + np.array(wcol, np.float32) * k
        streak = (np.sin(np.arange(H - top) * 0.9 / SCALE)[:, None] * (rip - 0.5)).clip(0, 1) * 30
        img[top:] = water_img + streak[..., None]
    return img


def trees(img, seed, base_y, count, h0, h1, col):
    im = Image.fromarray(np.uint8(np.clip(img, 0, 255)), "RGB")
    d = ImageDraw.Draw(im)
    r = rng(seed)
    for _ in range(int(count)):
        cx = r.random() * W
        hh = (h0 + (h1 - h0) * r.random()) * H
        by = base_y * H + r.random() * 0.06 * H
        ww = hh * 0.28
        for k in range(6):
            t = k / 6
            yy = by - hh * t
            d.polygon([(cx - ww * (1 - t * 0.85), yy), (cx + ww * (1 - t * 0.85), yy), (cx, yy - hh * 0.32)], fill=col)
        d.rectangle([cx - ww * 0.06, by, cx + ww * 0.06, by + hh * 0.08], fill=col)
    return np.asarray(im, np.float32)


# ------------------------------------------------------------------ space
def space(name, seed, nebula_cols, planet=None):
    x, y = grid()
    img = np.zeros((H, W, 3), np.float32) + np.array([3, 4, 10], np.float32)
    f = fbm(seed, base=3, octaves=6)
    g = fbm(seed + 1, base=5, octaves=5)
    rid = 1 - np.abs(2 * fbm(seed + 4, base=4, octaves=6, gain=0.55) - 1)
    dens = ss(0.4, 0.75, f) * (0.35 + 0.9 * g) * (0.35 + 1.1 * rid ** 3)
    img += ramp(g, nebula_cols) * dens[..., None]
    r = rng(seed + 2)
    st = np.zeros((H, W), np.float32)
    n = int(9000 * SCALE * SCALE)
    st[r.integers(0, H, n), r.integers(0, W, n)] = r.random(n) ** 4
    big = np.zeros((H, W), np.float32)
    m = int(140 * SCALE * SCALE)
    big[r.integers(0, H, m), r.integers(0, W, m)] = 1
    big = np.asarray(Image.fromarray(np.uint8(big * 255), "L").filter(ImageFilter.GaussianBlur(2.2 * SCALE)), np.float32) / 255 * 6
    img += (st * 255 + big.clip(0, 1) * 255)[..., None]
    if planet:
        cx, cy, rad, col, atm = planet
        d = np.sqrt(((x - cx) * W / H) ** 2 + (y - cy) ** 2)
        disc = ss(rad, rad * 0.995, d)
        lx = ((x - cx) * W / H) / rad
        ly = (y - cy) / rad
        light = np.clip(0.2 - lx * 0.6 - ly * 0.5, 0, 1)
        band = fbm(seed + 11, base=3, octaves=4, gain=0.6)
        surf = np.array(col, np.float32) * (0.5 + 0.7 * band[..., None]) * light[..., None]
        img = img * (1 - disc[..., None]) + surf * disc[..., None]
        ring = np.exp(-((d - rad) / (rad * 0.02)) ** 2) * np.clip(0.4 - lx * 0.6 - ly * 0.6, 0, 1)
        img += np.array(atm, np.float32) * ring[..., None] * 1.4
    save(img, name)


# ------------------------------------------------------------------ technology
def tech_grid(name, seed, col):
    x, y = grid()
    hz = 0.52
    img = ramp(y, [(0, (6, 4, 18)), (hz, (28, 12, 52)), (hz + 0.001, (6, 6, 16)), (1, (2, 2, 8))])
    below = y > hz
    z = 1.0 / np.maximum(y - hz, 1e-3)
    gx = np.abs(((x - 0.5) * z * 0.9) % 1 - 0.5)
    gz = np.abs((z * 0.35) % 1 - 0.5)
    width = 0.012 * z ** 0.5
    line = np.maximum(ss(width * 3, 0, gx), ss(width * 3, 0, gz)) * below * np.clip((y - hz) * 6, 0, 1)
    glow_h = np.exp(-((y - hz) / 0.05) ** 2)
    sun_d = np.sqrt(((x - 0.5) * W / H) ** 2 + (y - (hz - 0.12)) ** 2)
    sun = ss(0.17, 0.165, sun_d) * (y < hz) * (0.6 + 0.4 * (np.sin(y * 220 / SCALE * SCALE) > -0.2 + (y - 0.25) * 4))
    img += np.array(col, np.float32) * (line * 1.1 + glow_h * 0.6)[..., None]
    img = img * (1 - sun[..., None]) + ramp((y - 0.23) / 0.17, [(0, (255, 214, 120)), (1, (255, 70, 170))]) * sun[..., None]
    img += np.array([255, 80, 170], np.float32) * (np.exp(-(sun_d / 0.35) ** 2) * 0.25 * (y < hz))[..., None]
    save(img, name)


def circuit(name, seed, col):
    r = rng(seed)
    base = Image.new("RGB", (W, H), (4, 8, 14))
    lines = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(lines)
    step = int(40 * SCALE)
    for _ in range(int(110)):
        x0 = r.integers(0, W // step) * step
        y0 = r.integers(0, H // step) * step
        pts = [(x0, y0)]
        for _ in range(r.integers(3, 9)):
            dx, dy = [(1, 0), (0, 1), (1, 1), (-1, 0), (0, -1), (1, -1)][r.integers(0, 6)]
            L = r.integers(1, 6) * step
            x0, y0 = x0 + dx * L, y0 + dy * L
            pts.append((x0, y0))
        lw = max(1, int(2 * SCALE))
        d.line(pts, fill=int(110 + r.integers(0, 145)), width=lw)
        ex, ey = pts[-1]
        rr = int(5 * SCALE)
        d.ellipse([ex - rr, ey - rr, ex + rr, ey + rr], outline=255, width=lw)
    a = np.asarray(lines, np.float32) / 255
    glow = np.asarray(lines.filter(ImageFilter.GaussianBlur(8 * SCALE)), np.float32) / 255
    x, y = grid()
    vign = np.exp(-(((x - 0.5) / 0.7) ** 2 + ((y - 0.5) / 0.7) ** 2))
    img = np.asarray(base, np.float32) + np.array(col, np.float32) * (a * 0.8 + glow * 1.8)[..., None] * vign[..., None]
    img += np.array(col, np.float32) * 0.12 * vign[..., None]
    save(img, name)


# ------------------------------------------------------------------ architecture
def skyline(name, seed):
    x, y = grid()
    img = ramp(y / 0.8, [(0, (8, 10, 30)), (0.6, (40, 32, 78)), (1, (210, 110, 120))])
    im = Image.fromarray(np.uint8(np.clip(img, 0, 255)), "RGB")
    d = ImageDraw.Draw(im)
    r = rng(seed)
    for layer, (col, hmin, hmax, wmin, wmax, lit) in enumerate(
        [((30, 26, 56), 0.25, 0.45, 60, 140, 0.05), ((18, 16, 36), 0.2, 0.55, 70, 180, 0.12), ((8, 8, 18), 0.12, 0.62, 90, 220, 0.2)]
    ):
        xx = -50
        while xx < W:
            bw = int((wmin + r.random() * (wmax - wmin)) * SCALE)
            bh = int((hmin + r.random() * (hmax - hmin)) * H)
            top = H - bh
            d.rectangle([xx, top, xx + bw, H], fill=col)
            if r.random() < 0.3:
                d.rectangle([xx + bw * 0.4, top - bh * 0.08, xx + bw * 0.6, top], fill=col)
            ws, hs = int(10 * SCALE), int(14 * SCALE)
            for wy in range(top + hs, H - hs, int(hs * 1.9)):
                for wx in range(xx + ws, xx + bw - ws, int(ws * 2.1)):
                    if r.random() < lit:
                        c = (255, 214, 150) if r.random() < 0.8 else (170, 210, 255)
                        d.rectangle([wx, wy, wx + ws, wy + hs], fill=c)
            xx += bw + int(r.random() * 10 * SCALE)
    img = np.asarray(im, np.float32)
    glow = np.asarray(im.filter(ImageFilter.GaussianBlur(6 * SCALE)), np.float32)
    save(img * 0.85 + glow * 0.35, name)


def arches(name, seed):
    x, y = grid()
    ax = (x - 0.5) * W / H
    img = ramp(y, [(0, (226, 220, 210)), (1, (180, 170, 158))])
    im = Image.fromarray(np.uint8(img), "RGB")
    d = ImageDraw.Draw(im)
    vx, vy = W * 0.5, H * 0.56
    for i in range(14, -1, -1):
        s = 0.92 ** (i * 2.2)
        hw, hh = W * 0.42 * s, H * 0.9 * s
        top = vy - hh * 0.62
        shade = int(120 + 120 * (1 - s))
        wall = (shade, int(shade * 0.95), int(shade * 0.88))
        d.rectangle([vx - hw * 1.35, top - hh * 0.4, vx + hw * 1.35, vy + hh * 0.45], fill=wall)
        inner = (int(shade * 0.62 + 60), int(shade * 0.58 + 58), int(shade * 0.52 + 55))
        d.rectangle([vx - hw, top + hw, vx + hw, vy + hh * 0.45], fill=inner)
        d.pieslice([vx - hw, top, vx + hw, top + 2 * hw], 180, 360, fill=inner)
    img = np.asarray(im, np.float32)
    light = np.exp(-(((x - 0.5) / 0.12) ** 2 + ((y - 0.5) / 0.35) ** 2))
    img = img + np.array([255, 236, 205], np.float32) * light[..., None] * 0.35
    f = fbm(seed, base=60, octaves=2)
    save(img * (0.95 + 0.08 * f[..., None]), name)


def towers(name, seed):
    """Looking up between glass towers: converging facades with sky reflections."""
    x, y = grid()
    img = ramp(y, [(0, (120, 170, 235)), (1, (200, 225, 250))])
    im = Image.fromarray(np.uint8(img), "RGB")
    d = ImageDraw.Draw(im)
    r = rng(seed)
    vx, vy = W * 0.5, -H * 0.9
    for side in (-1, 1):
        for k, (x0, x1, shade) in enumerate([(0.0, 0.2, 0.55), (0.2, 0.36, 0.75), (0.36, 0.44, 0.95)]):
            xa = W * 0.5 + side * W * (0.5 - x0) * 1.15
            xb = W * 0.5 + side * W * (0.5 - x1) * 1.15
            t = 0.35 + 0.08 * k
            poly = [(xa, H), (xb, H), (lerp(xb, vx, t), lerp(H, vy, t)), (lerp(xa, vx, t), lerp(H, vy, t))]
            base = np.array([40, 70, 120]) * shade + 30
            d.polygon(poly, fill=tuple(int(v) for v in base))
            rows = 26
            for j in range(rows):
                u0, u1 = j / rows * t, (j + 0.55) / rows * t
                for m in range(7):
                    a0, a1 = m / 7, (m + 0.82) / 7
                    def P(a, u):
                        xl = lerp(xa, vx, u)
                        xr = lerp(xb, vx, u)
                        return (lerp(xl, xr, a), lerp(H, vy, u))
                    q = [P(a0, u0), P(a1, u0), P(a1, u1), P(a0, u1)]
                    g = 0.75 + 0.5 * r.random() + 0.6 * (j / rows)
                    col = np.clip(np.array([150, 195, 245]) * shade * g, 0, 255)
                    d.polygon(q, fill=tuple(int(v) for v in col))
    img = np.asarray(im, np.float32)
    glow = np.exp(-(((x - 0.5) / 0.2) ** 2 + (y / 0.5) ** 2))
    img = img + np.array([255, 250, 235], np.float32) * glow[..., None] * 0.35
    save(img, name)


def main():
    jobs = {
        "liquid-dark": lambda: liquid("liquid-dark", 11, [(4, 6, 12), (10, 13, 24)], (150, 178, 230), (235, 245, 255), 0.05),
        "liquid-graphite": lambda: liquid("liquid-graphite", 21, [(40, 43, 50), (24, 26, 31)], (190, 196, 210), (250, 252, 255), 0.2),
        "liquid-pearl": lambda: liquid("liquid-pearl", 31, [(232, 235, 241), (206, 212, 224)], (214, 222, 238), (255, 255, 255), 0.55, spec_pow=30),
        "liquid-aurora": lambda: liquid("liquid-aurora", 41, [(6, 6, 20), (14, 8, 34)], (120, 150, 255), (220, 200, 255), 0.08, bands=4),
        "abstract-flow": lambda: abstract_flow("abstract-flow", 51, [(0, (20, 30, 90)), (0.35, (70, 60, 190)), (0.65, (210, 90, 170)), (1, (255, 170, 120))]),
        "abstract-prism": lambda: mesh("abstract-prism", 61, (10, 10, 24), [(0.2, 0.25, 0.5, (60, 120, 255)), (0.8, 0.2, 0.45, (200, 80, 255)), (0.6, 0.85, 0.5, (40, 220, 200)), (0.1, 0.9, 0.4, (255, 120, 90))]),
        "nature-alps": lambda: save(
            landscape("nature-alps", 71, [(0, (52, 110, 200)), (0.6, (130, 180, 235)), (1, (200, 225, 245))],
                      [(0.52, 0.16, 0.55, (120, 140, 170), 0.45), (0.6, 0.22, 0.55, (90, 105, 125), 0.25), (0.72, 0.26, 0.5, (88, 92, 92), 0.1), (0.9, 0.18, 0.5, (70, 110, 50), 0.0)],
                      snow=True, haze=(200, 220, 240)), "nature-alps"),
        "nature-lake": lambda: save(
            landscape("nature-lake", 81, [(0, (120, 130, 170)), (0.5, (235, 175, 160)), (1, (250, 210, 170))],
                      [(0.5, 0.12, 0.5, (130, 125, 150), 0.45), (0.56, 0.18, 0.55, (95, 95, 115), 0.3), (0.62, 0.1, 0.5, (60, 70, 70), 0.1)],
                      sun=(0.62, 0.47, 0.035, (255, 230, 200), 0.5), water=(0.62, (60, 80, 100)), haze=(240, 200, 190)), "nature-lake"),
        "nature-forest": lambda: save(
            trees(landscape("nature-forest", 91, [(0, (30, 60, 80)), (0.6, (140, 170, 160)), (1, (230, 220, 190))],
                            [(0.5, 0.15, 0.5, (90, 115, 115), 0.45), (0.62, 0.2, 0.55, (50, 75, 70), 0.25)], haze=(200, 215, 200)),
                  92, 0.86, 70 * SCALE, 0.25, 0.5, (12, 28, 24)), "nature-forest"),
        "space-nebula": lambda: space("space-nebula", 101, [(0, (40, 30, 140)), (0.5, (150, 60, 200)), (1, (40, 200, 255))]),
        "space-planet": lambda: space("space-planet", 111, [(0, (20, 40, 110)), (1, (60, 140, 220))], planet=(0.72, 1.25, 0.75, (90, 130, 200), (120, 200, 255))),
        "space-moon": lambda: save(
            landscape("space-moon", 121, [(0, (4, 6, 20)), (0.7, (20, 30, 70)), (1, (60, 70, 120))],
                      [(0.6, 0.18, 0.5, (40, 50, 90), 0.3), (0.7, 0.22, 0.55, (22, 28, 52), 0.15), (0.85, 0.2, 0.5, (8, 10, 22), 0.0)],
                      stars=2500, moon=(0.62, 0.28, 0.06, (230, 235, 245), 0.35), snow=True, haze=(60, 70, 120)), "space-moon"),
        "minimal-dunes": lambda: save(
            landscape("minimal-dunes", 131, [(0, (236, 214, 196)), (1, (248, 236, 222))],
                      [(0.62, 0.1, 0.42, (222, 186, 156), 0.2), (0.74, 0.14, 0.4, (206, 160, 126), 0.1), (0.9, 0.16, 0.38, (186, 136, 104), 0.0)],
                      sun=(0.3, 0.3, 0.05, (255, 246, 232), 0.25), haze=(246, 228, 214), rocky=0.0), "minimal-dunes"),
        "minimal-fog": lambda: mesh("minimal-fog", 141, (196, 204, 214), [(0.3, 0.3, 0.6, (40, 40, 40)), (0.8, 0.7, 0.5, (-30, -25, -15))]),
        "dark-obsidian": lambda: liquid("dark-obsidian", 151, [(3, 3, 5), (8, 9, 12)], (60, 66, 80), (160, 170, 190), 0.02, bands=3, spec_pow=90),
        "dark-ember": lambda: mesh("dark-ember", 161, (6, 4, 6), [(0.5, 1.05, 0.55, (150, 50, 20)), (0.85, 0.95, 0.3, (120, 30, 60))]),
        "arch-skyline": lambda: skyline("arch-skyline", 171),
        "arch-towers": lambda: towers("arch-towers", 181),
        "tech-grid": lambda: tech_grid("tech-grid", 191, (120, 90, 255)),
        "tech-circuit": lambda: circuit("tech-circuit", 201, (40, 200, 255)),
    }
    for k, fn in jobs.items():
        if not ONLY or k in ONLY:
            fn()


main()
