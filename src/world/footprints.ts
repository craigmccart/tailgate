import sizes from '../config/footprints.json';
import type { Rect } from '../systems/occlusion';
import type { DecorationPoint } from './mapPresentation';

const footprints: Record<string, number[]> = sizes;

/** World pixels, centred like the rendered props. Signs and floor paint stay flat.
 * Vehicles and long banks of racks already have their own Tiled wall bodies. */
export function furnitureBounds(
  props: readonly Pick<DecorationPoint, 'key' | 'x' | 'y' | 'rotation'>[],
  consoleDesk?: { x: number; y: number }
): Rect[] {
  const objects = consoleDesk
    ? [...props, { key: 'prop_desk_small', x: consoleDesk.x, y: consoleDesk.y + 4, rotation: 0 }]
    : props;
  const solids: Rect[] = [];
  for (const prop of objects) {
    const size = footprints[prop.key];
    if (!size) continue;
    const [w, h] = size;
    const angle = prop.rotation * Math.PI / 180;
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const width = Math.round(w * cos + h * sin);
    const height = Math.round(h * cos + w * sin);
    solids.push({ x: prop.x - width / 2, y: prop.y - height / 2, width, height });
  }
  return solids;
}
