import Phaser from 'phaser';
import { readController } from '../input/controller';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getLevels, setActiveLevel, type LevelDef } from '../state/levels';
import { canStartContract, getLevelProgress, hasSeenBriefing } from '../state/progress';
import { MenuController, type MenuItem } from '../ui/MenuController';
import { fadeIn, fadeToScene } from '../ui/transitions';
import { arrivalBackdrop, fitUiCamera, onUiResize } from '../ui/uiCamera';

const rows = { x: 284, top: 184, width: 444, rowHeight: 76, labelSize: 23, buttons: true };

/** The sign-in kiosk's engagement schedule. Only a signed job can take focus. */
export class ContractSelectScene extends Phaser.Scene {
  private menu!: MenuController;
  private levels: readonly LevelDef[] = [];
  private briefingKey?: Phaser.Input.Keyboard.Key;
  private prevPadX = true;
  private details: Phaser.GameObjects.Text[] = [];
  private paintedIndex = -1;
  private footer!: Phaser.GameObjects.Text;

  constructor() { super('contracts'); }

  create(): void {
    fitUiCamera(this);
    arrivalBackdrop(this);
    const shade = this.add.rectangle(480, 270, 960, 540, PALETTE_HEX.base, 0.32);
    onUiResize(this, extra => shade.setDisplaySize(960 + 2 * extra, 540));
    const label = (x: number, y: number, value: string, size: number, display = false) =>
      this.add.text(x, y, value, {
        fontFamily: display ? FONTS.display : FONTS.mono, fontSize: size + 'px', color: PALETTE.text,
      }).setOrigin(0, 0.5).setDepth(6);

    const logo = this.add.graphics().fillStyle(PALETTE_HEX.amber);
    logo.fillRect(63, 36, 4, 21).fillRect(70, 36, 4, 15).fillRect(77, 36, 4, 9);
    label(94, 47, 'Visitor sign-in   /   A. Reyes', 16, true);
    label(60, 102, 'Engagements', 54, true).setColor('#F2F3F3');
    this.levels = getLevels();
    this.prevPadX = true;
    this.briefingKey = this.input.keyboard?.addKey('TAB');
    this.events.once('shutdown', () => this.input.keyboard?.removeCapture('TAB'));
    this.paintedIndex = -1;
    this.details = [];
    const items: MenuItem[] = this.levels.map((level, i) => {
      const progress = getLevelProgress(level.id);
      const available = canStartContract(level);
      const y = rows.top + i * rows.rowHeight;
      const needsReplay = progress.completions > 0 && (progress.bestPhotoCount ?? 0) < (level.requiredPhotos ?? 0);
      const status = needsReplay ? 'NEW SCOPE' : progress.bestRating
        ? progress.bestRating + (progress.bestTimeSec === null ? '' : '  ' + formatTime(progress.bestTimeSec))
        : 'READY';
      const name = level.name.toLowerCase().replace(/\b./g, c => c.toUpperCase());
      const prerequisite = this.levels.find(job => job.id === level.requiresCompletion);
      const detail = needsReplay ? 'Probe and one office photo required' : available ? level.client : prerequisite ? 'Complete ' + prerequisite.name + ' to unlock' : 'Unavailable';
      this.details.push(label(484, y - 11, available ? status : 'LOCKED', 12).setOrigin(1, 0.5),
        label(79, y + 16, detail, 12));
      return {
        kind: 'action', labelOffset: -11, disabled: !available,
        label: pad2(i + 1) + '    ' + name,
        onSelect: () => this.selectContract(level),
      };
    });
    const back = () => fadeToScene(this, 'menu');
    items.push({ kind: 'action', label: 'Back to sign-in', onSelect: back });
    this.menu = new MenuController(this, items, rows, { onBack: back });
    this.footer = label(63, 491, '', 12);
    this.paintSelection();
    fadeIn(this);
  }

  update(): void {
    const pad = readController(this);
    this.menu.update(pad);
    this.paintSelection();
    const show = this.briefingKey && Phaser.Input.Keyboard.JustDown(this.briefingKey);
    const level = this.levels[this.menu.selectedIndex];
    if (level && canStartContract(level) && (show || (pad?.X && !this.prevPadX))) {
      fadeToScene(this, 'briefing', { levelId: level.id });
    }
    this.prevPadX = !!pad?.X;
  }

  private paintSelection(): void {
    const selected = this.menu.selectedIndex;
    if (selected === this.paintedIndex) return;
    this.paintedIndex = selected;
    this.details.forEach((label, i) =>
      label.setColor(Math.floor(i / 2) === selected ? PALETTE.base : PALETTE.text));
    this.footer.setText(this.levels[selected] ? 'A / Enter   Start      X / Tab   Briefing' : 'A / Enter   Return');
  }

  private selectContract(level: LevelDef): void {
    if (!canStartContract(level)) return;
    // A contract's first run goes via its briefing sheet; afterwards the
    // schedule starts the site directly and the sheet stays on TAB / pad X.
    if (!hasSeenBriefing(level.id)) {
      fadeToScene(this, 'briefing', { levelId: level.id });
      return;
    }
    setActiveLevel(level.id);
    fadeToScene(this, 'site-view');
  }
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

/** Whole seconds as "mm:ss" for the personal best line. */
function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(minutes)}:${pad2(seconds)}`;
}
