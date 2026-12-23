"""Generates every texture and icon in the game from scratch (original work, no sources).
Tileable noise comes from filtering white noise in frequency space, which wraps perfectly."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
rng = np.random.default_rng(7)
OUT = os.path.join(os.path.dirname(__file__), '..', 'public')

def noise(n, beta, lo=1, stretch=(1, 1)):
    f = np.fft.fft2(rng.standard_normal((n, n)))
    ky = np.fft.fftfreq(n)[:, None] * n * stretch[0]
    kx = np.fft.fftfreq(n)[None, :] * n * stretch[1]
    k = np.sqrt(kx**2 + ky**2)
    amp = np.where(k < lo, 0, 1 / np.maximum(k, 1) ** beta)
    r = np.real(np.fft.ifft2(f * amp))
    r = (r - r.mean()) / r.std()
    return r

def normal(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    z = np.ones_like(h); l = np.sqrt(gx**2 + gy**2 + 1)
    return np.stack([-gx / l, gy / l, z / l], -1) * .5 + .5

def save(a, name, q=86):
    a = np.clip(a * 255, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(f'{OUT}/textures/{name}.webp', quality=q, method=6)

# ---- stone: weathered limestone: grain, pits, faint bedding and a few hairline cracks. Colour comes from the models and lighting.
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
N = 1024
mid, fine = noise(N, 1.3, 4), noise(N, .6, 20)
pts = rng.random((30, 2)) * N; gy, gx = np.mgrid[0:N, 0:N]
wob = np.stack([gx + 16 * noise(N, 1.8, 3), gy + 16 * noise(N, 1.8, 3)], -1) % N
d, ix = cKDTree(pts, boxsize=N).query(wob.reshape(-1, 2), k=2); edge = (d[:, 1] - d[:, 0]).reshape(N, N); cell = ix[:, 0].reshape(N, N)
crack = np.exp(-(edge / 2.0) ** 2) * np.clip(noise(N, 1.6, 2) * .9 + .1, 0, 1); blur = lambda a, s: gaussian_filter(a, s, mode='wrap'); big, grain = noise(N, 2.1, 2), noise(N, .15, 90)
bed = np.sin(np.arange(N)[:, None] / N * 2 * np.pi * 9 + 1.4 * noise(N, 2.0, 2)) ** 3                      # sediment laid down in bands
pits = np.clip(noise(N, .9, 22) + .7 * noise(N, 1.6, 4) - 2.15, 0, 1) ** .7                                # clusters of ragged pores, not dots
height = .55 * mid + .16 * fine + .05 * grain + .22 * bed + .5 * big - 1.5 * pits - 2.4 * crack
hollow = np.clip(blur(height, 14) - height, 0, 3) / 3
v = .88 + .045 * big + .03 * mid + .02 * fine + .018 * grain + .02 * bed - .3 * crack - .12 * pits - .16 * hollow
warm = np.clip(.5 + .25 * noise(N, 2.0, 2), 0, 1)[..., None]   # iron staining drifts between warm and cool
save(np.clip(v, 0, 1)[..., None] * (warm * np.array([1.03, .985, .92]) + (1 - warm) * np.array([.95, 1., 1.03])), 'stone_a', 88)
save(normal(blur(height, .7), .62), 'stone_n', 88)
rough = np.clip(.8 + .05 * mid + .12 * crack + .1 * pits - .05 * big, 0, 1)
# ---- metal: brushed bronze with verdigris in the low spots
br, blot = noise(N, .8, 6, (.12, 3)), noise(N, 1.9, 2)
pat = np.clip((blot + .4 * noise(N, 1.0, 8) - 1.55) * 1.2, 0, 1)[..., None]
base = (.92 + .025 * br + .03 * blot)[..., None] * np.array([1., .8, .52])
save(base * (1 - pat) + pat * np.array([.36, .62, .55]) * (.8 + .1 * mid[..., None]), 'metal_a')
save(normal(.2 * br + .5 * pat[..., 0], .14), 'metal_n', 90)
mr = np.clip(.34 + .07 * br + .4 * pat[..., 0], 0, 1)
# packed: R stone rough, G metal rough, B metalness of the metal set
save(np.stack([rough, mr, 1 - .8 * pat[..., 0]], -1), 'rough', 80)

# ---- cloth: a plain weave, over and under
W = 256; wy, wx = np.mgrid[0:W, 0:W] / W * 2 * np.pi * 12; ov = np.sin(wx) * np.sin(wy) > 0; warp_, weft = np.abs(np.sin(wx / 1)) ** .6, np.abs(np.sin(wy / 1)) ** .6
save(normal(blur(np.where(ov, warp_ * (.6 + .4 * weft), weft * (.6 + .4 * warp_)) * 2.4 + .25 * noise(W, .5, 20), .6), .6), 'cloth_n', 88)

# ---- floor disc mask: R bronze inlay, G groove height, B emissive glyphs. Glyph alphabet is invented here.
S = 2048
inlay, groove, glow = (Image.new('L', (S, S), 0) for _ in range(3))
di, dg, de = (ImageDraw.Draw(x) for x in (inlay, groove, glow))
C = S / 2
def ring(d, r, w): d.ellipse([C - r*C, C - r*C, C + r*C, C + r*C], outline=255, width=int(w * C))
for r, w in [(.985, .02), (.80, .008), (.66, .008), (.40, .012), (.17, .02)]: ring(di, r, w)
for r in (.93, .73, .60, .50, .32, .25): ring(dg, r, .004)
for r in (.79, .39, .15): ring(de, r, .0032)
def line(d, a, r0, r1, w): d.line([C+np.cos(a)*r0*C, C+np.sin(a)*r0*C, C+np.cos(a)*r1*C, C+np.sin(a)*r1*C], fill=255, width=w)
for i in range(48): line(dg, i*np.pi/24, .80, .965, 4)
for i in range(24): line(dg, i*np.pi/12 + .06, .40, .60, 4)
for i in range(12): line(di, i*np.pi/6, .17, .40, 9); line(dg, i*np.pi/6 + .26, .60, .66, 4)
for i in range(60):   # glyph band: nested arcs and ticks, each one a different "word"
    a = i * np.pi / 30; r = .73; cx, cy = C + np.cos(a)*r*C, C + np.sin(a)*r*C; s = .026 * C
    k = int(rng.integers(0, 5)); deg = np.degrees(a)
    de.arc([cx-s, cy-s, cx+s, cy+s], deg + 90*k, deg + 90*k + [180, 270, 220, 120, 330][k], fill=235, width=5)
    if k % 2: de.ellipse([cx-6, cy-6, cx+6, cy+6], fill=235)
    else: line(de, a, r - .012, r + .012, 5)
disc = Image.merge('RGB', [x.filter(ImageFilter.GaussianBlur(1.6)).resize((1024, 1024), Image.LANCZOS) for x in (inlay, groove, glow)])
disc.save(f'{OUT}/textures/disc.webp', quality=90, method=6)

# ---- icons: three broken concentric arcs around a core, the Echo Core mark
def icon(sz, pad, name):
    s = sz * 4; im = Image.new('RGB', (s, s), (9, 20, 22)); d = ImageDraw.Draw(im); c = s / 2
    R = c * (1 - pad)
    for k, (r, col, a0, a1) in enumerate([(1, (201, 162, 91), 25, 300), (.72, (239, 230, 210), 200, 480), (.45, (126, 226, 208), 80, 350)]):
        rr = R * r; d.arc([c-rr, c-rr, c+rr, c+rr], a0, a1, fill=col, width=int(R * .085))
    rr = R * .17; d.ellipse([c-rr, c-rr, c+rr, c+rr], fill=(239, 230, 210))
    im.resize((sz, sz), Image.LANCZOS).save(f'{OUT}/icons/{name}.png')
icon(192, .2, 'icon-192'); icon(512, .2, 'icon-512'); icon(512, .36, 'maskable-512'); icon(180, .24, 'apple-touch-icon')
