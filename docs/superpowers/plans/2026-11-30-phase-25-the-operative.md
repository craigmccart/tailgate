# Phase 25: The Operative Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The game's red teamer gets a name (A. REYES / Alex Reyes) and a badge photo in the kiosk, the pause badge and the report, the briefing states the assessment question, and the Engagement Report gains a second page with "Controls assessed" and a signature block.

**Architecture:** Every decision sits in a small pure module with node tests: the controls verdicts (`src/report/controlsAssessed.ts`), the report's page model (`src/report/reportPages.ts`) and the portrait placement and badge rule (`src/ui/operative.ts`). Scenes only draw what those modules decide. The portrait is optional at build time: a Vite `define` records whether `public/assets/portrait/operative.png` exists when the build (or dev server) starts, so an absent file is never requested, and today's NO PHOTO box is drawn in the same 4:5 rectangle instead. Two recording-only RunStats fields feed the verdicts; nothing reads them during play.

**Tech Stack:** Phaser 3.90, TypeScript strict, Vite 8, Vitest (node, cannot import Phaser), ESLint. Branch `phase-25-the-operative`, worktree `C:/Repos/Tailgate/.claude/worktrees/phase-25-the-operative`, cut from `main` at `f73a863`.

**Spec:** `docs/superpowers/specs/2026-11-01-visual-upgrade-design.html` ("What done looks like", Decision 1 "The operative", Decision 2 "The controls angle in the copy", Decision 7's Phase 25 row, "Open items for Craig"). Binding rulings: `C:/Repos/Tailgate/.claude/finish/rulings.md`, sections "General (G)" and "Phase 25 (P25)".

## Global Constraints

- G1 No gameplay change. Collision, nav grid, sight, light occlusion, detection, noise, guard and staff behaviour, door schedules and level layout do not change. Any value gameplay needs becomes a world-pixel number in config equal to today's value.
- G2 Map data is additive. New optional files, layers and properties only; existing objects keep their fields. Map files are not edited in this phase.
- G3 Red. Alarm red #FF3B30 (`PALETTE.alarm`) appears only in detection and alarm states. No verdict, badge, portrait frame or page marker is red.
- G4 Accessibility. No new motion or atmosphere in this phase; nothing flickers; the camera never snaps. Verdicts are words, never colour alone.
- G5 Tests. Vitest runs in node and cannot import Phaser. Decisions go in small pure modules and are tested there. Never delete `environmentAssets.test.ts`, `venueVisualProfiles.test` or `buildingSceneFeedback.test.ts`; if a source string that last one asserts changes, update the test in the same commit.
- G6 Assets. No new art file is committed in this phase. Nobody sources or generates a face (P25-3). Any file added later gets its CREDITS.md line in the same commit.
- G7 Commits. Conventional messages, UK English, no em dashes. Trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push, never open a PR, never touch another worktree or branch, never use bare `git stash`.
- G8 Checks. `npm run typecheck`, `npm run lint`, `npx vitest run` and `npm run build` all pass before a task is reported done.
- G9 Frame budget. 60 fps at 2560 by 1440 on Craig's PC; at least 30 fps at render scale 50 percent with CPU throttling 4x. Nothing in this phase runs per frame in the building except two array checks.
- G10 Numbers live in config. Anything Craig might tune (name, photo rectangles, portrait path) goes in `src/config/kiosk.ts` or level data, not scene logic.
- P25-1 Name. One constant in `src/config/kiosk.ts`: badge name `A. REYES`, full name `Alex Reyes`. Kiosk and pause print the badge name where they print `C. MCCART` today.
- P25-2 Company names stay as they are: the kiosk and pause say `SONOFG0THAM SECURITY`, the report says `S0N0FG0THAM CONSULTING`. Do not unify them.
- P25-3 Portrait is optional at build time. Load `public/assets/portrait/operative.png` if it exists; where it does not, draw today's NO PHOTO treatment in the same rectangle. All three placements are 4:5. The texture filters linearly.
- P25-4 Kiosk badge. The printed badge replaces BADGE NONE ISSUED when an engagement has been selected this session, or when saved progress exists.
- P25-5 Report byline. Page one's CONSULTANT row carries the full name with the company if it fits without shrinking anything (it does: see Task 5).
- P25-6 Counters. Add `breakerThrown` to RunStats. "Console loop used" is derived from the existing `feedsFrozen`. Add one recording-only stat, `cameraCover`, per camera: `crossed` when its live view held the player, `noticed` (sticky) when it also pinged or alarmed on them. Nothing reads these during play.
- P25-7 Controls assessed. Verdicts are `BYPASSED`, `EVADED` (CCTV only) and `NOT EXERCISED`. Guards are left out. Controls live in `public/data/<level>/controls.json`; a pure module turns RunStats plus that file into verdicts. Every "the door is the only way in" assumption is checked against the wall data by a test.
- P25-8 Report pages. Page one is unchanged and nothing on it shrinks or moves. Page two holds Controls assessed and the signature block with the portrait. Left and right, the d-pad and the shoulder buttons flip pages, only after the reveal has finished. A small page marker sits in the footer. Export saves the page on screen.
- P25-9 Briefing line. One assessment-question line per level in `levels.json`, in the briefing's existing voice.
- Visual identity (AGENTS.md): every new element is a corporate access-control artefact in the fixed palette (`PALETTE` / `PALETTE_HEX` from `src/config/palette.ts`, never literals except the existing `0x0e1116` / `0x151a21` fills already used by these scenes) and fonts (`FONTS.display` Saira Condensed, `FONTS.mono` IBM Plex Mono). Never a default look.
- Browser checks use only the built-in browser pane (`mcp__Claude_Browser__*`), with your own `tabId` from `tabs_create` on every call. The chrome-devtools Chrome is reserved for another stream: do not use it. Dev server: `npx vite --port 5182 --strictPort` from this worktree, in the background; stop the process you started when done. Read `C:/Repos/Tailgate/.claude/finish/browser-testing.md` first (timer trick for a hidden pane, `window.__game`). Set the viewport to 960 by 540 (`resize_window` width 960, height 540) before captures. HUD SCALE is not touched: only the building HUD reads it, and no screen in this phase is part of that HUD.
- Capture recipe (every "Save `output/phase25/<name>.png`" below means this). The pane's own screenshot comes back to you with no file path, so files are written by a tiny local receiver instead:
  1. Once per task, write `output/phase25/save-server.mjs` (the folder is git-ignored; never commit the script): a `node:http` server on `127.0.0.1:5192` that answers `OPTIONS` with `204` and `POST /<name>` by writing the request body to `output/phase25/<name>`, accepting only names matching `^[a-z0-9-]+\.(png|json)$` (anything else gets `400`), and sends `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: POST, OPTIONS` and `Access-Control-Allow-Headers: content-type` on every response. Start it with `node output/phase25/save-server.mjs` in the background; stop it with the dev server.
  2. In `javascript_tool`: `await new Promise((r) => window.__game.renderer.snapshot((img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); c.toBlob((b) => fetch('http://127.0.0.1:5192/<name>.png', { method: 'POST', body: b }).then((res) => r(res.status)), 'image/png'); }))`. Expected: `200`.
  3. Open the saved file with the Read tool and check every "Must be true" item against it. Write each item and its result (true, or what you saw instead) in your task report. A check you could not make is reported as not made, never as passed.
- Fresh profile. Starting `'report'` from the console runs its `create()`, which calls `recordCompletion` and `unlockLevel` and so writes saved progress. Before any check that assumes a fresh profile, run `localStorage.removeItem('tailgate.progress')` and reload.

## Review Focus

1. A flip press that also skips the reveal (RIGHT, R1 or a click while the page is still printing) must only finish the reveal: the stamp lands on page one and the page stays on page one. Test in Task 5: `canFlip` is false on the frame the reveal finished and true on the next.
2. A shoulder or d-pad button already held when the report opens (carried over from play) must not flip the page. Test in Task 5: `padFlipDirection` with a primed previous state of "held" returns 0.
3. A mouse-only player must be able to reach page two and come back. Test in Task 5: `markerClickTarget` toggles 0 to 1 and 1 to 0; the page marker is interactive.
4. The portrait Craig approves will almost certainly not be 4:5 (ChatGPT images are typically 1024 by 1024 or 1024 by 1536). It must be centre-cropped to 4:5, never stretched. Test in Task 4: `portraitPlacement` for a square and a tall source.
5. A second report in one session (RE-RUN, play, exfil again: Phaser reuses the scene instance) must open on page one with `PAGE 1 OF 2`, the reveal running and no stale page-two objects. Test in Task 5: `initialPageState()`; browser check in Task 5 step 9.

---

### Task 1: Phase 25 entry and its "Done when" list in GAME_DESIGN.md

**Files:**
- Modify: `GAME_DESIGN.md` (insert after the Phase 23 paragraph and its `Done when:` line, before `## v2 parking lot (still parked, do not build)`)

**Interfaces:**
- Consumes: nothing.
- Produces: the Phase 25 entry every later task is reviewed against. If a Phase 24 entry has been merged above it by the time you run, keep Phase 25 directly after it.

- [ ] **Step 1: Insert this exact text** (one blank line before and after, matching the Phase 22 and 23 entries)

```markdown
**Phase 25, the operative.** The game's red teamer gets a name and a face. The kiosk's visitor line and the pause badge print A. REYES, and once an engagement has been picked this session, or the browser holds saved progress, the kiosk prints a visitor badge where it said NONE ISSUED. The kiosk badge, the pause badge and the report's signature block show the operative's portrait when `public/assets/portrait/operative.png` is in the build, and today's NO PHOTO box in the same 4:5 frame when it is not, so the game ships and plays either way. The portrait is Craig's own, made through his ChatGPT account, and nobody else sources a face. The briefing's SCOPE block gains one line per site stating the assessment question. The Engagement Report becomes two pages. Page one is exactly as before, except that the consultant's name, Alex Reyes, joins the CONSULTANT row. Page two lists the site's own controls from a `controls.json` per site, each with a verdict: BYPASSED (the run used that route or tool), EVADED (CCTV only: the player crossed a live camera's view, without a loop or the breaker, and the camera never noticed them) or NOT EXERCISED. There is no "held", because the game cannot see a failed attempt, and guards are not listed. Two recording-only run stats feed it: breaker throws and, per camera, whether its live view held the player and whether it noticed them. Page two ends with a signature block. Left and right, the d-pad or the shoulder buttons turn the page once the rating stamp has landed, clicking the page marker turns it too, and EXPORT saves the page on screen.
Done when: the kiosk and pause print A. REYES; the kiosk shows NONE ISSUED on a fresh profile and a printed badge once an engagement has been picked or progress is saved; all three photo frames are 4:5 and show NO PHOTO with no network request when the portrait file is absent, and a centre-cropped, linearly filtered portrait when it is present; each site's briefing has its assessment line and still fits above the countersignature; page one of the report has the same layout as before apart from the CONSULTANT row; page two shows every control on the site with a verdict and the signature block; pages turn on keyboard, d-pad, shoulder buttons and a click, never during the reveal; EXPORT saves the page on screen; every "only way in" assumption in the controls files is proved by a test against the wall data; and typecheck, lint, tests and build are clean.
```

- [ ] **Step 2: Check the copy**

Run: `grep -cP "\x{2014}" GAME_DESIGN.md`
Expected: the same count as before the edit (the new text has no em dashes).

- [ ] **Step 3: Commit**

```bash
git add GAME_DESIGN.md
git commit -m "docs: add Phase 25 entry and done-when list" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: RunStats counters for the breaker and camera cover

**Files:**
- Modify: `src/state/runStats.ts`
- Create: `src/state/runStats.test.ts`
- Modify: `src/entities/Camera.ts` (`CameraTickResult` at line 12, `update()` around line 233)
- Modify: `src/systems/CameraSystem.ts` (`CameraTick` interface, `update()`)
- Modify: `src/scenes/BuildingScene.ts` (the camera block after `this.cameraSystem.update(...)`, around lines 610-635)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces (Task 3 and Task 5 rely on these exact names):
  - `RunStats.breakerThrown: number` (times the player tripped the breaker this run, starts 0)
  - `type CameraCover = 'crossed' | 'noticed'` (exported from `src/state/runStats.ts`)
  - `RunStats.cameraCover: Record<string, CameraCover>` (keyed by camera id, starts `{}`). `crossed`: the camera's live, unlooped view held the player for at least one frame. `noticed`: on some frame the same camera also sent a curious ping or raised the alarm. `noticed` is sticky: a later `crossed` never downgrades it.
  - `recordBreakerThrown(): void`
  - `recordCameraCover(cameraId: string, cover: CameraCover): void`
  - `CameraTickResult.playerInView: boolean` (in `src/entities/Camera.ts`)
  - `CameraTick.playerInViewIds: string[]` (in `src/systems/CameraSystem.ts`)

This is recording only (P25-6). `Camera.update` already computes `const sees = this.cone.canSee(...)` on the live, unfrozen path; set `result.playerInView = sees` there and leave every other line of that method as it is. The dead and looped early returns leave it `false`, which is exactly "while they were live". The console loop gets no new field: it is `feedsFrozen.length > 0`.

Why `noticed` exists: `sees` is also true on the frames where dwell carries on to a curious ping or a building alert (`Camera.ts` lines 263-276). Without it, a camera that raised the alarm would print EVADED on page two while page one's CLIENT DETECTIONS reports the same run as detected. `noticed` is read from what the tick already returns (`camTick.investigatePoints[].id`, `camTick.alarmPoints[].id`), so detection logic is not touched. This is the proxy P25-6 allows; it is listed in the PR notes at the end of this plan.

- [ ] **Step 1: Write the failing test** `src/state/runStats.test.ts`

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import {
  getRunStats,
  recordBreakerThrown,
  recordCameraCover,
  recordFeedFrozen,
  resetRunStats,
} from './runStats';

describe('run stats recording for the controls page', () => {
  beforeEach(() => resetRunStats());

  it('starts a run with no breaker throws and no camera cover', () => {
    expect(getRunStats().breakerThrown).toBe(0);
    expect(getRunStats().cameraCover).toEqual({});
  });

  it('counts every breaker throw', () => {
    recordBreakerThrown();
    recordBreakerThrown();
    expect(getRunStats().breakerThrown).toBe(2);
  });

  it('records a crossed camera', () => {
    recordCameraCover('office', 'crossed');
    recordCameraCover('dock', 'crossed');
    expect(getRunStats().cameraCover).toEqual({ office: 'crossed', dock: 'crossed' });
  });

  it('lets noticed win over crossed and keeps it', () => {
    recordCameraCover('office', 'crossed');
    recordCameraCover('office', 'noticed');
    recordCameraCover('office', 'crossed');
    recordCameraCover('dock', 'noticed');
    recordCameraCover('dock', 'crossed');
    expect(getRunStats().cameraCover).toEqual({ office: 'noticed', dock: 'noticed' });
  });

  it('clears both on a fresh engagement', () => {
    recordBreakerThrown();
    recordCameraCover('office', 'noticed');
    resetRunStats();
    expect(getRunStats().breakerThrown).toBe(0);
    expect(getRunStats().cameraCover).toEqual({});
  });

  // Regression guard, not a red test: it already passes before this task.
  it('keeps the console loop derived from feedsFrozen, with no second counter', () => {
    recordFeedFrozen('office');
    expect(getRunStats().feedsFrozen).toEqual(['office']);
    expect(Object.keys(getRunStats())).not.toContain('consoleLoopsUsed');
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/state/runStats.test.ts`
Expected: FAIL, `recordBreakerThrown` and `recordCameraCover` are not exported. The failing evidence is the breaker and camera-cover tests; the `feedsFrozen` test is a regression guard and passes either way.

- [ ] **Step 3: Add the two fields, their `freshStats()` defaults and the two record functions** in `src/state/runStats.ts`, plus the exported `CameraCover` type, each with a one-line doc comment in the file's style. `recordCameraCover` writes `cover` unless the stored value is already `noticed`.

- [ ] **Step 4: Wire the writers**
  - `Camera.ts`: add `playerInView: boolean` to `CameraTickResult` (doc comment: "True when the live, unlooped view held the player this frame. Recording only."); initialise it `false` in `update()`'s `result` literal and set `result.playerInView = sees` right after `sees` is computed.
  - `CameraSystem.ts`: add `playerInViewIds: string[]` to `CameraTick`; in the camera loop push `camera.id` when `result.playerInView`; return it.
  - `BuildingScene.ts`: import `recordBreakerThrown` and `recordCameraCover`; after `const camTick = ...` add three loops, in this order: `for (const id of camTick.playerInViewIds) recordCameraCover(id, 'crossed');`, `for (const p of camTick.investigatePoints) recordCameraCover(p.id, 'noticed');`, `for (const p of camTick.alarmPoints) recordCameraCover(p.id, 'noticed');`; inside the existing `if (camTick.breakerPoint && camTick.breakerTrippedNow) {` block add `recordBreakerThrown();` before the foley call. Touch nothing else.

- [ ] **Step 5: Run the tests and checks**

Run: `npx vitest run` then `npm run typecheck` then `npm run lint` then `npm run build`
Expected: all pass, including `src/scenes/buildingSceneFeedback.test.ts` unchanged.

- [ ] **Step 6: Commit**

```bash
git add src/state/runStats.ts src/state/runStats.test.ts src/entities/Camera.ts src/systems/CameraSystem.ts src/scenes/BuildingScene.ts
git commit -m "feat: record breaker throws and camera cover for the report" -m "Recording only: nothing reads these during play. Console loop use stays derived from feedsFrozen." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Controls verdicts, the three controls.json files and the "only way in" proofs

**Files:**
- Create: `src/report/controlsAssessed.ts`
- Create: `src/report/controlsAssessed.test.ts`
- Create: `src/report/controlsData.test.ts`
- Create: `src/report/controlsGeometry.test.ts`
- Create: `public/data/building-c/controls.json`, `public/data/data-centre/controls.json`, `public/data/warehouse/controls.json`
- Modify: `src/state/levels.ts` (`LevelDef` gains `controls?: string`)
- Modify: `public/data/levels.json` (each of the three levels gains `"controls": "data/<id>/controls.json"` after `"cameras"`)

**Interfaces:**
- Consumes: `RunStats.breakerThrown`, `RunStats.cameraCover`, `CameraCover` (Task 2), and existing `RunStats` fields `ingressRoutes`, `feedsFrozen`, `disguiseWornAtMs`, `secondaries`, `plantedAtMs`.
- Produces (Task 5 relies on these exact names), all in `src/report/controlsAssessed.ts`, pure, no Phaser:
  - `type ControlVerdict = 'BYPASSED' | 'EVADED' | 'NOT EXERCISED'`
  - `interface ControlDef { id: string; name: string; bypassedIf?: string[]; cameras?: string[] }` (a control with `cameras` is a CCTV control)
  - `interface CameraCircuits { cameras: { id: string; circuitId: string }[]; breaker?: { circuits: string[] }; console?: unknown }` (structurally satisfied by the parsed `cameras.json`)
  - `type AssessStats = Pick<RunStats, 'ingressRoutes' | 'feedsFrozen' | 'breakerThrown' | 'cameraCover' | 'disguiseWornAtMs' | 'secondaries' | 'plantedAtMs'>`
  - `interface AssessedControl { id: string; name: string; verdict: ControlVerdict; basis: string }`
  - `parseControls(data: unknown): ControlDef[]` (returns `[]` when `data.controls` is not an array; drops entries without a string `id` and `name`, and entries whose `bypassedIf` or `cameras` is present but is not an array of strings)
  - `assessControls(stats: AssessStats, controls: readonly ControlDef[], cams: CameraCircuits): AssessedControl[]` (file order kept)
  - `validateControls(controls: readonly ControlDef[], cams: CameraCircuits): string[]` (human-readable errors, empty when valid)
  - `CONTROL_LIMITS = { maxControls: 14, maxNameChars: 44, maxBasisChars: 26 } as const`

**Rules the module implements:**
- Evidence tokens for `bypassedIf`: `ingress:smokers|reception|shutter` (route in `ingressRoutes`), `anyFeedLooped` (`feedsFrozen.length > 0`), `breaker` (`breakerThrown > 0`), `disguiseWorn` (`disguiseWornAtMs !== null`), `secondary:<objectiveId>` (key present in `secondaries`), `planted` (`plantedAtMs !== null`). A non-CCTV control is BYPASSED if any token holds, else NOT EXERCISED. It is never EVADED.
- A CCTV control is BYPASSED if any listed camera is in `feedsFrozen`, or `breakerThrown > 0` and any listed camera's `circuitId` is in `cams.breaker.circuits`. Otherwise, if any listed camera's `cameraCover` is `noticed`, NOT EXERCISED with basis "Noticed, see detections" (the camera did its job; page one's CLIENT DETECTIONS already says so). Otherwise EVADED if any listed camera's `cameraCover` is `crossed`. Otherwise NOT EXERCISED. Bypass outranks noticed and noticed outranks evade, so a camera that raised the alarm never prints EVADED; a looped feed outranks the breaker when both hold.
- `basis` (fixed copy, dry register): `ingress` "Entry recorded"; `anyFeedLooped` "Console used"; `breaker` "Breaker thrown"; `disguiseWorn` "Hi-vis worn on site"; `secondary` "Photo evidence taken"; `planted` "Device planted"; CCTV looped "Feed looped at console"; CCTV breaker "Power cut at breaker"; EVADED "Crossed live cover"; CCTV noticed "Noticed, see detections"; any other NOT EXERCISED "" (empty). For a non-CCTV control the first token that holds, in file order, gives the basis.
- `validateControls` errors on: an unknown token; a control with both `cameras` and `bypassedIf`, or neither; a camera id not in `cams.cameras`; `anyFeedLooped` when `cams.console` is undefined; a name longer than `maxNameChars`; more than `maxControls` controls; a duplicate `id`.

- [ ] **Step 1: Write the failing unit tests** `src/report/controlsAssessed.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import {
  CONTROL_LIMITS,
  assessControls,
  parseControls,
  validateControls,
  type AssessStats,
} from './controlsAssessed';

const cams = {
  cameras: [
    { id: 'a', circuitId: 'server' },
    { id: 'b', circuitId: 'office' },
  ],
  breaker: { circuits: ['server'] },
  console: { x: 0, y: 0 },
};
const blank: AssessStats = {
  ingressRoutes: [], feedsFrozen: [], breakerThrown: 0, cameraCover: {},
  disguiseWornAtMs: null, secondaries: {}, plantedAtMs: null,
};
const schedule = parseControls({
  controls: [
    { id: 'fire-door', name: 'Fire door', bypassedIf: ['ingress:smokers'] },
    { id: 'cctv-a', name: 'Server CCTV', cameras: ['a'] },
    { id: 'cctv-b', name: 'Office CCTV', cameras: ['b'] },
    { id: 'console', name: 'Console', bypassedIf: ['anyFeedLooped'] },
  ],
});
const verdicts = (stats: Partial<AssessStats>) =>
  Object.fromEntries(assessControls({ ...blank, ...stats }, schedule, cams).map((c) => [c.id, c]));

describe('assessControls', () => {
  it('reports NOT EXERCISED with no basis for an untouched run', () => {
    for (const c of assessControls(blank, schedule, cams)) {
      expect(c.verdict).toBe('NOT EXERCISED');
      expect(c.basis).toBe('');
    }
  });
  it('marks a door BYPASSED when its route was used', () => {
    expect(verdicts({ ingressRoutes: ['smokers'] })['fire-door']).toMatchObject({ verdict: 'BYPASSED', basis: 'Entry recorded' });
  });
  it('a looped feed bypasses that camera and the console, not the other camera', () => {
    const v = verdicts({ feedsFrozen: ['a'] });
    expect(v['cctv-a']).toMatchObject({ verdict: 'BYPASSED', basis: 'Feed looped at console' });
    expect(v.console.verdict).toBe('BYPASSED');
    expect(v['cctv-b'].verdict).toBe('NOT EXERCISED');
  });
  it('the breaker bypasses only CCTV on a cut circuit', () => {
    const v = verdicts({ breakerThrown: 1 });
    expect(v['cctv-a']).toMatchObject({ verdict: 'BYPASSED', basis: 'Power cut at breaker' });
    expect(v['cctv-b'].verdict).toBe('NOT EXERCISED');
  });
  it('crossing live cover without a loop or the breaker is EVADED', () => {
    expect(verdicts({ cameraCover: { b: 'crossed' } })['cctv-b']).toMatchObject({ verdict: 'EVADED', basis: 'Crossed live cover' });
  });
  it('a camera that noticed the player is never EVADED', () => {
    expect(verdicts({ cameraCover: { b: 'noticed' } })['cctv-b']).toMatchObject({ verdict: 'NOT EXERCISED', basis: 'Noticed, see detections' });
  });
  it('bypass outranks evade and noticed', () => {
    expect(verdicts({ cameraCover: { a: 'crossed' }, feedsFrozen: ['a'] })['cctv-a'].verdict).toBe('BYPASSED');
    expect(verdicts({ cameraCover: { a: 'noticed' }, breakerThrown: 1 })['cctv-a'].verdict).toBe('BYPASSED');
  });
  it('never gives EVADED to a control without cameras', () => {
    const all = verdicts({
      ingressRoutes: ['smokers', 'reception', 'shutter'], feedsFrozen: ['a', 'b'], breakerThrown: 1,
      cameraCover: { a: 'crossed', b: 'crossed' }, disguiseWornAtMs: 1, secondaries: { workstation: 1 }, plantedAtMs: 1,
    });
    expect(all['fire-door'].verdict).not.toBe('EVADED');
    expect(all.console.verdict).not.toBe('EVADED');
  });
  it('keeps file order', () => {
    expect(assessControls(blank, schedule, cams).map((c) => c.id)).toEqual(['fire-door', 'cctv-a', 'cctv-b', 'console']);
  });
});

describe('parseControls', () => {
  it('returns nothing for malformed data and drops nameless entries', () => {
    expect(parseControls(undefined)).toEqual([]);
    expect(parseControls({ controls: 'x' })).toEqual([]);
    expect(parseControls({ controls: [{ id: 'x' }, { id: 'y', name: 'Y', bypassedIf: ['planted'] }] })).toHaveLength(1);
  });
  it('drops entries whose evidence lists are not string arrays', () => {
    expect(parseControls({ controls: [
      { id: 'a', name: 'A', bypassedIf: 'planted' },
      { id: 'b', name: 'B', cameras: 'office' },
      { id: 'c', name: 'C', cameras: ['office', 7] },
      { id: 'd', name: 'D', bypassedIf: ['planted'] },
    ] }).map((c) => c.id)).toEqual(['d']);
  });
});

describe('validateControls', () => {
  it('accepts a good schedule', () => {
    expect(validateControls(schedule, cams)).toEqual([]);
  });
  it('rejects unknown tokens, unknown cameras, mixed kinds and long names', () => {
    expect(validateControls([{ id: 'x', name: 'X', bypassedIf: ['teleport'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'X', cameras: ['zzz'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'X', cameras: ['a'], bypassedIf: ['planted'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'N'.repeat(CONTROL_LIMITS.maxNameChars + 1), bypassedIf: ['planted'] }], cams)).not.toEqual([]);
  });
  it('rejects a console control on a site with no console', () => {
    const noConsole = { cameras: cams.cameras, breaker: cams.breaker };
    expect(validateControls([{ id: 'c', name: 'C', bypassedIf: ['anyFeedLooped'] }], noConsole)).not.toEqual([]);
  });
  it('keeps every basis inside its column', () => {
    for (const basis of ['Entry recorded', 'Console used', 'Breaker thrown', 'Hi-vis worn on site', 'Photo evidence taken', 'Device planted', 'Feed looped at console', 'Power cut at breaker', 'Crossed live cover', 'Noticed, see detections']) {
      expect(basis.length).toBeLessThanOrEqual(CONTROL_LIMITS.maxBasisChars);
    }
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `npx vitest run src/report/controlsAssessed.test.ts`
Expected: FAIL, cannot resolve `./controlsAssessed`.

- [ ] **Step 3: Implement `src/report/controlsAssessed.ts`** to the Interfaces and Rules above. Import `RunStats` as a type only from `../state/runStats`.

- [ ] **Step 4: Run to see it pass**

Run: `npx vitest run src/report/controlsAssessed.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the three data files exactly**

`public/data/building-c/controls.json`:
```json
{
  "controls": [
    { "id": "reception-gate", "name": "Reception badge gate", "bypassedIf": ["ingress:reception"] },
    { "id": "fire-door", "name": "South elevation fire door", "bypassedIf": ["ingress:smokers"] },
    { "id": "dock-shutter", "name": "Loading dock roller shutter", "bypassedIf": ["ingress:shutter"] },
    { "id": "cctv-server", "name": "Server room CCTV", "cameras": ["server-approach", "server-rack"] },
    { "id": "cctv-office", "name": "Open-plan office CCTV", "cameras": ["office"] },
    { "id": "cctv-dock", "name": "Loading dock CCTV", "cameras": ["dock"] },
    { "id": "console", "name": "Security office CCTV console", "bypassedIf": ["anyFeedLooped"] },
    { "id": "breaker", "name": "Camera power breaker", "bypassedIf": ["breaker"] },
    { "id": "screen-lock", "name": "Workstation screen lock", "bypassedIf": ["secondary:workstation"] },
    { "id": "password-hygiene", "name": "Password handling", "bypassedIf": ["secondary:stickynote"] }
  ]
}
```

`public/data/data-centre/controls.json`:
```json
{
  "controls": [
    { "id": "lobby-gate", "name": "Lobby speed gate", "bypassedIf": ["ingress:reception"] },
    { "id": "fire-door", "name": "Plant room fire door", "bypassedIf": ["ingress:smokers"] },
    { "id": "bay-shutter", "name": "Loading bay roller shutter", "bypassedIf": ["ingress:shutter"] },
    { "id": "noc-door", "name": "NOC badge reader", "bypassedIf": ["anyFeedLooped", "secondary:workstation"] },
    { "id": "cage-door", "name": "Hosting cage badge reader", "bypassedIf": ["planted"] },
    { "id": "cctv-lobby", "name": "Lobby CCTV", "cameras": ["lobby-gate"] },
    { "id": "cctv-hall-a", "name": "Hall A CCTV", "cameras": ["corridor-west", "hall-a-north", "hall-a-south"] },
    { "id": "cctv-hall-b", "name": "Hall B and cage CCTV", "cameras": ["corridor-east", "hall-b-north", "cage-approach"] },
    { "id": "console", "name": "NOC multiplexer console", "bypassedIf": ["anyFeedLooped"] },
    { "id": "breaker", "name": "Camera power breaker", "bypassedIf": ["breaker"] },
    { "id": "screen-lock", "name": "Workstation screen lock", "bypassedIf": ["secondary:workstation"] },
    { "id": "password-hygiene", "name": "Password handling", "bypassedIf": ["secondary:stickynote"] }
  ]
}
```

`public/data/warehouse/controls.json` (no console: the warehouse `cameras.json` has none):
```json
{
  "controls": [
    { "id": "clock-in-gate", "name": "Clock-in gate", "bypassedIf": ["ingress:reception"] },
    { "id": "fire-door", "name": "Break room fire door", "bypassedIf": ["ingress:smokers"] },
    { "id": "dispatch-shutter", "name": "Dispatch roller shutter", "bypassedIf": ["ingress:shutter"] },
    { "id": "cage-door", "name": "Secure cage badge reader", "bypassedIf": ["planted"] },
    { "id": "office-door", "name": "Office badge reader", "bypassedIf": ["secondary:workstation"] },
    { "id": "hivis", "name": "Contractor identification", "bypassedIf": ["disguiseWorn"] },
    { "id": "cctv-front", "name": "Gatehouse CCTV", "cameras": ["gatehouse"] },
    { "id": "cctv-floor", "name": "Warehouse floor CCTV", "cameras": ["cage-watch", "office-watch"] },
    { "id": "breaker", "name": "Camera power breaker", "bypassedIf": ["breaker"] },
    { "id": "screen-lock", "name": "Workstation screen lock", "bypassedIf": ["secondary:workstation"] },
    { "id": "password-hygiene", "name": "Password handling", "bypassedIf": ["secondary:stickynote"] }
  ]
}
```

Add `controls?: string` to `LevelDef` in `src/state/levels.ts` (doc comment: "The site's controls schedule for the report's second page; the page says none is on file without it.") and the `"controls"` path to each level in `public/data/levels.json`.

- [ ] **Step 6: Write the data test** `src/report/controlsData.test.ts`

Import `public/data/levels.json` the way `src/state/levelGuidance.test.ts` does, and each site's `controls.json`, `cameras.json` and map (`?raw` + `JSON.parse`, as `src/world/coverReport.test.ts` does). Tests, one `it` per site via `it.each`:
- `'<site> points levels.json at its controls file'`: `level.controls === 'data/<id>/controls.json'`.
- `'<site> schedule validates against its cameras'`: `validateControls(parseControls(raw), cameras)` equals `[]`, and the parsed list has the same length as `raw.controls`.
- `'<site> covers every camera exactly once'`: the union of every CCTV control's `cameras` equals the set of `cameras.json` ids, with no id in two controls.
- `'<site> lists one control per ingress route'`: tokens `ingress:smokers`, `ingress:reception`, `ingress:shutter` each appear exactly once.
- `'<site> only names photo objectives that exist'`: every `secondary:<id>` is the `name` of an object of type `photo` in the map's `objectives` layer.
- `'warehouse has no console control'`: no warehouse control uses `anyFeedLooped`.

- [ ] **Step 7: Write the geometry test** `src/report/controlsGeometry.test.ts`

This proves each "the door is the only way in" assumption against the wall data (P25-7). Checked by hand while planning with an 8 px grid: all five hold.

Approach (in the test file, pure): build an 8 px occupancy grid over the map (`parseMapData(raw).widthPx/heightPx`). A cell is blocked only when its centre lies inside a `walls` rect from `parseMapData` or inside the one named door's rect (from the raw `doors` layer by `name`); a cell that merely overlaps a wall stays open. That is the lenient direction for an unreachability proof, so rounding can never seal a real gap. Leave every other door open, flood-fill from the `spawn` layer's `playerStart`, and assert that no reachable cell centre lies within `rangePx + 16` of the evidence point (16 px is a generous body margin). Points are read from the map's `objectives` layer by name, or from `cameras.json` `console`, never typed in.

```ts
const CASES = [
  { site: 'data-centre', door: 'noc', point: 'console', rangePx: HIJACK.console.interactRangePx, control: 'noc-door' },
  { site: 'data-centre', door: 'noc', point: 'workstation', rangePx: OBJECTIVES.interactRangePx, control: 'noc-door' },
  { site: 'data-centre', door: 'cage', point: 'rack4', rangePx: OBJECTIVES.interactRangePx, control: 'cage-door' },
  { site: 'warehouse', door: 'cage', point: 'rack4', rangePx: OBJECTIVES.interactRangePx, control: 'cage-door' },
  { site: 'warehouse', door: 'office', point: 'workstation', rangePx: OBJECTIVES.interactRangePx, control: 'office-door' },
] as const;

it.each(CASES)('$site: $point cannot be reached without passing the $door door', (c) => {
  expect(reachableWithin(c.site, c.door, c.point, c.rangePx + 16)).toBe(false);
});
it.each(CASES)('$site: $point is reachable once the $door door is open', (c) => {
  expect(reachableWithin(c.site, null, c.point, c.rangePx + 16)).toBe(true);
});
```

`HIJACK` comes from `src/config/hijack.ts`, `OBJECTIVES` from `src/config/objectives.ts` (check neither imports Phaser; if one does, copy its value into the test with a comment naming the source). The second `it.each` guards against a test that passes only because the grid is wrong. If any first case fails, stop and report: do not edit map data (G1, G2).

- [ ] **Step 8: Run everything**

Run: `npx vitest run` then `npm run typecheck` then `npm run lint` then `npm run build`
Expected: all pass.

- [ ] **Step 9: Commit**

```bash
git add src/report/controlsAssessed.ts src/report/controlsAssessed.test.ts src/report/controlsData.test.ts src/report/controlsGeometry.test.ts public/data/building-c/controls.json public/data/data-centre/controls.json public/data/warehouse/controls.json src/state/levels.ts public/data/levels.json
git commit -m "feat: assess each site's controls from the run's evidence" -m "Verdicts are BYPASSED, EVADED (CCTV only) and NOT EXERCISED. Each badge door that is assumed to be the only way in is proved against the wall data by a test." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The operative's name, the optional portrait, the kiosk badge and the pause photo

**Files:**
- Modify: `src/config/kiosk.ts` (add `OPERATIVE`; update the header comment, which says "motion tuning", to say it also holds the operative's identity)
- Modify: `vite.config.ts` (add `define`)
- Create: `src/env.d.ts`
- Create: `src/ui/operative.ts` (pure)
- Create: `src/ui/operative.test.ts`
- Create: `src/ui/operativePhoto.ts` (Phaser helper)
- Modify: `src/state/progress.ts` (add `hasSavedProgress`)
- Create: `src/state/progress.test.ts`
- Modify: `src/scenes/MenuScene.ts`
- Modify: `src/scenes/PauseScene.ts`

**Interfaces:**
- Consumes: `getActiveLevelId(): string | null` from `src/state/levels.ts`; existing progress state in `src/state/progress.ts`.
- Produces (Task 5 relies on these exact names):
  - In `src/config/kiosk.ts`:
    ```ts
    export const OPERATIVE = {
      badgeName: 'A. REYES',
      fullName: 'Alex Reyes',
      badgeId: 'TG-0007',
      portrait: { key: 'operative-portrait', path: 'assets/portrait/operative.png', aspect: 0.8 },
      photo: {
        kiosk: { cx: 564, cy: 221, w: 72, h: 90 },
        pause: { cx: 348, cy: 190, w: 84, h: 105 },
        report: { cx: 728, cy: 124, w: 96, h: 120 },
      },
    } as const;
    ```
    (`pause` keeps today's centre; its height goes from 104 to 105 so it is exactly 4:5.)
  - `vite.config.ts`: `define: { __HAS_OPERATIVE_PORTRAIT__: JSON.stringify(existsSync(fileURLToPath(new URL('./public/assets/portrait/operative.png', import.meta.url)))) }` using `node:fs` and `node:url`.
  - `src/env.d.ts`: `declare const __HAS_OPERATIVE_PORTRAIT__: boolean;`
  - In `src/ui/operative.ts` (pure, no Phaser):
    - `interface PhotoRect { cx: number; cy: number; w: number; h: number }`
    - `interface PortraitPlacement { crop: { x: number; y: number; w: number; h: number }; scale: number; x: number; y: number }` (for an image with origin 0.5 placed at `x, y`, cropped to `crop` in source pixels, scaled uniformly by `scale`, so the crop exactly fills the rect)
    - `portraitAvailable(): boolean` (returns `__HAS_OPERATIVE_PORTRAIT__`)
    - `portraitPlacement(srcW: number, srcH: number, rect: PhotoRect): PortraitPlacement`: centre crop to `rect.w / rect.h`; when the source is wider, `crop.w = Math.round(srcH * aspect)`, `crop.x = Math.floor((srcW - crop.w) / 2)`, `crop.y = 0`, `crop.h = srcH`; when taller, `crop.h = Math.round(srcW / aspect)`, `crop.y = Math.floor((srcH - crop.h) / 2)`; `scale = rect.w / crop.w`; `x = rect.cx - (crop.x + crop.w / 2 - srcW / 2) * scale`, `y = rect.cy - (crop.y + crop.h / 2 - srcH / 2) * scale`.
    - `badgeIssued(activeLevelId: string | null, savedProgress: boolean): boolean` (true when either holds)
  - In `src/state/progress.ts`: `hasSavedProgress(): boolean` (true when any level has `completions > 0` or any `briefingsSeen` entry is true).
  - In `src/ui/operativePhoto.ts` (Phaser):
    - `loadOperativePortrait(scene: Phaser.Scene): void` (queues `scene.load.image(OPERATIVE.portrait.key, OPERATIVE.portrait.path)` only when `portraitAvailable()` and the texture is not already in the cache)
    - `drawOperativePhoto(scene: Phaser.Scene, rect: PhotoRect): Array<Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text>`: if `scene.textures.exists(key)`, set the texture's filter to `Phaser.Textures.FilterMode.LINEAR` (pattern: `src/systems/rackGlows.ts` lines 29-30), add the image with origin 0.5 placed by `portraitPlacement` (`setCrop`, `setScale`) and a 1 px `PALETTE_HEX.text` stroke rectangle at alpha 0.5 over the rect; otherwise return today's NO PHOTO pair exactly: `rectangle(cx, cy, w, h, 0x0e1116).setStrokeStyle(1, PALETTE_HEX.text, 0.5)` and `text(cx, cy, 'NO\nPHOTO', { fontFamily: FONTS.mono, fontSize: '11px', color: PALETTE.text, align: 'center' }).setOrigin(0.5)`. The caller places the returned objects; the helper adds them to the scene's display list only.

**Asset tests stay untouched (G5):** the portrait is loaded directly by `loadOperativePortrait`, never added to `IMAGE_ASSETS` (`src/config/tiles.ts`) or to any venue visual profile. So `environmentAssets.test.ts` and `venueVisualProfiles.test.ts` must stay green and unchanged in this task. If either fails, stop and report; do not edit them.

**How "exists" is detected, exactly:** at build time and at dev-server start, `vite.config.ts` checks the file with `existsSync` and bakes the answer into `__HAS_OPERATIVE_PORTRAIT__`. When it is false, no code path asks the loader for the file, so there is no request and no 404 or SPA-fallback HTML to decode. When it is true but the load still fails, Phaser's loader logs and carries on, `textures.exists` is false, and NO PHOTO is drawn: the scene never breaks either way. Adding the file later needs a dev-server restart or a rebuild, which the PR must say.

**Where and how the portrait's CREDITS line goes (not added now):** whoever commits `public/assets/portrait/operative.png` adds, in the same commit, a new subsection in `CREDITS.md` under `## Art`, directly after `### Phase 20 CCTV camera prop, original work`:

```markdown
### Phase 25 operative portrait, Craig's own work

Not a third-party asset. Generated by Craig through his own ChatGPT account and chosen by him, per the approved-sources rule in AGENTS.md.

- public/assets/portrait/operative.png | generated through Craig's own ChatGPT account (OpenAI image model) | Craig McCart | Craig's own work
```

The test in Step 1 fails if the file is in the build without that line.

- [ ] **Step 1: Write the failing tests** `src/ui/operative.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import credits from '../../CREDITS.md?raw';
import { OPERATIVE } from '../config/kiosk';
import { badgeIssued, portraitAvailable, portraitPlacement } from './operative';

describe('the operative', () => {
  it('carries the agreed names', () => {
    expect(OPERATIVE.badgeName).toBe('A. REYES');
    expect(OPERATIVE.fullName).toBe('Alex Reyes');
  });

  it('frames every photo at exactly 4:5', () => {
    for (const rect of Object.values(OPERATIVE.photo)) {
      expect(rect.w / rect.h).toBeCloseTo(OPERATIVE.portrait.aspect, 6);
    }
  });

  it('centre-crops a square portrait instead of stretching it', () => {
    const p = portraitPlacement(1024, 1024, OPERATIVE.photo.pause);
    expect(p.crop).toEqual({ x: 102, y: 0, w: 819, h: 1024 });
    expect(p.scale).toBeCloseTo(84 / 819, 6);
    expect(p.crop.h * p.scale).toBeCloseTo(105, 0);
    expect(p.x).toBeCloseTo(348 + 0.5 * (84 / 819), 6);
    expect(p.y).toBeCloseTo(190, 6);
  });

  it('centre-crops a tall portrait', () => {
    const p = portraitPlacement(1024, 1536, OPERATIVE.photo.report);
    expect(p.crop).toEqual({ x: 0, y: 128, w: 1024, h: 1280 });
    expect(p.scale).toBeCloseTo(96 / 1024, 6);
  });

  it('uses an exactly 4:5 source untouched', () => {
    const p = portraitPlacement(480, 600, OPERATIVE.photo.kiosk);
    expect(p.crop).toEqual({ x: 0, y: 0, w: 480, h: 600 });
    expect(p.x).toBeCloseTo(564, 6);
  });

  it('issues the kiosk badge once an engagement is picked or progress is saved', () => {
    expect(badgeIssued(null, false)).toBe(false);
    expect(badgeIssued('building-c', false)).toBe(true);
    expect(badgeIssued(null, true)).toBe(true);
  });

  it('never ships the portrait without its CREDITS line', () => {
    expect(typeof portraitAvailable()).toBe('boolean');
    if (portraitAvailable()) {
      expect(credits).toContain('public/assets/portrait/operative.png');
    }
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `npx vitest run src/ui/operative.test.ts`
Expected: FAIL, `OPERATIVE` is not exported.

- [ ] **Step 3: Write the failing test** `src/state/progress.test.ts`

`progress.ts` loads saved state once at import, so each test gets a fresh module with no storage:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', undefined);
});
afterEach(() => vi.unstubAllGlobals());

const fresh = () => import('./progress');

describe('hasSavedProgress', () => {
  it('is false on a fresh profile', async () => {
    expect((await fresh()).hasSavedProgress()).toBe(false);
  });
  it('is true once a briefing has been read', async () => {
    const p = await fresh();
    p.markBriefingSeen('building-c');
    expect(p.hasSavedProgress()).toBe(true);
  });
  it('is true once a contract has been completed', async () => {
    const p = await fresh();
    p.recordCompletion('building-c', 'GHOST', 120);
    expect(p.hasSavedProgress()).toBe(true);
  });
});
```

Run: `npx vitest run src/state/progress.test.ts`
Expected: FAIL, `hasSavedProgress` is not a function.

- [ ] **Step 3b: Implement** `OPERATIVE`, the `define`, `src/env.d.ts`, `src/ui/operative.ts` and `hasSavedProgress` to the Interfaces above. Run `npx vitest run src/ui/operative.test.ts src/state/progress.test.ts`. Expected: PASS.

- [ ] **Step 4: Implement `src/ui/operativePhoto.ts`** to its Interface.

- [ ] **Step 5: Kiosk** (`src/scenes/MenuScene.ts`)
  - `preload()`: call `loadOperativePortrait(this)` after the levels JSON.
  - The VISITOR field prints `OPERATIVE.badgeName` instead of `'C. MCCART'`.
  - `const issued = badgeIssued(getActiveLevelId(), hasSavedProgress())`. Not issued: the BADGE row reads `NONE ISSUED` and nothing else is drawn, so the kiosk is pixel for pixel today's. Issued: the BADGE row reads `ISSUED, ${OPERATIVE.badgeId}` and a printed visitor badge is drawn in the empty space right of the fields:
    - Card `rectangle(628, 214, 224, 128, PALETTE_HEX.sheet).setStrokeStyle(1, PALETTE_HEX.amber, 0.9)` (spans x 516..740, y 150..278).
    - Amber band `rectangle(628, 159, 224, 18, PALETTE_HEX.amber)` with `'VISITOR'` centred on it, `FONTS.mono` 10px, `PALETTE.base`.
    - Photo: `drawOperativePhoto(this, OPERATIVE.photo.kiosk)` (x 528..600, y 176..266).
    - Name `OPERATIVE.badgeName` at (612, 174), `FONTS.display` 20px, `PALETTE.amber`.
    - Four `FONTS.mono` 10px `PALETTE.text` lines at x 612, y 202, 216, 230, 244: `AUTHORISED VISITOR`, `SONOFG0THAM SECURITY`, `ID   ${OPERATIVE.badgeId}`, `VALID ${ENGAGEMENT.date}`.
    - No motion: the badge does not animate.
- [ ] **Step 6: Pause** (`src/scenes/PauseScene.ts`)
  - Add `Phaser.GameObjects.Image` to the `BadgePart` union.
  - Replace the NO PHOTO rectangle and text with `parts.push(...drawOperativePhoto(this, OPERATIVE.photo.pause))`, before `hangBadge`, so the photo sways with the card.
  - The name text prints `OPERATIVE.badgeName`. The line `SONOFG0THAM SECURITY` stays (P25-2).
  - The `'ID   TG-0007'` entry (line 97) becomes `` `ID   ${OPERATIVE.badgeId}` `` so the badge id has one source.

- [ ] **Step 7: Checks**

Run: `npx vitest run` then `npm run typecheck` then `npm run lint` then `npm run build`
Expected: all pass. Then `grep -rn "MCCART" src` prints nothing, and `grep -rn "TG-0007" src` prints only `src/config/kiosk.ts`.

- [ ] **Step 8: Browser layout check** (built-in pane, your own `tabId`, port 5182, 960 by 540, capture recipe; see Global Constraints)
  1. Fresh profile: in the page, `localStorage.removeItem('tailgate.progress')`, reload. Save `output/phase25/kiosk-none-issued.png`. Must be true: VISITOR reads `A. REYES`, BADGE reads `NONE ISSUED`, no badge card, everything else as today.
  2. `read_network_requests` with `urlPattern: "portrait"`: zero requests.
  3. Returning visitor: set `tailgate.progress` to `{"version":1,"levels":{},"briefingsSeen":{"building-c":true}}`, reload. Save `output/phase25/kiosk-badge-no-photo.png`. Must be true: the badge card sits inside the sign-in card, right of the fields, above the divider, overlapping no text; the photo frame shows NO PHOTO; every badge line is inside the card.
  4. Pause: start a contract, then press Esc. Save `output/phase25/pause-no-photo.png`. Must be true: `A. REYES`, NO PHOTO frame where it was, nothing clipped.
  5. Stand-in image (not a face, never committed): with Python, write a flat mid-grey 1024 by 1024 PNG with a 1 px light border and both diagonals drawn to `output/phase25/stand-in.png`; copy it to `public/assets/portrait/operative.png`; restart the dev server. Repeat captures 3 and 4 as `kiosk-badge-stand-in.png` and `pause-stand-in.png`. Must be true: the square is centre-cropped (the diagonals meet at the frame centre, the left and right edges are cut, nothing is squashed), it fills the frame exactly, it sways with the pause card, and its edges are smooth, not blocky. Then delete `public/assets/portrait/operative.png`, restart the dev server, and confirm `git status --porcelain public` prints nothing.
  6. Stop the dev server you started.

- [ ] **Step 9: Commit**

```bash
git add src/config/kiosk.ts vite.config.ts src/env.d.ts src/ui/operative.ts src/ui/operative.test.ts src/ui/operativePhoto.ts src/state/progress.ts src/state/progress.test.ts src/scenes/MenuScene.ts src/scenes/PauseScene.ts
git commit -m "feat: name the operative and print their badge on the kiosk and pause card" -m "The portrait is optional at build time: without public/assets/portrait/operative.png the NO PHOTO box is drawn in the same 4:5 frame and the file is never requested." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The report's page model, page two, the byline and page flipping

**Files:**
- Create: `src/report/reportPages.ts` (pure)
- Create: `src/report/reportPages.test.ts`
- Modify: `src/config/kiosk.ts` (add `REPORT_PAGE_TWO` beside `OPERATIVE`)
- Modify: `src/scenes/ReportScene.ts`

**Interfaces:**
- Consumes: `parseControls`, `assessControls`, `AssessedControl` (Task 3); `LevelDef.controls` (Task 3); `OPERATIVE`, `drawOperativePhoto` (Task 4); `getRunStats()` with `breakerThrown` and `cameraCover` (Task 2); `ENGAGEMENT.consultant` from `src/config/engagement.ts`.
- Produces, in `src/config/kiosk.ts` (G10: every page-two number and line of copy lives here; the scene only reads it):
  ```ts
  export const REPORT_PAGE_TWO = {
    caption: { x: 68, y: 40 },
    title: { x: 68, y: 56, text: 'CONTROLS ASSESSED' },
    columns: { control: 68, verdict: 372, basis: 470 },
    headY: 108,
    rowTopY: 126,
    rowStep: 16,
    note: { y: 380, text: 'Verdicts record what this engagement used. Attempts that failed leave no record.' },
    emptyText: 'No controls schedule on file for this site.',
    signature: { x: 680, nameY: 196, rule: { cx: 786, y: 230, w: 212 }, lineTopY: 238, lineStep: 14 },
    footerY: 506,
    marker: { x: 892 },
    hint: { x: 68, text: 'LEFT/RIGHT  L1/R1  TURN PAGE', alpha: 0.7 },
  } as const;
  ```
  The hint names the shoulder buttons L1/R1, the same family as the kiosk legend's `R2 / R-stick`, and no glyphs Plex Mono might lack. The basis strings stay in `controlsAssessed.ts`, the pure module that owns and tests them.
- Produces, in `src/report/reportPages.ts` (pure, no Phaser):
  - `REPORT_PAGE_COUNT = 2`
  - `interface PageState { page: number; revealDoneFrame: number | null }`
  - `initialPageState(): PageState` → `{ page: 0, revealDoneFrame: null }`
  - `markRevealDone(state: PageState, frame: number): PageState` (keeps the first frame; later calls change nothing)
  - `canFlip(state: PageState, frame: number, exporting: boolean): boolean` → `state.revealDoneFrame !== null && frame > state.revealDoneFrame && !exporting`
  - `interface PadFlipButtons { dpadLeft: boolean; dpadRight: boolean; l1: boolean; r1: boolean }`
  - `padFlipDirection(prev: PadFlipButtons, now: PadFlipButtons): -1 | 0 | 1` (rising edges only; left edges give -1, right edges give 1, both give 0)
  - `keyFlipDirection(left: boolean, right: boolean): -1 | 0 | 1` (inputs are already JustDown results)
  - `turnPage(page: number, dir: -1 | 0 | 1, count?: number): number` (clamps to 0..count-1, no wrap)
  - `markerClickTarget(page: number, count?: number): number` (next page, or back to 0 from the last)
  - `pageMarker(page: number, count?: number): string` → `PAGE 1 OF 2`
  - `consultantByline(fullName: string, company: string): string` → `${fullName.toUpperCase()}, ${company}`
  - `BYLINE_MAX_CHARS = 54` (66 characters for the row, x 68 to the REF column at x 508 at 6.6 units per 11px Plex Mono character, less the 12-character `CONSULTANT: ` label; Step 8's right-edge check is the real proof)
  - `exportFileName(ref: string, page: number): string` → page 0 `tailgate-engagement-${ref}.png` (unchanged), page 1 `tailgate-engagement-${ref}-page2.png`

- [ ] **Step 1: Write the failing tests** `src/report/reportPages.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { ENGAGEMENT } from '../config/engagement';
import { OPERATIVE } from '../config/kiosk';
import {
  BYLINE_MAX_CHARS, canFlip, consultantByline, exportFileName, initialPageState, keyFlipDirection,
  markRevealDone, markerClickTarget, padFlipDirection, pageMarker, turnPage,
} from './reportPages';

const idle = { dpadLeft: false, dpadRight: false, l1: false, r1: false };

describe('report pages', () => {
  it('opens every report on page one with the reveal still running', () => {
    expect(initialPageState()).toEqual({ page: 0, revealDoneFrame: null });
    expect(pageMarker(0)).toBe('PAGE 1 OF 2');
    expect(pageMarker(1)).toBe('PAGE 2 OF 2');
  });

  it('does not flip on the frame the reveal finished, only after', () => {
    const s = markRevealDone(initialPageState(), 100);
    expect(canFlip(initialPageState(), 100, false)).toBe(false);
    expect(canFlip(s, 100, false)).toBe(false);
    expect(canFlip(s, 101, false)).toBe(true);
    expect(markRevealDone(s, 140).revealDoneFrame).toBe(100);
  });

  it('does not flip while exporting', () => {
    expect(canFlip(markRevealDone(initialPageState(), 1), 5, true)).toBe(false);
  });

  it('turns on rising edges only, so a button held on arrival does nothing', () => {
    const held = { ...idle, r1: true };
    expect(padFlipDirection(held, held)).toBe(0);
    expect(padFlipDirection(idle, { ...idle, r1: true })).toBe(1);
    expect(padFlipDirection(idle, { ...idle, dpadRight: true })).toBe(1);
    expect(padFlipDirection(idle, { ...idle, l1: true })).toBe(-1);
    expect(padFlipDirection(idle, { ...idle, dpadLeft: true })).toBe(-1);
    expect(padFlipDirection(idle, { ...idle, l1: true, r1: true })).toBe(0);
    expect(keyFlipDirection(true, false)).toBe(-1);
    expect(keyFlipDirection(true, true)).toBe(0);
  });

  it('clamps at both ends rather than wrapping', () => {
    expect(turnPage(0, -1)).toBe(0);
    expect(turnPage(0, 1)).toBe(1);
    expect(turnPage(1, 1)).toBe(1);
  });

  it('lets a mouse player reach page two and come back', () => {
    expect(markerClickTarget(0)).toBe(1);
    expect(markerClickTarget(1)).toBe(0);
  });

  it('fits the name and company on the CONSULTANT row', () => {
    const byline = consultantByline(OPERATIVE.fullName, ENGAGEMENT.consultant);
    expect(byline).toBe('ALEX REYES, S0N0FG0THAM CONSULTING');
    expect(byline.length).toBeLessThanOrEqual(BYLINE_MAX_CHARS);
  });

  it('keeps page one exports named as before and marks page two', () => {
    expect(exportFileName('ENG-2026-0417C', 0)).toBe('tailgate-engagement-ENG-2026-0417C.png');
    expect(exportFileName('ENG-2026-0417C', 1)).toBe('tailgate-engagement-ENG-2026-0417C-page2.png');
  });
});
```

- [ ] **Step 2: Run to see it fail, implement `src/report/reportPages.ts`, run to see it pass**

Run: `npx vitest run src/report/reportPages.test.ts`
Expected: FAIL first (module missing), then PASS.

- [ ] **Step 3: Record page one's layout before touching the scene**

Start the dev server (port 5182), open the pane, viewport 960 by 540. Reach the report with `const g = window.__game; g.scene.getScenes(true).forEach(s => g.scene.stop(s.scene.key)); g.scene.start('report');`, wait 2 s, then dump every Text in the report scene (walking into containers) as `{ text, x, y, fontSize, originX, originY }` in world coordinates (`getWorldTransformMatrix()` for children of containers) sorted by y then x, plus every Rectangle's `{ x, y, width, height }`. Include an object only when its own `visible` is true and so is every parent container's (walk `parentContainer` up), and leave out the page marker and hint by their text (`/^PAGE \d OF \d$/` and `REPORT_PAGE_TWO.hint.text`), so the same dump run after the change sees page one only. Save the JSON to `output/phase25/report-page1-before.json` (POST it to the capture receiver). This writes saved progress (see "Fresh profile" in Global Constraints).

- [ ] **Step 4: Group page one** in `ReportScene.create()`: put every object that `drawHeader`, `drawFindings`, `drawClientDetections`, `drawSummary` and `drawRatingStamp` create into one `Phaser.GameObjects.Container` at (0, 0), `this.pageOne`, without changing any position, size, font, origin or draw order. Method: `const before = new Set(this.children.list)` just before `drawHeader`; after `drawRatingStamp`, `const added = this.children.list.filter((o) => !before.has(o))`, then `this.pageOne = this.add.container(0, 0, added)` (the array keeps their current order; the stamp's border and label are already inside `stampGroup`, so only the group is in `added`). Build page two the same way (Step 5) straight after, and only then call `buildMenu`, so the menu, the marker and the hint sit above both pages. The backdrop, the sheet rectangle and the menu stay outside both pages. `this.printed` and the stamp logic are unchanged. The one content change on page one: the CONSULTANT row prints `CONSULTANT: ${consultantByline(OPERATIVE.fullName, header.consultant)}` (P25-5).

- [ ] **Step 5: Build page two** as `this.pageTwo`, a container at (0, 0) built with Step 4's before/after method, hidden at create, not part of `this.printed` (it shows complete, no print reveal). Every position and line of copy comes from `REPORT_PAGE_TWO` (`P2` below):
  - Caption `PHYSICAL SECURITY ASSESSMENT / PRIVATE AND CONFIDENTIAL` at `P2.caption`, mono 10px, `PALETTE.text` (same as page one).
  - Title `P2.title.text` at `P2.title`, `FONTS.display` 34px, `PALETTE.amber`.
  - Column heads at `P2.headY`, mono 11px, `PALETTE.amber`: `CONTROL`, `VERDICT`, `BASIS` at `P2.columns.control`, `.verdict`, `.basis`.
  - One row per `AssessedControl`, first at `P2.rowTopY`, step `P2.rowStep`, mono 11px, in the three columns: name (`PALETTE.text`), verdict (`PALETTE.amber` for BYPASSED and EVADED, `PALETTE.text` for NOT EXERCISED), basis (`PALETTE.text`). No red anywhere.
  - Note line `P2.note.text` at (`P2.columns.control`, `P2.note.y`), mono 10px, `PALETTE.text`.
  - With no controls (missing or malformed file), one row at `P2.rowTopY`: `P2.emptyText`.
  - Signature block (right column, x 680 to 892): `drawOperativePhoto(this, OPERATIVE.photo.report)` (x 680..776, y 64..184); `OPERATIVE.fullName` at (`P2.signature.x`, `P2.signature.nameY`), `FONTS.display` 24px, `PALETTE.amber`; rule `rectangle(P2.signature.rule.cx, P2.signature.rule.y, P2.signature.rule.w, 1, PALETTE_HEX.amber, 0.4)`; mono 10px `PALETTE.text` lines at x `P2.signature.x`, from `P2.signature.lineTopY` in steps of `P2.signature.lineStep` (y 238, 252, 266, 280): `OPERATIVE.fullName.toUpperCase()`, `RED TEAM CONSULTANT`, `header.consultant`, `DATE: ${header.date}`.
  - Controls data: in a new `preload()`, `const level = getActiveLevel()`; if `level.controls` is set and `this.cache.json.exists('controls:' + level.id)` is false, `this.load.json('controls:' + level.id, level.controls)`. In `create()`, read it back and the cameras with `this.cache.json.get('cameras:' + level.id)` (loaded by BuildingScene; pass `{ cameras: [] }` when absent), then `assessControls(stats, parseControls(raw), cams)`.

- [ ] **Step 6: Footer and flipping**
  - Page marker `pageMarker(page)` at (`P2.marker.x`, `P2.footerY`), origin (1, 0.5), mono 10px, `PALETTE.text`, interactive (`setInteractive({ useHandCursor: true })`); on `pointerdown`, if `canFlip(...)` with `this.game.loop.frame`, go to `markerClickTarget(page)`.
  - Hint `P2.hint.text` at (`P2.hint.x`, `P2.footerY`), origin (0, 0.5), mono 10px, `PALETTE.text`, alpha `P2.hint.alpha`.
  - `create()` resets `this.pageState = initialPageState()`, the previous pad buttons and a `padPrimed = false` flag (scene instances are reused), shows page one and hides page two.
  - `landStamp()` calls `this.pageState = markRevealDone(this.pageState, this.game.loop.frame)` whether immediate or not (the stamp is the last thing to land, so this is "reveal finished").
  - `update()`, after the `exporting` early return and before `this.menu.update(pad)`: read keyboard `JustDown` on LEFT, RIGHT, A and D (add the keys with `this.input.keyboard.addKey`, which returns MenuController's own Key objects; MenuController reads these four with `isDown`, so `JustDown` here does not steal from it) and the pad buttons `pad.left`, `pad.right`, `pad.buttons[4]?.pressed` (L1) and `pad.buttons[5]?.pressed` (R1) with constants `PAD_L1 = 4`, `PAD_R1 = 5` (the `PAD_START = 9` pattern in `PauseScene.ts`). On the first frame only record the pad state (`padPrimed`). Direction = key direction if non-zero, else pad direction. If non-zero and `canFlip`, `turnPage`, then show that page's container, hide the other and update the marker. No tween: the swap is instant.
  - Export: `exportReport()` also hides the hint while the menu is hidden (the marker stays, it is part of the document), and names the file `exportFileName(ref, this.pageState.page)`. It still calls `finishReveal()` first, so an export from page one is never half printed.

- [ ] **Step 7: Checks**

Run: `npx vitest run` then `npm run typecheck` then `npm run lint` then `npm run build`
Expected: all pass.

- [ ] **Step 8: Page one is unchanged**

Repeat Step 3's dump, with the same visibility filter and marker and hint exclusions, into `output/phase25/report-page1-after.json` (page one shown, so the hidden page two is filtered out). Diff the two files. Must be true: the only difference is the CONSULTANT row's text, which now reads `CONSULTANT: ALEX REYES, S0N0FG0THAM CONSULTING`; every x, y, font size and rectangle is identical. Separately, check that the marker and hint exist at y 506. Also check in the dump that the CONSULTANT text's right edge (x + width) is under 500.

- [ ] **Step 9: Browser layout check** (960 by 540, capture recipe)
  1. Clear `tailgate.progress` and reload (Step 8 wrote progress). Start the report from the console as in Step 3. Save `output/phase25/report-page1.png` after the stamp lands. Must be true: page one looks as before, marker reads `PAGE 1 OF 2` bottom right, hint bottom left, neither touches the menu rows (x 290..650).
  2. Press RIGHT. Save `output/phase25/report-page2-building-c.png`. Must be true: 10 rows, all NOT EXERCISED on a fresh run, columns do not touch each other or the signature column, NO PHOTO frame in the signature block, the note line clear of the menu, marker `PAGE 2 OF 2`.
  3. Press LEFT: page one returns. Click the marker: page two. Click again: page one.
  4. Flip during the reveal, asserted from scene state, not from a picture. Reload. In one `javascript_tool` call: start `'report'` as in Step 3, wait until `g.scene.getScene('report').sys.isActive()` plus one frame, then freeze the reveal with `scene.time.timeScale = 0` and `scene.tweens.timeScale = 0`, and return `{ page: scene.pageState.page, done: scene.pageState.revealDoneFrame, landed: scene.stampLanded }`. Must be: page 0, done null, landed false. Then `computer` action `key`, text `Right`. Read the same three values: page 0, done not null, landed true (the press only finished the reveal). Set both time scales back to 1, press `Right` again, read: page 1. If the pane's key press does not reach the game, dispatch `keydown` then `keyup` on `window` with a `KeyboardEvent` whose `keyCode` is forced to 39 with `Object.defineProperty`, and say so in the report.
  5. Data centre, the longest list: clear `tailgate.progress`, then unlock it with `tailgate.progress` = `{"version":1,"levels":{"data-centre":{"unlocked":true,"bestRating":null,"bestTimeSec":null,"completions":0}},"briefingsSeen":{"data-centre":true}}`, reload, start it from the contract schedule, then from the console stop the building and start the report. Turn to page two and save `output/phase25/report-page2-data-centre.png`. Must be true: 12 rows, the last row above the note line.
  6. Export from page two: before clicking EXPORT, patch `HTMLAnchorElement.prototype.click` in the page to record `this.download` instead of downloading. Must be true: the recorded name ends `-page2.png`, the menu and hint were hidden for the capture, and the page stayed on page two.
  7. RE-RUN, then stop the building and start the report again from the console: it opens on page one, marker `PAGE 1 OF 2`, reveal running.
  8. Optional stand-in portrait (as Task 4 Step 8.5, removed afterwards): save `report-page2-stand-in.png`, portrait centre-cropped and smooth.
  9. Stop the dev server and the capture receiver you started.

- [ ] **Step 10: Commit**

```bash
git add src/report/reportPages.ts src/report/reportPages.test.ts src/config/kiosk.ts src/scenes/ReportScene.ts
git commit -m "feat: add the report's controls assessed page and signature block" -m "Page one keeps its layout; the consultant's name joins the CONSULTANT row. Left and right, the d-pad, the shoulder buttons or a click on the page marker turn the page once the stamp has landed. Export saves the page on screen." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The briefing's assessment line

Run after Task 3, in the same worktree: both tasks edit `src/state/levels.ts` and `public/data/levels.json`. All six tasks run strictly in order.

**Files:**
- Modify: `src/state/levels.ts` (`LevelBriefing` gains `assessment?: string`)
- Modify: `public/data/levels.json` (each level's `briefing` gains `"assessment"` after `"intel"`)
- Modify: `src/scenes/BriefingScene.ts` (the `SCOPE` section call)
- Create: `src/state/briefingAssessment.test.ts`

**Interfaces:**
- Consumes: Task 3's edits to `levels.ts` and `levels.json` (build on them; leave the `"controls"` field where Task 3 put it).
- Produces: `LevelBriefing.assessment?: string` (doc comment: "The assessment question, printed as the SCOPE block's second line."). `scope` stays a single string: `ContractSelectScene` also prints it.

Copy (exact, sentence case like the intel lines, one wrapped line each at 11px within the 824-unit wrap):
- building-c: `Confirm whether site access controls hold against an unbadged visitor. Report every control that did not.`
- data-centre: `Confirm whether CCTV and the badge readers keep an unbadged visitor out of the cage. Report every control that did not.`
- warehouse: `Confirm whether contractor checks and the cage reader stop an unbadged visitor. Report every control that did not.`

- [ ] **Step 1: Write the failing test** `src/state/briefingAssessment.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import levels from '../../public/data/levels.json';

describe('briefing assessment line', () => {
  const playable = levels.levels.filter((level) => level.playable);

  it.each(playable.map((level) => [level.id, level] as const))('%s states the assessment question', (_id, level) => {
    const line = (level.briefing as { assessment?: string }).assessment ?? '';
    expect(line.startsWith('Confirm whether ')).toBe(true);
    expect(line.endsWith('Report every control that did not.')).toBe(true);
    // "- " plus the line must fit one 824-unit row at 6.6 units per character.
    expect(line.length + 2).toBeLessThanOrEqual(124);
    expect(line).not.toContain('\u2014');
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `npx vitest run src/state/briefingAssessment.test.ts`
Expected: FAIL, the line is empty.

- [ ] **Step 3: Implement**: add the field and the three lines, and change the SCOPE call in `BriefingScene.create()` to `this.section(left, y, 'SCOPE', [this.level.scope, this.level.briefing?.assessment].filter((line): line is string => Boolean(line)))`.

- [ ] **Step 4: Checks**

Run: `npx vitest run` then `npm run typecheck` then `npm run lint` then `npm run build`
Expected: all pass.

- [ ] **Step 5: Browser layout check** (960 by 540, capture recipe). Clear `tailgate.progress` and reload. Open each site's briefing (unlock the later two with the `tailgate.progress` trick from Task 5 Step 9.5, `briefingsSeen` left out so the briefing shows). Save `output/phase25/briefing-building-c.png`, `briefing-data-centre.png`, `briefing-warehouse.png`. Must be true: the assessment line is the second SCOPE bullet on one line; the last INTEL line ends above the countersignature rule (y 424); nothing overlaps the menu. Stop the dev server and the capture receiver.

- [ ] **Step 6: Commit**

```bash
git add src/state/levels.ts public/data/levels.json src/scenes/BriefingScene.ts src/state/briefingAssessment.test.ts
git commit -m "feat: state the assessment question on each briefing" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## PR notes: decisions made on your behalf

The PR description lists every one of these under "Decisions I made on your behalf", each with its reason. Each implementer appends any further call they make to this list in their task report.

- **EVADED proxy (P25-6, Task 2).** A camera counts as crossed when its live, unlooped view held the player for a frame, and as noticed when it also pinged or alarmed. Only crossed-and-never-noticed prints EVADED; a noticed camera prints NOT EXERCISED, "Noticed, see detections". Why: detection logic is not touched, and page two cannot contradict page one's CLIENT DETECTIONS. Cost if wrong: a verdict copy change.
- **A and D also turn pages (Task 5).** Why: WASD moves in play, so a keyboard player's hand is already there. Cost if wrong: drop two key reads.
- **Pause photo is 84 by 105, not 84 by 104 (Task 4).** Why: P25-3 asks for exactly 4:5 in all three placements. Same centre, 1 px taller.
- **Adding the portrait later needs a dev-server restart or a rebuild (Task 4).** Why: whether the file exists is baked in at start, so an absent file is never requested.
- **The assessment line is sentence case under the upper-case SCOPE heading (Task 6).** Why: it matches the briefing's intel lines.
- **The page-turn hint names LB/RB (Task 5).** The shipped hint reads `LEFT/RIGHT  LB/RB  TURN PAGE`, Xbox names.

---

## Self-review

- **Spec coverage.** Name in one constant (P25-1): Task 4. Company names untouched (P25-2): Global Constraints, Task 4 Steps 5-6. Optional portrait, 4:5, linear filter, no face sourced (P25-3): Task 4, with the CREDITS wording and a test that enforces it. Kiosk badge rule (P25-4): Task 4. Byline fits (P25-5): Task 5, `BYLINE_MAX_CHARS` test plus the layout dump. Counters (P25-6): Task 2. Controls, verdicts, guards left out, only-way-in proofs (P25-7): Task 3. Two pages, unchanged page one, flip inputs after the reveal, marker, export (P25-8): Task 5. Briefing line (P25-9): Task 6. Done-when list: Task 1. "Open items for Craig" (approving a portrait) stays open: the plan builds the slot, not the face.
- **Types.** `breakerThrown`, `cameraCover`, `CameraCover`, `recordBreakerThrown`, `recordCameraCover`, `playerInView`, `playerInViewIds` (Task 2) are the names Tasks 3 and 5 consume. `ControlDef`, `AssessedControl`, `parseControls`, `assessControls`, `CameraCircuits` (Task 3) match Task 5. `OPERATIVE.photo.report`, `drawOperativePhoto`, `PhotoRect` (Task 4) match Task 5.
- **Review Focus.** Each of the five has its test in the owning task: 1, 2, 3 and 5 in Task 5's `reportPages.test.ts`; 4 in Task 4's `operative.test.ts`. Item 1 also gets Task 5 Step 9.4's state-asserted browser check.
- **Revision after review.** Camera cover gained a sticky `noticed` state so an alarming camera is never EVADED; captures go through a local receiver and a written must-be-true report; the page-one dump filters hidden objects; the reveal-flip check freezes the clock and reads scene state; `BYLINE_MAX_CHARS` is 54; the badge id, page-two layout and hint live in config; `hasSavedProgress` has its own test; Task 6 runs after Task 3; PR notes collect the on-your-behalf decisions.
- **Proportion.** Code blocks are tests and data; bodies are left to the implementer except the crop arithmetic and the exact copy, which the spec and rulings fix.
