/**
 * What a set of emitters must do when a setting is read each frame: start when
 * it has just turned on, stop when it has just turned off, otherwise nothing.
 * Lets a scene call its toggle every frame and only act on a change.
 */
export function effectToggle(current: boolean, wanted: boolean): 'start' | 'stop' | null {
  if (current === wanted) {
    return null;
  }
  return wanted ? 'start' : 'stop';
}
