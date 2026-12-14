# Tailgate

You're a red teamer with a letter of authorisation in one pocket and a network test probe in the other. Three contracts, three sites: Meridian Business Park's Building C, the Halvorsen data centre, and the Trent Valley warehouse. Find a way in, meet the brief and get back out with your evidence.

A skippable camera tour shows you the target rack, three entrances and the van. Watch a member of staff step out for a phone break, follow a badge holder or time a run past the courier. A coin can draw a guard away long enough for a photograph. Once the probe is in, one patrol switches to closing rounds. The engagement report records your route, evidence and mistakes across two pages.

Complete Building C at any rating to unlock the data centre and warehouse together. Your best rating and time for each contract are saved between sessions.

[Play Tailgate](https://playtailgate.vercel.app/) · [Watch the launch trailer (26 seconds)](https://playtailgate.vercel.app/tailgate.mp4)

[![Watch the Tailgate launch trailer. How far can a visitor get?](public/tailgate-launch.jpg)](https://playtailgate.vercel.app/tailgate.mp4)

Play on a desktop or laptop with a keyboard or Xbox controller. On mobile, the game link opens the trailer with optional English captions.

Full design document: [GAME_DESIGN.md](GAME_DESIGN.md).

## Screenshots

![Visitor sign-in outside Meridian Business Park](docs/screenshots/kiosk.png)

![Building C survey with the three entrances and rack marked](docs/screenshots/survey.png)

<details>
<summary>On site and the engagement report</summary>

![Fire door and the result of a coin toss](docs/screenshots/building.png)

![A cautious patrol at the server room](docs/screenshots/alert.png)

![Engagement report for Building C](docs/screenshots/report.png)

The alert and report examples use development shortcuts to reach the test positions. The times shown are for that check.

</details>

## Controls

An Xbox-style gamepad is the primary control, the keyboard is a full fallback, and every menu works on either.

Press A with the game in focus to wake the controller. The kiosk confirms when the browser sees it. Press X or Tab on the home screen to see the controls. During the tour, press A, Enter or click to skip. Turn off Screen Effects for a still survey. The silver ring predicts where the coin will land, including when a wall or a closed door gets in the way. Guards investigate the sound. It cannot stun them or affect cameras.

On your first visit to Building C, try the practice by the van. Push gently or hold Shift to creep silently. Walking makes a small noise ring. Running with a full push or C doubles its radius. A marker shows whether a guard there could hear you.

Walk to the visitor sign, stand still and hold A or E for a practice photo. Then throw a practice coin with RT, left click or Space. It costs nothing and attracts no guards. Press X or Q to skip practice, or walk away. The sign photo never counts as office evidence.

### Gamepad

| Control | Action |
| --- | --- |
| Left stick | Move, and set pace by how far you push |
| A | Interact, hold to plant or photograph |
| Right stick / RT | Aim / throw a coin. RT alone throws ahead |
| Start | Pause |
| D-pad or stick, A, B | Navigate menus, select, back |

### Keyboard and mouse

| Control | Action |
| --- | --- |
| WASD or arrows | Move |
| Shift / C | Creep / run |
| E | Interact, hold to plant or photograph |
| Space | Throw a coin in the last direction you moved |
| Mouse aim, left click | Aim / throw a coin |
| Esc | Pause |
| Arrows, Enter, Esc | Navigate menus, select, back |

Accessibility settings (volume, HUD text size, screen-shake off, brightness floor, and an assist mode that slows guards with no score penalty) live on the kiosk and the pause badge, and persist between sessions.

## The campaign

The campaign starts at Building C.

1. **Building C** at Meridian Business Park, where you install the network probe on rack 4 and photograph either the unlocked screen or the password note in the office. Do these in either order. The second photo is optional. Return to the van in visitor bay V-01 to finish.
2. **The Halvorsen data centre**, dark and server-lit, CCTV-heavy across several camera circuits, with the breaker taking only one of them.
3. **The Trent Valley warehouse**, open floor with racking for cover, heavy staff traffic, and zones where a disguise won't save you.

Earlier Building C reports without a recorded photo keep their personal bests. Finish the updated job once to open both other sites. Your best rating and time for each contract are kept in localStorage alongside your settings, so you can come back and try to beat your own run.

## Reading the room

Guards wear their state on their heads. A thin arc over a guard fills as they start to notice you; a "?" means they heard or half saw something and are going to look, and a dashed marker shows the spot they are heading for. A "!" means you are made. While a guard can see you with the "!" up, a ring around it fills over three seconds: that is the radio call that raises the site alert, and breaking line of sight before it closes stops the call. Guards also say what they are thinking, in short lines above their heads, and look around at patrol stops rather than standing still.

After detention, press A or Enter, or click, to restart. Your first checkpoint is just inside your chosen entrance, clear of the staff queue. Installing the probe sets the next checkpoint. Guards caught outside return through a nearby entrance, or via the shutter in lockdown. Timed entrances show how long until they reopen.

The HUD is a pair of field-readout chips. Top left: the site alert state, your pace with a noise bar, how lit you are (HIDDEN, DIM or LIT, with a bar) and the number of coins left. Top right: the current objective, the evidence count and the hi-vis state when you are wearing one. The direction below the objective reads HEAD WEST, for example, or IN REACH when close enough. Each site runs two guards on separate rounds.

## Field kit

Two tools sit alongside the classic tailgating, distraction and breaker tricks:

- **CCTV multiplexer.** Reach the security office console and you can view every camera feed and spend a limited charge to loop one camera blind for 18 seconds. Use left and right to match the number above the lens, then A or Enter to loop it. CAM 02 covers the rack in Building C. Other live cameras and guards still see you. Lockdown closes the console for 30 seconds. Check the countdown beside LOCKDOWN or at the console. It reopens as soon as the site drops to CAUTIOUS. The Engagement Report records any loops you used.
- **Hi-vis disguise.** Wear it and guards at a distance are slower to get suspicious of you. It buys nothing up close, does nothing in restricted zones or once the site alert is up, and it burns for the rest of the run the moment a guard goes to full alert while you are wearing it.

## Tech stack

- **Phaser 3.90** with **TypeScript** in strict mode, bundled by **Vite**.
- Three levels built in **Tiled**, exported as JSON, driven by a level registry so the same scene code runs every contract. Guard patrols, staff schedules, door timings, camera arcs, lighting and hi-vis restricted zones all live in data files, not code.
- **Audio** mixes field recordings of rain, machinery, footsteps, doors, coins and radio noise with synthesised cues. Settings separate ambience, effects and music.
- **No backend, no accounts, no analytics, no cookies.** localStorage holds settings and per-contract progress (unlocks, best ratings and times, and which briefings and first-run hints you have seen), nothing else.
- Deployed on **Vercel**. **GitHub Actions** runs typecheck, lint and a gitleaks secret scan on every pull request.

## Development

```
npm install
npm run dev        # local dev server
npm run build      # production build
npm run typecheck  # TypeScript, no emit
npm run lint       # ESLint
npm run test       # Vitest
```

## How it was built

Tailgate is a portfolio piece built with a deliberately disciplined AI-assisted workflow. Craig owns the design, architecture and every decision. Claude Code and Codex have contributed implementation and tests.

v1 shipped in seven phases (skeleton, the space, being watched, doors and people, the job, atmosphere, ship). v2 added six more on top: multi-level foundation, camera hijack, hi-vis disguise, an art pass, the data centre, and the warehouse, finishing with a campaign ship phase to balance all three contracts together. v3 and v4 followed a blind playtest: snags and sharing, world readability, onboarding briefings, audio atmosphere, the surveillance-noir look, motion on the meta screens, pathfinding fixes, and a studio-feel pass (multiple guards, guard awareness, a proper HUD, scene transitions). Each phase was one feature branch, one pull request to `main`, and one deployed Vercel preview, gated on a clean typecheck and lint, with adversarial multi-agent code reviews on the later phases. Mechanics were greyboxed with coloured rectangles until they felt right, then dressed with CC0 art following a written checklist so the new levels match the original. Everything a designer would want to tune (detection rates, patrol routes, door windows, lighting, camera timings, hi-vis perception ranges) is data, so the game is balanced by editing config, not rewriting logic.

## Licence and credits

See [CREDITS.md](CREDITS.md) for the original artwork and renders, CC0 and CC-BY assets, recording sources and attribution. The fonts (Saira Condensed, IBM Plex Mono) are under the SIL Open Font License.
