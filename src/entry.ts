// A small desktop window still runs the game. Touch visitors can watch
// the trailer without downloading Phaser or the level assets.
if (matchMedia('(pointer: coarse) and (hover: none)').matches) {
  void import('./visitor');
} else {
  void import('./main');
}
