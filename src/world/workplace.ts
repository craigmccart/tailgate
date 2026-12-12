import type Phaser from 'phaser';
import type { DecorationPoint } from './mapPresentation';

// Paint small, reusable desk arrangements at the same resolution as the renders.
// The variation is tied to position so a restart always shows the same desk.
const SCALE = 3;
const SIZE = 112;

function deskTexture(scene: Phaser.Scene, variant: number, lit: boolean): string {
  const key = 'workplace-' + variant + (lit ? '-lit' : '');
  if (scene.textures.exists(key)) return key;
  const surface = scene.textures.createCanvas(key, SIZE * SCALE, SIZE * SCALE);
  if (!surface) return key;
  const c = surface.context;
  c.scale(SCALE, SCALE);
  c.translate(SIZE / 2, SIZE / 2);
  c.shadowColor = '#12161988';
  c.shadowOffsetY = 2;
  c.shadowBlur = 2;
  const box = (x: number, y: number, w: number, h: number, colour: string) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };
  const circle = (x: number, y: number, r: number, colour: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = colour;
    c.fill();
  };
  c.rotate((variant - 1) * 0.045);
  // Keyboard and mouse, with a pale space bar.
  box(-7, 0, 14, 5, '#252934');
  box(9, 1, 2.5, 4, '#383c40');
  c.shadowColor = 'transparent';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) box(-6 + col * 1.2, 0.6 + row, 0.9, 0.65, '#71767a');
  }
  box(-3, 3.8, 5, 0.6, '#71767a');
  if (variant !== 2) {
    c.save();
    c.translate(-15, variant === 0 ? -3 : 2);
    c.rotate(variant === 0 ? 0.1 : -0.18);
    box(-5, -5, 9, 12, '#747983');
    box(-4, -6, 9, 12, '#dee0da');
    box(-3, -5, 5, 1.3, '#435964');
    for (let i = 0; i < 5; i++) box(-3, -2 + i * 1.25, i === 4 ? 3 : 6, 0.4, '#7c8387');
    c.restore();
  }
  if (variant !== 1) {
    circle(16, 6, 3.4, '#16192277');
    circle(18.5, 5, 1.35, '#e0dccf');
    circle(15.5, 5, 2.7, '#eeeae2');
    circle(15.5, 5, 1.95, '#533d2f');
  }
  if (lit) {
    const glow = c.createRadialGradient(18, -10, 1, 18, -10, 36);
    glow.addColorStop(0, '#fff6daff');
    glow.addColorStop(0.22, '#ffd8948c');
    glow.addColorStop(1, '#f4c07600');
    c.fillStyle = glow;
    c.fillRect(-18, -46, 72, 72);
  }
  surface.refresh();
  return key;
}

export function dressWorkplaces(scene: Phaser.Scene, props: readonly DecorationPoint[]): void {
  const lamps = props.filter(p => p.key === 'env_desk_lamp');
  for (const desk of props) {
    if (desk.key !== 'prop_desk' && desk.key !== 'prop_desk_small') continue;
    const lit = lamps.some(lamp => Math.hypot(lamp.x - desk.x, lamp.y - desk.y) < 28 && lamp.x > desk.x + 8);
    const variant = Math.abs(Math.floor(desk.x / 45) + Math.floor(desk.y / 16)) % 3;
    const key = deskTexture(scene, variant, lit);
    if (scene.textures.exists(key)) {
      scene.add.image(desk.x, desk.y, key).setAngle(desk.rotation).setScale(1 / SCALE).setDepth(15.1);
    }
  }
}
