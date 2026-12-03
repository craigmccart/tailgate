import { describe, expect, it } from 'vitest';
import levels from '../../public/data/levels.json';

describe('briefing assessment line', () => {
  const playable = levels.levels.filter((level) => level.playable);

  it.each(playable.map((level) => [level.id, level] as const))('%s states the assessment question', (_id, level) => {
    const line = (level.briefing as { assessment?: string }).assessment ?? '';
    expect(line.startsWith('Confirm whether ')).toBe(true);
    expect(line.endsWith('Report every control that did not.')).toBe(true);
    // "- " plus the line must fit one 824-unit row at 6.6 units per character.
    expect(line.length + 2).toBeLessThanOrEqual(124);
    expect(line).not.toContain('\u2014');
  });
});
