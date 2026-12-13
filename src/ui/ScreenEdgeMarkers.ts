import Phaser from 'phaser';
import { HUD } from '../config/hud';
import { PALETTE_HEX } from '../config/palette';
import { READABILITY } from '../config/readability';
import type { Guard } from '../entities/Guard';
import { projectToScreenEdge, worldToUi, type EdgePoint } from './screenEdge';
import { UI_HEIGHT, UI_WIDTH } from './viewport';

/** A world point the border marker should point at. */
export interface EdgeTarget {
  x: number;
  y: number;
}

/** Guard alerts only. The objective direction lives with the job in the HUD. */
export class ScreenEdgeMarkers {
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(998);
  }

  clear(): void {
    this.gfx.clear();
  }

  /**
   * Redraws the markers. `cam` is the building's world camera and `uiZoom`
   * the overlay's UI zoom, which together turn a world point into UI units.
   */
  update(
    cam: Phaser.Cameras.Scene2D.Camera,
    uiZoom: number,
    playerX: number,
    playerY: number,
    guards: readonly Guard[]
  ): void {
    this.gfx.clear();
    const width = cam.width / uiZoom;
    this.gfx.setX((UI_WIDTH - width) / 2);
    const toEdge = (target: EdgeTarget): EdgePoint => {
      const ui = worldToUi(target.x, target.y, cam, uiZoom);
      return projectToScreenEdge(ui.x, ui.y, width, UI_HEIGHT, HUD.edgeInsets);
    };
    for (const guard of guards) {
      this.drawGuardChevron(toEdge, playerX, playerY, guard);
    }
  }

  private drawGuardChevron(
    toEdge: (target: EdgeTarget) => EdgePoint,
    playerX: number,
    playerY: number,
    guard: Guard
  ): void {
    if (guard.state === 'patrol') {
      return;
    }
    if (Phaser.Math.Distance.Between(playerX, playerY, guard.x, guard.y) > READABILITY.chevron.rangePx) {
      return;
    }
    const { sizePx } = READABILITY.chevron;
    const edge = toEdge(guard);
    if (edge.onScreen) {
      return; // visible: the guard themself is the warning
    }
    const angle = edge.angle;
    const triangle = (cx: number, cy: number) => {
      const point = (a: number) => ({ x: cx + Math.cos(a) * sizePx, y: cy + Math.sin(a) * sizePx });
      return [point(angle), point(angle + 2.5), point(angle - 2.5)] as const;
    };

    if (guard.state === 'alert') {
      this.gfx.fillStyle(PALETTE_HEX.alarm, 0.95);
      const back = triangle(
        edge.x - Math.cos(angle) * sizePx * 1.4,
        edge.y - Math.sin(angle) * sizePx * 1.4
      );
      const front = triangle(edge.x, edge.y);
      this.gfx.fillTriangle(front[0].x, front[0].y, front[1].x, front[1].y, front[2].x, front[2].y);
      this.gfx.fillTriangle(back[0].x, back[0].y, back[1].x, back[1].y, back[2].x, back[2].y);
    } else {
      const [tip, left, right] = triangle(edge.x, edge.y);
      this.gfx.lineStyle(2, PALETTE_HEX.text, 0.95);
      this.gfx.strokeTriangle(tip.x, tip.y, left.x, left.y, right.x, right.y);
    }
  }
}
