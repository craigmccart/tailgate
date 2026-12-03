import { MARKINGS } from '../config/markings';
import type { DecorationPoint } from './mapPresentation';

/**
 * Phase 24: code-drawn UK markings (P24-11). Pure, no Phaser, so the geometry is
 * tested in node; `MarkingsRenderer` only paints the shapes returned here.
 *
 * A marking is an axis-aligned rectangle in world pixels. Its long axis gives
 * the direction of its lines: a wide marking runs east to west, a tall one
 * north to south. Every shape stays inside the rectangle, so a marking never
 * spills onto a door or a route it was not placed on.
 */
export type MarkingKind =
  | 'parking_bay'
  | 'hatching'
  | 'double_yellow'
  | 'walkway_line'
  | 'hazard_stripe'
  | 'security_line'
  | 'cable_run'
  | 'bay_number'
  | 'door_frame'
  | 'wall_sign'
  | 'drain'
  | 'vent'
  | 'kerb';

const MARKING_KINDS: readonly MarkingKind[] = [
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
];

type Side = 'north' | 'south' | 'east' | 'west';
type Tone = 'blue' | 'green' | 'grey';
const SIDES: readonly Side[] = ['north', 'south', 'east', 'west'];
const TONES: readonly Tone[] = ['blue', 'green', 'grey'];

export interface Marking {
  kind: MarkingKind;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  bays?: number;
  open?: Side;
  tone?: Tone;
}

export type MarkingShape =
  | { type: 'rect'; x: number; y: number; w: number; h: number; colour: number; alpha: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; widthPx: number; colour: number; alpha: number }
  | { type: 'poly'; points: readonly { x: number; y: number }[]; colour: number; alpha: number }
  | { type: 'text'; x: number; y: number; text: string; sizePx: number; colour: number; alpha: number };

/** A Tiled rectangle object on the optional `markings` layer. */
export interface TiledMarkingObject {
  type?: string;
  class?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  properties?: readonly { name: string; value: unknown }[];
}

type Cfg = typeof MARKINGS;
type Point = { x: number; y: number };

function property(object: TiledMarkingObject, name: string): unknown {
  return object.properties?.find((p) => p.name === name)?.value;
}

/** Reads the optional `markings` layer. A missing layer has no markings; an unknown kind is warned and skipped. */
export function readMarkingLayer(
  layer: { objects: readonly TiledMarkingObject[] } | undefined,
  warn: (m: string) => void = console.warn
): Marking[] {
  if (!layer) return [];
  const out: Marking[] = [];
  for (const object of layer.objects) {
    const kind = object.type || object.class || '';
    if (!(MARKING_KINDS as readonly string[]).includes(kind)) {
      warn(`Unknown marking kind "${kind}" at ${object.x ?? 0},${object.y ?? 0}`);
      continue;
    }
    const marking: Marking = {
      kind: kind as MarkingKind,
      x: object.x ?? 0,
      y: object.y ?? 0,
      width: object.width ?? 0,
      height: object.height ?? 0,
    };
    const text = property(object, 'text');
    if (typeof text === 'string' && text.length > 0) marking.text = text;
    const bays = property(object, 'bays');
    if (typeof bays === 'number' && bays >= 1) marking.bays = Math.floor(bays);
    const open = property(object, 'open');
    if (typeof open === 'string' && (SIDES as readonly string[]).includes(open)) marking.open = open as Side;
    const tone = property(object, 'tone');
    if (typeof tone === 'string' && (TONES as readonly string[]).includes(tone)) marking.tone = tone as Tone;
    out.push(marking);
  }
  return out;
}

/** Door frames and wall signs sit on the trim depth above the walls; everything else is floor paint. */
export function markingDepth(kind: MarkingKind): number {
  return kind === 'door_frame' || kind === 'wall_sign' ? MARKINGS.depth.trim : MARKINGS.depth.floor;
}

/**
 * Local frame along the marking: `u` runs along the long axis (0..long), `v`
 * across it (0..short). Lets one recipe serve wide and tall markings.
 */
function frame(m: Marking): { long: number; short: number; at: (u: number, v: number) => Point } {
  const wide = m.width >= m.height;
  return wide
    ? { long: m.width, short: m.height, at: (u, v) => ({ x: m.x + u, y: m.y + v }) }
    : { long: m.height, short: m.width, at: (u, v) => ({ x: m.x + v, y: m.y + u }) };
}

function line(a: Point, b: Point, widthPx: number, colour: number, alpha: number): MarkingShape {
  return { type: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, widthPx, colour, alpha };
}

function rect(m: Marking, colour: number, alpha: number): MarkingShape {
  return { type: 'rect', x: m.x, y: m.y, w: m.width, h: m.height, colour, alpha };
}

function centredText(m: Marking, text: string, sizePx: number, colour: number, alpha: number): MarkingShape {
  return { type: 'text', x: m.x + m.width / 2, y: m.y + m.height / 2, text, sizePx, colour, alpha };
}

/** The four edges, inset by half the line width so the stroke stays inside. */
function outline(m: Marking, widthPx: number, colour: number, alpha: number): MarkingShape[] {
  const i = Math.min(widthPx / 2, m.width / 2, m.height / 2);
  const l = m.x + i;
  const r = m.x + m.width - i;
  const t = m.y + i;
  const b = m.y + m.height - i;
  return [
    line({ x: l, y: t }, { x: r, y: t }, widthPx, colour, alpha),
    line({ x: r, y: t }, { x: r, y: b }, widthPx, colour, alpha),
    line({ x: r, y: b }, { x: l, y: b }, widthPx, colour, alpha),
    line({ x: l, y: b }, { x: l, y: t }, widthPx, colour, alpha),
  ];
}

/** Liang-Barsky: the part of segment a-b inside the marking, or null. */
function clipSegment(m: Marking, a: Point, b: Point): [Point, Point] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const checks: [number, number][] = [
    [-dx, a.x - m.x],
    [dx, m.x + m.width - a.x],
    [-dy, a.y - m.y],
    [dy, m.y + m.height - a.y],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  if (t1 - t0 < 1e-9) return null;
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ];
}

/** Sutherland-Hodgman: the part of a convex polygon inside the marking. */
function clipPolygon(m: Marking, points: readonly Point[]): Point[] {
  const edges: { inside: (p: Point) => boolean; cut: (a: Point, b: Point) => Point }[] = [
    { inside: (p) => p.x >= m.x, cut: (a, b) => lerpAtX(a, b, m.x) },
    { inside: (p) => p.x <= m.x + m.width, cut: (a, b) => lerpAtX(a, b, m.x + m.width) },
    { inside: (p) => p.y >= m.y, cut: (a, b) => lerpAtY(a, b, m.y) },
    { inside: (p) => p.y <= m.y + m.height, cut: (a, b) => lerpAtY(a, b, m.y + m.height) },
  ];
  let out: Point[] = [...points];
  for (const edge of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (edge.inside(cur)) {
        if (!edge.inside(prev)) out.push(edge.cut(prev, cur));
        out.push(cur);
      } else if (edge.inside(prev)) {
        out.push(edge.cut(prev, cur));
      }
    }
    if (out.length === 0) break;
  }
  return out;
}

function lerpAtX(a: Point, b: Point, x: number): Point {
  const t = (x - a.x) / (b.x - a.x);
  return { x, y: a.y + t * (b.y - a.y) };
}

function lerpAtY(a: Point, b: Point, y: number): Point {
  const t = (y - a.y) / (b.y - a.y);
  return { x: a.x + t * (b.x - a.x), y };
}

function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Parking row: dividers across the row at every bay edge, a back line on the side opposite `open`. */
function parkingBay(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const bays = Math.max(1, Math.floor(m.bays ?? 1));
  const shapes: MarkingShape[] = [];
  for (let i = 0; i <= bays; i++) {
    const u = (i * f.long) / bays;
    shapes.push(line(f.at(u, 0), f.at(u, f.short), lw.bayPx, colours.white, alpha.paint));
  }
  const wide = m.width >= m.height;
  const open: Side = m.open ?? (wide ? 'south' : 'east');
  const l = m.x;
  const r = m.x + m.width;
  const t = m.y;
  const b = m.y + m.height;
  const back: Record<Side, [Point, Point]> = {
    south: [{ x: l, y: t }, { x: r, y: t }],
    north: [{ x: l, y: b }, { x: r, y: b }],
    east: [{ x: l, y: t }, { x: l, y: b }],
    west: [{ x: r, y: t }, { x: r, y: b }],
  };
  const [a, z] = back[open];
  shapes.push(line(a, z, lw.bayPx, colours.white, alpha.paint));
  return shapes;
}

/** Hatched box: an outline and 45 degree lines, clipped to the box. */
function hatching(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const shapes = outline(m, lw.bayPx, colours.yellow, alpha.hatch);
  const step = Math.max(1, lw.hatchSpacingPx);
  for (let k = -m.height + step; k < m.width; k += step) {
    const seg = clipSegment(m, { x: m.x + k, y: m.y + m.height }, { x: m.x + k + m.height, y: m.y });
    if (seg) shapes.push(line(seg[0], seg[1], lw.bayPx, colours.yellow, alpha.hatch));
  }
  return shapes;
}

function doubleYellow(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const mid = f.short / 2;
  const off = lw.doubleYellowGapPx / 2 + lw.doubleYellowPx / 2;
  return [mid - off, mid + off].map((v) => line(f.at(0, v), f.at(f.long, v), lw.doubleYellowPx, colours.yellow, alpha.paint));
}

/** Walkway: a yellow line down each edge, or one centre line when the strip is too thin for two. */
function walkwayLine(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const w = lw.walkwayPx;
  const vs = f.short >= 4 * w ? [w / 2, f.short - w / 2] : [f.short / 2];
  return vs.map((v) => line(f.at(0, v), f.at(f.long, v), w, colours.yellow, alpha.paint));
}

/** Hazard stripe: slanted bands, alternating worn yellow and black, clipped to the strip. */
function hazardStripe(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const band = Math.max(1, lw.hazardBandPx);
  const shapes: MarkingShape[] = [];
  let i = 0;
  for (let u = -f.short; u < f.long; u += band, i++) {
    const quad = [f.at(u, f.short), f.at(u + band, f.short), f.at(u + band + f.short, 0), f.at(u + f.short, 0)];
    const points = clipPolygon(m, quad);
    if (points.length < 3 || polygonArea(points) < 1e-6) continue;
    shapes.push({ type: 'poly', points, colour: i % 2 === 0 ? colours.yellow : colours.black, alpha: alpha.paint });
  }
  return shapes;
}

function securityLine(m: Marking, cfg: Cfg): MarkingShape[] {
  const f = frame(m);
  return [line(f.at(0, f.short / 2), f.at(f.long, f.short / 2), cfg.line.securityPx, cfg.colours.white, cfg.alpha.paint)];
}

/** Cable channel: a dark cover with a lighter edge down each long side. */
function cableRun(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const edge = lw.framePx / 2;
  return [
    rect(m, colours.cable, alpha.paint),
    ...[edge / 2, f.short - edge / 2].map((v) => line(f.at(0, v), f.at(f.long, v), edge, colours.cableEdge, alpha.paint)),
  ];
}

/** Drain (slots across the long axis) or vent (louvres along it): a grate with a rim. */
function grate(m: Marking, cfg: Cfg, slotsAlong: boolean): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const thin = lw.framePx / 2;
  const shapes: MarkingShape[] = [rect(m, colours.grate, alpha.grate), ...outline(m, thin, colours.frame, alpha.grate)];
  const gap = lw.hatchSpacingPx / 2;
  const inset = lw.framePx;
  if (slotsAlong) {
    for (let v = inset + gap / 2; v <= f.short - inset; v += gap) {
      shapes.push(line(f.at(inset, v), f.at(f.long - inset, v), thin, colours.black, alpha.grate));
    }
  } else {
    for (let u = inset + gap / 2; u <= f.long - inset; u += gap) {
      shapes.push(line(f.at(u, inset), f.at(u, f.short - inset), thin, colours.black, alpha.grate));
    }
  }
  return shapes;
}

/** Kerb: the stone's top with its face along the far long edge. */
function kerb(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, line: lw } = cfg;
  const f = frame(m);
  const v = Math.max(f.short - lw.framePx / 2, 0);
  return [rect(m, colours.kerbTop, alpha.trim), line(f.at(0, v), f.at(f.long, v), lw.framePx, colours.frame, alpha.trim)];
}

function wallSign(m: Marking, cfg: Cfg): MarkingShape[] {
  const { colours, alpha, text } = cfg;
  const fill = m.tone === 'blue' ? colours.signBlue : m.tone === 'green' ? colours.signGreen : colours.signGrey;
  const shapes: MarkingShape[] = [rect(m, fill, alpha.trim)];
  if (m.text) shapes.push(centredText(m, m.text, text.signSizePx, colours.signText, alpha.trim));
  return shapes;
}

/** The shapes one marking paints, in draw order. */
export function markingShapes(marking: Marking, cfg: Cfg = MARKINGS): MarkingShape[] {
  if (!(marking.width > 0) || !(marking.height > 0)) return [];
  switch (marking.kind) {
    case 'parking_bay':
      return parkingBay(marking, cfg);
    case 'hatching':
      return hatching(marking, cfg);
    case 'double_yellow':
      return doubleYellow(marking, cfg);
    case 'walkway_line':
      return walkwayLine(marking, cfg);
    case 'hazard_stripe':
      return hazardStripe(marking, cfg);
    case 'security_line':
      return securityLine(marking, cfg);
    case 'cable_run':
      return cableRun(marking, cfg);
    case 'bay_number':
      return marking.text ? [centredText(marking, marking.text, cfg.text.baySizePx, cfg.colours.white, cfg.alpha.paint)] : [];
    case 'door_frame':
      return outline(marking, cfg.line.framePx, cfg.colours.frame, cfg.alpha.trim);
    case 'wall_sign':
      return wallSign(marking, cfg);
    case 'drain':
      return grate(marking, cfg, false);
    case 'vent':
      return grate(marking, cfg, true);
    case 'kerb':
      return kerb(marking, cfg);
  }
}

/** The legacy flat sprites that P24-7 turns into code-drawn markings. */
export const LEGACY_FLAT_KEYS = [
  'env_sign_panel',
  'env_fire_exit',
  'env_kerb',
  'env_drain',
  'env_vent',
  'env_cable_channel',
] as const;

export function isLegacyFlatKey(key: string): boolean {
  return (LEGACY_FLAT_KEYS as readonly string[]).includes(key);
}

/**
 * The marking that replaces a legacy flat sprite, at today's size and centred
 * on the same point. A quarter or three-quarter turn swaps width and height;
 * text always stays upright. A sign panel in the props layer is a wall sign,
 * in the decals layer a painted bay number.
 */
export function legacyFlatMarking(point: DecorationPoint, layer: 'props' | 'decals'): Marking | null {
  if (!isLegacyFlatKey(point.key)) return null;
  const { legacy, text } = MARKINGS;
  const s = point.scale;
  const signWidth = (label: string) => Math.max(legacy.signWidthPerScale * s, label.length * text.charPx + 2 * text.padPx);
  let kind: MarkingKind;
  let width: number;
  let height: number;
  let label: string | undefined;
  let tone: Tone | undefined;
  switch (point.key) {
    case 'env_kerb':
      kind = 'kerb';
      width = legacy.kerbLengthPerScale * s;
      height = legacy.kerbThicknessPx;
      break;
    case 'env_cable_channel':
      kind = 'cable_run';
      width = legacy.cableLengthPerScale * s;
      height = legacy.cableThicknessPx;
      break;
    case 'env_drain':
      kind = 'drain';
      width = legacy.drainPerScale * s;
      height = legacy.drainPerScale * s;
      break;
    case 'env_vent':
      kind = 'vent';
      width = legacy.ventWidthPerScale * s;
      height = legacy.ventHeightPerScale * s;
      break;
    case 'env_fire_exit':
      kind = 'wall_sign';
      tone = 'green';
      label = 'FIRE EXIT';
      width = signWidth(label);
      height = text.signHeightPx;
      break;
    default:
      // env_sign_panel
      kind = layer === 'decals' ? 'bay_number' : 'wall_sign';
      if (kind === 'wall_sign') tone = 'grey';
      label = point.label;
      width = signWidth(label ?? '');
      height = text.signHeightPx;
      break;
  }
  const quarterTurns = Math.round((((point.rotation % 360) + 360) % 360) / 90);
  if (quarterTurns % 2 === 1) [width, height] = [height, width];
  const marking: Marking = { kind, x: point.x - width / 2, y: point.y - height / 2, width, height };
  if (label) marking.text = label;
  if (tone) marking.tone = tone;
  return marking;
}
