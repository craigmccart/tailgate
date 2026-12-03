# Phase 24: Rendered World Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Swap the playable world on all three sites from drawn 16 px tiles to the Blender-rendered art in `public/assets/rendered/`: floors, walls, props, code-drawn UK markings and animated character sheets, with `pixelArt` off and Light2D surface response shipped only if it passes its gate.

**Architecture:** Every decision sits in a small pure module with tests (manifest registry, tiling, wall faces, decoration resolution, markings geometry, character bodies, walk cycle, texture filters, surface-light policy); Phaser glue only draws what those modules return. Gameplay never reads art: body radius, body offset and every map rectangle keep today's world-pixel values, pinned by tests. Drawn shadows are presentation (P24-16): sized to the rendered sprite, numbers in config, not pinned. Rendered textures load per site from the manifest under an `r_` key prefix, so they never collide with the legacy keys, which stay loaded only as a fallback.

**Tech Stack:** Phaser 3.90, TypeScript strict, Vite 8, Vitest 4 (node environment, cannot import Phaser), ESLint. Blender 5.2 and Python 3.13 for the assets track.

**Spec:** `docs/superpowers/specs/2026-11-01-visual-upgrade-design.html` ("What done looks like", Anti-goals, Accessibility rules, Decision 3, Decision 4 "The rendered world", Decision 5 "Surface response", Decision 7 Phase 24 row). Binding rulings: `C:/Repos/Tailgate/.claude/finish/rulings.md`, sections "General (G)", "Phase 24" and "Added 3 December 2026".

**Two tracks, disjoint file sets (keep them disjoint so the merge is clean):**

| Track | Tasks | Worktree / branch | May touch |
|---|---|---|---|
| assets | 1 to 4 | `C:/Repos/Tailgate/.claude/worktrees/phase-24-render-pipeline` / `phase-24-assets` | `tools/render/**`, `public/assets/rendered/**`, `CREDITS.md` |
| game | 5 to 18 | `C:/Repos/Tailgate/.claude/worktrees/phase-24-game` / `phase-24-rendered-world` | `src/**`, `public/data/**`, `public/maps/**`, `GAME_DESIGN.md` |

Run order: assets 1 to 4 in sequence while game 5 to 11 run in sequence (they rely only on today's `manifest.json`); then the **merge gate** below; then game 12 to 18 in sequence.

**Merge gate (owned by the orchestrator, not an implementer; G7 forbids implementers from touching another branch).** After Tasks 4 and 11 are both reviewed:
1. In the game worktree: `git merge --no-ff phase-24-assets -m "Merge branch 'phase-24-assets' into phase-24-rendered-world"`.
2. `git diff --name-only HEAD^1 HEAD` lists only paths under `tools/render/`, `public/assets/rendered/` and `CREDITS.md`. Anything else: stop and report.
3. Run G8 (`npm run typecheck`, `npm run lint`, `npx vitest run`, `npm run build`): every Task 6 to 11 test still passes against the new manifest. Run `python tools/render/check_manifest.py`: `manifest OK`.
4. Glass verdict: read `frosted_opaque` on `wall_glass_partition_top` in the merged manifest. If `true`, capture `bc-office` with the browser recipe as `output/phase24/merge-bc-office.png`: the Building C office's south walls show glass. If `false`, note it for Task 18's report.
Tasks 12 to 18 depend on this gate.

## Global Constraints

Rulings, one line each (authority: spec, then rulings, then this plan):

- **G1** No gameplay change: collision, nav grid, sight, light occlusion, detection, noise, guard and staff behaviour, door schedules and level layout stay as they are. Art is never read for gameplay; body radius, body offset and icon offsets are world-pixel config numbers equal to today's values.
- **G2** Map data is additive: new optional layers and optional properties only; existing objects keep their fields. The single allowed edit to an existing field is P24-9.
- **G3** Alarm red `#FF3B30` (or near it) only in detection and alarm states. Marking yellow is a worn, desaturated yellow that cannot be confused with amber `#FFB000`; marking white is a worn grey-white. No red/white tape, no prohibition signs, no red brake lights.
- **G4** New motion or atmosphere sits behind `screenEffects`, and off means off. Nothing flickers. The camera never snaps. The darkness floor, the player aura and `extraBrightness` keep working. Guard and camera states are never shown by colour alone.
- **G5** Vitest runs in node and cannot import Phaser: decisions go in small pure modules (pattern `src/systems/occlusion.ts`) and are tested there. `environmentAssets.test.ts` and `venueVisualProfiles.test.ts` fail by design when keys are added: update them deliberately, never delete them. `buildingSceneFeedback.test.ts` asserts raw source strings in `BuildingScene.ts` and `Staff.ts`: keep them or update the test in the same commit.
- **G6** Asset sources: Kenney CC0 kits already fetched by `tools/render/fetch_sources.py`, ambientCG and Poly Haven CC0 textures, Blender primitives. Every new file gets its `CREDITS.md` line in the same commit (`python tools/render/update_credits.py`). No Tripo models.
- **G7** Conventional commits, UK English, no em dashes. Trailer line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push, never open a PR, never touch another worktree or branch, never use bare `git stash`.
- **G8** `npm run typecheck`, `npm run lint`, `npx vitest run` and `npm run build` all pass before a game task is reported done.
- **G9** Frame budget: 60 fps at 2560 by 1440 on Craig's PC, and at least 30 fps at render scale 50 percent with CPU throttling at 4x.
- **G10** Anything Craig might tune lives in a config file or level data, never in scene logic.
- **G11** The chrome-devtools MCP is gone. Full-resolution screenshots and frame timing use the CDP harness in the browser crib. If the harness file is missing, stop and report; never substitute the built-in browser pane for a timing measurement.
- **P24-1** The pipeline gains a true walk (shorter stride, no forward lean, arms counter-swinging) made only from the Kenney rig and animation data; the run sheet is kept for chase and run speeds.
- **P24-2** Idle, walk and run sheets share one frame size, so swapping sheets never moves the physics body.
- **P24-3** Render `player` (plain clothes, a skin that cannot be mistaken for guard or staff) and `player_hivis` (same body with the vest). Wearing the vest swaps the texture; the `0xffd27a` tint goes.
- **P24-4** Characters display at the manifest's scale (1/3 of render pixels, 1.5 times life size). Awareness icon offsets get a config value so they clear the larger head.
- **P24-5** Leg frame index comes from distance actually travelled (pixels per loop, in config), in a pure module. Sway and bob stay as a layer on top. A character pushing a wall does not moonwalk.
- **P24-6** A rendered prop draws at its manifest size (`px / 3`) and ignores the legacy per-object `scale`, through a registry mapping legacy prop names to rendered ids. Map files are not edited for this.
- **P24-7** No mixed styles: every legacy sprite still on screen is replaced. Solid objects (pallet, dock buffer, rack endcap) are rendered in Blender; flat things (drain, vent, kerb, cable channel, sign panels, fire exit sign) become code-drawn markings.
- **P24-8** Visual floor is separate from gameplay floor: `FloorMaterialKind` is not extended or reassigned. A render-only mapping picks the rendered floor per zone (car parks tarmac, data halls and server rooms raised floor). Tiling is anchored in world space, so no seam shows at zone borders.
- **P24-9** Warehouse floor staff use the `worker_hivis` sheets: a sprite name change in `public/data/warehouse/staff.json`, nothing else.
- **P24-10** Walls: rendered top face plus a south side strip, both inside the wall's collision rectangle. Side material from the zone to the south, top from the venue default, optional `material` property as override, `material: "none"` for racking or vehicle rectangles that already have a prop on them. Exterior walls use `warehouse_block`. `glass_partition` only if it reads as frosted and opaque; otherwise unused, and the PR says so.
- **P24-11** Markings are code-drawn from a new optional `markings` object layer (parking bay, hatching, double yellow, walkway line, hazard stripe, security line, cable run, bay number, door frame, wall sign, drain, vent, kerb). Geometry is a pure tested module. Each zone gets two or three details. Nothing is placed on a door, patrol route, objective or the spawn; no large vehicle on open ground.
- **P24-12** `pixelArt` turns off once all world art is swapped. Rendered textures filter linearly. Any pixel sprite that must stay gets NEAREST explicitly. Meta screens look the same as today.
- **P24-13** No atlas. Load only the current site's rendered assets, using the manifest's `sites`. Colour and normal load as a pair only where Light2D will use the normal.
- **P24-14** Light2D applies to rendered props, wall faces and characters only, never floors or markings. `render.maxLights` is 16. One global ambient in config; the veil keeps owning darkness (recorded deviation from the spec's per-zone ambient). It follows `screenEffects`. It ships only if, in real Chrome, it meets G9 on the data centre and the warehouse, a lit prop's near side is brighter than its far side, an unlit prop is no darker than about 90 percent of unshaded, and nothing clips to white. After one failed tuning round it stays developer-only (key K), normal maps load only in development, and the PR says so. Settle the normal green channel with a one-light test first.
- **P24-15** The style-gate script uses PIL's anticlockwise degrees; Phaser's `angle` is clockwise. Never copy an angle across unflipped.
- **P24-16** A character's or prop's drawn shadow is presentation: size it to suit the rendered sprite, numbers in config. Only gameplay values (body radius, body offset, detection and interaction distances) are pinned.
- **P24-17** Accepted defaults: flat paint may cross patrol routes but never a door, objective, spawn, breaker or console; raised props keep off routes; picker1 and picker2 are the hi-vis floor staff; run sheets for guard, player and player_hivis only; legacy flat sprites become code-drawn markings; the hi-vis pickup marker stays the code-drawn tabard; awareness icons lift by a config value.

Working rules for every task:

- Game worktree has no `node_modules` today: run `npm ci` once in `C:/Repos/Tailgate/.claude/worktrees/phase-24-game` if the folder is missing.
- Blender runs through PowerShell only (the Bash tool refuses the quoted path). From the assets worktree: `python tools/render/render_all.py --only <ids>`. Re-render only ids that change: a full run dirties every PNG because the denoiser is not bit-exact. The assets track never uses a browser; it judges renders by opening the PNGs with the Read tool.
- Palette colours come from `PALETTE` / `PALETTE_HEX` in `src/config/palette.ts`; new marking colours live in `src/config/markings.ts` with tests (Task 10).
- Rendered texture keys are `r_<manifest id>` (for example `r_desk`, `r_floor_tarmac`, `r_guard_walk`); the legacy keys in `IMAGE_ASSETS` keep their names and stay loaded as a fallback only.
- Depths keep the Phase 23 order: everything in the world stays below the veil at 25; characters stay at 38 to 41.

**Browser evidence (game tasks only).** Read `C:/Repos/Tailgate/.claude/finish/browser-testing.md` first, and its "CDP harness" section for the exact command syntax: that section is the authority for flags, not this plan. The harness is `node C:/Repos/Tailgate/.claude/finish/tools/cdp.mjs <command> ...` with the commands `launch`, `eval`, `shot`, `throttle` and `close`. If that file is missing, stop and report (G11). Recipe:
1. In the game worktree start `npx vite --port 5181 --strictPort` in the background; stop that process when the task ends.
2. `launch` the harness Chrome on this stream's debugging port **9341** at `http://localhost:5181`, with the 2560 by 1440 canvas set-up the crib gives. `close` it (port 9341 only) when the task ends. Never use the chrome-devtools MCP; never use the built-in browser pane for full-resolution captures or timing.
3. Use `eval` for page JavaScript. Start a site with `window.__startSite('<levelId>')` (Task 6 adds it; before Task 6 exists, go through the kiosk and contract screen). Wait 3 s. Move the player with `__game.scene.getScene('building').player.sprite.body.reset(x, y)`, wait 2 s for the camera to settle, then `shot` to a file.
4. Holding input: `eval` `const k = __game.scene.getScene('building').keys; k.d.isDown = true;` (movement keys `w a s d up down left right`; `k.creep` is Shift, `k.run` is C), wait the stated seconds, then set them back to `false`. These are the scene's real `KeyboardKeys` (`src/input/KeyboardInput.ts`), read every frame by `KeyboardInput.read`.
5. Detaining on demand: `eval` `__game.scene.getScene('building').detain()` (private in TypeScript, callable at runtime in the dev build), then wait until `__game.scene.getScene('building').detained` is `false` again (the restart has finished) before the next step.
6. Save to `output/phase24/task<N>-<site>-<view>-<before|after>.png` (git-ignored). "Before" is taken before the task's first code change.

Standard viewpoints (world px): `bc-office` Building C (1100, 760); `bc-carpark` Building C (560, 1330); `dc-hall` data centre (1100, 410); `dc-lobby` data centre (1200, 1100); `wh-floor` warehouse (1500, 680); `wh-dock` warehouse (1900, 1150).

## Review Focus

1. **Detain restart and a second site in one session.** On restart every rendered key already exists, so nothing is re-queued; on a later site the manifest is already cached, so only that site's missing keys are queued. Owner Task 6: test `pendingLoads` on a full set and on a second site's list, plus a browser check (three detains, then a site switch, texture count stable).
2. **A prop or character whose rendered texture is not loaded for this site** (bad `sites`, failed fetch). It must fall back to legacy art or be skipped with a warning, never Phaser's green missing-texture box. Owner Task 9 (`resolveDecoration` with `hasTexture` false) and Task 15 (`LEGACY_CHARACTER_TEXTURE` covers every staff sprite, including `staff_hivis`).
3. **Sheet swaps and teleports moving the body or the legs.** Idle to walk to run, and plain to hi-vis, must leave the circle body where it is; a checkpoint restore must not flash the run sheet. Owner Task 15 (one `frame_px` per game sprite) and Task 11 (`maxTravelPerUpdatePx` resets the walk state).
4. **High refresh and low frame rates.** On a 180 Hz display with a 60 Hz physics step, legs must not flicker to idle or between walk and run; at 15 fps and 240 fps the cadence must be the same. Owner Task 11: walk-cycle tests at 15, 60, 180 and 240 Hz, and the gait comes from the character's intent, not a speed threshold.
5. **SCREEN EFFECTS off and the darkness floor with Light2D.** Off must mean Light2D off, and the ambient must never undercut the veil's floor. Owner Task 17: `surfaceLightWanted` truth table and an ambient floor test.

---

### Task 1: True walk cycle and one cell size (assets)

Worktree `C:/Repos/Tailgate/.claude/worktrees/phase-24-render-pipeline`, branch `phase-24-assets`.

**Files:**
- Modify: `tools/render/tailgate_render/characters.py` (walk synthesis; shared cell)
- Modify: `tools/render/tailgate_render/config.py` (new dials)
- Modify: `tools/render/assets.json` (`character_animations` gains `run`; each character gains `animations`)
- Modify: `tools/render/README.md` ("Characters: what the packs contain" section)
- Create: `tools/render/check_manifest.py` (the track's test; later tasks extend it)
- Regenerate: `public/assets/rendered/characters/{guard,staff_a,staff_b,worker_hivis}_{idle,walk}{,_n}.png`, `guard_run{,_n}.png`, `public/assets/rendered/manifest.json`, `CREDITS.md`

**Interfaces:**
- Produces (manifest, `kind: "character_sheet"`): ids `<character>_idle`, `<character>_walk`, and `guard_run`. `animation` is `"idle" | "walk" | "run"`. Every sheet: `frame_px: [192, 192]`, `game_frame_px: 64.0`, `origin: "centre"`, `facing: "+x"`, `game_sprite` unchanged (`guard`, `staff_a`, `staff_b`, `staff_hivis`). Walk `frames: 16`, run `frames: 16`, idle `frames: 8`. Walk `notes` no longer contain "run cycle"; walk `source_animation` names the run file plus the synthesis.
- Produces (catalogue): `assets.json` character entry key `animations: ["idle","walk","run"]` for guard, `["idle","walk"]` for staff_a, staff_b, worker_hivis. `character_animations.walk` = `{ "file": "Animations/run.fbx", "action_contains": "Run", "frames": 16, "synth": "walk" }`; `character_animations.run` = today's walk spec.
- Produces (config.py): `CHARACTER_CELL_PX = 192`, `WALK_LIMB_AMPLITUDE = 0.5`, `WALK_SPINE_AMPLITUDE = 0.15`, `WALK_ROOT_BOUNCE = 0.0`.

Walk synthesis, decided: for each frame of the run action, take each bone's rest-relative rotation and slerp it toward the rest pose. Limb bones (arms, legs) keep `WALK_LIMB_AMPLITUDE` of the run's rotation, so the stride shortens and the arms still counter-swing; spine, chest and neck keep `WALK_SPINE_AMPLITUDE`, which removes the forward lean; the root's vertical bounce is scaled by `WALK_ROOT_BOUNCE`. Sample 16 frames over one run loop. Every animation renders into a `CHARACTER_CELL_PX` square cell; if any frame's reach needs more, raise an error naming the character and animation (do not silently grow the cell).

- [ ] **Step 1: Write the check script (fails today)**

`tools/render/check_manifest.py`, run with plain Python plus Pillow:

```python
import json, sys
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

if __name__ == "__main__":
    check()
    print("manifest OK")
```

- [ ] **Step 2: Run it to verify it fails**

Run (PowerShell, assets worktree): `python tools/render/check_manifest.py`
Expected: `KeyError` or `AssertionError` (no run sheets, idle cell 136).

- [ ] **Step 3: Implement the catalogue change, the shared cell and the walk synthesis**

- [ ] **Step 4: Render the four characters**

Run: `python tools/render/render_all.py --only guard,staff_a,staff_b,worker_hivis`
Expected: exits 0, no `[FAIL] alarm red` line, nine colour sheets plus nine normal sheets written.

- [ ] **Step 5: Judge the walk by eye**

Open `public/assets/rendered/characters/guard_walk.png` and `guard_run.png` with the Read tool. Walk must show a visibly shorter stride than run, an upright body (no forward lean) and arms swinging against the legs. If not, adjust the three dials once and re-render; record the final dials in the README.

- [ ] **Step 6: Run the check and update credits**

Run: `python tools/render/check_manifest.py` then `python tools/render/update_credits.py`
Expected: `manifest OK`; `git status` shows only the files listed above.

- [ ] **Step 7: Commit**

```bash
git add tools/render public/assets/rendered CREDITS.md
git commit -m "feat(render): true walk cycle, kept run sheet and one cell size for every character sheet"
```

---

### Task 2: Player sheets (assets)

Worktree `C:/Repos/Tailgate/.claude/worktrees/phase-24-render-pipeline`, branch `phase-24-assets`.

**Files:**
- Modify: `tools/render/assets.json` (two characters), `tools/render/tailgate_render/characters.py` (only if the recolour needs a per-skin region table), `tools/render/check_manifest.py`, `tools/render/README.md`
- Create: `public/assets/rendered/characters/{player,player_hivis}_{idle,walk,run}{,_n}.png`; regenerate `manifest.json`, `CREDITS.md`

**Interfaces:**
- Consumes: Task 1's `animations` key, shared cell and walk synthesis.
- Produces: manifest sheets `player_idle`, `player_walk`, `player_run` with `game_sprite: "player"`, and `player_hivis_idle`, `player_hivis_walk`, `player_hivis_run` with `game_sprite: "player_hivis"`; same cell (192) and frame counts as Task 1; `replaces_existing: false`.
- Catalogue entries: `{ "id": "player", "kit": "animated-characters-2", "skin": "survivorMaleB", "game_sprite": "player", "animations": ["idle","walk","run"] }` and `{ "id": "player_hivis", "kit": "animated-characters-2", "skin": "survivorMaleB", "recolour": "hivis", "game_sprite": "player_hivis", "animations": ["idle","walk","run"] }`.

Skin decided: `survivorMaleB` (Animated Characters 2), because guard and staff all use the Retro pack's `humanMaleA`/`humanFemaleA`. If, by eye, it carries any red or reads like the guard's dark uniform, use `skaterMaleA` (Animated Characters 1) instead and say so in the commit message (Task 18's report names the skin used). The hi-vis recolour regions in `recolour_skin` were written for `humanMaleA`; the packs share one UV layout, so they should land on the torso. Check by eye.

- [ ] **Step 1: Extend the check (fails today)**

Add to `check()`:

```python
    for sprite in ("player", "player_hivis"):
        anims = by[sprite]
        assert set(anims) == {"idle", "walk", "run"}, sprite
        assert {tuple(a["frame_px"]) for a in anims.values()} == {(192, 192)}, sprite
        assert anims["walk"]["source"]["licence"] == "CC0 1.0"
```

- [ ] **Step 2: Run it to verify it fails** (`KeyError: 'player'`)
- [ ] **Step 3: Add the two catalogue entries**
- [ ] **Step 4: Render** `python tools/render/render_all.py --only player,player_hivis` (exits 0, no alarm-red failure)
- [ ] **Step 5: Judge by eye**: open `player_idle.png` and `player_hivis_walk.png`. The plain player must not resemble the guard (navy shirt, pale shoulder band) or either staff member; the vest must sit on the torso and read as hi-vis yellow, not amber UI.
- [ ] **Step 6: Run the check and update credits** (`manifest OK`)
- [ ] **Step 7: Commit**

```bash
git add tools/render public/assets/rendered CREDITS.md
git commit -m "feat(render): player and player hi-vis sheets with idle, walk and run"
```

---

### Task 3: Missing solid props, site lists and the red audit (assets)

Worktree `C:/Repos/Tailgate/.claude/worktrees/phase-24-render-pipeline`, branch `phase-24-assets`.

**Files:**
- Modify: `tools/render/tailgate_render/primitives.py` (three builders in `BUILDERS`), `tools/render/assets.json` (`primitives` entries, `sites` edits), `tools/render/check_manifest.py`, `tools/render/README.md`
- Create: `tools/render/audit_red.py`
- Create: `public/assets/rendered/props/{pallet,dock_buffer,rack_endcap}{,_n}.png`; regenerate `manifest.json`, `CREDITS.md`

**Interfaces:**
- Produces three primitives (`kind: "prop"`, `replaces_existing: true`, `original_work: true`, CC0, CJM Labs):

| id | game_prop | metres (x by y), height | sites | look |
|---|---|---|---|---|
| `pallet` | `env_pallet_alt` | 1.2 by 0.8, 0.144 m | building-c, data-centre, warehouse | worn timber EUR pallet, deck boards visible |
| `dock_buffer` | `env_dock_buffer` | 0.45 by 0.25, 0.5 m | building-c, warehouse | black rubber block on a steel plate, no stripes |
| `rack_endcap` | `env_rack_endcap` | 0.12 by 1.02, 2.06 m | data-centre | steel end panel matching `server_rack`, pale blank label plate near the top |

- Produces `sites` additions (edit `assets.json` and the same entries in `manifest.json` directly; these ids are not re-rendered): `machine` + building-c; `crate_long` + building-c; `plant` + warehouse; `bookcase` + warehouse; `coat_rack` + warehouse; `chair` + warehouse; `shelf` + data-centre; `warning_sign` + data-centre; `crate_small` + data-centre; `box_closed` + data-centre; `desk_small` + data-centre.
- Produces `tools/render/audit_red.py <id>...`: for each prop id, counts opaque pixels (alpha > 128) whose hue is within 15 degrees of 0 with saturation above 0.45 and value above 0.35; prints each id with its share and exits 1 if any share exceeds 0.5 percent.

The game uses exactly these rendered props, so the audit covers them: `barrier bin bollard bookcase box_closed cabinet chair chair_desk coat_rack coffee_machine cone_road conveyor copier counter counter_sink crate crate_long crate_small desk desk_lamp desk_small dock_buffer dock_leveller freezer fridge keyboard machine monitor pallet palisade_fence plant plant_small rack_endcap server_rack server_rack_alt shelf shelf_alt sofa table_round trolley van warning_sign`. Any offender (likely `van` tail lights or `barrier` stripes) is recoloured through `KIT_RECOLOUR` in `config.py` to a neutral or amber-free colour and re-rendered with `--only`.

- [ ] **Step 1: Extend the check (fails today)**

```python
    props = {a["id"]: a for a in m["assets"] if a["kind"] == "prop"}
    catalogue = json.loads((ROOT / "tools/render/assets.json").read_text(encoding="utf-8"))
    for group in ("props", "primitives"):
        for item in catalogue[group]:
            assert sorted(item.get("sites", [])) == sorted(props[item["id"]].get("sites", [])), item["id"]
    for pid, gp in (("pallet", "env_pallet_alt"), ("dock_buffer", "env_dock_buffer"), ("rack_endcap", "env_rack_endcap")):
        assert props[pid]["game_prop"] == gp and props[pid]["replaces_existing"] is True
    assert "data-centre" in props["shelf"]["sites"] and "building-c" in props["machine"]["sites"]
```

- [ ] **Step 2: Run it to verify it fails**
- [ ] **Step 3: Build the three primitives and the site edits; write `audit_red.py`**
- [ ] **Step 4: Render** `python tools/render/render_all.py --only pallet,dock_buffer,rack_endcap`
- [ ] **Step 5: Red audit**: `python tools/render/audit_red.py <the list above>`. Fix offenders, re-render only them, rerun until it exits 0. Open each new PNG and each recoloured PNG with the Read tool.
- [ ] **Step 6: Run the check and update credits** (`manifest OK`)
- [ ] **Step 7: Commit**

```bash
git add tools/render public/assets/rendered CREDITS.md
git commit -m "feat(render): pallet, dock buffer and rack endcap primitives, site lists for the dressing, red audit"
```

---

### Task 4: Frosted glass partition (assets)

Worktree `C:/Repos/Tailgate/.claude/worktrees/phase-24-render-pipeline`, branch `phase-24-assets`.

**Files:**
- Modify: `tools/render/tailgate_render/surfaces.py` (glass material; pass `frosted_opaque` through to the manifest record), `tools/render/assets.json` (`glass_partition` wall entry), `tools/render/check_manifest.py`, `tools/render/README.md`
- Regenerate: `public/assets/rendered/walls/wall_glass_partition_{top,side}{,_n}.png`, `manifest.json`, `CREDITS.md`

**Interfaces:**
- Produces: manifest entries `wall_glass_partition_top` and `wall_glass_partition_side` carry `"frosted_opaque": true | false`. The game (Task 8) uses glass only when the top entry says `true`.

Every wall blocks sight, so glass must look solid. Today the glass renders at alpha 0.55 and 0.5, which reads as clear. Re-render it fully opaque (alpha 1) with a pale, milky diffuse face, soft internal scatter and the existing mullion lines, so it reads as frosted glass you cannot see through. Judge by eye against `wall_office_plaster_top.png`: it must read as glass (paler, smoother, mullions) and as opaque. Set `frosted_opaque` to the verdict; if it still reads as clear or as plaster, set `false` and say so in the commit message.

- [ ] **Step 1: Extend the check (fails today)**

```python
    walls = {a["id"]: a for a in m["assets"] if a["kind"] in ("wall_top", "wall_side")}
    for wid in ("wall_glass_partition_top", "wall_glass_partition_side"):
        assert isinstance(walls[wid].get("frosted_opaque"), bool), wid
        if walls[wid]["frosted_opaque"]:
            alpha = Image.open(ROOT / "public/assets/rendered" / walls[wid]["file"]).getchannel("A")
            assert alpha.getextrema()[0] == 255, wid
```

- [ ] **Step 2: Run it to verify it fails**
- [ ] **Step 3: Implement the frosted material and the manifest field**
- [ ] **Step 4: Render only the glass walls** (`--only` with the glass wall's catalogue id, as listed by `blender -b -P tools/render/render_assets.py -- --list`)
- [ ] **Step 5: Judge by eye and set the verdict**
- [ ] **Step 6: Run the check and update credits** (`manifest OK`)
- [ ] **Step 7: Commit**

```bash
git add tools/render public/assets/rendered CREDITS.md
git commit -m "feat(render): frosted opaque glass partition with a recorded verdict"
```

---

### Task 5: Phase 24 entry in GAME_DESIGN.md (game, first)

**Files:**
- Modify: `GAME_DESIGN.md` (append after the Phase 23 entry in "v4 build phases", same format)

**Interfaces:** none (documentation). The spec requires the "Done when" list before work starts.

Paragraph (`**Phase 24, rendered world.**` lead-in, plain English, Phase 22/23 voice) must say: the world is swapped to the Blender renders on all three sites (floors, walls, props, characters); UK markings and trim are drawn in code from a new map layer; characters walk with real feet; gameplay is unchanged; Light2D ships only if it passes its gate; one sentence recording that "Phase 22 deferred turning off pixel-art filtering to this phase, because the old art was pixel art; Phase 24 turns it off once the rendered art is in."; and one sentence recording the deviation that "Light2D uses one global ambient rather than one per zone, because Phaser's light manager has a single ambient; the darkness veil keeps doing the per-zone darkness."

Done when line, exactly:

Done when: all three sites draw floors, walls, props and characters from the Blender renders, with no legacy pixel sprite left in the playable world; each zone's floor comes from a render-only mapping (tarmac car parks, raised floor in the data halls and server rooms) tiled in world space with no seam at zone borders; walls show a rendered top and a south face inside their collision rectangle, with no face over racking or the van, and glass only where it reads as frosted; props draw at their rendered size, and the pallet, dock buffer and rack endcap are rendered too; UK markings and trim are drawn in code from each map's markings layer, two or three details per zone, with no red and a worn yellow that cannot be mistaken for amber; characters have idle, walk and run sheets of one size, their legs follow the distance they actually travel, the player has their own body and the vest swaps it, and warehouse floor staff wear hi-vis; collision, navigation, sight, light, detection and level layout are unchanged, with body radii pinned by tests at their Phase 23 values and shadows sized to the new art; pixel-art filtering is off and the meta screens look as before; only the current site's rendered assets load; Light2D surface response on props, wall faces and characters ships to players only if it met the frame budget and the brightness rules, otherwise it stays developer-only and the PR says so; 60 fps at 1440p on Craig's PC and at least 30 fps at render scale 50 percent with the CPU throttled 4x on all three sites; and typecheck, lint, tests and build are clean with CREDITS.md complete.

- [ ] **Step 1: Add the entry** (no em dashes; UK English)
- [ ] **Step 2: Commit**

```bash
git add GAME_DESIGN.md
git commit -m "docs: Phase 24 entry and done-when list"
```

---

### Task 6: Rendered asset registry and per-site loading

**Files:**
- Create: `src/config/renderedWorld.ts`, `src/world/renderedAssets.ts` (pure), `src/world/renderedAssets.test.ts`, `src/world/renderedLoader.ts` (Phaser glue)
- Modify: `src/scenes/BuildingScene.ts` (`preload` queues the site's rendered assets; `create` calls `applyRenderedFilters`), `src/main.ts` (DEV-only `__startSite`), `src/config/lighting.ts` (`shipToPlayers`)

**Interfaces:**
- Produces `src/config/renderedWorld.ts`:
  `export const RENDERED_ASSETS = { manifestKey: 'renderedManifest', manifestUrl: 'assets/rendered/manifest.json', baseUrl: 'assets/rendered/', keyPrefix: 'r_', sharedCharacterSprites: ['player', 'player_hivis', 'guard'] } as const;`
- Produces `src/world/renderedAssets.ts` (no Phaser import):
  - `type ManifestKind = 'prop' | 'floor' | 'wall_top' | 'wall_side' | 'character_sheet'`
  - `interface ManifestAsset { id: string; kind: ManifestKind; file: string; normal: string; px: readonly [number, number]; sites?: readonly string[]; game_prop?: string; game_sprite?: string | null; material?: string; game_wall_material?: string; frame_px?: readonly [number, number]; frames?: number; animation?: string; frosted_opaque?: boolean }`
  - `interface RenderedManifest { renderPxPerGamePx: number; assets: readonly ManifestAsset[] }`
  - `parseRenderedManifest(raw: unknown): RenderedManifest` (reads `scale.render_px_per_game_px` and `assets`; throws `Error` naming the missing field)
  - `renderedTextureKey(id: string): string` (`RENDERED_ASSETS.keyPrefix + id`)
  - `gameSizeOf(asset: ManifestAsset, manifest: RenderedManifest): { width: number; height: number }` (`frame_px` for sheets, else `px`, divided by the ratio)
  - `renderedAssetById(manifest, id: string): ManifestAsset | undefined`
  - `renderedPropFor(manifest, gameProp: string): ManifestAsset | undefined` (first `kind: 'prop'` with that `game_prop`)
  - `characterSheetsFor(manifest, gameSprite: string): Partial<Record<'idle' | 'walk' | 'run', ManifestAsset>>`
  - `interface RenderedLoad { key: string; type: 'image' | 'spritesheet'; url: string; normalUrl?: string; frameWidth?: number; frameHeight?: number }`
  - `siteLoadList(manifest, input: { levelId: string; characterSprites: readonly string[]; withNormals: boolean }): RenderedLoad[]`: props whose `sites` include `levelId` (or that have no `sites`); every floor; every wall face; every character sheet whose `game_sprite` is in `characterSprites` (as `spritesheet` with `frameWidth/Height` from `frame_px`). `normalUrl` only when `withNormals` and the kind is prop, wall face or character sheet, never floor. URLs are `RENDERED_ASSETS.baseUrl + file`.
  - `pendingLoads(list: readonly RenderedLoad[], hasTexture: (key: string) => boolean): RenderedLoad[]`
- Produces `src/world/renderedLoader.ts`:
  - `queueRenderedAssets(scene: Phaser.Scene, opts: { levelId: string; staffDataKey: string; withNormals: boolean }): void`: queues `load.json(manifestKey, manifestUrl)`; once both the manifest and the staff JSON are in `scene.cache.json` (checked on every `filecomplete` and immediately, for a restart where both are cached), parses the manifest, builds `siteLoadList` with `characterSprites` = `sharedCharacterSprites` plus every `sprite` in the staff file, and queues `pendingLoads(...)` with `load.image(key, normalUrl ? [url, normalUrl] : url)` or `load.spritesheet({ key, url, normalMap, frameConfig })`.
  - `getRenderedManifest(scene: Phaser.Scene): RenderedManifest | undefined`
  - `applyRenderedFilters(scene: Phaser.Scene): void`: `setFilter(LINEAR)` on every texture whose key starts with `r_`.
- `BuildingScene.preload` calls `queueRenderedAssets(this, { levelId: this.level.id, staffDataKey: this.staffDataKey, withNormals: import.meta.env.DEV || LIGHTING.surfaceLight.shipToPlayers })`. Add `shipToPlayers: false` to `LIGHTING.surfaceLight` in `src/config/lighting.ts` now, with a comment that Task 17's gate decides it.
- `main.ts` DEV block: `window.__startSite(levelId: string)` calls `setActiveLevel(levelId)` from `src/state/levels.ts`, stops every running scene and starts `'building'`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { characterSheetsFor, gameSizeOf, parseRenderedManifest, pendingLoads, renderedPropFor, renderedTextureKey, siteLoadList } from './renderedAssets';

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const list = (levelId: string, withNormals = true) =>
  siteLoadList(manifest, { levelId, characterSprites: ['guard', 'staff_a'], withNormals });

describe('rendered asset registry', () => {
  it('reads the render scale', () => {
    expect(manifest.renderPxPerGamePx).toBe(3);
    expect(() => parseRenderedManifest({})).toThrow(/assets|scale/);
  });
  it('maps a legacy prop name to its render at a third of its pixel size', () => {
    const desk = renderedPropFor(manifest, 'prop_desk');
    expect(desk?.id).toBe('desk');
    expect(gameSizeOf(desk!, manifest)).toEqual({ width: 51, height: 29 });
    expect(renderedPropFor(manifest, 'env_chair')?.id).toBe('chair_desk');
    expect(renderedTextureKey('desk')).toBe('r_desk');
  });
  it('loads only the site props, every floor and wall, and only the named characters', () => {
    const keys = list('data-centre').map((l) => l.key);
    expect(keys).toContain('r_server_rack');
    expect(keys).not.toContain('r_conveyor');
    expect(keys).toContain('r_floor_tarmac');
    expect(keys).toContain('r_wall_warehouse_block_side');
    expect(keys).toContain('r_guard_walk');
    expect(keys).not.toContain('r_staff_b_walk');
  });
  it('pairs normals with props, walls and sheets, never floors', () => {
    const byKey = new Map(list('warehouse').map((l) => [l.key, l]));
    expect(byKey.get('r_shelf')?.normalUrl).toBe('assets/rendered/props/shelf_n.png');
    expect(byKey.get('r_floor_concrete')?.normalUrl).toBeUndefined();
    expect(list('warehouse', false).every((l) => l.normalUrl === undefined)).toBe(true);
  });
  it('loads sheets as spritesheets with the manifest cell', () => {
    const walk = list('building-c').find((l) => l.key === 'r_guard_walk');
    expect(walk).toMatchObject({ type: 'spritesheet', frameWidth: characterSheetsFor(manifest, 'guard').walk!.frame_px![0] });
  });
  it('queues nothing on a restart and only the new site on a site switch', () => {
    const first = list('building-c');
    const loaded = new Set(first.map((l) => l.key));
    expect(pendingLoads(first, (k) => loaded.has(k))).toEqual([]);
    const second = pendingLoads(list('data-centre'), (k) => loaded.has(k)).map((l) => l.key);
    expect(second).toContain('r_tank'); // sites: data-centre and warehouse only, before and after Task 3
    expect(second).not.toContain('r_desk');
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run src/world/renderedAssets.test.ts`
Expected: FAIL, module `./renderedAssets` not found.

- [ ] **Step 3: Implement `renderedWorld.ts`, `renderedAssets.ts`, `renderedLoader.ts`, the preload and create wiring and `__startSite`**

- [ ] **Step 4: Run the tests and the full checks**

Run: `npx vitest run` then `npm run typecheck && npm run lint && npm run build`
Expected: all PASS.

- [ ] **Step 5: Browser check (no visual change expected)**

Browser evidence recipe. Start Building C with `__startSite('building-c')`. With `eval`, `__game.textures.getTextureKeys().filter(k => k.startsWith('r_')).length` is non-zero and the list contains no warehouse-only key (`r_conveyor`). Detain three times (recipe step 5, waiting for each restart): the `r_` count is unchanged. Then `__startSite('data-centre')`: the count rises by the data centre's extra props only, and the console shows no 404. `shot` `task6-bc-office-after.png`; it must look the same as before (nothing draws the renders yet).

- [ ] **Step 6: Commit**

```bash
git add src/config/renderedWorld.ts src/config/lighting.ts src/world/renderedAssets.ts src/world/renderedAssets.test.ts src/world/renderedLoader.ts src/scenes/BuildingScene.ts src/main.ts
git commit -m "feat: per-site rendered asset registry and loader with linear filtering"
```

---

### Task 7: Rendered floors

**Files:**
- Create: `src/world/tiling.ts` (pure), `src/world/tiling.test.ts`
- Modify: `src/config/renderedWorld.ts` (floor mapping), `src/world/WorldRenderer.ts` (`drawRouteSurface`, `drawFloors`)

**Interfaces:**
- Consumes: `renderedTextureKey`, `renderedAssetById`, `getRenderedManifest` (Task 6).
- Produces in `src/config/renderedWorld.ts`:
  - `type RenderedFloorId = 'floor_carpet' | 'floor_tile' | 'floor_concrete' | 'floor_tarmac' | 'floor_raised'`
  - `RENDERED_FLOORS: Readonly<Record<string, RenderedFloorId>>`, exactly: carPark `floor_tarmac`; reception, office, securityOffice, noc, whOffice `floor_carpet`; kitchen, lobby, corridor, whBreak, whLobby `floor_tile`; maintenance, loadingDock, plantRoom, loadingBay, whDock, whFloor `floor_concrete`; serverRoom, hallA, hallB, cage, whCage `floor_raised`.
  - `RENDERED_ROUTE_FLOORS: Readonly<Record<string, RenderedFloorId>>` by level id: building-c `floor_tile`, data-centre `floor_tile`, warehouse `floor_concrete`.
  - `RENDERED_FLOOR_FALLBACK: RenderedFloorId = 'floor_tile'`
- Produces in `src/world/tiling.ts`:
  - `worldTilePosition(worldX: number, worldY: number, tileScale: number, frameWidth: number, frameHeight: number): { x: number; y: number }` = each axis `wrap(world / tileScale, 0, frame)` (Phaser 3.90's TileSprite offsets the texture by `tilePosition` in unscaled frame pixels).
  - `renderedFloorFor(zoneName: string): RenderedFloorId`

Drawing: the zone floor tileSprite and the route tileSprite use `r_<floor id>` when that texture exists, `setTileScale(1 / manifest.renderPxPerGamePx)`, and `setTilePosition(worldTilePosition(left, top, scale, frameW, frameH))`. The route keeps `profile.routeSurface.colour` and `.alpha`; zone floors are untinted. The `mat_floor_*` grain overlay and the zone wash stay on top as today. Floors are not pushed to the lit list (P24-14). If the rendered texture is missing, the legacy branch runs unchanged. `FLOOR_TEXTURES`, `FloorMaterialKind` and `FLOOR_MATERIALS` are not touched.

- [ ] **Step 0: Capture before**: `bc-carpark`, `dc-hall`, `wh-floor`.

- [ ] **Step 1: Write the failing tests**

```ts
import buildingC from '../../public/maps/building-c.json?raw';
import dataCentre from '../../public/maps/data-centre.json?raw';
import warehouse from '../../public/maps/warehouse.json?raw';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { parseMapData } from './mapData';
import { FLOOR_MATERIAL_KINDS } from '../config/materials';
import { RENDERED_FLOORS, RENDERED_ROUTE_FLOORS } from '../config/renderedWorld';
import { renderedFloorFor, worldTilePosition } from './tiling';

it('maps every authored zone explicitly to a rendered floor that exists', () => {
  const floors = new Set(JSON.parse(manifestRaw).assets.filter((a: { kind: string }) => a.kind === 'floor').map((a: { id: string }) => a.id));
  for (const raw of [buildingC, dataCentre, warehouse]) {
    for (const zone of parseMapData(raw).zones) {
      expect(RENDERED_FLOORS[zone.name], zone.name).toBeDefined();
      expect(floors.has(renderedFloorFor(zone.name))).toBe(true);
    }
  }
  expect(Object.values(RENDERED_ROUTE_FLOORS).every((id) => floors.has(id))).toBe(true);
});
it('gives car parks tarmac and data halls and server rooms raised floor', () => {
  expect(renderedFloorFor('carPark')).toBe('floor_tarmac');
  for (const z of ['serverRoom', 'hallA', 'hallB', 'cage', 'whCage']) expect(renderedFloorFor(z)).toBe('floor_raised');
  expect(renderedFloorFor('noSuchZone')).toBe('floor_tile');
});
it('leaves the gameplay floor kinds alone', () => {
  expect(FLOOR_MATERIAL_KINDS).toEqual(['carpet', 'hardTile', 'concrete', 'raisedFloor']);
});
it('anchors tiling to world space', () => {
  expect(worldTilePosition(100, 50, 1 / 3, 192, 192)).toEqual({ x: 108, y: 150 });
  expect(worldTilePosition(-10, 0, 1 / 3, 192, 192).x).toBeCloseTo(162);
});
it('lines up two neighbouring zones at their shared edge', () => {
  const s = 1 / 3, f = 288;
  const left = worldTilePosition(64, 0, s, f, f).x;
  const right = worldTilePosition(64 + 320, 0, s, f, f).x;
  expect((left + 320 / s) % f).toBeCloseTo(right);
});
```

- [ ] **Step 2: Run them to verify they fail** (`npx vitest run src/world/tiling.test.ts`, module not found)
- [ ] **Step 3: Implement the config, `tiling.ts` and the two draw changes**
- [ ] **Step 4: Run the tests and the full checks** (G8, all PASS)
- [ ] **Step 5: Capture after** `bc-carpark`, `dc-hall`, `wh-floor`. True in the picture: tarmac in the car park, raised-floor panels in the data hall, concrete on the warehouse floor; the zone washes still tell rooms apart. Seamless tiling across zone borders is proven by the shared-edge unit test, not by eye (every same-floor border on the three maps has a wall between).
- [ ] **Step 6: Commit**

```bash
git add src/world/tiling.ts src/world/tiling.test.ts src/config/renderedWorld.ts src/world/WorldRenderer.ts
git commit -m "feat: rendered floors per zone, tiled in world space"
```

---

### Task 8: Rendered walls

**Files:**
- Create: `src/world/wallFaces.ts` (pure), `src/world/wallFaces.test.ts`
- Modify: `src/world/BuildingMap.ts` (`WallRect.material?`; `readWalls` reads the `material` property), `src/world/mapData.ts` (walls carry `material`), `src/config/renderedWorld.ts` (`RENDERED_WALLS`), `src/world/WorldRenderer.ts` (`drawWalls`; new `litObjects` getter)
- Modify: `public/maps/building-c.json`, `public/maps/warehouse.json`, `public/maps/data-centre.json` (add an optional `material` string property to the wall objects listed below only)

**Interfaces:**
- Consumes: `renderedTextureKey`, `renderedAssetById`, `renderedPropFor`, `gameSizeOf`, `getRenderedManifest` (Task 6), `worldTilePosition` (Task 7).
- Produces in `src/world/wallFaces.ts`:
  - `type WallMaterial = 'office_plaster' | 'glass_partition' | 'warehouse_block' | 'data_hall_panel'`; `type WallMaterialSetting = WallMaterial | 'none'`
  - `readWallMaterial(value: unknown): WallMaterialSetting | undefined` (anything else is `undefined`)
  - `wallFaceRects(wall: Rect, sideHeightPx: number, maxSideFraction: number): { top: Rect | null; side: Rect }`: side height `min(sideHeightPx, wall.height * maxSideFraction)` along the wall's south edge; top is the rest (null if nothing is left). Both lie inside the wall rect.
  - `interface WallContext { levelId: string; zones: readonly ZoneRect[]; mapWidthPx: number; mapHeightPx: number; glassUsable: boolean }`
  - `isExteriorWall(wall: Rect, ctx: WallContext): boolean`
  - `wallTopMaterial(wall: WallRect, ctx: WallContext): WallMaterial | null`
  - `wallSideSegments(wall: WallRect, ctx: WallContext): { x: number; width: number; material: WallMaterial }[]`
  - `widestUncoveredGapPx(wall: Rect, footprints: readonly Rect[]): number`: along the wall's long axis (x when `width >= height`), the widest stretch of the wall, ends included, not covered by any footprint that overlaps the wall rect.
- Rules (in that order): `material: 'none'` gives no top and no segments. A `glass_partition` override with `glassUsable` false resolves as if there were no override. Any other override is used for top and side. An exterior wall uses `exteriorMaterial` for both. `isExteriorWall`: probe points `probePx` beyond the wall's north and south edges at its centre x; the wall is exterior when either probe is off the map, inside an `exterior` zone, or outside the bounding box of all zones (Building C's `extTop` at y 352 is exterior because every zone starts at y 384 or below it; `northWingBoundary` at (296, 496) is not, because its north probe is unzoned but inside that box). Otherwise the top is `venueDefault[levelId]`, and the side is sampled every `sampleStepPx` along the south edge at `probePx` below it: the last zone containing the sample maps through `zoneSideMaterial`, else the venue default; neighbouring samples of one material merge into one segment.
- `RENDERED_WALLS` in `src/config/renderedWorld.ts`: `{ sideHeightPx: 11, maxSideFraction: 0.5, sampleStepPx: 8, probePx: 4, exteriorMaterial: 'warehouse_block', venueDefault: { 'building-c': 'office_plaster', 'data-centre': 'data_hall_panel', warehouse: 'warehouse_block' }, zoneSideMaterial: { serverRoom: 'data_hall_panel', hallA: 'data_hall_panel', hallB: 'data_hall_panel', cage: 'data_hall_panel', whCage: 'data_hall_panel' }, depthTop: 10, depthSide: 10.1, plinth: { colour: 0x1a1d22, alpha: 1, depth: 10 }, noneMaxGapPx: 16 }`
- `glassUsable` = `renderedAssetById(manifest, 'wall_glass_partition_top')?.frosted_opaque === true` (false until the merge gate; Task 4 sets it).
- `WorldRenderer.litObjects: readonly Phaser.GameObjects.GameObject[]` (wall faces now; Task 9 adds props). `surfaceObjects` stays for the dev spike until Task 17.

Drawing: keep the drop shadow (depth 9) and the contact strip (9.5). When `r_wall_<material>_top` exists, draw the top as a tileSprite over `top` with `tileScale 1/3` and world-anchored `tilePosition`, and each side segment as a tileSprite (`r_wall_<material>_side`, `tileScale 1/3`, tile x world-anchored, tile y 0) over the side rect's height. No `extrudeWall` on a rendered wall. A `none` wall draws only a plinth: a filled rect over the whole collision rect in `plinth.colour`, `plinth.alpha`, at `plinth.depth`, under the props (15), so the gaps between racks read as solid. If the rendered key is missing, the legacy branch (tileSprite plus `extrudeWall`) runs unchanged. Doors stay at 11, above the faces.

Map data (each a new `{ "name": "material", "type": "string", "value": ... }` property on an existing wall, found by its x and y; x, y, width and height untouched):
- `"none"` (rack and shelf rows, which already have props along them): warehouse (700, 560), (1400, 560), (400, 760), (1100, 760), (1800, 760); data centre (260, 340), (1300, 340), (260, 470), (1300, 470), (260, 600), (1300, 600). The Building C `van` wall is **not** marked here: no van prop exists until Task 12, which marks it in the same commit that places `env_van`.
- `"glass_partition"`: Building C `officeBottomLeft` (760, 904) and `officeBottomRight` (1280, 904); warehouse `whOffice` walls (1876, 240), (1876, 504) and (1900, 676). No glass in the data centre: the wall on the NOC's north edge (384, 950, 776 by 24) also bounds the plant room and the lobby, so it stays unset (Task 18 reports this).

- [ ] **Step 0: Capture before**: `bc-office`, `dc-hall`, `wh-floor`.

- [ ] **Step 1: Write the failing tests**

```ts
const MAPS = [['building-c', buildingC], ['warehouse', warehouse], ['data-centre', dataCentre]] as const;
const NONE_WALLS: Record<string, [number, number][]> = {
  'building-c': [],
  warehouse: [[700, 560], [1400, 560], [400, 760], [1100, 760], [1800, 760]],
  'data-centre': [[260, 340], [1300, 340], [260, 470], [1300, 470], [260, 600], [1300, 600]],
};
const ctxFor = (raw: string, levelId: string, glassUsable = false) => {
  const d = parseMapData(raw);
  return { levelId, zones: d.zones, mapWidthPx: d.widthPx, mapHeightPx: d.heightPx, glassUsable };
};
const wallAt = (raw: string, x: number, y: number) => parseMapData(raw).walls.find((w) => w.x === x && w.y === y)!;

it('keeps both faces inside the collision rectangle', () => {
  expect(wallFaceRects({ x: 0, y: 0, width: 100, height: 24 }, 11, 0.5)).toEqual({
    top: { x: 0, y: 0, width: 100, height: 13 }, side: { x: 0, y: 13, width: 100, height: 11 } });
  expect(wallFaceRects({ x: 0, y: 0, width: 100, height: 20 }, 11, 0.5).side.height).toBe(10);
  expect(wallFaceRects({ x: 5, y: 0, width: 24, height: 300 }, 11, 0.5).side).toEqual({ x: 5, y: 289, width: 24, height: 11 });
});
it('reads the material property and ignores anything else', () => {
  expect(readWallMaterial('none')).toBe('none');
  expect(readWallMaterial('glass_partition')).toBe('glass_partition');
  expect(readWallMaterial('brick')).toBeUndefined();
  expect(readWallMaterial(3)).toBeUndefined();
});
it('uses warehouse block on exterior walls, including above the zoned area', () => {
  const ctx = ctxFor(buildingC, 'building-c');
  const extTop = wallAt(buildingC, 64, 352);
  expect(isExteriorWall(extTop, ctx)).toBe(true);
  expect(wallTopMaterial(extTop, ctx)).toBe('warehouse_block');
  expect(wallSideSegments(extTop, ctx).every((s) => s.material === 'warehouse_block')).toBe(true);
});
it('does not treat an unzoned gap inside the building as exterior', () => {
  expect(isExteriorWall(wallAt(buildingC, 296, 496), ctxFor(buildingC, 'building-c'))).toBe(false);
});
it('falls back from glass until the render is frosted and opaque', () => {
  const wall = { x: 0, y: 100, width: 64, height: 24, material: 'glass_partition' as const };
  const ctx = { levelId: 'building-c', zones: [], mapWidthPx: 2400, mapHeightPx: 1600, glassUsable: false };
  expect(wallTopMaterial(wall, ctx)).toBe('office_plaster');
  expect(wallTopMaterial(wall, { ...ctx, glassUsable: true })).toBe('glass_partition');
});
it('splits a long wall by the zone to its south', () => {
  const zones = [
    { name: 'office', x: 0, y: 124, width: 160, height: 100, restricted: false, exterior: false },
    { name: 'serverRoom', x: 160, y: 124, width: 160, height: 100, restricted: false, exterior: false },
  ];
  const segs = wallSideSegments({ x: 0, y: 100, width: 320, height: 24 },
    { levelId: 'building-c', zones, mapWidthPx: 2400, mapHeightPx: 1600, glassUsable: false });
  expect(segs.map((s) => s.material)).toEqual(['office_plaster', 'data_hall_panel']);
  expect(segs.reduce((n, s) => n + s.width, 0)).toBe(320);
});
it('measures the widest uncovered stretch of a wall', () => {
  const wall = { x: 0, y: 0, width: 100, height: 20 };
  expect(widestUncoveredGapPx(wall, [{ x: 4, y: -8, width: 40, height: 36 }, { x: 52, y: -8, width: 40, height: 36 }])).toBe(8);
  expect(widestUncoveredGapPx(wall, [])).toBe(100);
});
it.each(MAPS)('%s: exactly the listed walls are none', (site, raw) => {
  const none = parseMapData(raw).walls.filter((w) => w.material === 'none').map((w) => [w.x, w.y]);
  expect(none).toEqual(NONE_WALLS[site]);
});
it.each(MAPS)('%s: the props on every none wall cover it with no gap wider than noneMaxGapPx', (site, raw) => {
  // footprints: every props-layer object whose renderedPropFor(name) exists, gameSizeOf(...) centred on the point,
  // width and height swapped at rotation 90 or 270
  for (const [x, y] of NONE_WALLS[site]) {
    expect(widestUncoveredGapPx(wallAt(raw, x, y), footprints(raw)), `${site} ${x},${y}`).toBeLessThanOrEqual(RENDERED_WALLS.noneMaxGapPx);
  }
});
it.each(MAPS)('%s: no wall is dropped or moved by the material property', (_n, raw) => {
  const layer = JSON.parse(raw).layers.find((l: { name: string }) => l.name === 'walls').objects;
  expect(parseMapData(raw).walls.map(({ x, y, width, height }) => ({ x, y, width, height })))
    .toEqual(layer.map((o: { x: number; y: number; width: number; height: number }) => ({ x: o.x, y: o.y, width: o.width, height: o.height })));
});
```

Also assert (data check) that the walls at (760, 904), (1280, 904) in Building C and (1876, 240), (1876, 504), (1900, 676) in the warehouse carry `material` `glass_partition`, and no other wall on any map does.

- [ ] **Step 2: Run them to verify they fail**
- [ ] **Step 3: Implement `wallFaces.ts`, the readers, the config, the map properties and `drawWalls` (with the plinth)**
- [ ] **Step 4: Run the tests and the full checks** (G8; `mapDressing.test.ts` still passes, so the pinned Building C wall rects are untouched)
- [ ] **Step 5: Capture after** `bc-office`, `dc-hall`, `wh-floor`. True in the picture: walls show a textured top and a darker south strip inside the old outline; the rack and shelf rows show no wall face, and the dark plinth fills the gaps between racks so no floor shows through a row; doors draw above the walls; office partitions read as plaster (glass is off until the merge gate).
- [ ] **Step 6: Commit**

```bash
git add src/world/wallFaces.ts src/world/wallFaces.test.ts src/world/BuildingMap.ts src/world/mapData.ts src/config/renderedWorld.ts src/world/WorldRenderer.ts public/maps
git commit -m "feat: rendered wall tops and south faces inside the collision rectangle"
```

---

### Task 9: Rendered props

**Files:**
- Create: `src/world/decorationSource.ts` (pure), `src/world/decorationSource.test.ts`
- Modify: `src/world/WorldRenderer.ts` (`drawProps`, `drawDecals`, `addDecorationSprite`), `src/scenes/BuildingScene.ts` (`drawConsoleMarker`), `src/config/renderedWorld.ts` (`RENDERED_PROP_ROTATION_OFFSET_DEG`)

**Interfaces:**
- Consumes: `RenderedManifest`, `renderedPropFor`, `renderedTextureKey`, `gameSizeOf`, `getRenderedManifest` (Task 6); `DecorationPoint` (`src/world/mapPresentation.ts`); `RENDER.propScale` (`src/config/tiles.ts`, 2).
- Produces in `src/config/renderedWorld.ts`: `RENDERED_PROP_ROTATION_OFFSET_DEG: Readonly<Record<string, number>>`, keyed by legacy prop name, Phaser clockwise degrees, absent means 0. Starts empty; Step 5 fills it.
- Produces in `src/world/decorationSource.ts`:
  - `type DecorationDraw = { kind: 'rendered'; key: string; width: number; height: number; angleOffsetDeg: number } | { kind: 'legacy'; key: string } | { kind: 'missing' }`
  - `resolveDecoration(name: string, ctx: { manifest: RenderedManifest | undefined; hasTexture: (key: string) => boolean }): DecorationDraw`: rendered when `renderedPropFor` finds an asset and `hasTexture(r_<id>)` (with `angleOffsetDeg` from `RENDERED_PROP_ROTATION_OFFSET_DEG[name] ?? 0`); else legacy when `hasTexture(name)`; else missing.
  - `decorationScale(draw: DecorationDraw, point: DecorationPoint, renderPxPerGamePx: number): number`: rendered `1 / renderPxPerGamePx` whatever `point.scale` says (P24-6); legacy `RENDER.propScale * point.scale` (today's value).
  - `decorationAngle(draw: DecorationDraw, point: DecorationPoint): number`: `point.rotation + angleOffsetDeg` for rendered, `point.rotation` for legacy (both clockwise, P24-15).
- `WorldRenderer.litObjects` now also holds every rendered prop sprite (not decals, not shadows).

Drawing: props and decals go through `resolveDecoration`. Missing draws nothing and calls the existing `warn` with `Unknown prop texture "<name>" at x,y` (as `selectKnownDecorations` does today). Legacy draws exactly as today, including `DECORATION_TREATMENTS` (which now apply to legacy textures only) and `setTexture`'s filter is set to NEAREST. Rendered: the silhouette shadow uses the same key, scale and angle with today's `profile.propShadow` offset, tint and alpha at depth 14 (P24-16: it follows the rendered sprite); the prop at depth 15 (decals 4) with `decorationAngle` and the map's alpha; the contact blob keeps using `displayWidth`/`displayHeight`; labels unchanged. The console marker's desk uses `resolveDecoration('prop_desk_small', ...)`; its code-drawn amber monitor stays.

Offsets for `prop_server`, `prop_server_alt`, `prop_shelf` and `prop_crate` must be 0 or 180: those props cover the `none` walls, and Task 8's coverage test measures them unrotated.

- [ ] **Step 0: Capture before**: `bc-office`, `dc-hall`, `wh-floor`, `wh-dock`.

- [ ] **Step 1: Write the failing tests**

```ts
const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const point = (key: string, scale = 1, rotation = 0): DecorationPoint => ({ key, x: 0, y: 0, rotation, scale, alpha: 1 });
const all = () => true;

it('draws a rendered prop at its manifest size and ignores the legacy scale', () => {
  const draw = resolveDecoration('env_chair', { manifest, hasTexture: all });
  expect(draw).toMatchObject({ kind: 'rendered', key: 'r_chair_desk', width: 76 / 3, height: 24 });
  expect(decorationScale(draw, point('env_chair', 0.22), 3)).toBeCloseTo(1 / 3);
});
it('adds the per-name rotation offset to the map angle', () => {
  const draw = resolveDecoration('env_chair', { manifest, hasTexture: all });
  expect(decorationAngle(draw, point('env_chair', 1, 180))).toBe(180 + (RENDERED_PROP_ROTATION_OFFSET_DEG.env_chair ?? 0));
  expect(decorationAngle({ kind: 'legacy', key: 'env_chair' }, point('env_chair', 1, 90))).toBe(90);
});
it('keeps rack and shelf offsets to half turns', () => {
  for (const n of ['prop_server', 'prop_server_alt', 'prop_shelf', 'prop_crate']) expect((RENDERED_PROP_ROTATION_OFFSET_DEG[n] ?? 0) % 180).toBe(0);
});
it('keeps today\'s size for a legacy fallback', () => {
  const draw = resolveDecoration('env_chair', { manifest, hasTexture: (k) => k === 'env_chair' });
  expect(draw).toEqual({ kind: 'legacy', key: 'env_chair' });
  expect(decorationScale(draw, point('env_chair', 0.22), 3)).toBeCloseTo(0.44);
});
it('never asks Phaser for a texture it does not have', () => {
  expect(resolveDecoration('env_sofa', { manifest, hasTexture: () => false })).toEqual({ kind: 'missing' });
  expect(resolveDecoration('prop_desk', { manifest: undefined, hasTexture: (k) => k === 'prop_desk' }).kind).toBe('legacy');
});
```

- [ ] **Step 2: Run them to verify they fail**
- [ ] **Step 3: Implement `decorationSource.ts`, the offset config and the renderer and console changes**
- [ ] **Step 4: Run the tests and the full checks** (G8; `environmentAssets.test.ts` unchanged and passing)
- [ ] **Step 5: Capture after** the same four views, then set orientation. True in the picture: desks, chairs, monitors, racks, shelves and crates are the renders at a believable size (a desk about one and a half tiles wide); shadows sit under them; labels such as RECEPTION and RACK 4 still show; every desk chair faces its desk; rack fronts (the LED edge) face the same way the legacy rack art did in the before shot; pallets, dock buffers, rack endcaps, signs and floor decals are still legacy (Tasks 10 and 12 to 14 replace them). Where a prop faces wrongly, add its offset to `RENDERED_PROP_ROTATION_OFFSET_DEG`, recapture, and list every offset set in the commit message.
- [ ] **Step 6: Commit**

```bash
git add src/world/decorationSource.ts src/world/decorationSource.test.ts src/world/WorldRenderer.ts src/scenes/BuildingScene.ts src/config/renderedWorld.ts
git commit -m "feat: rendered props at manifest size through a legacy-name registry"
```

---

### Task 10: Markings layer

**Files:**
- Create: `src/config/markings.ts`, `src/world/markings.ts` (pure), `src/world/markings.test.ts`, `src/world/MarkingsRenderer.ts` (Phaser painter)
- Modify: `src/world/BuildingMap.ts` (`readonly markings: Marking[]` from the optional `markings` layer), `src/world/decorationSource.ts` (`{ kind: 'marking' }` for legacy flat names), `src/world/decorationSource.test.ts`, `src/world/WorldRenderer.ts` (draw markings; convert legacy flat decorations)

**Interfaces:**
- Consumes: `DecorationPoint`; `DecorationDraw` and `resolveDecoration` (Task 9); `PALETTE_HEX` and `FONTS`.
- Produces in `src/world/markings.ts`:
  - `type MarkingKind = 'parking_bay' | 'hatching' | 'double_yellow' | 'walkway_line' | 'hazard_stripe' | 'security_line' | 'cable_run' | 'bay_number' | 'door_frame' | 'wall_sign' | 'drain' | 'vent' | 'kerb'`
  - `interface Marking { kind: MarkingKind; x: number; y: number; width: number; height: number; text?: string; bays?: number; open?: 'north' | 'south' | 'east' | 'west'; tone?: 'blue' | 'green' | 'grey' }` (axis-aligned rect; the long axis gives the direction of lines)
  - `type MarkingShape = { type: 'rect'; x: number; y: number; w: number; h: number; colour: number; alpha: number } | { type: 'line'; x1: number; y1: number; x2: number; y2: number; widthPx: number; colour: number; alpha: number } | { type: 'poly'; points: readonly { x: number; y: number }[]; colour: number; alpha: number } | { type: 'text'; x: number; y: number; text: string; sizePx: number; colour: number; alpha: number }`
  - `readMarkingLayer(layer: { objects: readonly TiledMarkingObject[] } | undefined, warn?: (m: string) => void): Marking[]` (Tiled rect objects; `type` or `class` is the kind; properties `text`, `bays`, `open`, `tone`; unknown kind warned and skipped; missing layer is `[]`)
  - `markingShapes(marking: Marking, cfg?: typeof MARKINGS): MarkingShape[]`
  - `markingDepth(kind: MarkingKind): number` (`door_frame` and `wall_sign` use `MARKINGS.depth.trim`, all others `MARKINGS.depth.floor`)
  - `LEGACY_FLAT_KEYS = ['env_sign_panel', 'env_fire_exit', 'env_kerb', 'env_drain', 'env_vent', 'env_cable_channel'] as const`
  - `legacyFlatMarking(point: DecorationPoint, layer: 'props' | 'decals'): Marking | null`
- `resolveDecoration` returns `{ kind: 'marking' }` for any `LEGACY_FLAT_KEYS` name before trying anything else; `WorldRenderer` then draws `legacyFlatMarking(point, layer)` and skips the old label (the marking carries the text).
- `MarkingsRenderer`: `new MarkingsRenderer(scene: Phaser.Scene, markings: readonly Marking[])` draws once: two Graphics (floor depth, trim depth) plus one `scene.add.text` per text shape (`FONTS.mono`, origin 0.5, depth plus 0.1). Nothing animates.

`src/config/markings.ts` (`MARKINGS`), values decided:
- `colours`: `yellow 0xa8995a` (worn, desaturated), `white 0xb4b8b9` (grey-white), `black 0x16181b`, `cable 0x2b2f35`, `cableEdge 0x4a5058`, `frame 0x6b737b`, `grate 0x1e2126`, `kerbTop 0x8d9296`, `signBlue 0x2c5a85`, `signGreen 0x2e7350`, `signGrey 0x5b636b`, `signText` = `PALETTE_HEX.text`
- `alpha`: `paint 0.55`, `hatch 0.5`, `trim 0.9`, `grate 0.8`
- `line`: `bayPx 2`, `doubleYellowPx 1.5`, `doubleYellowGapPx 2`, `walkwayPx 3`, `securityPx 2`, `hatchSpacingPx 10`, `hazardBandPx 8`, `framePx 2`
- `text`: `baySizePx 10`, `signSizePx 9`, `charPx 6`, `padPx 4`, `signHeightPx 14`
- `legacy` (from today's sprite sizes, texture px times 2 times scale): `kerbLengthPerScale 128`, `kerbThicknessPx 8`, `cableLengthPerScale 128`, `cableThicknessPx 10`, `drainPerScale 128`, `ventWidthPerScale 140`, `ventHeightPerScale 70`, `signWidthPerScale 140`
- `depth`: `floor 3.5`, `trim 11.5`

Legacy conversion, decided: rect centred on the point; rotation 90 or 270 swaps width and height, 0 and 180 do not (text always upright). `env_kerb` becomes `kerb` (length `128 * scale`, thickness 8); `env_cable_channel` becomes `cable_run` (length `128 * scale`, thickness 10); `env_drain` becomes `drain` (square `128 * scale`); `env_vent` becomes `vent` (`140 * scale` by `70 * scale`); `env_sign_panel` becomes `wall_sign` (tone grey, `text` = label) in the props layer and `bay_number` (`text` = label) in the decals layer; `env_fire_exit` becomes `wall_sign` (tone green, text `FIRE EXIT`). A sign's width is `max(140 * scale, text.length * charPx + 2 * padPx)`, height `signHeightPx`.

- [ ] **Step 0: Capture before**: `bc-carpark`, `dc-hall`, `wh-dock`.

- [ ] **Step 1: Write the failing tests**

```ts
const hsv = (c: number) => { /* returns { h: 0..360, s: 0..1, v: 0..1 } */ };
const every: Marking[] = (['parking_bay','hatching','double_yellow','walkway_line','hazard_stripe','security_line','cable_run','bay_number','door_frame','wall_sign','drain','vent','kerb'] as const)
  .map((kind) => ({ kind, x: 100, y: 200, width: 160, height: 40, text: 'V-01', bays: 4, open: 'south', tone: 'blue' }));

it('keeps every shape inside its marking', () => {
  for (const m of every) for (const s of markingShapes(m)) {
    // rect, line ends (allowing half the line width) and poly points lie inside m; text anchor inside m
  }
});
it('splits a parking row into bays and leaves the open side open', () => {
  const lines = markingShapes({ kind: 'parking_bay', x: 0, y: 0, width: 400, height: 100, bays: 4, open: 'south' })
    .filter((s) => s.type === 'line');
  expect(lines.filter((l) => l.x1 === l.x2).map((l) => l.x1)).toEqual([0, 100, 200, 300, 400]);
  expect(lines.some((l) => l.y1 === 100 && l.y2 === 100)).toBe(false);
  expect(lines.some((l) => l.y1 === 0 && l.y2 === 0)).toBe(true);
});
it('runs double yellows along the long axis', () => {
  const h = markingShapes({ kind: 'double_yellow', x: 0, y: 0, width: 300, height: 6 }).filter((s) => s.type === 'line');
  expect(h).toHaveLength(2);
  expect(h.every((l) => l.y1 === l.y2)).toBe(true);
});
it('alternates hazard stripes yellow and black', () => {
  const colours = new Set(markingShapes({ kind: 'hazard_stripe', x: 0, y: 0, width: 200, height: 12 }).map((s) => s.colour));
  expect(colours).toEqual(new Set([MARKINGS.colours.yellow, MARKINGS.colours.black]));
});
it('uses no alarm red or amber, a worn yellow and a grey-white', () => {
  const all = every.flatMap((m) => markingShapes(m)).map((s) => s.colour);
  expect(all).not.toContain(PALETTE_HEX.alarm);
  expect(all).not.toContain(PALETTE_HEX.amber);
  for (const c of all) { const { h, s } = hsv(c); expect(s > 0.25 && (h < 25 || h > 335)).toBe(false); }
  const y = hsv(MARKINGS.colours.yellow);
  expect(y.s).toBeLessThanOrEqual(0.5);
  expect(y.v).toBeLessThanOrEqual(0.75);
  const w = hsv(MARKINGS.colours.white);
  expect(w.s).toBeLessThanOrEqual(0.08);
  expect(w.v).toBeGreaterThan(0.6);
  expect(w.v).toBeLessThan(0.8);
});
it('reads the markings layer and skips unknown kinds with a warning', () => {
  const warn = vi.fn();
  const out = readMarkingLayer({ objects: [
    { type: 'bay_number', x: 1, y: 2, width: 30, height: 12, properties: [{ name: 'text', value: 'P-01' }] },
    { type: 'graffiti', x: 0, y: 0, width: 1, height: 1 } ] }, warn);
  expect(out).toEqual([{ kind: 'bay_number', x: 1, y: 2, width: 30, height: 12, text: 'P-01' }]);
  expect(warn).toHaveBeenCalledOnce();
  expect(readMarkingLayer(undefined)).toEqual([]);
});
it('turns the legacy flat sprites into markings of today\'s size', () => {
  const p = (key: string, scale: number, rotation = 0, label?: string) => ({ key, x: 100, y: 200, rotation, scale, alpha: 1, label });
  expect(legacyFlatMarking(p('env_kerb', 0.72), 'decals')).toMatchObject({ kind: 'kerb', width: 92.16, height: 8, x: 100 - 46.08, y: 196 });
  expect(legacyFlatMarking(p('env_cable_channel', 0.6, 90), 'decals')).toMatchObject({ kind: 'cable_run', width: 10, height: 76.8 });
  expect(legacyFlatMarking(p('env_sign_panel', 0.24, 0, 'RECEPTION'), 'props')).toMatchObject({ kind: 'wall_sign', tone: 'grey', text: 'RECEPTION' });
  expect(legacyFlatMarking(p('env_sign_panel', 0.24, 0, 'V-01'), 'decals')).toMatchObject({ kind: 'bay_number', text: 'V-01' });
  expect(legacyFlatMarking(p('env_fire_exit', 0.22, 180), 'props')).toMatchObject({ kind: 'wall_sign', tone: 'green', text: 'FIRE EXIT' });
  expect(legacyFlatMarking(p('prop_desk', 1), 'props')).toBeNull();
});
```

In `decorationSource.test.ts` add: `resolveDecoration('env_kerb', { manifest, hasTexture: all })` is `{ kind: 'marking' }`.

- [ ] **Step 2: Run them to verify they fail**
- [ ] **Step 3: Implement the config, the pure module, the reader in `BuildingMap`, the resolver change and `MarkingsRenderer`; call it from the `WorldRenderer` constructor after `drawCirculationCues`**
- [ ] **Step 4: Run the tests and the full checks** (G8; `mapDressing.test.ts` still passes)
- [ ] **Step 5: Capture after** the same three views. True in the picture: kerbs, drains, vents and cable runs are clean code-drawn shapes; sign panels are flat signs with readable upright text; V-01 to V-03 read as painted bay numbers; no red anywhere; the yellow is clearly duller than the HUD amber.
- [ ] **Step 6: Commit**

```bash
git add src/config/markings.ts src/world/markings.ts src/world/markings.test.ts src/world/MarkingsRenderer.ts src/world/BuildingMap.ts src/world/decorationSource.ts src/world/decorationSource.test.ts src/world/WorldRenderer.ts
git commit -m "feat: code-drawn UK markings layer, replacing the flat legacy sprites"
```

---

### Task 11: Character bodies in config and the walk-cycle maths

No visual change in this task: every number below equals today's.

**Files:**
- Create: `src/config/characters.ts`, `src/systems/characterBody.ts` (pure), `src/systems/characterBody.test.ts`, `src/systems/walkCycle.ts` (pure), `src/systems/walkCycle.test.ts`
- Modify: `src/systems/CharacterAnimator.ts` (shadow from config), `src/entities/Player.ts`, `src/entities/Guard.ts`, `src/entities/Staff.ts` (body circle from config)

**Interfaces:**
- Produces in `src/config/characters.ts`:
  - `type CharacterKey = 'player' | 'guard' | 'staff_a' | 'staff_b' | 'staff_hivis'`
  - `CHARACTER_BODIES: Readonly<Record<CharacterKey, CharacterBodySpec>>`, today's world values: player `{ bodyRadiusPx: 7.378, shadow: { widthPx: 16.926, heightPx: 7.378, offsetYPx: 6.51 } }`; guard and staff_b `{ 7.5888, { 17.4096, 7.5888, 6.696 } }`; staff_a `{ 6.9564, { 15.9588, 6.9564, 6.138 } }`; staff_hivis equal to staff_b. (Derived from today's frames 35, 36 and 33 px wide at scale 0.62 with factors 0.34, 0.78, 0.34 and 0.30; the comment says so, and says the radius is gameplay (G1) while the shadow is presentation and may be retuned (P24-16).)
  - `STAFF_BODY_RADIUS_OVERRIDES: Readonly<Record<string, number>> = {}` (keyed by staff id; Task 15 fills it)
  - `CHARACTER_GAIT: GaitConfig = { idleBelowPxPerSec: 4, speedSmoothingMs: 80, idleAfterMs: 120, walkPxPerLoop: 64, runPxPerLoop: 96, idleFps: 6, maxTravelPerUpdatePx: 48 }`
- Produces in `src/systems/characterBody.ts`:
  - `interface CharacterBodySpec { bodyRadiusPx: number; shadow: { widthPx: number; heightPx: number; offsetYPx: number } }`
  - `bodyCircle(worldRadiusPx: number, displayScale: number, frameWidth: number, frameHeight: number): { radius: number; offsetX: number; offsetY: number }` (radius `world / scale`, offsets `frame / 2 - radius`)
  - `characterBodyFor(key: string): CharacterBodySpec` (unknown keys get `staff_b`'s spec)
  - `staffBodyRadiusPx(def: { id: string; sprite: string }): number` (override by id, else the sprite's spec)
- Produces in `src/systems/walkCycle.ts`:
  - `type Gait = 'idle' | 'walk' | 'run'`
  - `interface GaitConfig { idleBelowPxPerSec: number; speedSmoothingMs: number; idleAfterMs: number; walkPxPerLoop: number; runPxPerLoop: number; idleFps: number; maxTravelPerUpdatePx: number }`
  - `interface WalkState { speedPxPerSec: number; gait: Gait; phase: number; slowMs: number; idleMs: number }`
  - `initialWalkState(): WalkState` (idle, phase 0)
  - `stepWalk(state: WalkState, travelledPx: number, dtMs: number, wantsRun: boolean, cfg: GaitConfig): WalkState`: a `travelledPx` above `maxTravelPerUpdatePx` is a teleport (checkpoint restore, restart, `body.reset`) and returns `initialWalkState()`. Otherwise smoothed speed `s += (travelled / dt - s) * (1 - exp(-dt / speedSmoothingMs))`; gait goes idle only after the speed has stayed below `idleBelowPxPerSec` for `idleAfterMs`; while moving, gait is `run` when `wantsRun` and `walk` otherwise. The walk/run choice comes from the character's intent, never a speed threshold: on a 180 Hz display with a 60 Hz physics step the smoothed speed swings about 7 percent either side of the true speed, and a cautious investigation (143 px/s) overlaps an assist-mode chase (148.5 px/s), so no threshold can separate them without flicker. Walk and run advance `phase` by `travelledPx / pxPerLoop` (wrapped to 0..1, kept across walk and run so feet do not jump); idle advances `idleMs`.
  - `walkFrameIndex(state: WalkState, frames: number, cfg: GaitConfig): number` (walk and run `floor(phase * frames)`; idle `floor(idleMs / 1000 * idleFps) % frames`)
- Changes: `new CharacterAnimator(scene, sprite, baseScale, shadow: CharacterBodySpec['shadow'])`; it no longer reads `sprite.width`. Player, Guard and Staff call `sprite.setCircle(...)` with `bodyCircle(spec.bodyRadiusPx, RENDER.playerScale, sprite.width, sprite.height)`; Staff uses `staffBodyRadiusPx(def)`. Keep the line `this.sprite.setPushable(false);` in `Staff.ts` (G5). The intent each entity will pass as `wantsRun` (wired in Task 15): Player `intent.speed === 'run'`; Guard `guardState === 'alert'` (the chase); Staff always `false`.

- [ ] **Step 1: Write the failing tests**

```ts
// characterBody.test.ts
it('reproduces today\'s legacy circle exactly', () => {
  const c = bodyCircle(CHARACTER_BODIES.player.bodyRadiusPx, 0.62, 35, 43);
  expect(c.radius).toBeCloseTo(11.9, 6);
  expect(c.offsetX).toBeCloseTo(5.6, 6);
  expect(c.offsetY).toBeCloseTo(9.6, 6);
  expect(c.radius * 0.62).toBeCloseTo(Math.min(35, 43) * 0.34 * 0.62, 9);
});
it.each([['guard', 36], ['staff_a', 33], ['staff_b', 36]] as const)('%s keeps its Phase 23 body radius', (key, frameW) => {
  expect(CHARACTER_BODIES[key].bodyRadiusPx).toBeCloseTo(frameW * 0.34 * 0.62, 9);
});
it('keeps the same world radius and a centred body at the rendered scale', () => {
  const c = bodyCircle(7.5888, 1 / 3, 192, 192);
  expect(c.radius / 3).toBeCloseTo(7.5888, 9);
  expect(c.offsetX).toBeCloseTo(96 - 22.7664, 9);
  expect(c.offsetY).toBeCloseTo(c.offsetX, 9);
});
it.each(STAFF_FILES)('%s: every staff member keeps today\'s body', (_site, raw, expected) => {
  // expected: { receptionist: 6.9564, clerk: 7.5888 } (building-c), { secops: 6.9564, engineer: 7.5888 } (data-centre),
  // { clocker: 6.9564, picker1: 7.5888, picker2: 6.9564, supervisor: 7.5888 } (warehouse)
  for (const def of JSON.parse(raw).staff) expect(staffBodyRadiusPx(def)).toBeCloseTo(expected[def.id], 9);
});

// walkCycle.test.ts
const run = (speed: number, hz: number, ms: number, physicsHz = hz, wantsRun = false) => {
  let s = initialWalkState(); const dt = 1000 / hz; let acc = 0; const gaits: Gait[] = [];
  for (let t = 0; t < ms; t += dt) {
    acc += dt; let travelled = 0;
    if (acc >= 1000 / physicsHz - 1e-9) { travelled = speed * acc / 1000; acc = 0; }
    s = stepWalk(s, travelled, dt, wantsRun, CHARACTER_GAIT); gaits.push(s.gait);
  }
  return { s, gaits };
};
it('walks unless the character means to run', () => {
  expect(run(MOVEMENT.speeds.walk, 60, 1000).s.gait).toBe('walk');
  expect(run(MOVEMENT.speeds.run, 60, 1000, 60, true).s.gait).toBe('run');
});
it('keeps a cautious investigation on the walk sheet and an assist chase on the run sheet at 180 Hz', () => {
  const investigate = DETECTION.speed.investigate * DETECTION.alert.level1SpeedMult;
  const assistChase = DETECTION.speed.chase * DETECTION.assist.guardSpeedScale;
  const settle = Math.ceil(180 * 0.3);
  expect(run(investigate, 180, 2000, 60, false).gaits.slice(settle).every((g) => g === 'walk')).toBe(true);
  expect(run(assistChase, 180, 2000, 60, true).gaits.slice(settle).every((g) => g === 'run')).toBe(true);
});
it('does not moonwalk against a wall', () => {
  let s = run(130, 60, 1000).s; const phase = s.phase;
  for (let i = 0; i < 60; i++) s = stepWalk(s, 0, 1000 / 60, true, CHARACTER_GAIT);
  expect(s.gait).toBe('idle');
  expect(s.phase).toBe(phase);
});
it('never flickers to idle on a 180 Hz display with a 60 Hz physics step', () => {
  const { gaits } = run(130, 180, 2000, 60);
  expect(gaits.slice(Math.ceil(180 * 0.3)).every((g) => g === 'walk')).toBe(true);
});
it('treats a teleport as a fresh start, not a run', () => {
  const s = stepWalk(run(130, 60, 1000).s, CHARACTER_GAIT.maxTravelPerUpdatePx + 1, 1000 / 60, true, CHARACTER_GAIT);
  expect(s).toEqual(initialWalkState());
});
it.each([15, 60, 240])('cycles the legs at the same rate at %i fps', (hz) => {
  const expected = Math.floor(((130 / 64) % 1) * 16);
  expect(Math.abs(walkFrameIndex(run(130, hz, 1000).s, 16, CHARACTER_GAIT) - expected)).toBeLessThanOrEqual(1);
});
it('plays idle frames at the idle rate', () => {
  const s = { ...initialWalkState(), idleMs: 500 };
  expect(walkFrameIndex(s, 8, CHARACTER_GAIT)).toBe(3);
});
```

(At 15 fps one update travels `130 / 15` ≈ 8.7 px, well under `maxTravelPerUpdatePx`; a run at 240 px/s on a 15 fps frame is 16 px.)

- [ ] **Step 2: Run them to verify they fail**
- [ ] **Step 3: Implement the config, both pure modules and the entity and animator changes**
- [ ] **Step 4: Run the tests and the full checks** (G8; `buildingSceneFeedback.test.ts` passes)
- [ ] **Step 5: Browser check**: browser evidence recipe. In Building C and the warehouse, with `eval`, the world radius `body.halfWidth` of the player, each guard and each staff member equals the table above (within 0.3 px, the bob's 4 percent). `shot` `task11-bc-office-after.png`: identical to before.
- [ ] **Step 6: Commit**

```bash
git add src/config/characters.ts src/systems/characterBody.ts src/systems/characterBody.test.ts src/systems/walkCycle.ts src/systems/walkCycle.test.ts src/systems/CharacterAnimator.ts src/entities/Player.ts src/entities/Guard.ts src/entities/Staff.ts
git commit -m "refactor: character bodies as world-pixel config, plus pure leg-rate maths"
```

---

### Task 12: Dressing safety tests and Building C (after the merge gate)

**Files:**
- Create: `src/world/dressingSafety.ts` (pure distances), `src/world/dressingSafety.test.ts`, `src/world/phase23Dressing.json` (fixture)
- Modify: `public/maps/building-c.json` (new `markings` layer; new objects in `props` and `decals`; the `material: "none"` property on the `van` wall; no other existing object changes), `src/world/wallFaces.test.ts` (`NONE_WALLS['building-c']`)

**Interfaces:**
- Consumes: `readMarkingLayer`, `Marking` (Task 10); `parseMapData` with wall `material` (Task 8); `NavGrid` (`src/systems/NavGrid.ts`, used as in `src/systems/guardRoutes.test.ts`); `parseRenderedManifest`, `renderedPropFor`, `gameSizeOf` (Task 6); `public/data/<site>/guards.json`, `staff.json`, `cameras.json` (`breaker`, `console`).
- Produces in `src/world/dressingSafety.ts`: `pointSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number`, `rectContainsPoint(r: Rect, x: number, y: number, growPx?: number): boolean`, `rectsOverlap(a: Rect, b: Rect): boolean`, `overlapShare(a: Rect, within: readonly Rect[]): number`.
- Produces `src/world/phase23Dressing.json`: `{ "<levelId>": { "props": PhaseObject[], "decals": PhaseObject[] } }` for all three sites, where `PhaseObject = { id: number; name: string; x: number; y: number; rotation: number; properties?: unknown[] }`, copied from the three maps **before any dressing edit** (no earlier task changes the props or decals layers). An object is NEW when its `id` is not in the fixture for its site.
- Produces in `dressingSafety.test.ts`: `const DRESSED_SITES = ['building-c']` driving every `it.each`; Tasks 13 and 14 each append their site.
- Allowed names (only these, which are in the manifest with that site in `sites` after Task 3). building-c: `env_van env_sofa env_plant env_plant_small env_desk_lamp prop_shelf_office env_fridge env_coffee_machine env_table_round env_plant_machine env_dock_leveller prop_crate_long env_box env_monitor env_keyboard env_chair env_coat_rack`. `env_dock_leveller` goes in the `decals` layer (a floor plate); everything else in `props`. New objects follow the `mapDressing.test.ts` rules (point objects, empty type, no `collides` or `blocksSight`), carry no `scale`, and use Tiled `rotation` in Phaser's clockwise degrees (P24-15). Flat paint may cross a patrol route but never a door, objective, spawn, breaker or console; raised props keep off routes (P24-17). No cars, delivery vans, skips, dumpsters, containers, tanks or lamp posts on open ground; no `roller_shutter` prop (the shutter door already draws itself).

Dressing (positions in tiles, multiply by 32; place each detail, then move it if a test rejects it):
- carPark: `env_van` at (8.25, 44.1) rotated 90 or -90 (pick the one that puts the cab where it reads right) over the `van` wall (180, 1360, 170 by 104), which gains `material: "none"` in the same commit; `parking_bay` x15-33 y40.8-44.6 with `bays` 6 `open` south; `bay_number` V-04, V-05, V-06 in the bays the existing V-01 to V-03 do not use; `hatching` keep-clear box x60.9-65.6 y39.4-42.6; `double_yellow` y48.6-48.9 full width.
- reception: `env_sofa` (33.6, 37.4), `env_plant` (47.7, 32.3), `security_line` "wait here" x35.5-42.5 y36.6-36.75.
- office: `env_desk_lamp` on the four lit desks (26.9, 18.6) (38.1, 18.6) (26.9, 24.5) (38.1, 24.5), `prop_shelf_office` (48.5, 16.95), `env_plant_small` (25, 27.6), `cable_run` x24-51 y16.45-16.6.
- kitchen: `env_fridge` (10.9, 24.4), `env_coffee_machine` (14.7, 18.6), `env_table_round` (17.2, 23.6); keep (15.6, 20) empty.
- maintenance: `env_plant_machine` (5.2, 29.9), `hazard_stripe` x8.3-10.5 y35.8-36.4, `wall_sign` SWITCH ROOM tone blue on the `maintenanceNorth` wall face at (9.4, 27.9).
- loadingDock: `env_dock_leveller` decal (63.25, 36.9), `hazard_stripe` dock edge x58-68 y37.6-37.8, `prop_crate_long` (54.7, 36.8), `env_box` (55, 31.6); keep x59.4-65.6 free of raised props.
- securityOffice: `env_monitor` (55.6, 14.4), `env_keyboard` (56.3, 14.95), `env_chair` (56.3, 15.8) at angle 180, `env_coat_rack` (63.2, 12.8).
- serverRoom: `cable_run` x65.2-72.8 y12.3-12.45, `vent` perforated cold-aisle tiles x66-72.3 y15.6-16.2, `wall_sign` GAS SUPPRESSION tone blue at (69, 11.4).

- [ ] **Step 0: Write the fixture from the undressed maps, then capture before**: `bc-office`, `bc-carpark`.

- [ ] **Step 1: Write the failing tests** (`it.each(DRESSED_SITES)`)

```ts
it.each(SITES_ALL)('%s: every Phase 23 prop and decal is still there, unchanged', (site) => {
  // for each fixture object: the map object with that id has the same name, x, y, rotation and properties (G2)
});
it.each(DRESSED_SITES)('%s: every zone gets at least two Phase 24 details', (site) => {
  // detail = a marking or a NEW prop or decal whose centre lies in the zone (smallest containing zone wins)
  // expect(count).toBeGreaterThanOrEqual(2) for every zone
});
it.each(DRESSED_SITES)('%s: nothing sits on a door, objective, spawn, breaker or console', (site) => {
  // no marking rect overlaps any door rect; no marking rect contains (grown 16 px) an objective, the spawn,
  // the breaker or the console; no NEW prop centre is within 32 px of any of those points or inside a door rect
});
it.each(DRESSED_SITES)('%s: raised props stay off patrol and staff routes', (site) => {
  // RAISED = NEW objects in the props layer
  // guard paths: NavGrid.findPath leg by leg (route and cautiousExtra, closing the loop) as guardRoutes.test.ts does;
  // staff legs: straight segments between route nodes, closing the loop.
  // every RAISED prop centre is at least 24 px from every path and leg segment
});
it.each(DRESSED_SITES)('%s: vehicles stand only on vehicle walls', (site) => {
  // for env_van, env_van_delivery, env_car_*, env_container, env_tank, env_skip, env_dumpster:
  // footprint = gameSizeOf(renderedPropFor(name)) centred on the point, width and height swapped at 90 or 270;
  // overlapShare(footprint, walls with material 'none') >= 0.8
});
it.each(DRESSED_SITES)('%s: only allowed names are used and markings parse cleanly', (site) => {
  // every NEW props/decals name is on the site's allowed list;
  // readMarkingLayer(layer, warn) calls warn zero times
});
it('marks the Building C van wall none, so no wall face draws over the van', () => {
  const van = parseMapData(buildingC).walls.find((w) => w.x === 180 && w.y === 1360)!;
  expect(van.material).toBe('none');
  expect(wallTopMaterial(van, ctxFor(buildingC, 'building-c'))).toBeNull();
  expect(wallSideSegments(van, ctxFor(buildingC, 'building-c'))).toEqual([]);
});
```

`SITES_ALL` is all three sites. Task 8's `NONE_WALLS['building-c']` in `wallFaces.test.ts` becomes `[[180, 1360]]` in this commit; its coverage test then measures the van footprint over the van wall. Unit tests for the helpers: `pointSegmentDistance(0, 5, -10, 0, 10, 0)` is 5; past an end it measures to the end point; `overlapShare` of a rect half inside one wall is 0.5.

- [ ] **Step 2: Run them to verify they fail** (no `markings` layer yet; van wall not `none`)
- [ ] **Step 3: Write the helpers, then dress Building C until every test passes**
- [ ] **Step 4: Run the tests and the full checks** (G8; `mapDressing.test.ts`, `guardRoutes.test.ts`, `LightModel.test.ts`, `coverReport.test.ts` unchanged and passing)
- [ ] **Step 5: Capture after** `bc-office`, `bc-carpark`. True in the picture: each room says what it is for (car park bays and keep-clear box, office lamps and bookcase); the van sits on its wall with no wall face over it; no prop sits in a doorway; no red.
- [ ] **Step 6: Commit**

```bash
git add public/maps/building-c.json src/world/dressingSafety.ts src/world/dressingSafety.test.ts src/world/phase23Dressing.json src/world/wallFaces.test.ts
git commit -m "feat: dressing safety tests and Building C dressed with rendered props and UK markings"
```

---

### Task 13: Dress the warehouse (after the merge gate)

**Files:**
- Modify: `public/maps/warehouse.json` (new `markings` layer; new objects in `props` and `decals`; no existing object changes), `src/world/dressingSafety.test.ts` (append `'warehouse'` to `DRESSED_SITES`; add its allowed list)

**Interfaces:**
- Consumes: everything Task 12 consumes, plus Task 12's `dressingSafety.ts` helpers, `phase23Dressing.json` and the `DRESSED_SITES` tests. Same placement rules as Task 12.
- Allowed names: `env_cone_road env_conveyor prop_crate_small prop_crate_long env_monitor env_chair env_plant prop_shelf_office env_table_round env_vending env_coat_rack env_chair_plain env_dock_leveller` (`env_dock_leveller` in `decals`).

Dressing (tiles, times 32):
- carPark: `parking_bay` x24-52 y45.5-49.5 `bays` 8 with `bay_number` P-03 to P-08 beside the existing PARK 01 and 02; `hatching` keep-clear x58.8-61.8 y40.1-43.5; `env_cone_road` (57.6, 41) and (63, 41).
- whFloor: two `walkway_line` x4-73 at y27.2 and y29.4; `bay_number` rack-end codes at (12.1, 24.1) (28.5, 24.1) (34, 24.1) (50.4, 24.1) (55.9, 24.1) (69.2, 24.1) (21.4, 17.8) (38, 17.8) (43.4, 17.8); `env_conveyor` (30, 10.2), `prop_crate_small` (45, 9.5), `prop_crate_long` (50, 9.5).
- whCage: `hatching` x15-16.8 y12.5-14.5 only if it clears the cage door, `prop_crate_small` (5.2, 16.5), `wall_sign` AUTHORISED PERSONNEL ONLY tone blue at (8, 19.6).
- whOffice: `env_monitor` (70.3, 11.1), `env_chair` (70.3, 12.8), `env_plant` (60.5, 20.5), `prop_shelf_office` (72.4, 16) angle 90.
- whBreak: `env_table_round` (14, 35.5), `env_vending` (19, 31.4), `env_coat_rack` (5, 37.5).
- whLobby: `env_chair_plain` (33, 37.6) and (34.2, 37.6), `security_line` x34.5-42.5 y36.4-36.55, `wall_sign` HI-VIS BEYOND THIS POINT tone blue at (34, 30.05).
- whDock: `env_dock_leveller` decal (60.3, 37.2), `hazard_stripe` x45-72.5 y38.2-38.4, `hatching` loading bays x46-72 y35.2-38.

- [ ] **Step 0: Capture before**: `wh-floor`, `wh-dock`.
- [ ] **Step 1: Append `'warehouse'` to `DRESSED_SITES` and add its allowed list**
- [ ] **Step 2: Run the tests to verify they fail** (`npx vitest run src/world/dressingSafety.test.ts`: warehouse zones have no details yet)
- [ ] **Step 3: Dress the warehouse until every test passes**
- [ ] **Step 4: Run the tests and the full checks** (G8; `mapDressing.test.ts`, `guardRoutes.test.ts`, `LightModel.test.ts`, `coverReport.test.ts` unchanged and passing)
- [ ] **Step 5: Capture after** `wh-floor`, `wh-dock`. True in the picture: walkway lines and rack-end codes on the floor, dock edge stripe and leveller, nothing in a doorway, no red, the yellow duller than the HUD amber.
- [ ] **Step 6: Commit**

```bash
git add public/maps/warehouse.json src/world/dressingSafety.test.ts
git commit -m "feat: dress the warehouse with rendered props and UK markings"
```

---

### Task 14: Dress the data centre (after the merge gate)

**Files:**
- Modify: `public/maps/data-centre.json` (new `markings` layer; new objects in `props` and `decals`; no existing object changes), `src/world/dressingSafety.test.ts` (append `'data-centre'` to `DRESSED_SITES`; add its allowed list)

**Interfaces:**
- Consumes: as Task 13.
- Allowed names: `env_plant_machine env_warning_sign env_monitor env_chair env_sofa env_plant env_dock_leveller prop_crate_small env_box` (`env_dock_leveller` in `decals`).

Dressing (tiles, times 32):
- carPark: `parking_bay` x22-33 y44.2-48.2 `bays` 6 with `bay_number` V-01 to V-06; `hatching` keep-clear x61.3-63.8 y40.1-43.5; `double_yellow` y48.8-49.1.
- plantRoom: `env_plant_machine` (5.2, 37), `hazard_stripe` border x4.2-6.3 y35.9-38.3 (as four thin stripes), `env_warning_sign` (14.5, 31.6).
- noc: three `env_monitor` (25.6, 30.9) (26.8, 30.9) (28, 30.9), `env_chair` (21.9, 33.7), `cable_run` x17.8-30.3 y30.6-30.75.
- lobby: `env_sofa` (33.9, 32), `env_plant` (42.9, 37.9), `security_line` speed gate x36.3-38.9 y36.2-36.35.
- loadingBay: `env_dock_leveller` decal (62.5, 37.2), `hazard_stripe` x45-72.5 y38.2-38.4, `prop_crate_small` and `env_box` near (70.5, 32).
- corridor: `walkway_line` y25.4 and y29.3 x4-72.6, `wall_sign` HALL A (15, 24.6) and HALL B (53.5, 24.6) tone grey, `door_frame` at the hall openings x17.5-20 and x48.8-51.3 y24.3-25.
- hallA: `bay_number` COLD AISLE and HOT AISLE at the west aisle ends x5-7 y12.8-17.4, `cable_run` x4-36.8 y7.7-7.85, `env_plant_machine` (4.75, 23.3).
- hallB: the same aisle labels x38.2-40, `cable_run` x38.2-66 y7.7-7.85, `env_plant_machine` (72, 23.3).
- cage: `hatching` x66.4-68 y13.8-15.8 only if it clears the cage door, `wall_sign` CUSTOMER CAGE: AUTHORISED ONLY tone blue at (69.7, 21.5), `prop_crate_small` (72.2, 20.4).

- [ ] **Step 0: Capture before**: `dc-hall`, `dc-lobby`.
- [ ] **Step 1: Append `'data-centre'` to `DRESSED_SITES` and add its allowed list**
- [ ] **Step 2: Run the tests to verify they fail**
- [ ] **Step 3: Dress the data centre until every test passes**
- [ ] **Step 4: Run the tests and the full checks** (G8; the four guard tests named in Task 13 unchanged and passing)
- [ ] **Step 5: Capture after** `dc-hall`, `dc-lobby`. True in the picture: aisle labels and cable runs in the halls, the speed gate line in the lobby, rack rows read as solid (plinth between racks), nothing in a doorway, no red.
- [ ] **Step 6: Commit**

```bash
git add public/maps/data-centre.json src/world/dressingSafety.test.ts
git commit -m "feat: dress the data centre with rendered props and UK markings"
```

---

### Task 15: Character sheets, walk cycle and the hi-vis swap (after the merge gate)

**Files:**
- Modify: `src/systems/CharacterAnimator.ts` (sheets, frame choice, shadow scale), `src/entities/Player.ts` (`setOutfit`), `src/entities/Guard.ts`, `src/entities/Staff.ts`, `src/scenes/BuildingScene.ts` (`refreshDisguiseCast` swaps the outfit), `src/config/art.ts` (remove `hivis`), `src/config/awareness.ts` (`iconLiftPx`), `src/systems/GuardAwareness.ts` (adds the lift), `src/config/characters.ts` (`STAFF_BODY_RADIUS_OVERRIDES`, `LEGACY_CHARACTER_TEXTURE`, `CHARACTER_SHADOW`), `src/systems/characterBody.test.ts`
- Modify: `public/data/warehouse/staff.json` (`sprite` of `picker1` and `picker2` becomes `"staff_hivis"`; nothing else)
- Create: `src/systems/characterSheets.ts` (pure), `src/systems/characterSheets.test.ts`

**Interfaces:**
- Consumes: `characterSheetsFor`, `renderedTextureKey`, `getRenderedManifest` (Task 6); `bodyCircle`, `characterBodyFor`, `staffBodyRadiusPx`, `CHARACTER_BODIES` (Task 11); `initialWalkState`, `stepWalk`, `walkFrameIndex`, `CHARACTER_GAIT`, `Gait` (Task 11).
- Produces in `src/systems/characterSheets.ts`:
  - `interface SheetRef { key: string; frames: number; framePx: number }`
  - `interface CharacterSheets { idle: SheetRef; walk: SheetRef; run?: SheetRef }`
  - `sheetsFromManifest(manifest: RenderedManifest, gameSprite: string, hasTexture: (key: string) => boolean): CharacterSheets | undefined` (undefined unless idle and walk are both loaded)
  - `sheetForGait(sheets: CharacterSheets, gait: Gait): SheetRef` (run falls back to walk)
- Produces in `src/config/characters.ts`:
  - `LEGACY_CHARACTER_TEXTURE: Readonly<Record<CharacterKey | 'player_hivis', string>>` = player `player_hold`, player_hivis `player_hold`, guard `guard`, staff_a `staff_a`, staff_b `staff_b`, staff_hivis `staff_b`. Entities on the legacy path create their sprite through it, never with a raw game-sprite name.
  - `CHARACTER_SHADOW = { renderedScale: 1.25 }`: on rendered sheets the shadow spec from `CHARACTER_BODIES` is multiplied by this (P24-16: shadows follow the larger rendered sprite; tune by eye in Step 5). The legacy path keeps scale 1.
  - `STAFF_BODY_RADIUS_OVERRIDES = { picker2: 6.9564 }` (she was `staff_a`; her collision is unchanged).
- Changes:
  - `new CharacterAnimator(scene, sprite, baseScale, shadow, sheets?: CharacterSheets)`; `setSheets(sheets: CharacterSheets): void`; `update(dtMs, moving, stepRate, facing, wantsRun: boolean)`. Each `update` measures the sprite's own travel since the previous update (`hypot` of the position change), feeds `stepWalk(state, travel, dtMs, wantsRun, CHARACTER_GAIT)`, and calls `sprite.setTexture(key, frame)` only when key or frame changes. Rotation sway, bob and the shadow's position code stay as they are.
  - `wantsRun`: Player passes `intent.speed === 'run'`; Guard passes `this.guardState === 'alert'`; Staff passes `false`.
  - Entities use rendered sheets when `sheetsFromManifest` returns them: `baseScale = 1 / manifest.renderPxPerGamePx`, created on the idle key frame 0, body from `bodyCircle(spec.bodyRadiusPx, baseScale, framePx, framePx)`. Otherwise `LEGACY_CHARACTER_TEXTURE[...]` and `RENDER.playerScale`. Game sprites: player `player` (plain) or `player_hivis`; guard `guard`; staff `def.sprite`.
  - `Player.setOutfit(outfit: 'plain' | 'hivis'): void` swaps the animator's sheets between the `player` and `player_hivis` sets (same cell, so the body stays). `refreshDisguiseCast` calls it; `ART.hivis` is deleted and no tint remains (P24-3). On the legacy fallback path the vest has no on-sprite cue; the HUD's disguise readout (`src/ui/FieldHud.ts`, `disguise: 'worn'`) is the cue.
  - `AWARENESS.iconLiftPx: 14`, added to the arc, glyph and bark rise (presentation only).

- [ ] **Step 0: Capture before**: `bc-office` (a guard and a staff member in view), `wh-floor` (pickers in view).

- [ ] **Step 1: Write the failing tests**

```ts
const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const loaded = () => true;
const SPRITES = ['player', 'player_hivis', 'guard', 'staff_a', 'staff_b', 'staff_hivis'];

it.each(SPRITES)('%s has idle and walk sheets of one cell size', (sprite) => {
  const s = sheetsFromManifest(manifest, sprite, loaded)!;
  expect(s).toBeDefined();
  const cells = new Set([s.idle, s.walk, s.run].filter(Boolean).map((r) => r!.framePx));
  expect(cells.size).toBe(1);
});
it('swapping sheets or outfit never moves the body', () => {
  const plain = sheetsFromManifest(manifest, 'player', loaded)!;
  const vest = sheetsFromManifest(manifest, 'player_hivis', loaded)!;
  const circles = [plain.idle, plain.walk, plain.run!, vest.idle, vest.walk, vest.run!]
    .map((r) => bodyCircle(CHARACTER_BODIES.player.bodyRadiusPx, 1 / 3, r.framePx, r.framePx));
  expect(new Set(circles.map((c) => `${c.radius},${c.offsetX},${c.offsetY}`)).size).toBe(1);
});
it('runs on the run sheet where there is one and walks otherwise', () => {
  expect(sheetForGait(sheetsFromManifest(manifest, 'guard', loaded)!, 'run').key).toBe('r_guard_run');
  expect(sheetForGait(sheetsFromManifest(manifest, 'staff_a', loaded)!, 'run').key).toBe('r_staff_a_walk');
});
it('falls back to the legacy sprite when a sheet is not loaded', () => {
  expect(sheetsFromManifest(manifest, 'guard', (k) => k !== 'r_guard_walk')).toBeUndefined();
});
it('has a loaded legacy texture for every character sprite any site names', () => {
  const legacy = new Set(Object.keys(IMAGE_ASSETS));
  const named = [buildingCStaffRaw, dataCentreStaffRaw, warehouseStaffRaw].flatMap((r) => JSON.parse(r).staff.map((s: { sprite: string }) => s.sprite));
  for (const s of ['player', 'player_hivis', 'guard', ...named]) expect(legacy.has(LEGACY_CHARACTER_TEXTURE[s as keyof typeof LEGACY_CHARACTER_TEXTURE]), s).toBe(true);
});
it('puts the warehouse pickers in hi-vis and keeps everyone else as they were', () => {
  const staff = JSON.parse(warehouseStaffRaw).staff as { id: string; sprite: string }[];
  expect(Object.fromEntries(staff.map((s) => [s.id, s.sprite]))).toEqual({
    clocker: 'staff_a', picker1: 'staff_hivis', picker2: 'staff_hivis', supervisor: 'staff_b' });
});
```

The existing per-staff radius test in `characterBody.test.ts` (Task 11) must still pass with the edited `staff.json`, which is what proves picker2's collision is unchanged.

- [ ] **Step 2: Run them to verify they fail**
- [ ] **Step 3: Implement `characterSheets.ts`, the animator, entity, outfit, config and data changes**
- [ ] **Step 4: Run the tests and the full checks** (G8; `buildingSceneFeedback.test.ts` strings kept)
- [ ] **Step 5: Browser check and capture after** (browser evidence recipe; hold keys with recipe step 4, never with `body.reset`, which is a teleport). In Building C: hold `d` for 2 s with `creep`, then 2 s plain, then 2 s with `run`; `shot` during each. Legs cycle with the ground (no sliding); the run sheet shows only while `run` is held (`eval` the player sprite's `texture.key` mid-hold: `r_player_run`). Then teleport the player 40 px west of a wall's west face, hold `d` for 3 s into it and read `texture.key` while still held: `r_player_idle`. In the warehouse take the vest: the player swaps to the vest sheet, with no tint, and the body does not jump (`body.center` before and after the swap within 0.5 px). Detain once (recipe step 5) and check the vest state matches the mission. Capture `bc-office` and `wh-floor` after: characters are the renders, about 1.2 times today's size, shadows sit under the feet and read as the right size for the new bodies (tune `CHARACTER_SHADOW.renderedScale` once if not), the guard's "?" glyph and arc sit clear of the head, pickers wear hi-vis.
- [ ] **Step 6: Commit**

```bash
git add src/systems/characterSheets.ts src/systems/characterSheets.test.ts src/systems/CharacterAnimator.ts src/entities src/scenes/BuildingScene.ts src/config/art.ts src/config/awareness.ts src/systems/GuardAwareness.ts src/config/characters.ts src/systems/characterBody.test.ts public/data/warehouse/staff.json
git commit -m "feat: rendered character sheets with distance-driven legs, player outfits and hi-vis pickers"
```

---

### Task 16: pixelArt off, filtering audit and the no-mixed-styles proof (after the merge gate)

**Files:**
- Create: `src/world/textureFilters.ts` (pure), `src/world/textureFilters.test.ts`, `src/world/worldArtCoverage.test.ts`
- Create: `src/world/applyTextureFilters.ts` (Phaser glue)
- Modify: `src/main.ts` (`pixelArt: false`; `roundPixels: true` stays; install the filters at boot)

**Interfaces:**
- Consumes: `IMAGE_ASSETS` (`src/config/tiles.ts`); `siteLoadList`, `parseRenderedManifest` (Task 6); `resolveDecoration` (Tasks 9 and 10); `sheetsFromManifest` (Task 15).
- Produces in `src/world/textureFilters.ts`:
  - `NEAREST_TEXTURE_KEYS = ['feedNoise', 'cctvNoise', 'rainStreak'] as const`
  - `textureFilterFor(key: string, legacyKeys: ReadonlySet<string>): 'linear' | 'nearest'`: nearest for `NEAREST_TEXTURE_KEYS`, any `mat_floor_` key and any legacy key; linear for everything else (rendered `r_` keys, the CCTV camera art, every soft generated gradient, text).
- Produces `installTextureFilters(textures: Phaser.Textures.TextureManager): void`: one pass over the existing keys, then a subscription to `Phaser.Textures.Events.ADD` that applies `textureFilterFor` to every texture added later. This matters because `feedNoise` is generated by `FeedTreatment` inside `FieldOverlayScene.create` (`src/scenes/FieldOverlayScene.ts:64`), which runs after `BuildingScene.create`, and `cctvNoise` and `rainStreak` are generated on demand too. Call it once from the game config's `callbacks.postBoot` in `main.ts`; no scene calls it.

- [ ] **Step 0: Capture before** (pixelArt still on): kiosk, contract select, briefing, settings and the lanyard pause screen, saved as `task16-meta-<screen>-before.png`, plus `bc-office`, `dc-hall`, `wh-floor`, plus a zoomed crop of the camera feed grain (`task16-feedgrain-before.png`).

- [ ] **Step 1: Write the tests**

```ts
// textureFilters.test.ts
const legacy = new Set(Object.keys(IMAGE_ASSETS));
it('filters rendered art and soft gradients linearly', () => {
  for (const k of ['r_desk', 'r_guard_walk', 'lightMask', 'rackGlow', 'cctv_camera']) expect(textureFilterFor(k, legacy)).toBe('linear');
});
it('keeps pixel patterns and legacy sprites sharp', () => {
  for (const k of ['feedNoise', 'cctvNoise', 'rainStreak', 'mat_floor_carpet', 'env_chair', 'player_hold']) expect(textureFilterFor(k, legacy)).toBe('nearest');
});

// worldArtCoverage.test.ts: the no-mixed-styles proof
it.each(SITES)('%s: every dressing name draws as a render or a marking', (site, mapRaw) => {
  const keys = new Set(siteLoadList(manifest, { levelId: site, characterSprites: [], withNormals: false }).map((l) => l.key));
  for (const layer of ['props', 'decals']) for (const o of objectsOf(mapRaw, layer)) {
    expect(['rendered', 'marking'], `${site} ${o.name}`).toContain(resolveDecoration(o.name, { manifest, hasTexture: (k) => keys.has(k) }).kind);
  }
});
it.each(SITES)('%s: every character on site has rendered sheets', (site, _m, staffRaw) => {
  const sprites = ['player', 'player_hivis', 'guard', ...JSON.parse(staffRaw).staff.map((s: { sprite: string }) => s.sprite)];
  const keys = new Set(siteLoadList(manifest, { levelId: site, characterSprites: sprites, withNormals: false }).map((l) => l.key));
  for (const s of sprites) expect(sheetsFromManifest(manifest, s, (k) => keys.has(k)), s).toBeDefined();
});
```

- [ ] **Step 2: Run them**: `textureFilters.test.ts` must FAIL (module not found). `worldArtCoverage.test.ts` is a guard over Tasks 9, 10 and 12 to 15 and is expected to PASS already; if it fails, stop and report which name or sprite fails rather than fixing another task's work here.
- [ ] **Step 3: Implement the filter module and `installTextureFilters`, wire it into `postBoot`, and turn `pixelArt` off**
- [ ] **Step 4: Run the tests and the full checks** (G8)
- [ ] **Step 5: Capture after**: the same meta screens, world views and feed-grain crop. True in the picture: every meta screen matches its before shot in layout, colour and weight (text may be smoother, nothing else changes); in the world nothing shimmers while the camera pans (hold a movement key for 10 s in `dc-hall` and take three `shot`s during it); the feed grain crop and the floor grain are still crisp square dots, matching the before crop; no legacy pixel sprite is visible anywhere on the three sites.
- [ ] **Step 6: Commit**

```bash
git add src/world/textureFilters.ts src/world/textureFilters.test.ts src/world/worldArtCoverage.test.ts src/world/applyTextureFilters.ts src/main.ts
git commit -m "feat: pixel-art filtering off, linear rendered art, nearest kept only for pixel patterns"
```

---

### Task 17: Light2D surface response and its gate (after the merge gate)

**Files:**
- Create: `src/systems/surfaceLightPolicy.ts` (pure), `src/systems/surfaceLightPolicy.test.ts`
- Modify: `src/config/lighting.ts` (`surfaceLight`), `src/main.ts` (`render.maxLights`), `src/systems/surfaceLight.ts`, `src/world/WorldRenderer.ts` (delete `surfaceObjects`; `litObjects` is the Light2D list), `src/scenes/BuildingScene.ts` (build for players too, gate every frame, K stays a dev override, staff included)
- Create only if Step 1 finds the green channel inverted: `src/world/normalMaps.ts` (pure `invertGreenChannel(pixels: Uint8ClampedArray): void` plus a load hook), `src/world/normalMaps.test.ts`

**Interfaces:**
- Consumes: `WorldRenderer.litObjects` (rendered prop sprites and wall faces, Tasks 8 and 9); player, guard and staff sprites (Task 15); `LIGHTING.surfaceLight.shipToPlayers` (Task 6, read by preload).
- Produces `LIGHTING.surfaceLight = { ambient: 0xe6e6e6, intensityScale: 0.35, maxLights: 16, shipToPlayers: <gate verdict> }` with a comment giving the measured numbers and the deviation (one global ambient; the veil keeps darkness).
- Produces in `src/systems/surfaceLightPolicy.ts`:
  - `surfaceLightWanted(input: { webgl: boolean; screenEffects: boolean; isDev: boolean; devToggle: boolean | null; shipToPlayers: boolean }): boolean`: false without WebGL or with SCREEN EFFECTS off; in development a K toggle (non-null) wins; otherwise `shipToPlayers`.
  - `ambientFloor(colour: number): number` (the lowest of the three channels, 0 to 1)
- `main.ts`: `render: { pixelArt: false, roundPixels: true, maxLights: LIGHTING.surfaceLight.maxLights }`.
- `SurfaceLight` keeps `setEnabled(on)`; `BuildingScene.update` calls `setEnabled(surfaceLightWanted({...}))` every frame (it is idempotent) with `webgl: this.sys.renderer.type === Phaser.WEBGL`. Floors, grain, washes, markings, plinths, decals, shadows and labels never join the list.

- [ ] **Step 1: Settle the green channel with one light (before wiring everything)**

Browser evidence recipe, dev build, data centre, K on. With `eval`: remove every light from `scene.lights`, set ambient `0x303030`, add one white light 60 px north of the server rack at (1044, 480) (radius 120, intensity 2). `shot` `task17-greentest-north.png`, then move the light 60 px south and `shot` `task17-greentest-south.png`. The rack's north edge must be the brighter one in the first shot and its south edge in the second. Repeat both shots with the light 40 px north and then south of a wall face's south strip (the corridor wall at (640, 776)): the strip must brighten when the light is south of it, and its texture must repeat without a seam or smear along its length (non-power-of-two TileSprite normals are unverified). If the rack reads the wrong way round, write `invertGreenChannel` with a test (`[10, 20, 30, 255]` becomes `[10, 235, 30, 255]`) and a hook that redraws each `r_` normal image into a canvas with green inverted before first use; repeat the shots. If the wall strip seams or smears, wall faces leave `litObjects`. Record both verdicts in the config comment.

- [ ] **Step 2: Write the failing tests**

```ts
const base = { webgl: true, screenEffects: true, isDev: false, devToggle: null, shipToPlayers: true };
it('follows SCREEN EFFECTS: off means off, even with K', () => {
  expect(surfaceLightWanted({ ...base, screenEffects: false })).toBe(false);
  expect(surfaceLightWanted({ ...base, screenEffects: false, isDev: true, devToggle: true })).toBe(false);
});
it('never runs without WebGL', () => {
  expect(surfaceLightWanted({ ...base, webgl: false })).toBe(false);
});
it('ships only when the gate said so, with K as a developer override', () => {
  expect(surfaceLightWanted({ ...base, shipToPlayers: false })).toBe(false);
  expect(surfaceLightWanted({ ...base, shipToPlayers: false, isDev: true, devToggle: true })).toBe(true);
  expect(surfaceLightWanted({ ...base, isDev: true, devToggle: false })).toBe(false);
});
it('never darkens a surface below about 90 percent, so the veil keeps the darkness floor', () => {
  expect(ambientFloor(LIGHTING.surfaceLight.ambient)).toBeGreaterThanOrEqual(0.9);
  expect(LIGHTING.surfaceLight.maxLights).toBe(16);
});
```

- [ ] **Step 3: Run them to verify they fail**
- [ ] **Step 4: Implement the policy, config, `maxLights`, the lit list and the per-frame gate**
- [ ] **Step 5: Run the tests and the full checks** (G8)
- [ ] **Step 6: Measure the gate (harness Chrome, crib "Frame timing" and "CDP harness")**

Frame times: with Light2D forced on (dev K), on the data centre and the warehouse, 30-second runs at render scale 100 percent, then at 50 percent with the harness `throttle` command at 4x (set it back to 1 afterwards). No timer trick. Collect `requestAnimationFrame` deltas in the page: start the collector with one `eval`, wait 30 s, read the result with a second `eval`. Report average fps, worst frame and frames over 33 ms; check the unthrottled rate is plausible (about 180 fps, never 1 fps). G9 passes at average 60 fps or better (100 percent) and 30 fps or better (50 percent, 4x).

Brightness, by eye and by number, at two props: the server rack at (1044, 480) in the data centre and the shelf at (1512, 570) in the warehouse. For each, take a full-resolution `shot` with K off and with K on, both with the building scene paused after the toggle has rendered once (`eval` `__game.scene.pause('building')`, then `shot`, then `__game.scene.resume('building')`), so the light breathe cannot differ between the shots. Crop each shot to the prop's footprint (its manifest size centred on its point, converted to screen pixels from the camera's `worldView` and zoom) and compute the mean Rec. 709 luma (`0.2126 R + 0.7152 G + 0.0722 B`) of the crop with a short PIL script in the scratchpad. Pass: K-on over K-off is at least 0.90 for a prop far from any light; a prop beside a light is brighter on the side facing it; no pixel in a lit prop's crop is pure white (255, 255, 255). One tuning round of `ambient` and `intensityScale` is allowed.

- [ ] **Step 7: Set the verdict**

Pass: `shipToPlayers: true`. Fail after the one tuning round: `shipToPlayers: false`, which keeps K as the developer switch and loads normal maps only in development (the preload already reads this flag). Write the table and the verdict to `output/phase24/light2d-gate.md` and the numbers into the config comment.

- [ ] **Step 8: Commit**

```bash
git add src/systems/surfaceLightPolicy.ts src/systems/surfaceLightPolicy.test.ts src/config/lighting.ts src/main.ts src/systems/surfaceLight.ts src/world/WorldRenderer.ts src/scenes/BuildingScene.ts
git commit -m "feat: Light2D surface response on props, walls and characters behind its measured gate"
```

(Add `src/world/normalMaps.ts` and its test to the commit if Step 1 needed them.)

---

### Task 18: Frame times and the moment-of-play captures (after the merge gate)

**Files:** none in git (evidence lives in the git-ignored `output/phase24/final/`). Config files only if a G9 miss forces a documented tuning change.

**Interfaces:**
- Consumes: the finished branch.

- [ ] **Step 1: Full checks**

Run: `npm run typecheck && npm run lint && npx vitest run && npm run build`
Expected: all clean (the usual Phaser chunk-size warning only).

- [ ] **Step 2: Frame-time table (G9)**

Harness Chrome on port 9341 per the browser evidence recipe and the crib's "Frame timing" section; no timer trick; 30 seconds per run collecting `requestAnimationFrame` deltas (start with one `eval`, read with a second); Light2D as shipped; CPU throttling with the harness `throttle` command (4x, then back to 1). Rows: building-c, data-centre, warehouse. Columns: render scale 100 percent; render scale 50 percent with 4x CPU throttling. Each cell: average fps, worst frame (ms), frames over 33 ms. Pass: 60 fps or better in the first column (the display caps near 181), 30 fps or better in the second. Write the table to `output/phase24/final/frame-times.md`. If a cell fails, stop and report it with the table; do not change gameplay to win frames.

- [ ] **Step 3: Moment of play, one per site, full resolution**

`shot` `output/phase24/final/<site>-moment.png` for building-c (the operative near a guard's torch beam in the lit office, a doorway toward the server room in frame), data-centre (between rack rows with LED glows, a guard beam in the aisle) and warehouse (the operative in hi-vis on the floor, racking and walkway lines, a picker nearby). Hold a movement key (recipe step 4) during each shot so characters are mid-stride. True in every picture: rendered floors, walls, props and characters only, no legacy pixel sprite; markings visible; light stops at walls; no red anywhere (guards calm); the HUD unchanged. Add a matching `<site>-moment-hud.png` with the HUD shown if the first was taken with it hidden.

- [ ] **Step 4: Report**

No commit. Report, for the PR's "Decisions I made on your behalf": the frame table; the six image paths; the Light2D verdict from Task 17 (and whether wall faces stayed lit); the glass verdict (Task 4's `frosted_opaque`, which walls use glass, and that the data centre has none because the NOC's north wall also bounds the plant room and lobby); the player skin used (Task 2); the global-ambient deviation; the markings-on-routes reading (flat paint may cross patrol routes, P24-17); every rotation offset set in Task 9; the shadow scale chosen in Task 15; and any G9 miss.

---

## Self-review notes

- Spec coverage: walk cycle (Tasks 1, 11, 15), one cell (1, 15), player sheets (2, 15), character size and icon lift (15), leg rate (11, 15), prop size registry (6, 9), prop orientation (9), no mixed styles (3, 10, 16), floors (7), hi-vis staff (15), walls and glass (4, 8, merge gate), markings and dressing (10, 12 to 14), filtering (6, 16), per-site loading (6), Light2D gate (17), rotation sign (9, 12), done-when record, pixelArt deferral and ambient deviation (5), frame budget and captures (18).
- Types are named once and reused: `RenderedManifest`, `ManifestAsset`, `renderedTextureKey`, `gameSizeOf`, `siteLoadList`, `pendingLoads`, `getRenderedManifest` (Task 6); `RenderedFloorId`, `worldTilePosition` (7); `WallMaterial`, `WallMaterialSetting`, `WallContext`, `isExteriorWall`, `widestUncoveredGapPx`, `litObjects` (8); `DecorationDraw`, `resolveDecoration`, `decorationScale`, `decorationAngle`, `RENDERED_PROP_ROTATION_OFFSET_DEG` (9); `Marking`, `MarkingShape`, `legacyFlatMarking`, `MARKINGS` (10); `CharacterBodySpec`, `bodyCircle`, `staffBodyRadiusPx`, `CHARACTER_GAIT`, `stepWalk` (with `wantsRun`), `walkFrameIndex` (11); `DRESSED_SITES`, `phase23Dressing.json` (12); `CharacterSheets`, `sheetsFromManifest`, `sheetForGait`, `LEGACY_CHARACTER_TEXTURE`, `CHARACTER_SHADOW` (15); `textureFilterFor`, `installTextureFilters` (16); `surfaceLightWanted`, `ambientFloor` (17).
- Shadows: no test pins a shadow size (P24-16); body radius and body offset stay pinned (Task 11).
