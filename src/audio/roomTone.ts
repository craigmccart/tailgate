import { AUDIO, type AmbienceBed } from '../config/audio';
import type { SampleBank } from './SampleBank';
import { rampGain, type MixCore } from './sharedMix';

const TRACKS = ['rain-yard', 'rain-glass', 'vent', 'motor', 'machinery'] as const;
type Track = typeof TRACKS[number];

export function roomLevels(zone: string | null, bed: AmbienceBed, alert: number, raining = true): Record<Track, number> {
  const yard = zone === 'carPark';
  const interior = !yard && bed !== 'dock';
  return {
    'rain-yard': !raining ? 0 : yard ? 0.78 : bed === 'dock' ? 0.21 : 0,
    'rain-glass': !raining ? 0 : zone === 'reception' || zone === 'lobby' || zone === 'whLobby' ? 0.32 : bed === 'office' ? 0.13 : 0,
    vent: interior ? (bed === 'server' ? 0.83 : 0.35) : 0.09,
    motor: bed === 'server' || bed === 'dock' || zone === 'whFloor' ? 0.62 : yard ? 0.15 : 0.08,
    machinery: alert === 2 ? 0.33 : alert === 1 ? 0.14 : 0,
  };
}

/** One looping voice per recording for the lifetime of the shared audio graph. */
export class RoomTone {
  private readonly gains = new Map<Track, GainNode>();
  private last = '';
  constructor(private readonly mix: MixCore, samples: SampleBank) {
    void samples.preload().then(() => {
      for (const track of TRACKS) {
        const buffer = samples.choose(track);
        if (!buffer) continue;
        const player = mix.ctx.createBufferSource();
        player.buffer = buffer;
        player.loop = true;
        const gain = mix.ctx.createGain();
        gain.gain.value = 0;
        player.connect(gain);
        gain.connect(track === 'machinery' ? mix.buses.music.gain : mix.buses.ambience.gain);
        player.start();
        this.gains.set(track, gain);
      }
      this.last = '';
    });
  }
  update(zone: string | null, bed: AmbienceBed, alert: number, raining = true): void {
    const id = zone + '/' + bed + '/' + alert + '/' + raining;
    if (this.last === id) return;
    this.last = id;
    const levels = roomLevels(zone, bed, alert, raining);
    for (const [track, node] of this.gains) {
      rampGain(this.mix.ctx, node.gain, levels[track], AUDIO.ambience.crossfadeMs);
    }
  }
  silence(): void {
    this.last = '';
    for (const node of this.gains.values()) rampGain(this.mix.ctx, node.gain, 0, 160);
  }
}
