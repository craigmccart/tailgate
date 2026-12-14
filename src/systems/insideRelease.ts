import { CHARACTER_BODIES } from '../config/characters';
import type { LevelDef } from '../state/levels';
import { rectContains, type Rect } from './occlusion';

type Switch = NonNullable<LevelDef['exitReleases']>[number];
type Position = { x: number; y: number };

/** An inside release grants a single crossing. It never grants a badge. */
export class InsideRelease {
  private until = 0;
  inside = false;
  inReach = false;
  open = false;

  constructor(readonly panel: Switch, private readonly room: Rect, private readonly door: Rect) {}

  update(now: number, player: Position, complete: boolean, pressed: boolean): void {
    const { x, y } = player;
    const { rangePx, openMs } = this.panel;
    const enabled = !this.panel.requiresScans || complete;
    this.inside = enabled && rectContains(this.room, x, y) && !rectContains(this.door, x, y);
    this.inReach = this.inside && Math.hypot(x - this.panel.x, y - this.panel.y) <= rangePx;
    if (this.inReach && pressed) this.until = now + openMs;

    // A slow crossing can outlast the timer. Relatch only after the whole
    // player has cleared the threshold. Leaving the room ends the grant.
    const radius = CHARACTER_BODIES.player.bodyRadiusPx;
    const dx = Math.max(this.door.x - x, 0, x - this.door.x - this.door.width);
    const dy = Math.max(this.door.y - y, 0, y - this.door.y - this.door.height);
    const crossing = Math.hypot(dx, dy) < radius;
    if (!enabled || (!crossing && (!this.inside || now >= this.until))) this.until = 0;
    this.open = this.until > 0;
  }

  get prompt(): string | null {
    if (this.open) return 'EXIT OPEN. WALK THROUGH.';
    return this.inReach ? 'PRESS A OR E TO OPEN THE EXIT' : null;
  }
}
