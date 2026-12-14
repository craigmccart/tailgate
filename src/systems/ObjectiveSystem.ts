import type { Rect } from './occlusion';
import { actionFor, availableActions, atExit, inReach, type Exit, missionGoals, photoSubject } from './missionGoals';
import { getSettings } from '../state/settings';
import Phaser from 'phaser';
import { JUICE } from '../config/juice';
import { OBJECTIVES } from '../config/objectives';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { addPhotographed, getMission, recordAction, setPlanted } from '../state/mission';
import { recordPlanted, recordSecondary } from '../state/runStats';
import type { ObjectivePoint } from '../world/BuildingMap';

/** What the objective system wants the scene to know after a frame. */
export interface ObjectiveTick {
  actionNow: ObjectivePoint | null;
  /** All primary site actions are complete. */
  plantedNow: boolean;
  practiceNow: boolean;
  /** A secondary was photographed this frame (its id). */
  photographedNow: string | null;
  /** The player returned to the exit with all requirements met. */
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
 * Hold at each site action, collect the required evidence and return to the
 * starting point. Movement, being seen, a bump or letting go cancel the hold.
 */
export class ObjectiveSystem {
  private readonly progress: Phaser.GameObjects.Graphics;
  private readonly points: ObjectivePoint[];
  private readonly exfil: Exit;

  /** Id of the objective currently being held, or null. */
  private holdingId: string | null = null;
  private holdMs = 0;
  private exfilFired = false;

  private readonly actionLabels = new Map<string, Phaser.GameObjects.Text>();
  private readonly exitLabel?: Phaser.GameObjects.Text;
  private readonly parcel: Phaser.GameObjects.Graphics;
  private readonly photoLabels = new Map<string, Phaser.GameObjects.Text>();

  constructor(scene: Phaser.Scene, points: ObjectivePoint[], exfil: Exit,
    private readonly requiredPhotos = 0) {
    this.points = points;
    this.exfil = exfil;
    this.progress = scene.add.graphics().setDepth(60);
    this.parcel = scene.add.graphics().setDepth(31);
    if (!exfil.width) {
      this.exitLabel = scene.add.text(exfil.x, exfil.y, 'RETURN POINT', {
        fontFamily: FONTS.mono, fontSize: '14px', color: PALETTE.amber, backgroundColor: PALETTE.base,
        padding: { x: 8, y: 4 },
      }).setOrigin(0.5).setDepth(27).setResolution(2).setVisible(false);
    }
    for (const point of points) {
      if (point.kind !== 'photo') {
        const label = scene.add.text(point.x, point.y - (point.kind === 'scan' ? 10 : 30), '', {
          fontFamily: FONTS.mono, fontSize: '12px', color: PALETTE.amber, backgroundColor: PALETTE.base,
          padding: { x: 6, y: 3 }, align: 'center',
        }).setOrigin(0.5, 1).setResolution(2).setDepth(27);
        this.actionLabels.set(point.id, label);
        continue;
      }
      if (getMission().photographed.includes(point.id)) continue;
      const tag = scene.add.text(point.x + 50, point.y - 23, photoSubject(point.id), {
        fontFamily: FONTS.mono, fontSize: '12px', color: PALETTE.amber, backgroundColor: PALETTE.base,
        padding: { x: 6, y: 3 },
      }).setOrigin(0.5, 1).setResolution(2).setDepth(27).setVisible(false);
      this.photoLabels.set(point.id, tag);
    }
  }

  guidance(player: { x: number; y: number }) {
    const { ready, target, evidence, actionCount } = missionGoals(this.points, this.requiredPhotos, getMission(), player);
    const { x, y, width = 0, height = 0 } = this.exfil;
    return { actionCount, returnToVan: !!width, target: ready ? { x: x + width / 2, y: y + height / 2, kind: 'exfil', id: 'exit' } : target, evidence };
  }

  update(frame: ObjectiveFrame): ObjectiveTick {
    const tick: ObjectiveTick = {
      actionNow: null,
      plantedNow: false,
      practiceNow: false,
      photographedNow: null,
      exfilNow: false,
      prompt: null,
    };

    const mission = getMission();
    this.exitLabel?.setVisible(mission.planted);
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
        const action = actionFor(nearest);
        const needed = action.ms;
        const pct = Math.min(this.holdMs / needed, 1);
        tick.prompt = action.progress + '... ' + Math.round(pct * 100) + '%';
        this.drawProgress(frame.playerX, frame.playerY, pct, nearest);
        if (this.holdMs >= needed) {
          this.complete(nearest, tick);
        }
      }
    } else {
      this.cancelHold();
      if (nearest) {
        const action = actionFor(nearest);
        tick.prompt =
          nearest.kind === 'practice' ? 'STAND STILL AND HOLD A / E TO PHOTOGRAPH THE SIGN' :
            'HOLD A OR E TO ' + action.verb + '   ' + action.ms / 1000 + 's';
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
    } else if (point.kind !== 'photo') {
      recordAction(point.id);
      tick.actionNow = point;
      if (availableActions(this.points, getMission()).length === 0) {
        setPlanted();
        recordPlanted();
        tick.plantedNow = true;
      }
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

  private drawParcel(player: { x: number; y: number }, actions: ObjectivePoint[]): void {
    const bay = this.points.find(p => p.kind === 'deliver');
    if (!bay) return;
    const pickup = actions.find(p => p.kind === 'collect');
    const carrying = actions.includes(bay);
    const x = carrying ? player.x + 16 : (pickup ?? bay).x;
    const y = carrying ? player.y + 5 : (pickup ?? bay).y;
    this.parcel.clear();
    this.parcel.fillStyle(0x362719).fillRect(x - 9, y - 7, 18, 15);
    this.parcel.fillStyle(0xc18a51).fillRect(x - 8, y - 6, 16, 12);
    this.parcel.fillStyle(PALETTE_HEX.amber).fillRect(x - 2, y - 6, 4, 12);
    this.parcel.fillStyle(0xf6efdc).fillRect(x + 3, y - 4, 4, 3);
    if (carrying) this.parcel.lineStyle(2, PALETTE_HEX.amber).strokeRect(bay.x - 23, bay.y - 16, 46, 32);
  }

  /** The nearest not-yet-completed objective within interact range, or null. */
  private nearestIncomplete(frame: ObjectiveFrame): ObjectivePoint | null {
    const mission = getMission();
    const player = { x: frame.playerX, y: frame.playerY };
    let best: ObjectivePoint | null = null;
    let bestDist = Infinity;
    const actions = availableActions(this.points, mission);
    for (const [id, label] of this.actionLabels) label.setVisible(actions.some(p => p.id === id));
    this.drawParcel(player, actions);
    for (const point of this.points) {
      if (point.kind === 'photo' ? mission.photographed.includes(point.id) : !actions.includes(point)) continue;
      const reachable = inReach(player, point, frame.walls);
      const label = this.actionLabels.get(point.id);
      if (label) {
        const name = point.kind === 'plant' ? 'RACK 4' : point.id.toUpperCase();
        const separator = point.kind === 'scan' ? '   ' : '\n';
        label.setText(name + (reachable ? separator + 'HOLD A OR E' : ''));
      }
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
