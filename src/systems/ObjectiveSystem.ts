import type { Rect } from './occlusion';
import { atExit, inReach, type Exit, missionGoals, photoSubject } from './missionGoals';
import { getSettings } from '../state/settings';
import Phaser from 'phaser';
import { JUICE } from '../config/juice';
import { OBJECTIVES } from '../config/objectives';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { addPhotographed, getMission, setPlanted } from '../state/mission';
import { recordPlanted, recordSecondary } from '../state/runStats';
import type { ObjectivePoint } from '../world/BuildingMap';

/** What the objective system wants the scene to know after a frame. */
export interface ObjectiveTick {
  /** The device was planted this frame. */
  plantedNow: boolean;
  practiceNow: boolean;
  /** A secondary was photographed this frame (its id). */
  photographedNow: string | null;
  /** The player reached the van with all requirements met. */
  exfilNow: boolean;
  /** The HUD prompt line to show, or null for none. */
  prompt: string | null;
}

/** Everything the system needs to know about this frame to run the hold rules. */
export interface ObjectiveFrame {
  now: number;
  dtMs: number;
  playerX: number;
  playerY: number;
  walls: readonly Rect[];
  practiceTarget?: ObjectivePoint;
  /** True while the interact control (E / pad A) is held. */
  interactHeld: boolean;
  /** True if the player moved this frame (moving cancels a hold). */
  playerMoving: boolean;
  /** True if a guard can currently see the player (spotted cancels a hold). */
  seenByGuard: boolean;
  /** True if a guard or staff member is bumping the player (cancels a hold). */
  bumped: boolean;
}

/**
 * The mission objectives: plant the rogue device on rack 4 (hold interact for
 * 3 seconds, uninterrupted), photograph the two secondaries (shorter holds),
 * then exfil to the van. Draws a progress bar over the player during a hold. Interruptions
 * (moving, being seen, being bumped, releasing the key) cancel the hold, which
 * can simply be retried.
 */
export class ObjectiveSystem {
  private readonly progress: Phaser.GameObjects.Graphics;
  private readonly points: ObjectivePoint[];
  private readonly exfil: Exit;

  /** Id of the objective currently being held, or null. */
  private holdingId: string | null = null;
  private holdMs = 0;
  private exfilFired = false;

  private readonly photoLabels = new Map<string, Phaser.GameObjects.Text>();

  constructor(scene: Phaser.Scene, points: ObjectivePoint[], exfil: Exit,
    private readonly requiredPhotos = 0) {
    this.points = points;
    this.exfil = exfil;
    this.progress = scene.add.graphics().setDepth(60);
    for (const point of points) {
      if (point.kind !== 'photo' || getMission().photographed.includes(point.id)) continue;
      const tag = scene.add.text(point.x + 50, point.y - 23, photoSubject(point.id), {
        fontFamily: FONTS.mono, fontSize: '12px', color: PALETTE.amber, backgroundColor: PALETTE.base,
        padding: { x: 6, y: 3 },
      }).setOrigin(0.5, 1).setResolution(2).setDepth(27).setVisible(false);
      this.photoLabels.set(point.id, tag);
    }
  }

  guidance(player: { x: number; y: number }) {
    const { ready, target, evidence } = missionGoals(this.points, this.requiredPhotos, getMission(), player);
    const { x, y, width = 0, height = 0 } = this.exfil;
    return { target: ready ? { x: x + width / 2, y: y + height / 2, kind: 'exfil' } : target, evidence };
  }

  update(frame: ObjectiveFrame): ObjectiveTick {
    const tick: ObjectiveTick = {
      plantedNow: false,
      practiceNow: false,
      photographedNow: null,
      exfilNow: false,
      prompt: null,
    };

    const mission = getMission();
    const nearest = frame.practiceTarget ?? this.nearestIncomplete(frame);

    // The hold: progress while every condition stays clean, cancel otherwise.
    if (nearest && frame.interactHeld) {
      const interrupted = frame.playerMoving || frame.seenByGuard || frame.bumped;
      if (this.holdingId !== nearest.id) {
        this.holdingId = nearest.id;
        this.holdMs = 0;
      }
      if (interrupted) {
        this.cancelHold();
        tick.prompt = frame.seenByGuard ? 'IN VIEW. WAIT FOR COVER.'
          : frame.bumped ? 'TOO CLOSE TO STAFF. GIVE THEM ROOM.' : 'STAND STILL AND HOLD A / E.';
      } else {
        this.holdMs += frame.dtMs;
        const needed = nearest.kind === 'plant' ? OBJECTIVES.plantHoldMs : OBJECTIVES.photoHoldMs;
        const pct = Math.min(this.holdMs / needed, 1);
        tick.prompt =
          nearest.kind === 'plant'
            ? `INSTALLING PROBE... ${Math.round(pct * 100)}%`
            : `PHOTOGRAPHING... ${Math.round(pct * 100)}%`;
        this.drawProgress(frame.playerX, frame.playerY, pct, nearest);
        if (this.holdMs >= needed) {
          this.complete(nearest, tick);
        }
      }
    } else {
      this.cancelHold();
      if (nearest) {
        tick.prompt =
          nearest.kind === 'plant' ? '[A / E] HOLD TO INSTALL NETWORK PROBE' :
            nearest.kind === 'practice' ? 'STAND STILL AND HOLD A / E TO PHOTOGRAPH THE SIGN' :
            'STAND STILL AND HOLD A OR E TO PHOTOGRAPH ' + photoSubject(nearest.id);
      }
    }

    // Returning early must not print a report or unlock the next jobs.
    if (mission.planted && !this.exfilFired &&
        atExit(this.exfil, frame.playerX, frame.playerY, OBJECTIVES.exfilRangePx)) {
      if (missionGoals(this.points, this.requiredPhotos, mission, this.exfil).ready) {
        this.exfilFired = true;
        tick.exfilNow = true;
      } else {
        tick.prompt = 'BEFORE LEAVING, TAKE AN OFFICE PHOTO.';
      }
    }

    return tick;
  }

  private complete(point: ObjectivePoint, tick: ObjectiveTick): void {
    this.cancelHold();
    if (point.kind === 'practice') {
      tick.practiceNow = true;
    } else if (point.kind === 'plant') {
      setPlanted();
      recordPlanted();
      tick.plantedNow = true;
    } else {
      addPhotographed(point.id);
      this.photoLabels.get(point.id)?.destroy();
      this.photoLabels.delete(point.id);
      recordSecondary(point.id);
      tick.photographedNow = point.id;
    }
  }

  private cancelHold(): void {
    this.holdingId = null;
    this.holdMs = 0;
    this.progress.clear();
  }

  /** The nearest not-yet-completed objective within interact range, or null. */
  private nearestIncomplete(frame: ObjectiveFrame): ObjectivePoint | null {
    const mission = getMission();
    const player = { x: frame.playerX, y: frame.playerY };
    let best: ObjectivePoint | null = null;
    let bestDist = Infinity;
    for (const point of this.points) {
      if (point.kind === 'plant' ? mission.planted : mission.photographed.includes(point.id)) continue;
      const reachable = inReach(player, point, frame.walls);
      const tag = this.photoLabels.get(point.id);
      if (tag) {
        const optional = mission.photographed.length >= this.requiredPhotos;
        tag.setVisible(!optional || reachable);
        tag.setText(photoSubject(point.id) + (reachable ? '\nHOLD A OR E  1s' : '\nMOVE CLOSER'));
      }
      if (!reachable) continue;
      const dist = Math.hypot(point.x - player.x, point.y - player.y);
      if (dist < bestDist) {
        best = point;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * The hold feedback above the player: a rounded amber bar with a brighter
   * leading edge, plus a ring that closes clockwise around the player. Two reads
   * of the same progress so it is never a single thin bar to track.
   */
  private drawProgress(px: number, py: number, pct: number, target: ObjectivePoint): void {
    const p = JUICE.progress;
    const x = px - p.trackW / 2;
    const y = py - p.yOffset;
    this.progress.clear();

    // A gloved hand brings the phone or test device into view during the hold.
    const angle = Math.atan2(target.y - py, target.x - px);
    const reach = getSettings().screenEffects ? Math.min(1, pct * 6) : 1;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const handX = px + dx * (12 + 8 * reach);
    const handY = py + dy * (12 + 8 * reach);
    this.progress.lineStyle(5, 0x283342).lineBetween(px - dy * 9, py + dx * 9, handX, handY);
    this.progress.fillStyle(0x141c24).fillRoundedRect(handX - 4, handY - 6, 8, 12, 1);
    this.progress.fillStyle(target.kind === 'plant' ? 0x95a6b1 : 0xd4e7ef)
      .fillRect(handX - 3, handY - 5, 6, target.kind === 'plant' ? 3 : 9);

    // Track and fill.
    this.progress.fillStyle(PALETTE_HEX.base, 0.6);
    this.progress.fillRoundedRect(x - 2, y - 2, p.trackW + 4, p.trackH + 4, p.cornerR);
    this.progress.fillStyle(PALETTE_HEX.amber, 0.95);
    const fillW = Math.max(p.cornerR * 2, p.trackW * pct);
    this.progress.fillRoundedRect(x, y, fillW, p.trackH, p.cornerR);
    // Brighter leading edge.
    if (pct > 0.02 && pct < 1) {
      this.progress.fillStyle(0xffe08a, 1);
      this.progress.fillRect(x + fillW - 2, y, 2, p.trackH);
    }

    // Redundant closing ring around the player.
    this.progress.lineStyle(p.ringThickness, PALETTE_HEX.amber, 0.85);
    this.progress.beginPath();
    this.progress.arc(
      px,
      py,
      p.ringRadius,
      Phaser.Math.DegToRad(-90),
      Phaser.Math.DegToRad(-90 + 360 * pct),
      false
    );
    this.progress.strokePath();
  }
}
