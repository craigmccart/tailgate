"""Red audit for rendered props. Alarm red is reserved for detection and
alarm states (ruling G3), so no prop the game draws may read as red.

Run with plain Python plus Pillow and numpy, from the repo root:

  python tools/render/audit_red.py van barrier desk ...

For each prop id it opens public/assets/rendered/props/<id>.png, counts the
opaque pixels (alpha above 128) whose hue is within 15 degrees of pure red,
with saturation above 0.45 and value above 0.35, and prints that count as a
share of the opaque pixels. It exits 1 if any share is above 0.5 percent.

This is wider than the render step's own check, which only catches pixels
close to #FF3B30 itself: tail lights, red stripes and dark reds count here.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PROPS = ROOT / "public/assets/rendered/props"

ALPHA_MIN = 128
HUE_WINDOW_DEG = 15.0
SATURATION_MIN = 0.45
VALUE_MIN = 0.35
MAX_SHARE_PERCENT = 0.5


def red_share(path: Path) -> tuple[float, int, int]:
    """Share (percent) of opaque pixels that read as red, plus both counts."""
    rgba = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32)
    opaque = rgba[..., 3] > ALPHA_MIN
    rgb = rgba[..., :3][opaque] / 255.0
    total = int(opaque.sum())
    if total == 0:
        return 0.0, 0, 0
    high = rgb.max(axis=1)
    low = rgb.min(axis=1)
    chroma = high - low
    value = high
    saturation = np.where(high > 0, chroma / np.where(high > 0, high, 1), 0)
    # Hue in degrees, the standard HSV formula.
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    safe = np.where(chroma > 0, chroma, 1)
    hue = np.zeros_like(high)
    is_r = (high == r) & (chroma > 0)
    is_g = (high == g) & (chroma > 0) & ~is_r
    is_b = (chroma > 0) & ~is_r & ~is_g
    hue[is_r] = (60.0 * ((g - b) / safe))[is_r] % 360.0
    hue[is_g] = (60.0 * ((b - r) / safe) + 120.0)[is_g]
    hue[is_b] = (60.0 * ((r - g) / safe) + 240.0)[is_b]
    near_red = (hue <= HUE_WINDOW_DEG) | (hue >= 360.0 - HUE_WINDOW_DEG)
    hits = int((near_red & (chroma > 0) & (saturation > SATURATION_MIN) & (value > VALUE_MIN)).sum())
    return 100.0 * hits / total, hits, total


def main(ids: list[str]) -> int:
    if not ids:
        print("usage: python tools/render/audit_red.py <prop id> ...")
        return 2
    failed = []
    for pid in ids:
        path = PROPS / f"{pid}.png"
        if not path.is_file():
            print(f"{pid}: MISSING {path}")
            failed.append(pid)
            continue
        share, hits, total = red_share(path)
        flag = "FAIL" if share > MAX_SHARE_PERCENT else "ok"
        print(f"{pid}: {share:.3f}% red ({hits} of {total} opaque px) {flag}")
        if share > MAX_SHARE_PERCENT:
            failed.append(pid)
    if failed:
        print("red audit FAILED: " + ", ".join(failed))
        return 1
    print("red audit OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
