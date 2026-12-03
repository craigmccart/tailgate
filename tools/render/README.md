# Tailgate render pipeline

This folder turns Kenney's free 3D kits into the top-down sprites, floor
textures, wall faces and character sheets that Phase 24 puts into the game.
Blender does the rendering. Nothing here touches the game code: the output
is a folder of PNGs plus a manifest that the game-side swap reads later.

Everything is CC0. Every source and every output is listed in CREDITS.md.

## What you need

- Blender 5.2 (already installed at `C:\Program Files\Blender Foundation\Blender 5.2`).
- Python 3 on the PATH (you have 3.13). The style-gate mock-up also needs
  Pillow and numpy: `pip install pillow numpy`.
- About 400 MB of disk for the downloaded kits and textures.

## One command

From the repo root:

```bash
python tools/render/render_all.py --style-gate
```

That does four things, in order:

1. Downloads the Kenney kits and ambientCG textures if they are missing (see
   "Downloading the sources" below for where they go).
2. Runs Blender headless with `tools/render/render_assets.py`, which renders
   every asset in `tools/render/assets.json`.
3. Writes `public/assets/rendered/manifest.json`.
4. Composes `docs/style-gate/building-c-office.png`, the 1440p mock-up.

A full run takes about a minute on your PC. Add `--quick` for a rough pass in
a few seconds while you are changing something. Then run
`python tools/render/update_credits.py` so CREDITS.md matches the manifest.

## Downloading the sources

`python tools/render/fetch_sources.py` downloads everything listed in
`tools/render/sources.json`:

- Kenney kits unzip into `tools/render/kits/<kit-name>/`, one folder each.
- ambientCG textures unzip into `tools/render/textures/<TextureId>/`.

Both folders are gitignored (see `tools/render/.gitignore`), so nothing
downloaded is ever committed. If you would rather keep them off the repo
drive, set the environment variable `TAILGATE_RENDER_CACHE` to another
folder before running anything; the kits and textures go there instead.

The script writes `tools/render/sources.lock.json` with the URL, size and
SHA-256 of each archive it fetched. That file is committed as the provenance
trail. Kenney's site hands out a short-lived signed link per download, so the
script asks the asset page for one each time rather than hard-coding URLs.

To add a kit or texture: add it to `sources.json`, run the fetch script, then
add the models you want to `assets.json`.

## The scale rule

- One map tile is 32 game pixels and stands for one metre.
- Every asset is rendered at 96 pixels per tile, so 96 pixels per metre and
  three render pixels per game pixel. The game draws a rendered image at a
  third of its pixel size.
- Example: the Furniture Kit desk is 1.44 m wide, renders 138 px wide, and
  the game shows it 46 px wide (just under one and a half tiles).
- Characters are rendered 1.5 times larger than life on purpose, so a person
  is about three quarters of a tile across the shoulders, close to today's
  sprites. The manifest records this as `character_world_scale`.
- Each Kenney kit uses its own unit. `tailgate_render/config.py` holds the
  metres-per-unit for each kit, measured from the models (a Furniture Kit wall
  is 1 unit wide and stands for 2 m).

## What comes out

`public/assets/rendered/`

| Folder | Contents |
| --- | --- |
| `props/` | One PNG per prop (`desk.png`) and its normal map (`desk_n.png`). Kit models and the props modelled from primitives. |
| `floors/` | Seamless floor tiles per material: carpet, hard tile, concrete, tarmac, raised floor. |
| `walls/` | Per wall material, a seamless top face (`_top`) and a side face strip (`_side`) for the wall's visible south face. |
| `characters/` | Sprite sheets in one 192 px cell: `<name>_walk.png` (16 frames), `<name>_idle.png` (8 frames) and, for the guard and the player, `<name>_run.png` (16 frames), each with a normal sheet. Guard, two staff, hi-vis worker, player, player in hi-vis. |
| `manifest.json` | Every file above with pixel size, metres, the game prop name it replaces or adds, and its source pack, model, author and licence. |

Normal maps are in the sprite's own tangent space, OpenGL convention: red is
screen right, green is screen up (north), blue is towards the viewer, and
(128, 128, 255) is a flat floor. If the game samples them with its y axis
pointing down, flip the green channel or invert the light's y.

Characters face right (+x) at rotation 0, which is Phaser's zero angle.

## How the rendering works

`tools/render/tailgate_render/` is a small Python package that only runs
inside Blender:

- `studio.py` builds the fixed scene: an orthographic camera looking straight
  down, a white sky (which bakes ambient occlusion into crevices), and one
  soft white sun tilted 12 degrees towards the north so top faces are lit and
  south faces fall off, matching the game's wall extrusion. No coloured light
  is baked in; the game adds light at runtime. Each asset renders twice: a
  colour pass, and a normal pass where every material is swapped for a shader
  that prints the camera-space normal.
- `materials.py` adds the grit. Kenney's kits are clean flat colours, so each
  material gets edge wear (lighter, chipped paint on bevelled edges), corner
  dirt (darkening where surfaces meet), stains and fine scratches on top
  faces, a few percent of tonal noise, noisy roughness and a mute towards
  night-time saturation. The Furniture Kit's beech, salmon fabric and teal
  metal are remapped to laminate, charcoal and steel in `config.py`.
  ambientCG textures become full PBR materials (colour, roughness, normal)
  for floors, walls and the brushed-steel props.
- `kits.py` imports a kit model, scales it to metres, sets its base on the
  floor and centres it.
- `primitives.py` models what the kits lack from boxes and cylinders in the
  same studio: two server racks with amber and white status LEDs along the
  top front edge, a roller shutter, a dock leveller with hazard stripes, a
  reception desk, a bollard, a skip, a palisade fence bay, a copier, a worn
  timber EUR pallet, a rubber dock buffer on a steel plate and a server rack
  end panel with a blank label plate.
- `surfaces.py` renders the floor tiles and wall faces.
- `characters.py` loads Kenney's character rig, applies a skin texture,
  retargets an animation onto it and renders each frame into a sheet.
- `manifest.py` writes the manifest and scans every output for alarm red
  (#FF3B30, the colour reserved for detection). A hit fails the run.

## Characters: what the packs contain

Checked on 1 November 2026. Kenney's Animated Characters Protagonists,
Survivors and Retro packs all ship the same `characterMedium.fbx` rig and
the same three animations: idle, jump and run. None of them has a walk.

So the walk is synthesised from the run, using only Kenney's rig and
animation data (Phase 24 ruling P24-1). For each of 16 frames sampled over
one run loop, every bone's rotation is eased back (a slerp) toward the
standing pose:

- legs and arms (`UpLeg`, `Leg`, `Foot`, `Toes`, `Shoulder`, `Arm`,
  `ForeArm`, `Hand`) keep `WALK_LIMB_AMPLITUDE` of the run's rotation, so the
  stride shortens and the arms still swing against the legs;
- `Spine`, `Chest`, `UpperChest` and `Neck` keep `WALK_SPINE_AMPLITUDE`, which
  takes out the run's forward lean;
- the root (`HipsCtrl`) keeps `WALK_ROOT_BOUNCE` of its up and down bounce
  around the loop's average height.

The standing pose is the first frame of the pack's idle, not the rig's bind
pose. The mesh is bound in a T-pose, so easing toward the bind pose lifts the
arms half way to horizontal; that was tried and rejected on 3 December 2026.

Final dials, judged by eye from the top-down render on 3 December 2026 (in
`tailgate_render/config.py`): `WALK_LIMB_AMPLITUDE = 0.5`,
`WALK_SPINE_AMPLITUDE = 0.15`, `WALK_ROOT_BOUNCE = 0.0`. With those, the
guard's widest walk frame is 118 px across against 158 px for the run, and the
head sits about 4 degrees ahead of the idle's posture against about 7 for the
run.

The run itself is kept as its own sheet (`<name>_run.png`, 16 frames) for
chase and run speeds. Which sheets each character gets is its `animations`
list in `assets.json`: the guard, `player` and `player_hivis` have idle, walk
and run; the staff and the hi-vis worker have idle and walk.

Every sheet, idle, walk or run, uses one square cell of `CHARACTER_CELL_PX`
(192 render px, 64 game px), so swapping sheets in the game never moves the
physics body. If any frame would need a bigger cell the render stops with an
error naming the character and animation; the cell never grows by itself.

`python tools/render/check_manifest.py` checks the result: every character
has idle and walk at the shared cell, the walk is not labelled as a run, and
the guard's walk is at most 80 percent as wide as its run.

One rig, six characters. The Retro pack's `humanMaleA` and `humanFemaleA`
skins are recoloured in `characters.py` (a dark uniform for the guard, a pale
shirt for the second staff member, a hi-vis vest for the worker) and written to
`tools/render/work/skins/` before rendering.

The player comes from a different pack on purpose, so it can never be mistaken
for the guard or staff: `survivorMaleB` from the Survivors pack
(`animated-characters-2`), ginger hair, pale grey shirt, bare arms. Its one
change (`recolour: "player"`) turns the skin's dark oxblood wristband charcoal,
because red is reserved for detection. `player_hivis` is the same body with
the worker's `hivis` recolour (vest on the shirt block, yellow hard hat); the
packs share one UV layout, so the regions written for `humanMaleA` land on the
same parts. The game swaps to the `player_hivis` sheets when the vest is worn.
The plan's fallback skin, `skaterMaleA`, was rejected: its shirt is bright red.

`check_manifest.py` also checks that `player` and `player_hivis` each have
exactly idle, walk and run at the shared cell, from CC0 sources.

Why the retarget: the animation files carry their own copy of the skeleton in
a different rest pose from the mesh file, so the keys cannot be assigned to
the rig directly (the arms end up half way to a T-pose). The pipeline copies
each bone's animated transform across instead.

## Site lists and the red audit

Each prop's `sites` in `assets.json` says which sites load it (the game loads
only the current site's rendered files). The manifest carries the same lists.
If you add a site to a prop that is already rendered, edit both `assets.json`
and the entry in `manifest.json` by hand rather than re-rendering it.
`check_manifest.py` fails if the two disagree for any prop or primitive, and
checks that the pallet, dock buffer and rack endcap replace the game's
`env_pallet_alt`, `env_dock_buffer` and `env_rack_endcap`.

Alarm red is only for detection and alarm states, so no prop may read as red.
The render step already fails on pixels close to #FF3B30; the red audit is
wider and catches any strong red (tail lights, red stripes, dark reds):

```bash
python tools/render/audit_red.py van barrier desk
```

For each prop id it counts the opaque pixels (alpha above 128) whose hue is
within 15 degrees of red with saturation above 0.45 and value above 0.35,
prints the share, and exits 1 if any prop is above 0.5 percent. Fix an
offender through `KIT_RECOLOUR` in `config.py` (or the item's own `recolour`
in `assets.json`) and re-render only that id. On 3 December 2026 every prop
the game uses came out at 0 percent, so nothing needed recolouring.

## The frosted glass partition

Every wall in the game blocks sight, so a glass wall must not look like you
can see through it. The glass partition (`wall_glass_partition` in
`assets.json`) is rendered fully opaque: a pale, cool, milky face with a
little subsurface scatter and a satin coat, so it reads paler and smoother
than plaster, with an aluminium mullion every metre on the top tile and a
rail top and bottom on the side strip. The glass planes overhang the camera
frame by `GLASS_BLEED_M` (5 cm) so the pixel filter never softens the edge
pixels against the transparent background; every pixel has alpha 255.

Whether it worked is a judgement made by eye, recorded as `frosted_opaque`
on the catalogue entry and carried onto both manifest records
(`wall_glass_partition_top` and `wall_glass_partition_side`). The game uses
glass only when the top entry says `true`. On 3 December 2026 it was judged
against `wall_office_plaster_top.png` and set to `true`: it reads as glass and
as solid. If a later change makes it read as clear, or as plaster, set it to
`false` and the game leaves glass unused. `check_manifest.py` requires the
field on both entries and, when it is `true`, that both images are fully
opaque.

## Rendering just one thing

```bash
python tools/render/render_all.py --only desk,chair_desk --quick
python tools/render/render_all.py --group floors,walls
```

Groups are `props`, `primitives`, `floors`, `walls`, `characters`. A partial
run merges into the existing manifest. To see the catalogue:

```bash
"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b -P tools/render/render_assets.py -- --list
```

## Changing the look

- Lighting, scale and grit dials: `tools/render/tailgate_render/config.py`.
- Which models render and what they are called in the game: `tools/render/assets.json`.
- Which textures are used for which floor and wall: the `floors` and `walls`
  entries in `assets.json` (texture id, tint, how many metres one repeat covers).
- Furniture Kit colours: `KIT_RECOLOUR` in `config.py`.

Renders use fixed seeds with adaptive sampling off, but the GPU denoiser is
not bit-exact: a re-run without changes shifts a few pixels by 1 or 2 of 256,
which you cannot see but which makes git treat every PNG as modified. So after
a small change, render only what changed (`--only desk,chair_desk`) and keep
the untouched files as they are, rather than committing a full re-run.

## Style gate

`docs/style-gate/building-c-office.png` is built by
`tools/render/compose_style_gate.py` from the rendered assets at the size the
game will draw them (120 screen pixels per tile at 1440p with the planned 1.4
camera zoom). It is lit the way Phase 23 will light the game: dark ambient per
zone, light pools that stop at walls, a guard torch, surface response from the
normal maps, the darkness floor and the cool night grade. It is a mock-up made
outside the engine, not a screenshot.
