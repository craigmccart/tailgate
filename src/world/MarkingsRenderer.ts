import Phaser from 'phaser';
import { MARKINGS } from '../config/markings';
import { FONTS } from '../config/palette';
import { markingDepth, markingShapes, type Marking, type MarkingShape } from './markings';

/**
 * Phase 24: paints the code-drawn markings (P24-11) once at level load. Two
 * Graphics (floor paint and trim) plus one text object per text shape. Nothing
 * animates, and nothing here is added to the Light2D list: markings are never
 * lit (P24-14). All geometry comes from the pure `markingShapes`.
 */
export class MarkingsRenderer {
  constructor(scene: Phaser.Scene, markings: readonly Marking[]) {
    const floor = scene.add.graphics().setDepth(MARKINGS.depth.floor);
    const trim = scene.add.graphics().setDepth(MARKINGS.depth.trim);
    for (const marking of markings) {
      const depth = markingDepth(marking.kind);
      const g = depth === MARKINGS.depth.trim ? trim : floor;
      for (const shape of markingShapes(marking)) {
        MarkingsRenderer.paint(scene, g, shape, depth);
      }
    }
  }

  private static paint(
    scene: Phaser.Scene,
    g: Phaser.GameObjects.Graphics,
    shape: MarkingShape,
    depth: number
  ): void {
    switch (shape.type) {
      case 'rect':
        g.fillStyle(shape.colour, shape.alpha);
        g.fillRect(shape.x, shape.y, shape.w, shape.h);
        return;
      case 'line':
        g.lineStyle(shape.widthPx, shape.colour, shape.alpha);
        g.lineBetween(shape.x1, shape.y1, shape.x2, shape.y2);
        return;
      case 'poly':
        g.fillStyle(shape.colour, shape.alpha);
        g.fillPoints(shape.points.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
        return;
      case 'text':
        scene.add
          .text(shape.x, shape.y, shape.text, {
            fontFamily: FONTS.mono,
            fontSize: `${shape.sizePx}px`,
            color: `#${shape.colour.toString(16).padStart(6, '0')}`,
          })
          .setOrigin(0.5)
          .setAlpha(shape.alpha)
          .setDepth(depth + 0.1);
        return;
    }
  }
}
