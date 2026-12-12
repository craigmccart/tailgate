"""Checks the rendered manifest and sheets against the Phase 24 rules.

Run with plain Python plus Pillow, from the repo root:

  python tools/render/check_manifest.py

Prints "manifest OK" or stops on the first broken rule. This is the assets
track's test; later tasks extend it.
"""

import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
m = json.loads((ROOT / "public/assets/rendered/manifest.json").read_text(encoding="utf-8"))
sheets = [a for a in m["assets"] if a["kind"] == "character_sheet"]
by = {}
for a in sheets:
    by.setdefault(a["game_sprite"], {})[a["animation"]] = a


def x_extent(sheet, frame):
    img = Image.open(ROOT / "public/assets/rendered" / sheet["file"]).getchannel("A")
    w = sheet["frame_px"][0]
    box = img.crop((frame * w, 0, frame * w + w, w)).point(lambda v: 255 if v > 128 else 0).getbbox()
    return box[2] - box[0]


def check():
    for sprite in ("guard", "staff_a", "staff_b", "staff_hivis"):
        anims = by[sprite]
        assert {"idle", "walk"} <= set(anims), sprite
        assert {tuple(a["frame_px"]) for a in anims.values()} == {(192, 192)}, sprite
        assert "run cycle" not in anims["walk"]["notes"], sprite
    assert "run" in by["guard"]
    walk = max(x_extent(by["guard"]["walk"], f) for f in range(16))
    run = max(x_extent(by["guard"]["run"], f) for f in range(16))
    assert walk <= 0.8 * run, (walk, run)  # shorter stride
    for sprite in ("player", "player_hivis"):
        anims = by[sprite]
        assert set(anims) == {"idle", "walk", "run"}, sprite
        assert {tuple(a["frame_px"]) for a in anims.values()} == {(192, 192)}, sprite
        assert anims["walk"]["source"]["licence"] == "CC0 1.0"
    props = {a["id"]: a for a in m["assets"] if a["kind"] == "prop"}
    catalogue = json.loads((ROOT / "tools/render/assets.json").read_text(encoding="utf-8"))
    for group in ("props", "primitives"):
        for item in catalogue[group]:
            assert sorted(item.get("sites", [])) == sorted(props[item["id"]].get("sites", [])), item["id"]
    for pid, gp in (("pallet", "env_pallet_alt"), ("dock_buffer", "env_dock_buffer"), ("rack_endcap", "env_rack_endcap")):
        assert props[pid]["game_prop"] == gp and props[pid]["replaces_existing"] is True
    assert "data-centre" in props["shelf"]["sites"] and "building-c" in props["machine"]["sites"]
    walls = {a["id"]: a for a in m["assets"] if a["kind"] in ("wall_top", "wall_side")}
    for wid in ("wall_glass_partition_top", "wall_glass_partition_side"):
        assert isinstance(walls[wid].get("frosted_opaque"), bool), wid
        if walls[wid]["frosted_opaque"]:
            alpha = Image.open(ROOT / "public/assets/rendered" / walls[wid]["file"]).getchannel("A")
            assert alpha.getextrema()[0] == 255, wid


if __name__ == "__main__":
    check()
    print("manifest OK")
    sys.exit(0)
