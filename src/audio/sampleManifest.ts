export type SampleGroup =
  | `footstep:${'carpet' | 'tile' | 'concrete'}`
  | 'rain-yard' | 'rain-glass' | 'vent' | 'motor' | 'machinery' | 'wet-step' | 'handset'
  | 'bolt-throw' | 'metal-impact' | 'badge-accept' | 'badge-deny'
  | 'door-latch' | 'shutter' | 'breaker-trip' | 'camera-return'
  | 'plant-complete' | 'document-stamp';

export interface SampleDefinition {
  id: string;
  path: string;
  sourceFilename: string;
  sourceUrl: string;
  author: string;
  licence: 'CC0 1.0' | 'CC-BY 3.0';
  groups: SampleGroup[];
}

const RPG = 'https://kenney.nl/assets/rpg-audio';
const UI = 'https://kenney.nl/assets/interface-sounds';
const sample = (id: string, sourceFilename: string, sourceUrl: string, groups: SampleGroup[]): SampleDefinition => ({
  id, path: `/assets/audio/${id}.ogg`, sourceFilename, sourceUrl, author: 'Kenney', licence: 'CC0 1.0', groups,
});

function recording(id: string, sourceFilename: string, slug: string, author: string,
  group: SampleGroup, licence: SampleDefinition['licence'] = 'CC0 1.0'): SampleDefinition {
  return { id, path: '/assets/audio/' + id + '.ogg', sourceFilename,
    sourceUrl: 'https://opengameart.org/content/' + slug, author, licence, groups: [group] };
}

export const SAMPLE_MANIFEST: readonly SampleDefinition[] = [
  recording('rain-yard', 'amb_rain2.ogg', 'amb-rain-loop-2', 'Kresiek The Furry', 'rain-yard'),
  recording('rain-glass', 'rain_on_window_loop.wav', 'rain-on-window-loop', 'alxl', 'rain-glass'),
  recording('vent', 'airvent-large-loop.wav', 'airvent-loop', 'Longor', 'vent'),
  recording('motor', 'loop_generator_1.mp3', 'generator-loop', 'YCbCr', 'motor'),
  recording('machinery', 'Factory.ogg', 'factory-ambiance', 'yd', 'machinery'),
  recording('loose-change', 'coin_drop.wav', 'coin-drop', 'Vinrax', 'metal-impact'),
  recording('latch-03', 'door.7z, door-03.flac', 'door-open-door-close', 'Iwan Gabovitch', 'door-latch'),
  recording('latch-05', 'door.7z, door-05.flac', 'door-open-door-close', 'Iwan Gabovitch', 'door-latch'),
  recording('latch-09', 'door.7z, door-09.flac', 'door-open-door-close', 'Iwan Gabovitch', 'door-latch'),
  recording('wet-step-0', 'footsteps_0.zip, water/0.ogg', 'footsteps-on-different-surfaces', 'congusbongus, EminYILDIRIM and swuing', 'wet-step', 'CC-BY 3.0'),
  recording('soft-step-0', '03-footstep.ogg', 'footsteps-0', 'GboxMikeFozzy', 'footstep:carpet'),
  recording('wet-step-1', 'footsteps_0.zip, water/1.ogg', 'footsteps-on-different-surfaces', 'congusbongus, EminYILDIRIM and swuing', 'wet-step', 'CC-BY 3.0'),
  recording('soft-step-1', '04-footstep.ogg', 'footsteps-0', 'GboxMikeFozzy', 'footstep:carpet'),
  recording('wet-step-2', 'footsteps_0.zip, water/2.ogg', 'footsteps-on-different-surfaces', 'congusbongus, EminYILDIRIM and swuing', 'wet-step', 'CC-BY 3.0'),
  recording('soft-step-2', '05-footstep.ogg', 'footsteps-0', 'GboxMikeFozzy', 'footstep:carpet'),
  recording('wet-step-3', 'footsteps_0.zip, water/3.ogg', 'footsteps-on-different-surfaces', 'congusbongus, EminYILDIRIM and swuing', 'wet-step', 'CC-BY 3.0'),
  recording('soft-step-3', '06-footstep.ogg', 'footsteps-0', 'GboxMikeFozzy', 'footstep:carpet'),
  recording('handset', 'static1.wav', 'frequency-static-sound-effects', 'bretbernhoft', 'handset'),
  sample('footstep-tile-1', 'footstep00.ogg', RPG, ['footstep:tile']),
  sample('footstep-tile-2', 'footstep01.ogg', RPG, ['footstep:tile']),
  sample('footstep-tile-3', 'footstep02.ogg', RPG, ['footstep:tile']),
  sample('footstep-tile-4', 'footstep03.ogg', RPG, ['footstep:tile']),
  sample('footstep-concrete-1', 'footstep04.ogg', RPG, ['footstep:concrete']),
  sample('footstep-concrete-2', 'footstep05.ogg', RPG, ['footstep:concrete']),
  sample('footstep-concrete-3', 'footstep06.ogg', RPG, ['footstep:concrete']),
  sample('footstep-concrete-4', 'footstep07.ogg', RPG, ['footstep:concrete']),
  sample('bolt-throw', 'drawKnife1.ogg', RPG, ['bolt-throw']),
  sample('badge-accept', 'confirmation_001.ogg', UI, ['badge-accept']),
  sample('badge-deny', 'error_001.ogg', UI, ['badge-deny']),
  sample('shutter', 'creak2.ogg', RPG, ['shutter']),
  sample('breaker-trip', 'switch_003.ogg', UI, ['breaker-trip']),
  sample('camera-return', 'toggle_002.ogg', UI, ['camera-return']),
  sample('plant-complete', 'confirmation_003.ogg', UI, ['plant-complete']),
  sample('document-stamp', 'bookPlace1.ogg', RPG, ['document-stamp']),
] as const;

export function samplesFor(group: SampleGroup): readonly SampleDefinition[] {
  return SAMPLE_MANIFEST.filter((entry) => entry.groups.includes(group));
}
