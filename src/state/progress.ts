/**
 * Completed contracts and personal bests persist between visits. Availability
 * follows the current schedule, even for saves with old cached unlock flags.
 */
import { getLevel, getLevels, type LevelDef } from './levels';
import type { Rating } from '../report/generateReport';

export interface LevelProgress {
  /** Best outcome rating achieved, or null before the first completion. */
  bestRating: Rating | null;
  /** Fastest completed run in whole seconds, or null before the first. */
  bestTimeSec: number | null;
  completions: number;
  /** Most photos returned in one completed run. Old probe-only saves have no proof of a photo. */
  bestPhotoCount?: number;
}

interface ProgressState {
  version: 1;
  levels: Record<string, LevelProgress>;
  campaignAcknowledged?: boolean;
  /** Contract ids whose briefing sheet has been read at least once. */
  briefingsSeen?: Record<string, boolean>;
  /** First-run hints already shown, keyed "levelId:hintId". */
  hintsSeen?: Record<string, boolean>;
}

const STORAGE_KEY = 'tailgate.progress';

/** Rating quality order, worst to best, for deciding a new personal best. */
const RATING_RANK: Record<Rating, number> = {
  DETAINED: 0,
  NOISY: 1,
  PROFESSIONAL: 2,
  GHOST: 3,
};

const state: ProgressState = { version: 1, levels: {} };

// Load any persisted progress. Guarded so a headless build never throws.
try {
  const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    if (parsed.version === 1 && parsed.levels) {
      state.levels = parsed.levels;
      state.campaignAcknowledged = parsed.campaignAcknowledged;
      state.briefingsSeen = parsed.briefingsSeen;
      state.hintsSeen = parsed.hintsSeen;
    }
  }
} catch {
  // No storage available; a fresh campaign stands.
}

function persist(): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures; progress still works for this session.
  }
}

function entry(levelId: string): LevelProgress {
  let level = state.levels[levelId];
  if (!level) {
    level = { bestRating: null, bestTimeSec: null, completions: 0 };
    state.levels[levelId] = level;
  }
  return level;
}

export function getLevelProgress(levelId: string): Readonly<LevelProgress> {
  return (
    state.levels[levelId] ?? {
      bestRating: null,
      bestTimeSec: null,
      completions: 0,
    }
  );
}

export function pendingCampaignAward(): boolean {
  const jobs = getLevels().filter(level => level.playable);
  return !state.campaignAcknowledged && jobs.length > 0 && jobs.every(job => {
    const progress = getLevelProgress(job.id);
    return progress.completions > 0 && (progress.bestPhotoCount ?? 0) >= (job.requiredPhotos ?? 0);
  });
}

export function acknowledgeCampaign(): void {
  state.campaignAcknowledged = true;
  persist();
}

export function canStartContract(level: Pick<LevelDef, 'playable' | 'requiresCompletion'>): boolean {
  if (!level.playable || !level.requiresCompletion) return level.playable;
  const prerequisite = getLevel(level.requiresCompletion);
  if (!prerequisite) return false;
  const progress = getLevelProgress(prerequisite.id);
  return progress.completions > 0 && (progress.bestPhotoCount ?? 0) >= (prerequisite.requiredPhotos ?? 0);
}

/**
 * Whether this profile has any saved progress: a completed contract or a
 * briefing read. A returning visitor keeps their kiosk badge on this.
 */
export function hasSavedProgress(): boolean {
  if (Object.values(state.levels).some((level) => level.completions > 0)) return true;
  return Object.values(state.briefingsSeen ?? {}).some((seen) => seen === true);
}

/** Whether the player has read this contract's briefing sheet before. */
export function hasSeenBriefing(levelId: string): boolean {
  return state.briefingsSeen?.[levelId] === true;
}

/** Marks the briefing read, so later starts skip straight to the site. */
export function markBriefingSeen(levelId: string): void {
  state.briefingsSeen = state.briefingsSeen ?? {};
  if (!state.briefingsSeen[levelId]) {
    state.briefingsSeen[levelId] = true;
    persist();
  }
}

/** Whether a first-run hint has already been shown on this profile. */
export function hasSeenHint(levelId: string, hintId: string): boolean {
  return state.hintsSeen?.[`${levelId}:${hintId}`] === true;
}

/** Marks a hint shown; it never fires again on this profile. */
export function markHintSeen(levelId: string, hintId: string): void {
  state.hintsSeen = state.hintsSeen ?? {};
  const key = `${levelId}:${hintId}`;
  if (!state.hintsSeen[key]) {
    state.hintsSeen[key] = true;
    persist();
  }
}

/** Records a finished run: any rating counts as a completion. */
export function recordCompletion(levelId: string, rating: Rating, timeSec: number, photoCount: number): void {
  const level = entry(levelId);
  level.completions += 1;
  level.bestPhotoCount = Math.max(level.bestPhotoCount ?? 0, photoCount);
  if (level.bestRating === null || RATING_RANK[rating] > RATING_RANK[level.bestRating]) {
    level.bestRating = rating;
  }
  if (level.bestTimeSec === null || timeSec < level.bestTimeSec) {
    level.bestTimeSec = timeSec;
  }
  persist();
}
