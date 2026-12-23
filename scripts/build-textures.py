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

# ---- stone: chiselled planes with a few hairline cracks. The colour comes from the models and the lighting.
from scipy.spatial import cKDTree
N = 512
mid, fine = noise(N, 1.3, 4), noise(N, .6, 20)
pts = rng.random((46, 2)) * N; gy, gx = np.mgrid[0:N, 0:N]
wob = np.stack([gx + 7 * noise(N, 1.8, 3), gy + 7 * noise(N, 1.8, 3)], -1) % N
d, ix = cKDTree(pts, boxsize=N).query(wob.reshape(-1, 2), k=2); edge = (d[:, 1] - d[:, 0]).reshape(N, N); cell = ix[:, 0].reshape(N, N)
crack = np.exp(-(edge / 2.0) ** 2) * np.clip(noise(N, 1.6, 2) * .9 + .1, 0, 1); tone = rng.uniform(-1, 1, 46)[cell]
v = .9 + .035 * tone + .018 * mid + .012 * fine - .34 * crack
save(np.clip(v, 0, 1)[..., None] * np.array([1., 1., .99]), 'stone_a')
tilt = rng.uniform(-.13, .13, (46, 2))[cell]; nn = normal(.25 * mid + .1 * fine - 2.2 * crack, .2) * 2 - 1; nn[..., :2] += tilt; nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
save(nn * .5 + .5, 'stone_n', 90)
rough = np.clip(.82 + .04 * tone + .1 * crack, 0, 1)
# ---- metal: brushed bronze with verdigris in the low spots
br, blot = noise(N, .7, 6, (.12, 3)), noise(N, 1.9, 2)
pat = np.clip((blot + .4 * noise(N, 1.0, 8) - 1.5) * 1.2, 0, 1)[..., None]
base = (.92 + .025 * br + .03 * blot)[..., None] * np.array([1., .8, .52])
save(base * (1 - pat) + pat * np.array([.36, .62, .55]) * (.8 + .1 * mid[..., None]), 'metal_a')
save(normal(.2 * br + .5 * pat[..., 0], .14), 'metal_n', 90)
mr = np.clip(.34 + .07 * br + .4 * pat[..., 0], 0, 1)
# packed: R stone rough, G metal rough, B metalness of the metal set
save(np.stack([rough, mr, 1 - .8 * pat[..., 0]], -1), 'rough', 90)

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
