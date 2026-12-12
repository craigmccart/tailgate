const patterns = new Set(['feedNoise', 'cctvNoise', 'rainStreak']);

export function textureFilterFor(key: string, legacy: ReadonlySet<string>): 'linear' | 'nearest' {
  return patterns.has(key) || legacy.has(key) || key.startsWith('mat_floor_')
    ? 'nearest' : 'linear';
}
