import type { RunStats } from '../state/runStats';

/**
 * Controls assessed, for the Engagement Report's second page. Pure, no Phaser.
 * Each site lists its security controls in public/data/<level>/controls.json;
 * this module turns the run's recorded evidence plus that schedule into one
 * verdict per control. Verdicts are words, never colour alone.
 */

export type ControlVerdict = 'BYPASSED' | 'EVADED' | 'NOT EXERCISED';

/** One control from a site's schedule. A control with `cameras` is CCTV. */
export interface ControlDef {
  id: string;
  name: string;
  bypassedIf?: string[];
  cameras?: string[];
}

/** The parts of a level's cameras.json the verdicts need. */
export interface CameraCircuits {
  cameras: { id: string; circuitId: string }[];
  breaker?: { circuits: string[] };
  console?: unknown;
}

export type AssessStats = Pick<
  RunStats,
  | 'ingressRoutes'
  | 'feedsFrozen'
  | 'breakerThrown'
  | 'cameraCover'
  | 'disguiseWornAtMs'
  | 'secondaries'
  | 'plantedAtMs'
>;

export interface AssessedControl {
  id: string;
  name: string;
  verdict: ControlVerdict;
  basis: string;
}

/** Layout limits so every row fits page two's columns. */
export const CONTROL_LIMITS = { maxControls: 14, maxNameChars: 44, maxBasisChars: 26 } as const;

const INGRESS_ROUTES = ['smokers', 'reception', 'shutter'] as const;
const SIMPLE_TOKENS = ['anyFeedLooped', 'breaker', 'disguiseWorn', 'planted'] as const;

const BASIS = {
  ingress: 'Entry recorded',
  anyFeedLooped: 'Console used',
  breaker: 'Breaker thrown',
  disguiseWorn: 'Hi-vis worn on site',
  secondary: 'Photo evidence taken',
  planted: 'Site task completed',
  looped: 'Feed looped at console',
  powerCut: 'Power cut at breaker',
  evaded: 'Crossed live cover',
  noticed: 'Noticed, see detections',
} as const;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** Reads a parsed controls.json, dropping any entry that is not well formed. */
export function parseControls(data: unknown): ControlDef[] {
  const list = (data as { controls?: unknown } | null | undefined)?.controls;
  if (!Array.isArray(list)) {
    return [];
  }
  const out: ControlDef[] = [];
  for (const entry of list as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.name !== 'string') continue;
    if (e.bypassedIf !== undefined && !isStringArray(e.bypassedIf)) continue;
    if (e.cameras !== undefined && !isStringArray(e.cameras)) continue;
    const control: ControlDef = { id: e.id, name: e.name };
    if (e.bypassedIf !== undefined) control.bypassedIf = e.bypassedIf as string[];
    if (e.cameras !== undefined) control.cameras = e.cameras as string[];
    out.push(control);
  }
  return out;
}

/** True when the token is one the verdicts understand. */
function isKnownToken(token: string): boolean {
  if ((SIMPLE_TOKENS as readonly string[]).includes(token)) return true;
  if (token.startsWith('ingress:')) {
    return (INGRESS_ROUTES as readonly string[]).includes(token.slice('ingress:'.length));
  }
  if (token.startsWith('secondary:')) {
    return token.length > 'secondary:'.length;
  }
  return false;
}

/** The basis copy when the token holds for this run, or null when it does not. */
function tokenBasis(token: string, stats: AssessStats): string | null {
  if (token.startsWith('ingress:')) {
    const route = token.slice('ingress:'.length);
    return (stats.ingressRoutes as readonly string[]).includes(route) ? BASIS.ingress : null;
  }
  if (token.startsWith('secondary:')) {
    return token.slice('secondary:'.length) in stats.secondaries ? BASIS.secondary : null;
  }
  switch (token) {
    case 'anyFeedLooped':
      return stats.feedsFrozen.length > 0 ? BASIS.anyFeedLooped : null;
    case 'breaker':
      return stats.breakerThrown > 0 ? BASIS.breaker : null;
    case 'disguiseWorn':
      return stats.disguiseWornAtMs !== null ? BASIS.disguiseWorn : null;
    case 'planted':
      return stats.plantedAtMs !== null ? BASIS.planted : null;
    default:
      return null;
  }
}

function assessCctv(
  cameras: readonly string[],
  stats: AssessStats,
  cams: CameraCircuits,
): { verdict: ControlVerdict; basis: string } {
  if (cameras.some((id) => stats.feedsFrozen.includes(id))) {
    return { verdict: 'BYPASSED', basis: BASIS.looped };
  }
  const cut = cams.breaker?.circuits ?? [];
  if (
    stats.breakerThrown > 0 &&
    cameras.some((id) => {
      const circuit = cams.cameras.find((c) => c.id === id)?.circuitId;
      return circuit !== undefined && cut.includes(circuit);
    })
  ) {
    return { verdict: 'BYPASSED', basis: BASIS.powerCut };
  }
  if (cameras.some((id) => stats.cameraCover[id] === 'noticed')) {
    return { verdict: 'NOT EXERCISED', basis: BASIS.noticed };
  }
  if (cameras.some((id) => stats.cameraCover[id] === 'crossed')) {
    return { verdict: 'EVADED', basis: BASIS.evaded };
  }
  return { verdict: 'NOT EXERCISED', basis: '' };
}

/** One verdict per control, in the schedule's file order. */
export function assessControls(
  stats: AssessStats,
  controls: readonly ControlDef[],
  cams: CameraCircuits,
): AssessedControl[] {
  return controls.map((control) => {
    if (control.cameras) {
      return { id: control.id, name: control.name, ...assessCctv(control.cameras, stats, cams) };
    }
    for (const token of control.bypassedIf ?? []) {
      const basis = tokenBasis(token, stats);
      if (basis !== null) {
        return { id: control.id, name: control.name, verdict: 'BYPASSED', basis };
      }
    }
    return { id: control.id, name: control.name, verdict: 'NOT EXERCISED', basis: '' };
  });
}

/** Human-readable problems with a schedule, empty when it is valid. */
export function validateControls(controls: readonly ControlDef[], cams: CameraCircuits): string[] {
  const errors: string[] = [];
  if (controls.length > CONTROL_LIMITS.maxControls) {
    errors.push(`${controls.length} controls, more than ${CONTROL_LIMITS.maxControls} fit the page`);
  }
  const seen = new Set<string>();
  const cameraIds = new Set(cams.cameras.map((c) => c.id));
  for (const control of controls) {
    if (seen.has(control.id)) {
      errors.push(`duplicate control id "${control.id}"`);
    }
    seen.add(control.id);
    if (control.name.length > CONTROL_LIMITS.maxNameChars) {
      errors.push(`"${control.id}" name is longer than ${CONTROL_LIMITS.maxNameChars} characters`);
    }
    const hasCameras = control.cameras !== undefined;
    const hasTokens = control.bypassedIf !== undefined;
    if (hasCameras === hasTokens) {
      errors.push(`"${control.id}" needs exactly one of cameras or bypassedIf`);
    }
    for (const id of control.cameras ?? []) {
      if (!cameraIds.has(id)) {
        errors.push(`"${control.id}" names unknown camera "${id}"`);
      }
    }
    for (const token of control.bypassedIf ?? []) {
      if (!isKnownToken(token)) {
        errors.push(`"${control.id}" uses unknown token "${token}"`);
      } else if (token === 'anyFeedLooped' && cams.console === undefined) {
        errors.push(`"${control.id}" relies on a console this site does not have`);
      }
    }
  }
  return errors;
}
