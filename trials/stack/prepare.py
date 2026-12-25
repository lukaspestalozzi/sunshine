"""Fetches the terrain (from spec/testdata), the map library and the font into both apps. Run by .github/workflows/stack-trial.yml."""
import io, json, math, pathlib, tarfile, urllib.request
import numpy as np
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = pathlib.Path(__file__).parent
TILES = HERE.parent.parent / "spec/testdata/mapterhorn"
SHELL, NATIVE = HERE / "apps/shell/src/main", HERE / "apps/native/src/main"
LAT, LON = 46.5935, 7.9091


def get(url):
    return urllib.request.urlopen(url, timeout=60).read()


# (name, zoom, tile ranges, half width); the sizes and origins are written into calc.js and Calc.kt
GRIDS = (("m12", 12, (2136, 2141), (1444, 1449), 1536), ("m11", 11, (1066, 1077), (718, 730), 1200), ("m10", 10, (528, 551), (290, 371), 1300))
EXPECT = {"m12": (2553, 2855, 1093632, 739545), "m11": (2400, 2400, 546124, 369340), "m10": (2600, 2600, 272361, 183970)}


def grid(zoom, xs, ys, half):
    n, r = 512 * 2**zoom, math.radians(LAT)
    cx = int((LON + 180) / 360 * n - 0.5 - xs[0] * 512)
    cy = int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n - 0.5 - ys[0] * 512)
    w, h = (xs[1] - xs[0] + 1) * 512, (ys[1] - ys[0] + 1) * 512
    x0, x1, y0, y1 = max(0, cx - half), min(w, cx + half), max(0, cy - half), min(h, cy + half)
    out = np.zeros((y1 - y0, x1 - x0), "<u2")  # 0 = unknown, else (height + 1000) * 10
    for x in range(xs[0] + x0 // 512, xs[0] + (x1 - 1) // 512 + 1):
        for y in range(ys[0] + y0 // 512, ys[0] + (y1 - 1) // 512 + 1):
            path = TILES / f"{zoom}/{x}/{y}.webp"
            if not path.exists():
                continue
            p = np.asarray(Image.open(path).convert("RGB")).astype(np.float64)
            t = np.round((p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 31768) * 10).astype("<u2")
            left, top = (x - xs[0]) * 512 - x0, (y - ys[0]) * 512 - y0
            a, b, c, d = max(0, left), min(x1 - x0, left + 512), max(0, top), min(y1 - y0, top + 512)
            out[c:d, a:b] = t[c - top : d - top, a - left : b - left]
    return out, (x1 - x0, y1 - y0, x0 + xs[0] * 512, y0 + ys[0] * 512)


for assets in (SHELL / "assets", NATIVE / "assets", NATIVE / "res/font"):
    assets.mkdir(parents=True, exist_ok=True)
for name, zoom, xs, ys, half in GRIDS:
    data, size = grid(zoom, xs, ys, half)
    assert size == EXPECT[name], (name, size)
    for app in (SHELL, NATIVE):
        data.tofile(app / f"assets/{name}.bin")
    print(name, size, f"{(data == 0).mean():.3f} unknown")

for f in ("index.html", "app.js", "calc.js", "worker.js"):
    (SHELL / "assets" / f).write_bytes((HERE / "web" / f).read_bytes())
lib = tarfile.open(fileobj=io.BytesIO(get("https://registry.npmjs.org/maplibre-gl/-/maplibre-gl-6.23.1.tgz")))
for f in ("maplibre-gl.mjs", "maplibre-gl-shared.mjs", "maplibre-gl-worker.mjs", "maplibre-gl.css"):
    (SHELL / "assets" / f).write_bytes(lib.extractfile(f"package/dist/{f}").read())

FONT = "@fontsource-variable/atkinson-hyperlegible-next"
version = json.loads(get(f"https://registry.npmjs.org/{FONT}/latest"))["version"]
pack = tarfile.open(fileobj=io.BytesIO(get(f"https://registry.npmjs.org/{FONT}/-/atkinson-hyperlegible-next-{version}.tgz")))
woff = pack.extractfile("package/files/atkinson-hyperlegible-next-latin-wght-normal.woff2").read()
(SHELL / "assets/ahn.woff2").write_bytes(woff)
for weight in (400, 600):
    font = TTFont(io.BytesIO(woff))
    font.flavor = None
    instantiateVariableFont(font, {"wght": weight}, inplace=True)
    font.save(NATIVE / f"res/font/ahn{weight}.ttf")
