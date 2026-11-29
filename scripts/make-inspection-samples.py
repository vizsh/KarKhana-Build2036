"""
Renders the visual-inspection sample set in public/samples/inspection/.

These are computer-rendered images of a turned steel flange, not photographs. Every image uses the
same pose, lighting and camera, like a fixtured inspection station, so the golden-reference method
can compare them pixel for pixel. Defects are drawn on purpose and listed in manifest.json.

    python -I scripts/make-inspection-samples.py
"""
import json
import math
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "samples" / "inspection"
S = 640
C = S / 2
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
dx, dy = xx - C, yy - C
r = np.hypot(dx, dy)
th = np.arctan2(dy, dx)


def flange(seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    # background: dark fixture plate with fine grain
    img = np.full((S, S), 0.13, np.float32) + rng.normal(0, 0.012, (S, S)).astype(np.float32)
    body = r < 278
    # turned face: concentric tool marks + broad lighting from the upper left
    marks = 0.035 * np.sin(r * 2.1) + 0.02 * np.sin(r * 0.37 + 1.3)
    light = 0.62 + 0.22 * (-(dx * 0.55 + dy * 0.8) / 278)
    spec = 0.25 * np.exp(-((th + 2.2) ** 2) / 0.08) * np.clip(1 - np.abs(r - 190) / 90, 0, 1)
    face = light + marks + spec + rng.normal(0, 0.012, (S, S))
    img = np.where(body, face, img)
    # chamfers (bright rings) and the bore
    for rr, w, v in [(276, 4, 0.9), (82, 3, 0.85)]:
        img = np.where(np.abs(r - rr) < w, v - 0.15 * (dy / rr).clip(-1, 1), img)
    img = np.where(r < 80, 0.07 + 0.05 * (1 - r / 80) + rng.normal(0, 0.01, (S, S)), img)
    # six bolt holes with an inner shadow
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        hx, hy = C + 206 * math.cos(a), C + 206 * math.sin(a)
        hr = np.hypot(xx - hx, yy - hy)
        img = np.where(np.abs(hr - 21) < 2.2, 0.82, img)
        img = np.where(hr < 19.5, 0.06 + 0.06 * ((yy - hy) / 19.5).clip(-1, 1) ** 2, img)
    return img


def to_rgb(g: np.ndarray, tint=(1.0, 0.985, 0.96)) -> Image.Image:
    g = np.clip(g, 0, 1)
    rgb = np.stack([g * tint[0], g * tint[1], g * tint[2]], -1)
    return Image.fromarray((rgb * 255).astype(np.uint8), "RGB")


def scratch(img: Image.Image, seed: int):
    d = ImageDraw.Draw(img, "RGBA")
    pts = [(C + 70 + t * 1.6, C - 150 + t * 1.05 + 10 * math.sin(t / 14)) for t in range(0, 120, 2)]
    d.line(pts, fill=(30, 30, 32, 235), width=6)
    d.line([(x + 1, y + 1) for x, y in pts], fill=(240, 240, 236, 90), width=1)


def pits(img: Image.Image, seed: int):
    rng = np.random.default_rng(seed)
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(9):
        x, y, rr = C - 150 + rng.normal(0, 14), C + 95 + rng.normal(0, 12), rng.uniform(2, 4.5)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(28, 26, 26, 235))


def burr(img: Image.Image, seed: int):
    d = ImageDraw.Draw(img, "RGBA")
    a = math.pi / 6
    hx, hy = C + 206 * math.cos(a), C + 206 * math.sin(a)
    d.polygon([(hx + 18, hy - 6), (hx + 36, hy + 2), (hx + 18, hy + 9)], fill=(246, 246, 240, 255))


def crack(img: Image.Image, seed: int):
    d = ImageDraw.Draw(img, "RGBA")
    x, y = C - 82, C - 10
    pts = [(x, y)]
    for i in range(44):
        x -= 3.2
        y += math.sin(i * 1.7) * 2.4 - 0.6
        pts.append((x, y))
    d.line(pts, fill=(18, 18, 20, 240), width=3)


def rust(img: Image.Image, seed: int):
    rng = np.random.default_rng(seed)
    a = np.array(img).astype(np.float32)
    cx, cy = C + 120, C + 150
    m = np.exp(-(((xx - cx) / 60) ** 2 + ((yy - cy) / 38) ** 2)) * (0.7 + 0.3 * rng.random((S, S)))
    m = np.clip(m * 1.4, 0, 1)[..., None]
    a = a * (1 - m) + np.array([128, 62, 30], np.float32) * m
    img.paste(Image.fromarray(a.clip(0, 255).astype(np.uint8)))


def chatter(img: Image.Image, seed: int):
    a = np.array(img).astype(np.float32)
    band = (r > 120) & (r < 262) & (th > -0.6) & (th < 1.3)
    a[band] *= (1 + 0.38 * np.sin(th[band] * 46))[..., None]
    img.paste(Image.fromarray(a.clip(0, 255).astype(np.uint8)))


SAMPLES = [
    ("golden-reference.png", None, "pass", "Golden reference: a good part, used as the comparison image"),
    ("part-0411-good.png", None, "pass", "Good part from the same batch (small sensor-noise differences only)"),
    ("part-0412-scratch.png", scratch, "review", "Handling scratch across the turned face"),
    ("part-0413-pitting.png", pits, "review", "Cluster of pits (porosity) in the lower-left face"),
    ("part-0414-burr.png", burr, "review", "Burr left on a bolt-hole edge"),
    ("part-0415-crack.png", crack, "review", "Hairline crack running out from the bore"),
    ("part-0416-rust.png", rust, "reject", "Corrosion stain from coolant left on the part"),
    ("part-0417-chatter.png", chatter, "reject", "Chatter marks: tool vibration during turning"),
]


MODEL_VERDICT = {"part-0412-scratch.png": "reject", "part-0413-pitting.png": "reject", "part-0414-burr.png": "reject", "part-0415-crack.png": "reject", "part-0416-rust.png": "review", "part-0417-chatter.png": "reject"}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    base = flange(7)
    manifest = []
    for i, (name, fn, expect, desc) in enumerate(SAMPLES):
        noise_seed = 7 if name == "golden-reference.png" else 100 + i
        g = base + np.random.default_rng(noise_seed).normal(0, 0.006, (S, S)).astype(np.float32)
        img = to_rgb(g)
        if fn:
            fn(img, i)
        img = img.filter(ImageFilter.GaussianBlur(0.6))
        img.save(OUT / name, optimize=True)
        manifest.append({"file": name, "defect": desc, "expected_model": MODEL_VERDICT.get(name, "pass"), "expected_reference": expect})
    (OUT / "manifest.json").write_text(json.dumps({"part": "Turned steel flange, 6 bolt holes", "camera": "fixed, top-down, diffuse light from upper left", "note": "Computer-rendered images for testing the inspection screen, not photographs.", "reference": "golden-reference.png", "training": [f"train/good-{k:02d}.png" for k in range(1, 17)], "samples": manifest}, indent=2))
    # training set for the anomaly model: good parts only, with the variation a real fixture shows
    train = OUT / "train"
    train.mkdir(exist_ok=True)
    rng = np.random.default_rng(42)
    for k in range(16):
        g = base * rng.uniform(0.95, 1.05) + rng.normal(0, 0.006, (S, S)).astype(np.float32)
        img = to_rgb(np.roll(g, (int(rng.integers(-2, 3)), int(rng.integers(-2, 3))), axis=(0, 1)))
        img = img.rotate(float(rng.uniform(-1.0, 1.0)), resample=Image.BICUBIC, fillcolor=(33, 33, 33))
        img = img.filter(ImageFilter.GaussianBlur(0.6)).resize((320, 320), Image.LANCZOS)
        img.save(train / f"good-{k + 1:02d}.png", optimize=True)
    print("wrote", len(manifest), "images to", OUT, "and 16 training images to", train)


if __name__ == "__main__":
    main()
