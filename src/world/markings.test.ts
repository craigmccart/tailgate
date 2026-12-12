import { describe, expect, it, vi } from 'vitest';
import { MARKINGS } from '../config/markings';
import { PALETTE_HEX } from '../config/palette';
import {
  LEGACY_FLAT_KEYS,
  legacyFlatMarking,
  markingDepth,
  markingShapes,
  readMarkingLayer,
  type Marking,
  type MarkingShape,
} from './markings';

/** Hue in degrees (0..360), saturation and value (0..1) of a 0xRRGGBB colour. */
const hsv = (c: number): { h: number; s: number; v: number } => {
  const r = ((c >> 16) & 0xff) / 255;
  const g = ((c >> 8) & 0xff) / 255;
  const b = (c & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : d / max, v: max };
};

const every: Marking[] = (
  [
    'parking_bay',
    'hatching',
    'double_yellow',
    'walkway_line',
    'hazard_stripe',
    'security_line',
    'cable_run',
    'bay_number',
    'door_frame',
    'wall_sign',
    'drain',
    'vent',
    'kerb',
  ] as const
).map((kind) => ({ kind, x: 100, y: 200, width: 160, height: 40, text: 'V-01', bays: 4, open: 'south', tone: 'blue' }));

const EPS = 1e-6;
const inside = (m: Marking, x: number, y: number, slack = 0): boolean =>
  x >= m.x - slack - EPS &&
  x <= m.x + m.width + slack + EPS &&
  y >= m.y - slack - EPS &&
  y <= m.y + m.height + slack + EPS;

const shapeInside = (m: Marking, s: MarkingShape): boolean => {
  switch (s.type) {
    case 'rect':
      return inside(m, s.x, s.y) && inside(m, s.x + s.w, s.y + s.h);
    case 'line':
      return inside(m, s.x1, s.y1, s.widthPx / 2) && inside(m, s.x2, s.y2, s.widthPx / 2);
    case 'poly':
      return s.points.every((p) => inside(m, p.x, p.y));
    case 'text':
      return inside(m, s.x, s.y);
  }
};

describe('markings geometry', () => {
  it('draws something for every kind', () => {
    for (const m of every) expect(markingShapes(m).length, m.kind).toBeGreaterThan(0);
  });

  it('keeps every shape inside its marking', () => {
    for (const m of every) {
      for (const s of markingShapes(m)) expect(shapeInside(m, s), `${m.kind} ${JSON.stringify(s)}`).toBe(true);
    }
    // A tall marking too: the long axis runs north to south.
    for (const m of every.map((e) => ({ ...e, width: 40, height: 160, open: 'east' as const }))) {
      for (const s of markingShapes(m)) expect(shapeInside(m, s), `${m.kind} tall ${JSON.stringify(s)}`).toBe(true);
    }
  });

  it('splits a parking row into bays and leaves the open side open', () => {
    const lines = markingShapes({ kind: 'parking_bay', x: 0, y: 0, width: 400, height: 100, bays: 4, open: 'south' }).filter(
      (s) => s.type === 'line'
    );
    expect(lines.filter((l) => l.x1 === l.x2).map((l) => l.x1)).toEqual([0, 100, 200, 300, 400]);
    expect(lines.some((l) => l.y1 === 100 && l.y2 === 100)).toBe(false);
    expect(lines.some((l) => l.y1 === 0 && l.y2 === 0)).toBe(true);
  });

  it('runs double yellows along the long axis', () => {
    const h = markingShapes({ kind: 'double_yellow', x: 0, y: 0, width: 300, height: 6 }).filter((s) => s.type === 'line');
    expect(h).toHaveLength(2);
    expect(h.every((l) => l.y1 === l.y2)).toBe(true);
  });

  it('alternates hazard stripes yellow and black', () => {
    const colours = new Set(markingShapes({ kind: 'hazard_stripe', x: 0, y: 0, width: 200, height: 12 }).map((s) => s.colour));
    expect(colours).toEqual(new Set([MARKINGS.colours.yellow, MARKINGS.colours.black]));
  });

  it('uses no alarm red or amber, a worn yellow and a grey-white', () => {
    const all = every.flatMap((m) => markingShapes(m)).map((s) => s.colour);
    expect(all).not.toContain(PALETTE_HEX.alarm);
    expect(all).not.toContain(PALETTE_HEX.amber);
    for (const c of all) {
      const { h, s } = hsv(c);
      expect(s > 0.25 && (h < 25 || h > 335)).toBe(false);
    }
    const y = hsv(MARKINGS.colours.yellow);
    expect(y.s).toBeLessThanOrEqual(0.5);
    expect(y.v).toBeLessThanOrEqual(0.75);
    const w = hsv(MARKINGS.colours.white);
    expect(w.s).toBeLessThanOrEqual(0.08);
    expect(w.v).toBeGreaterThan(0.6);
    expect(w.v).toBeLessThan(0.8);
  });

  it('puts door frames and wall signs on the trim depth, the rest on the floor', () => {
    expect(markingDepth('door_frame')).toBe(MARKINGS.depth.trim);
    expect(markingDepth('wall_sign')).toBe(MARKINGS.depth.trim);
    expect(markingDepth('kerb')).toBe(MARKINGS.depth.floor);
    expect(MARKINGS.depth.floor).toBeLessThan(25);
    expect(MARKINGS.depth.trim).toBeLessThan(25);
  });
});

describe('markings layer', () => {
  it('reads the markings layer and skips unknown kinds with a warning', () => {
    const warn = vi.fn();
    const out = readMarkingLayer(
      {
        objects: [
          { type: 'bay_number', x: 1, y: 2, width: 30, height: 12, properties: [{ name: 'text', value: 'P-01' }] },
          { type: 'graffiti', x: 0, y: 0, width: 1, height: 1 },
        ],
      },
      warn
    );
    expect(out).toEqual([{ kind: 'bay_number', x: 1, y: 2, width: 30, height: 12, text: 'P-01' }]);
    expect(warn).toHaveBeenCalledOnce();
    expect(readMarkingLayer(undefined)).toEqual([]);
  });

  it('accepts class as the kind and reads bays, open and tone', () => {
    const out = readMarkingLayer({
      objects: [
        {
          class: 'parking_bay',
          x: 0,
          y: 0,
          width: 200,
          height: 50,
          properties: [
            { name: 'bays', value: 2 },
            { name: 'open', value: 'north' },
          ],
        },
        { type: 'wall_sign', x: 0, y: 0, width: 60, height: 14, properties: [{ name: 'tone', value: 'green' }] },
      ],
    });
    expect(out).toEqual([
      { kind: 'parking_bay', x: 0, y: 0, width: 200, height: 50, bays: 2, open: 'north' },
      { kind: 'wall_sign', x: 0, y: 0, width: 60, height: 14, tone: 'green' },
    ]);
  });
});

describe('legacy flat sprites', () => {
  it("turns the legacy flat sprites into markings of today's size", () => {
    const p = (key: string, scale: number, rotation = 0, label?: string) => ({ key, x: 100, y: 200, rotation, scale, alpha: 1, label });
    expect(legacyFlatMarking(p('env_kerb', 0.72), 'decals')).toMatchObject({ kind: 'kerb', width: 92.16, height: 8, x: 100 - 46.08, y: 196 });
    expect(legacyFlatMarking(p('env_cable_channel', 0.6, 90), 'decals')).toMatchObject({ kind: 'cable_run', width: 10, height: 76.8 });
    expect(legacyFlatMarking(p('env_sign_panel', 0.24, 0, 'RECEPTION'), 'props')).toMatchObject({ kind: 'wall_sign', tone: 'grey', text: 'RECEPTION' });
    expect(legacyFlatMarking(p('env_sign_panel', 0.24, 0, 'V-01'), 'decals')).toMatchObject({ kind: 'bay_number', text: 'V-01' });
    expect(legacyFlatMarking(p('env_fire_exit', 0.22, 180), 'props')).toMatchObject({ kind: 'wall_sign', tone: 'green', text: 'FIRE EXIT' });
    expect(legacyFlatMarking(p('prop_desk', 1), 'props')).toBeNull();
  });

  it('sizes a sign to fit its text and keeps drains square and vents two to one', () => {
    const p = (key: string, scale: number, label?: string) => ({ key, x: 0, y: 0, rotation: 0, scale, alpha: 1, label });
    const long = legacyFlatMarking(p('env_sign_panel', 0.24, 'SERVER ROOM'), 'props');
    expect(long?.width).toBe(Math.max(140 * 0.24, 11 * MARKINGS.text.charPx + 2 * MARKINGS.text.padPx));
    expect(long?.height).toBe(MARKINGS.text.signHeightPx);
    expect(legacyFlatMarking(p('env_drain', 0.38), 'decals')).toMatchObject({ kind: 'drain', width: 128 * 0.38, height: 128 * 0.38 });
    expect(legacyFlatMarking(p('env_vent', 0.34), 'decals')).toMatchObject({ kind: 'vent', width: 140 * 0.34, height: 70 * 0.34 });
  });

  it('covers every legacy flat key', () => {
    for (const key of LEGACY_FLAT_KEYS) {
      expect(legacyFlatMarking({ key, x: 0, y: 0, rotation: 0, scale: 1, alpha: 1, label: 'A' }, 'decals'), key).not.toBeNull();
    }
  });
});
