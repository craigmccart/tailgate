# Tailgate - Game Design Document

v0.1 - owner: Craig McCart (Sonofg0tham)
Status: pre-production. Numbers below are starting values, all tunable via data files.

## Pitch

You're a red teamer with a letter of authorisation in one pocket and a rogue device in the other. Get into Meridian Business Park, Building C. Plant the device in the server room. Get out. Write it up. Top-down 2D stealth where every mechanic is a real physical pentest trope.

## Design pillars

1. **Observation beats action.** Watching routines for two minutes should always beat improvising for ten seconds. The game rewards patience with information.
2. **Sound is information, both ways.** The player hears guards through walls. Guards hear the player run. Audio is a mechanic before it's atmosphere.
3. **Every mechanic is a real pentest trope.** Tailgating, the smokers' door, the propped fire exit, the unattended loading dock. If it wouldn't appear in a real engagement report, it doesn't go in the game.
4. **Mistakes are findings.** Getting spotted escalates tension instead of instantly ending the run, and every mistake becomes a line in the end-of-mission report. The game is allowed to be funny about failure.

## Core loop

Moment to moment (60-90 seconds): observe patrol timings, badge schedules and camera sweeps, pick a route, execute, survive the complication, adapt.

Building C mission: ingress, cross reception and the office floor, reach the restricted corridor, install the probe and collect the evidence required by the brief, return to the van and receive the Engagement Report.

Target mission length: 10-15 minutes for a first clear.

## Player verbs (v1, exactly four)

- **Move** at three speeds: creep (silent), walk (small noise radius), run (large noise radius). The primary control is an Xbox gamepad: the left analogue stick sets direction and speed together, by how far it is pushed. Keyboard is the full fallback: default pace is walk, hold Shift to creep, hold C to run.
- **Interact**: doors, breaker box, objectives. Context prompt appears when in range.
- **Tailgate**: staff badge through secured doors on schedules. The door stays open 2 seconds after they pass (tuned in `config/doors.ts`). Slipping through in that window is entry without a badge. A guard who sees it happen goes suspicious.
- **Distract**: throw a bolt to create a noise ping guards investigate. Supply of 3 per run.

No combat. No takedowns. If a guard reaches the player, the player is detained.

## Detection model

### Guards

State machine: PATROL, CURIOUS, SEARCHING, ALERT, SWEEP, back to PATROL.

- Every guard in a level's `guards.json` is on site (Phase 21). v1 shipped one patrol per contract; each contract now runs two, each with its own route, alert extras, radio call and footstep cadence. Add or remove guards by editing the data.
- At a patrol stop long enough to be a real stop, a guard looks around: the cone sweeps either side of the arrival heading (`config/detection.ts`, `patrol`). Short pauses stay still.
- What a guard is thinking is drawn over their head: a suspicion arc that fills as they notice you, a "?" while curious and a "!" once alert, a spoken bark line from `config/barks.ts`, a dashed marker at the spot a searching guard is heading for, and a ring around the "!" that fills over the radio delay while they can see you. Break line of sight before it closes and the building never hears.

- Vision cone: range 7 tiles, 70 degree field of view, fully blocked by walls and closed doors.
- Player inside a cone fills that guard's suspicion meter. Fill rate scales with proximity and player speed. Creeping at max range takes roughly 3 seconds to fill, running at close range is near-instant.
- CURIOUS: a single noise ping or a partial glimpse. Guard walks to the point of interest, looks around, returns to patrol.
- ALERT: meter full. Guard chases. If the guard touches the player, detained, mission fails, restart at last checkpoint.
- Radio: an ALERT guard raises the building alert level after 3 seconds of alert unless the player breaks line of sight first. Breaking contact fast is always worth it.
- Patrol routes, timings and pause points are data (JSON), not code.

### Cameras

- Fixed sweep arcs, defined in data. Player in an arc for more than 0.8 seconds triggers a CURIOUS ping at that spot. More than 2 seconds raises the building alert level by one.
- The breaker box in the maintenance corridor kills all cameras on its circuit for 20 seconds, with a 60 second cooldown.

### Building alert levels

- **Level 0, calm.** Normal routines.
- **Level 1, cautious.** Guards walk faster and add extra patrol nodes. Decays back to calm after 60 seconds without incident.
- **Level 2, lockdown.** Badge doors and the CCTV console lock for a 30-second sweep. The site then returns to cautious. Repeat alarms during a sweep do not extend it. The HUD and console show the remaining time.

## The level: Meridian Business Park, Building C

Zones: car park (start, the van), reception with badge gate, open-plan office, kitchen and break room, maintenance corridor with breaker box, loading dock, security office, server room (the goal).

### Ingress routes

Design for five. Build three in v1, all five by v1.0 if time allows.

1. **Smokers' door** (v1): staff prop it open during break windows at fixed times. Wait for the window.
2. **Reception tailgate** (v1): follow a staff member through the badge gate at shift change, when traffic gives cover.
3. **Loading dock** (v1): the driver leaves the shutter half open while wheeling deliveries inside. Timed gaps.
4. **Fire exit** (stretch): alarmed unless the breaker circuit is killed first. Chain two mechanics together.
5. **Ground-floor window** (stretch): always openable, always produces a loud noise ping. The impatient option.

## Objectives

- **Primary.** Install the probe on rack 4 in Building C, scan both customer racks at the data centre or move the test parcel from the warehouse cage to dispatch. The probe takes three uninterrupted seconds.
- **Evidence.** Building C requires one photo of either the unlocked workstation or the password note in the office. The probe and photo can be completed in either order. The second photo is a bonus. Both photos remain optional on the other sites.
- **Exfil.** Return to the van at Building C or the marked car park return point at the other sites to generate the report.
- Checkpoints save on entry and again after the final primary action.

## The Engagement Report (end screen, the signature)

A one-page pentest report generated from the actual run, rendered in IBM Plex Mono. This screen is the game's screenshot magnet and its best joke.

- Findings list drawn from what the player exploited, e.g. "Finding: loading dock unattended at 09:42. Severity: High."
- Player mistakes logged as "client detections", detainments as "consultant detained by client staff".
- Time on site, alert level reached, secondaries completed.
- Rating: **GHOST** (never seen, no alarms), **PROFESSIONAL** (seen but no alarms raised), **NOISY** (alarm raised), **DETAINED** (caught at least once but finished the job).
- Stretch: copy report to clipboard as text so people can share it.

## Audio direction

- Guard footsteps audible through walls, volume by distance, low-pass filtered when occluded. Radio chatter as a proximity cue.
- Player footsteps depend on surface: carpet quiet, tile loud. Surfaces are tile properties in Tiled.
- The alert sting is the game's "!" moment. Make it iconic and legally distinct from Metal Gear.
- Ambience: HVAC hum, a printer, the kettle in the kitchen, server room fan wall.
- Sources: Sonniss GDC bundles and Kenney audio, all logged in CREDITS.md.

## Visual direction

- Top-down, clean and readable. Kenney prototype and top-down packs, reskinned later if it earns it.
- Phase 5 lighting is the glow-up: darkness as cover, guard torches and camera arcs rendered as visible light cones, the server room lit only by rack LEDs. Readability benchmark: Intravenous.
- Identity rules (palette, fonts, access-control UI theme) live in CLAUDE.md and are non-negotiable.

## Accessibility (design constraints, not afterthoughts)

- No twitch inputs. The tailgate window is generous (2.0s as of Phase 14) and interactions are hold, not mash.
- An Xbox gamepad is the primary control: the left analogue stick sets direction and variable speed in one motion, so changing pace needs no twitch key combination. Keyboard is a full fallback. Mobile and touch remain out of scope.
- Guard and camera states are never communicated by colour alone: cone colour changes AND edge style changes (solid, dashed, pulsing) AND an audio cue fires.
- High-contrast UI, scalable HUD text setting, screen shake has an off toggle.
- Assist option in settings: guard speed 90 percent. No achievement penalty, no shame copy.

## Build phases

Each phase is one branch, one PR, one deployed preview. "Done when" is the acceptance test.

**Phase 0, skeleton.** Vite + Phaser + TypeScript scaffold, ESLint, folder structure, web fonts loaded, placeholder scene, Vercel deployment, README stub with the pitch, empty CREDITS.md, gitignore including `.env`.
Done when: a deployed URL shows a moving rectangle at 60fps and all four npm scripts pass.

**Phase 1, the space.** Tiled greybox map of Building C, collision, camera follow, three movement speeds (gamepad left stick as primary, keyboard as fallback) with a debug view showing the player's current noise radius.
Done when: you can creep, walk and run around the entire floor plan and the noise radius visibly changes.

**Phase 2, being watched.** One guard driven by patrol data, vision cone with wall occlusion, suspicion meter, CURIOUS and ALERT states, detain and restart. Debug overlay showing cones and state.
Done when: getting spotted and detained works end to end, and sneaking past the patrol already feels tense in greybox.

**Phase 3, doors and people.** Badge doors, staff NPCs on schedules, the tailgate window, the smokers' door timing, the distraction throw, noise pings pulling guards to CURIOUS.
Done when: you can get from the van into the office interior three different ways without owning a badge.

**Phase 4, the job.** Server room and plant interaction, two secondary objectives, exfil, building alert levels 0-2, checkpoints, the Engagement Report screen generating from real run data with all four ratings reachable.
Done when: the full mission is playable start to finish and the report accurately describes what actually happened in the run.

**Phase 5, atmosphere.** Lighting pipeline (darkness, torch and camera cones as light, server room LEDs), surface-based footsteps, guard audio and occlusion filter, the alert sting, ambience, juice pass (camera easing, subtle shake on alarm with the off toggle, UI polish to the identity spec).
Done when: a stranger watching 30 seconds of play says it looks and sounds finished.

**Phase 6, ship.** Sign-in kiosk main menu, settings (volume, HUD scale, shake toggle, assist mode), balance pass on all timings, CI pipeline (typecheck, lint, gitleaks), README with GIFs, CREDITS.md audit.
Done when: a public URL and a repo Craig would happily put on his CV.

## v2 build phases

v2 was confirmed by Craig in July 2026: a full art pass, two new buildings, and the camera hijack and hi-vis disguise mechanics, un-parked from the parking lot below. The campaign starts with Building C. Its updated report at any rating opens both later jobs. Local storage keeps settings, best ratings, times and the highest photo count returned in a single completion. Same rules as v1: one branch and one PR per phase, greybox before dressing, everything data-driven.

**Phase 7, multi-level foundation.** Level registry in `public/data/levels.json`, per-level data folders, contract-select screen styled as the consultancy's engagement schedule, per-contract best ratings and unlocks persisted, BuildingScene parameterised by level id.
Done when: Building C launches via contract select and plays identically to v1, the best rating survives a reload, and completing it countersigns the second contract slot.

**Phase 8, camera hijack (greybox).** Console in the security office opens the CCTV multiplexer: view feeds, freeze one camera's detection for a window with cooldown and limited charges. Locks out at alert level 2. Hijack use appears in the Engagement Report.
Done when: you can reach the security office, freeze a camera and slip past it during the window, and the report names it.

**Phase 9, hi-vis disguise (greybox).** Wearable hi-vis slows guard suspicion at range; useless up close, in restricted zones, and once any guard reaches ALERT while disguised. Perception numbers in config, restricted zones flagged in Tiled.
Done when: the disguise visibly changes guard behaviour in greybox and fails in all three blown cases.

**Phase 10, art pass.** Animated characters (pack frames plus procedural motion), drop shadows, particles placed via Tiled (dust, steam, server haze), CCTV grain for the hijack feeds, dressed hijack console and hi-vis states. CC0/CC-BY only, CREDITS.md line per asset, and a written dressing checklist for the new levels to follow.
Done when: a stranger watching 30 seconds says it looks like a finished indie game, and CREDITS.md audits clean.

**Phase 11, the data centre.** Second contract: dark, server-lit, CCTV-heavy, multiple breaker circuits, camera hijack as the signature route. Greybox first, dressed with the Phase 10 checklist. Balanced against the brightness floor.
Done when: completable by at least three routes, clearly harder than Building C, and the unlock chain works from a fresh localStorage.

**Phase 12, the warehouse.** Third contract: open floor, racking as occlusion, heavy staff traffic, hi-vis country, restricted cage and office zones where the disguise fails. Escalated timings.
Done when: completable with and without the disguise, and it tops the campaign difficulty curve.

**Phase 13, campaign ship.** Cross-level balance pass, contract-select polish, per-level report flavour, README refresh with new GIFs, full CREDITS.md and npm audit, fresh-localStorage playtest of the whole campaign on pad and keyboard, assist mode on and off.
Done when: a new player can go from the kiosk through three contracts to three reports without touching devtools.

## Dressing checklist (Phases 11 and 12 follow this, once per level)

The Phase 10 pipeline. A new level is greyboxed first; when the layout and routines feel right, it is dressed exactly once by walking this list top to bottom. Anything code-generated (particles, shadows, CCTV grain) comes free; anything file-based needs a CREDITS.md line in the same commit.

1. Floors: assign a floor texture per zone in `config/tiles.ts` FLOOR_TEXTURES, plus a zone wash tint in `config/zones.ts`. Match the zone's surface to its footstep sound in `config/audio.ts`.
2. Props: dress from the existing Kenney set via the map's props layer. A new sprite means a CREDITS.md line (CC0/CC-BY only) in the same commit.
3. Lights: author pool, flood and rack lights in the map's lights layer. Every pool light grows dust motes automatically.
4. Effects: place steam and haze points in the map's effects layer where heat or moisture lives.
5. Characters: every moving actor gets the shared CharacterAnimator (walk, breathing, drop shadow). Nobody glides, nobody freezes.
6. Interactables: consoles, breakers and pickups use prop sprites plus amber accents, with a gentle blink at most. No strobing anywhere.
7. Feeds: any CCTV view gets the multiplexer treatment (grain, scanlines, amber cast, vignette, slow roll bar).
8. Identity: near-black `#0E1116`, clearance amber `#FFB000`, cool grey `#C7CDD4`. Red `#FF3B30` appears only for detection and alarm states. Saira Condensed for display, IBM Plex Mono for readouts.
9. Accessibility: cones stay above the lighting veil, state changes are never colour alone, the brightness floor is respected, and every new motion is small and slow.
10. Audit: `npm run typecheck`, `npm run lint`, CREDITS.md covers every file added, and a playtest on pad first, keyboard second.

## v3 build phases

v3 was confirmed by Craig in July 2026 after a blind playtest of the shipped campaign. The verdict: the identity and the report are the game's strongest cards; the friction is world readability, onboarding and a handful of snags. Report sharing as an image is un-parked from the parking lot below. Same rules as ever: one branch and one PR per phase, everything data-driven, typecheck and lint clean per phase.

**Phase 14, snags and sharing.** Fix the playtest bugs (report stamp overlapping the summary, the console-exit Escape also opening pause, stray clicks counting as thrown bolts, no abandon option in pause), restyle the HUD as a field-readout chip on the artefact system with debug lines gated to dev builds, add report PNG export from the report screen, and a gentle first tuning pass (longer camera loop, longer door windows, faster suspicion decay) for Craig to iterate on.
Done when: all four bugs are fixed and verified in play, the exported PNG reads as a clean document, and the tuning numbers carry playtest rationale comments.

**Phase 15, world readability.** Door state lamps readable at range with the door's name, a what-caught-you line under the DETAINED banner plus where the run resumes, an in-world loop countdown chip while a feed is frozen, screen-edge chevrons for off-screen guards at CURIOUS or worse, and faint noise rings for guard footsteps in range. Never colour alone, red stays detection-only.
Done when: a new player can explain from the screen why they were caught and which door is worth walking to.

**Phase 16, onboarding briefings.** A pre-mission engagement briefing per contract (styled as the letter of authorisation, shown before a contract's first run and reachable from contract select) whose INTEL section teaches the venue's signature mechanic in fiction. First-run contextual hints defined in level data, each firing once per profile.
Done when: each contract briefs its own mechanic, hints never repeat, and all copy lives in data.

**Phase 17, audio atmosphere.** A procedural tension bed that tracks the alert ladder (silent at CALM, pulsing at CAUTIOUS, darker at LOCKDOWN), distinct stingers for guard-curious, camera-ping and camera-alarm, and per-venue weighting of the ambience beds. Security, tension and venue layers are synthesised. Footsteps and interaction foley use a compact, credited Kenney CC0 sample set with restrained runtime surface, pitch, filtering and spatial treatment.
Done when: the alert ladder is audible with the screen covered, and nothing clips at full volume.

## v4 build phases

Phases 18 to 20 landed between v3 and here without a design entry: the surveillance-noir visual foundation (per-venue materials, wall extrusion, contact shadows, the security-feed treatment), the meta-screen motion pass (kiosk, briefing, report and pause), and the playtest fixes (guard pathfinding, lockdown stand-down, the camera prop). Phase 20's stuck watchdog is now frame-rate independent: it measures how far a guard really moved in a frame, every physics step and every wall push included, so a walking guard is no longer wrongly judged stuck below about 21 fps, or below about 30 fps while sliding along a wall. A guard pinned against geometry is now rescued in about 1.2 seconds at every frame rate, which at 60 fps is new: before, a guard pressed head-on into a wall at 60 fps was never judged stuck. v4 opens with the pass that turns all of that from a working game into one that feels finished.

**Phase 21, studio feel.** Every guard in the data is on site, not just the first, with a second patrol authored per contract to cover the floor the first never reached. Guards look around at patrol stops instead of freezing. A guard awareness layer over every guard: suspicion arc, "?" and "!" glyphs, bark lines from data, last-known-position marker, radio countdown ring. The HUD becomes a proper field readout (site, pace and noise bar, an exposure meter for how lit you are, bolt pips, the current objective with its venue line, evidence count, hi-vis state) and a border diamond points at the objective when it is off screen. A banner announces every change of site alert level in words. Footsteps ripple the player's own noise ring. Every scene fades through the base colour instead of hard-cutting, including the detain restart.
Done when: both guards on each site walk their full route without sticking, a stranger can read a guard's state from across the room without the debug view, a new player knows where the objective is from the car park, and typecheck, lint and tests are clean.

**Phase 22, frame and feel.** The canvas now draws at the screen's own pixel size, capped at 1440p, while every scene keeps its 960 by 540 layout. The HUD moves onto its own overlay scene so the world camera can zoom in to 1.4, with a gentle lookahead that follows the pointer or the stick. A RENDER SCALE setting lets slower machines draw fewer pixels. The security-feed picture gets a cooler, darker evening grade, and the exterior zones get rain and wet tarmac. The engagement moves to the evening: the report clock starts at 18:40 and the briefing says the consultant attends after hours.
Done when: the canvas is device-pixel sized and capped at 1440p, every meta screen matches Phase 21 only sharper, the building has a field overlay scene and a 1.4 world zoom with pointer and stick lookahead behind SCREEN EFFECTS, a RENDER SCALE setting is there for slower machines, the evening grade is on the picture, rain and wet tarmac show on the exterior zones behind SCREEN EFFECTS, the clock starts at 18:40 with the briefing attendance line, and the game holds 60 fps on Craig's PC at 1440p and at least 30 fps at render scale 50 percent with DevTools CPU throttling at 4x.

**Phase 23, light and shadow.** Light now stops at walls and closed doors, for the eye and for the guards, so a lit room no longer glows through the wall beside it. This can only make a spot darker, never brighter, and tests prove it. Each static light is baked when a site loads into its own small picture with the wall shadows in it. When a door near a light moves, the light swaps to a version already baked for that door state (or bakes it the first time and keeps it), with the doorway's light fading in or out over 300 ms so nothing jumps. Guard torches are soft beams that fill the vision cone and stop at walls. The beam's soft edge sits just outside the guard's cone, so the whole cone shows the full torch light the guard counts, and the beam eases round when a guard turns instead of snapping. Server racks get small LED glows in amber and white, never red. The darkness floor, the player aura and extra brightness work exactly as before. Phaser's Light2D surface lighting is wired behind a developer-only key (K) purely to measure its frame cost; it stays off for players until Phase 24's normal maps give it something to do.
Done when: light stops at walls and closed doors for both the eye and the guards, and tests prove that this can only darken a spot; each static light is baked when a site loads and only lights near a door that moves change, swapping to a version baked for that door state with a short crossfade; guard torches are soft beams that stop at walls; rack LEDs glow amber and white, never red; the darkness floor, the aura and extra brightness work as before; the PR reports each site's change in hidden floor and any ambient retune; 60 fps at 1440p on Craig's PC and at least 30 fps at render scale 50 percent with the CPU throttled 4x, measured with the surface light both off and on.

**Feel-pass completion.** This closes the gaps between the design spec's feel pass and what Phases 22 and 23 shipped. The aim line is now a short dotted arc from the player to the aim point, lifting a little up the screen like a lob, and its reticle shrinks while the mouse is pointing past maximum range (right-stick aim always lands at full range, so it keeps the full-size reticle). Every aim-line number and colour lives in config. The feed static and the CCTV multiplexer grain are now fixed grains, generated once and never re-rolled, so nothing in them flickers; a step value in config can bring the old stepped static back. The multiplexer grain and scanlines, and the dust, steam and haze particles, now follow SCREEN EFFECTS, and off means off, even when it is changed mid-run. The vignette gains a soft neutral base that always sits under the alert colour, while the alert colour keeps its full strength, so the corners read a little darker than before. The red DETAINED wash, which never actually showed, now eases in over 400 ms and stays behind the screen-shake setting with the DETAINED flash. Rain is unchanged. No gameplay changed: bolts still fly straight and ignore walls.

**Phase 24, rendered world.** The world on all three sites swaps from drawn 16 px tiles to the Blender renders: floors, walls, props and characters. Each zone's floor comes from a render-only mapping, so tarmac goes in the car parks and raised floor in the data halls and server rooms, tiled in world space so no seam shows where zones meet. Walls get a rendered top and a south face, both inside the wall's own collision rectangle. UK markings and trim (parking bays, hatching, double yellows, walkway lines, hazard stripes, drains, vents, door frames and signs) are drawn in code from a new markings layer in each map. Characters walk with real feet: idle, walk and run sheets share one size, and the legs follow the distance actually travelled, so nobody moonwalks against a wall. The player gets their own body and the vest swaps it, and warehouse floor staff wear hi-vis. Gameplay is unchanged: collision, navigation, sight, light, detection and level layout stay exactly as they were. Phaser's Light2D surface response on props, wall faces and characters ships to players only if it passes its gate on frame time and brightness; otherwise it stays developer-only on key K. Phase 22 deferred turning off pixel-art filtering to this phase, because the old art was pixel art; Phase 24 turns it off once the rendered art is in. Light2D uses one global ambient rather than one per zone, because Phaser's light manager has a single ambient; the darkness veil keeps doing the per-zone darkness.
Done when: all three sites draw floors, walls, props and characters from the Blender renders, with no legacy pixel sprite left in the playable world; each zone's floor comes from a render-only mapping (tarmac car parks, raised floor in the data halls and server rooms) tiled in world space with no seam at zone borders; walls show a rendered top and a south face inside their collision rectangle, with no face over racking or the van, and glass only where it reads as frosted; props draw at their rendered size, and the pallet, dock buffer and rack endcap are rendered too; UK markings and trim are drawn in code from each map's markings layer, two or three details per zone, with no red and a worn yellow that cannot be mistaken for amber; characters have idle, walk and run sheets of one size, their legs follow the distance they actually travel, the player has their own body and the vest swaps it, and warehouse floor staff wear hi-vis; collision, navigation, sight, light, detection and level layout are unchanged, with body radii pinned by tests at their Phase 23 values and shadows sized to the new art; pixel-art filtering is off and the meta screens look as before; only the current site's rendered assets load; Light2D surface response on props, wall faces and characters ships to players only if it met the frame budget and the brightness rules, otherwise it stays developer-only and the PR says so; 60 fps at 1440p on Craig's PC and at least 30 fps at render scale 50 percent with the CPU throttled 4x on all three sites; and typecheck, lint, tests and build are clean with CREDITS.md complete.

**Phase 25, the operative.** The game's red teamer gets a name and a face. The kiosk's visitor line and the pause badge print A. REYES, and once an engagement has been picked this session, or the browser holds saved progress, the kiosk prints a visitor badge where it said NONE ISSUED. The kiosk badge, the pause badge and the report's signature block show the operative's portrait when `public/assets/portrait/operative.png` is in the build, and today's NO PHOTO box in the same 4:5 frame when it is not, so the game ships and plays either way. The portrait is Craig's own, made through his ChatGPT account, and nobody else sources a face. The briefing's SCOPE block gains one line per site stating the assessment question. The Engagement Report becomes two pages. Page one is exactly as before, except that the consultant's name, Alex Reyes, joins the CONSULTANT row. Page two lists the site's own controls from a `controls.json` per site, each with a verdict: BYPASSED (the run used that route or tool), EVADED (CCTV only: the player crossed a live camera's view, without a loop or the breaker, and the camera never noticed them) or NOT EXERCISED. There is no "held", because the game cannot see a failed attempt, and guards are not listed. Two recording-only run stats feed it: breaker throws and, per camera, whether its live view held the player and whether it noticed them. Page two ends with a signature block. Left and right, A and D, the d-pad or the shoulder buttons turn the page once the rating stamp has landed, clicking the page marker turns it too, and EXPORT saves the page on screen.
Done when: the kiosk and pause print A. REYES; the kiosk shows NONE ISSUED on a fresh profile and a printed badge once an engagement has been picked or progress is saved; all three photo frames are 4:5 and show NO PHOTO with no network request when the portrait file is absent, and a centre-cropped, linearly filtered portrait when it is present; each site's briefing has its assessment line and still fits above the countersignature; page one of the report has the same layout as before apart from the CONSULTANT row; page two shows every control on the site with a verdict and the signature block; pages turn on keyboard, d-pad, shoulder buttons and a click, never during the reveal; EXPORT saves the page on screen; every "only way in" assumption in the controls files is proved by a test against the wall data; and typecheck, lint, tests and build are clean.

**Site arrival and clarity.** The sign-in kiosk opens on a rainy exterior of Building C. Controls are one click, Tab or X away. A skippable camera survey of each selected map visits the target, the full site and the starting point before the mission clock starts. Screen effects off or reduced motion gives a still survey. On-site directions and named interactions replace the objective diamonds. Loose coins replace the original distraction bolts. A small silver landing indicator predicts contact with walls and closed doors. One noise per toss can attract nearby guards. The report records the toss, without assuming a reaction.
Done when: direct contract starts and briefings lead through the survey, checkpoints skip it, reduced motion stays still, and a coin landing on either side of a door produces one matching sound and response.

**Phase 26, after-hours sound.** Licensed recordings for rain, ventilation, equipment, footsteps, doors, radio static and loose change. Crossfade the room sound as Alex walks. Keep the synthetic fallback when a recording fails to load. A separate music channel rises with the site alert level. Master, effects, ambience, music and mute live in settings.
Done when: a fresh session hears the rain after sign-in, the office sounds different, coins make one impact, footsteps follow movement, settings survive a reload, pause and mute silence the mix, and every new sound has a source and licence.

**Phase 27, physical feedback.** Fire doors swing, gates slide and shutters roll. A backlit sign confirms passage. Office chairs shift slightly on contact, turns ease visually and a hand shows the device or phone during a hold. Preserve movement, collision and the original windows. Screen effects off disables decorative travel.

**Phase 28, the night shift.** The late shift takes a phone break and a courier collects parcels. Each site defines its own routes. Staff use the door clock, return before closing and wait outside if a lockdown cuts off their break. They can get in the way without raising an alarm.

**Phase 29, closing rounds.** Once the device is in, one guard per site changes rounds. Reception, Hall B and dispatch each have their own closing route and notice. The second patrol carries on. Planting never raises the alarm. Interrupted holds explain why, evidence earns a short field note and the HUD guides the return without hiding interactions.

**Phase 30, playtest build.** The Controls sheet explains the coin and its silver landing ring. The site survey shows the crew at their first stops and names the entrances and rack during the wide shot. The playtest build includes fresh screenshots and a review of the complete campaign.

**Phase 31, playtest fixes.** The engagement schedule follows the visitor kiosk and skips locked contracts. Read the active Xbox controller across browser slots. RT alone or Space throws a coin ahead. The wide field view keeps the objective and its bearing at the right edge. The network test probe is already in the consultant's kit. The CCTV console explains what a loop does and how long it lasts. A detention notice waits for confirmation. Entrance restarts use a clear spot in the same room. A guard outside waits by the nearest entrance to resume patrol, or heads for the shutter in lockdown. Timed gates show a countdown and give a guard already crossing up to 1.1 seconds to clear the threshold. Start toggles pause on fresh presses. A held movement stick must return to centre or change direction before moving the selection. Guards build suspicion 8 percent more slowly and chase the last sighting when contact breaks. Furniture affects movement, pathfinding and coin landings. The server room vent is a short floor grille.

Building C starts beside the van in visitor bay V-01. Skippable first-run practice demonstrates the three noise ranges with a hearing marker, the photo hold and a free coin throw. Practice cannot add evidence, distract a guard with a coin or spend mission coins. A shutter sounds on a successful photo. Each camera has a number that matches the console selection and loop timer. An alert guard reaching the last sighting turns towards audible footsteps along a clear route or searches until the existing chase timer expires.

The office stays rainy. At the data centre on a clear night, scan the asset tags on both marked customer racks in the hosting cage in either order. Hold A or E for 1.5 seconds at each rack. Every badge door has an inside exit button that works even during lockdown. Only the hosting cage requires both scans first. Tap A or E to open the door for five seconds. The release resets when you leave and never closes on a player still crossing. Staff badges still control entry. At the warehouse in light snow, collect the sealed test parcel inside the secure cage and take it across the floor to dispatch bay 02. Hold A or E for one second to collect or deliver. Completed scans and the parcel survive detention. Both jobs finish at the marked return point in the car park. Weather affects presentation and audio only. Screen effects control falling rain and snow.

Finish the probe, one office photo and the return to the van before both other engagements open together. Older saves retain ratings and times but need a completion with recorded evidence. A press that finishes printing the report cannot also leave it.

After all three contracts are complete, a one-time sign-off shows each best rating and fastest time before the last report. Returning players with three completed contracts receive it at the kiosk.

Done when the checks pass, the entrance checkpoints and objective routes are tested across all three jobs, and the preview is available for a physical controller check.

## v2 parking lot (still parked, do not build)

Takedowns and body management, roof ingress, daily-seed leaderboard, mobile and touch support. (Report sharing as an image was un-parked into Phase 14.)
