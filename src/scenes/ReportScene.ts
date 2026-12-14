import { readController, type Controller } from '../input/controller';
import Phaser from 'phaser';
import { AudioManager } from '../audio/AudioManager';
import { KIOSK, OPERATIVE, REPORT_PAGE_TWO } from '../config/kiosk';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import {
  assessControls,
  parseControls,
  type AssessedControl,
  type CameraCircuits,
} from '../report/controlsAssessed';
import { generateReport, type Finding, type ReportModel } from '../report/generateReport';
import {
  canFlip,
  consultantByline,
  exportFileName,
  initialPageState,
  keyFlipDirection,
  markRevealDone,
  markerClickTarget,
  padFlipDirection,
  pageMarker,
  turnPage,
  type PadFlipButtons,
  type PageState,
} from '../report/reportPages';
import { getActiveLevel } from '../state/levels';
import { getMission, resetMission } from '../state/mission';
import { pendingCampaignAward, recordCompletion } from '../state/progress';
import { getRunStats, resetRunStats } from '../state/runStats';
import { MenuController } from '../ui/MenuController';
import { drawOperativePhoto, loadOperativePortrait } from '../ui/operativePhoto';
import { fadeIn, fadeToScene } from '../ui/transitions';
import { fitUiCamera } from '../ui/uiCamera';
import { UI_HEIGHT, UI_WIDTH } from '../ui/viewport';

/** Page geometry. The report sits on the near-black like a printed sheet. */
const PAGE = {
  width: 880,
  height: 500,
  padX: 28,
  padTop: 20,
} as const;

/** Body text width for word wrapping inside the page margins. */
const WRAP_WIDTH = PAGE.width - PAGE.padX * 2 - 70;

/**
 * Fixed rows measured up from the page's bottom edge. The summary block and
 * the menu live in reserved slots; the flowing sections above (findings and
 * detections) are capped so they can never run into them, however messy the
 * run was.
 */
const SLOTS = {
  /** Centre of the first menu row. */
  menuTop: 96,
  /** The SUMMARY section title. */
  summaryTitle: 168,
} as const;

/**
 * The rating stamp's resting tilt and opacity live in KIOSK.stamp
 * (restTiltRad, restAlpha) with the rest of the landing animation's numbers,
 * so the whole settle is tunable from one place.
 */
const STAMP_TILT = KIOSK.stamp.restTiltRad;
const STAMP_ALPHA = KIOSK.stamp.restAlpha;

/** Page two's layout and copy, all in config (G10). */
const P2 = REPORT_PAGE_TWO;

/** Standard-mapping shoulder buttons: LB and RB on an Xbox pad. */
const PAD_L1 = 4;
const PAD_R1 = 5;

const PAD_IDLE: PadFlipButtons = { dpadLeft: false, dpadRight: false, l1: false, r1: false };

/**
 * The Engagement Report end screen. Renders the report built by
 * generateReport() as a one-page corporate access-control artefact: header,
 * findings, client detections, a summary block and the big outcome rating.
 *
 * Everything is read straight from the run and mission singletons at create
 * time, so the scene takes no init data. The reset button starts a completely
 * fresh engagement and drops the player back into the building.
 *
 * The page prints itself line by line in a shade over a second, and the rating
 * stamp lands last with the document-stamp foley under it. Any key, pad button
 * or click finishes printing. Leaving the report takes a fresh press.
 */
export class ReportScene extends Phaser.Scene {
  private menu!: MenuController;
  /** True from EXPORT REPORT until the snapshot lands; freezes the menu. */
  private exporting = false;
  /** The fading EXPORTED caption, destroyed before any new capture. */
  private exportNote?: Phaser.GameObjects.Text;
  /** Every line of the page, in printing order, for the reveal. */
  private printed: Phaser.GameObjects.Text[] = [];
  private printTween?: Phaser.Tweens.Tween;
  private printing = false;
  /** The rating stamp group, its landing timer and whether it has landed. */
  private stampGroup?: Phaser.GameObjects.Container;
  private stampTimer?: Phaser.Time.TimerEvent;
  private stampLanded = false;
  /** Page one (the original report) and page two (controls and signature). */
  private pageOne?: Phaser.GameObjects.Container;
  private pageTwo?: Phaser.GameObjects.Container;
  private pageMarkerText?: Phaser.GameObjects.Text;
  private pageHint?: Phaser.GameObjects.Text;
  private pageState: PageState = initialPageState();
  /** Last frame's page-turn pad buttons, for rising edges only. */
  private prevPad: PadFlipButtons = PAD_IDLE;
  /** False until the first frame has recorded what was already held. */
  private padPrimed = false;
  private flipKeys: Phaser.Input.Keyboard.Key[] = [];
  private readonly audio = new AudioManager();

  constructor() {
    super('report');
  }

  /**
   * Queues the site's controls schedule for page two, once per session, and
   * the operative's portrait for a cold start that skipped the menu.
   */
  preload(): void {
    loadOperativePortrait(this);
    const level = getActiveLevel();
    const key = 'controls:' + level.id;
    if (level.controls && !this.cache.json.exists(key)) {
      this.load.json(key, level.controls);
    }
  }

  create(data: { alreadyRecorded?: boolean }): void {
    fitUiCamera(this);
    fadeIn(this);
    // Scene instances are reused across restarts, so nothing from the last
    // report may linger in the print list or the stamp state.
    this.printed = [];
    this.printing = false;
    this.printTween = undefined;
    this.stampGroup = undefined;
    this.stampTimer = undefined;
    this.stampLanded = false;
    this.pageState = initialPageState();
    this.prevPad = PAD_IDLE;
    this.padPrimed = false;

    const stats = getRunStats();
    const mission = getMission();
    const level = getActiveLevel();
    const model = generateReport(
      stats as Parameters<typeof generateReport>[0],
      {
        planted: mission.planted,
        photographed: [...mission.photographed],
      },
      { client: level.client, site: level.site, ref: level.ref, venue: level.venue }
    );

    // Reaching the report is a completion at any rating: log the personal
    // best and make dependent contracts available.
    if (!data?.alreadyRecorded && mission.planted && stats.exfilAtMs !== null) {
      recordCompletion(level.id, model.rating, Math.floor(stats.exfilAtMs / 1000), mission.photographed.length);
      if (pendingCampaignAward()) {
        this.scene.start('campaign', { next: 'report' });
        return;
      }
    }

    const centreX = UI_WIDTH / 2;
    const centreY = UI_HEIGHT / 2;

    // Base backdrop and the lighter "sheet of paper" panel with a thin amber border.
    this.add.rectangle(centreX, centreY, UI_WIDTH, UI_HEIGHT, PALETTE_HEX.base);
    this.add
      .rectangle(centreX, centreY, PAGE.width, PAGE.height, PALETTE_HEX.sheet)
      .setStrokeStyle(1, PALETTE_HEX.amber, 0.9);

    const left = centreX - PAGE.width / 2 + PAGE.padX;
    const pageBottom = centreY + PAGE.height / 2;
    let y = centreY - PAGE.height / 2 + PAGE.padTop;

    // The detections block has a known height, so the findings list gets
    // whatever room remains above the fixed summary slot.
    const summaryTitleY = pageBottom - SLOTS.summaryTitle;
    const detectionsHeight = 18 + model.clientDetections.length * 14 + 8;
    const findingsMaxY = summaryTitleY - 12 - detectionsHeight;

    // Page one: every object the original report draws, grouped without
    // moving anything, so the page can be swapped for page two.
    const beforeOne = new Set(this.children.list);
    y = this.drawHeader(left, y, model);
    y = this.drawFindings(left, y, model.findings, findingsMaxY);
    this.drawClientDetections(left, y, model);
    this.drawSummary(left, summaryTitleY, model);
    this.drawRatingStamp(centreX, centreY, model);
    const pageOneObjects = this.children.list.filter((o) => !beforeOne.has(o));
    this.pageOne = this.add.container(0, 0, pageOneObjects);

    // Page two: controls assessed and the signature block, shown complete.
    const rawControls: unknown = level.controls ? this.cache.json.get('controls:' + level.id) : undefined;
    const rawCameras = this.cache.json.get('cameras:' + level.id) as CameraCircuits | undefined;
    const assessed = assessControls(stats, parseControls(rawControls), rawCameras ?? { cameras: [] });
    const beforeTwo = new Set(this.children.list);
    this.drawPageTwo(assessed, model);
    const pageTwoObjects = this.children.list.filter((o) => !beforeTwo.has(o));
    this.pageTwo = this.add.container(0, 0, pageTwoObjects);

    this.buildMenu(centreX);
    this.buildFooter();
    this.showPage(0);

    this.startPrint();
    this.armSkip();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.tweens.killAll());
  }

  update(): void {
    if (this.exporting) {
      return; // the menu is hidden for the capture; it must not act either
    }
    const pad = readController(this);
    this.updatePageTurn(pad);
    this.menu.update(pad);
  }

  /**
   * Left and right (or A and D), the d-pad and the shoulder buttons turn the
   * page, but only once the reveal finished on an earlier frame, so the press
   * that skipped the reveal never also turns the page. The pad reads rising
   * edges, and its first frame only records what was already held.
   */
  private updatePageTurn(pad: Controller | undefined): void {
    const [left, right, a, d] = this.flipKeys;
    const justDown = (key: Phaser.Input.Keyboard.Key | undefined): boolean =>
      key ? Phaser.Input.Keyboard.JustDown(key) : false;
    // Evaluate all four so every JustDown is consumed this frame.
    const leftDown = justDown(left);
    const rightDown = justDown(right);
    const aDown = justDown(a);
    const dDown = justDown(d);
    const keyDir = keyFlipDirection(leftDown || aDown, rightDown || dDown);

    const now: PadFlipButtons = pad
      ? {
          dpadLeft: pad.left,
          dpadRight: pad.right,
          l1: pad.buttons[PAD_L1]?.pressed ?? false,
          r1: pad.buttons[PAD_R1]?.pressed ?? false,
        }
      : PAD_IDLE;
    const padDir = this.padPrimed ? padFlipDirection(this.prevPad, now) : 0;
    this.prevPad = now;
    this.padPrimed = true;

    const dir = keyDir !== 0 ? keyDir : padDir;
    if (dir !== 0 && canFlip(this.pageState, this.game.loop.frame, this.exporting)) {
      this.showPage(turnPage(this.pageState.page, dir));
    }
  }

  /** Shows one page and hides the other, instantly, and updates the marker. */
  private showPage(page: number): void {
    this.pageState = { ...this.pageState, page };
    this.pageOne?.setVisible(page === 0);
    this.pageTwo?.setVisible(page === 1);
    this.pageMarkerText?.setText(pageMarker(page));
  }

  /** The page marker (clickable, for mouse players) and the page-turn hint. */
  private buildFooter(): void {
    const kb = this.input.keyboard;
    this.flipKeys = kb ? ['LEFT', 'RIGHT', 'A', 'D'].map((name) => kb.addKey(name)) : [];

    this.pageMarkerText = this.add
      .text(P2.marker.x, P2.footerY, pageMarker(0), {
        fontFamily: FONTS.mono,
        fontSize: '10px',
        color: PALETTE.text,
      })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true });
    this.pageMarkerText.on('pointerdown', () => {
      if (canFlip(this.pageState, this.game.loop.frame, this.exporting)) {
        this.showPage(markerClickTarget(this.pageState.page));
      }
    });

    this.pageHint = this.add
      .text(P2.hint.x, P2.footerY, P2.hint.text, {
        fontFamily: FONTS.mono,
        fontSize: '10px',
        color: PALETTE.text,
      })
      .setOrigin(0, 0.5)
      .setAlpha(P2.hint.alpha);
  }

  /**
   * Page two: the controls assessed table on the left and the operative's
   * signature block in the right column. It is not part of the print reveal:
   * it can only be reached once the reveal is over, so it shows complete.
   */
  private drawPageTwo(assessed: AssessedControl[], model: ReportModel): void {
    const text = (x: number, y: number, copy: string, size: number, colour: string): void => {
      this.add.text(x, y, copy, { fontFamily: FONTS.mono, fontSize: `${size}px`, color: colour });
    };
    text(P2.caption.x, P2.caption.y, 'PHYSICAL SECURITY ASSESSMENT / PRIVATE AND CONFIDENTIAL', 10, PALETTE.text);
    this.add.text(P2.title.x, P2.title.y, P2.title.text, {
      fontFamily: FONTS.display,
      fontSize: '34px',
      color: PALETTE.amber,
    });

    const cols = P2.columns;
    text(cols.control, P2.headY, 'CONTROL', 11, PALETTE.amber);
    text(cols.verdict, P2.headY, 'VERDICT', 11, PALETTE.amber);
    text(cols.basis, P2.headY, 'BASIS', 11, PALETTE.amber);

    if (assessed.length === 0) {
      text(cols.control, P2.rowTopY, P2.emptyText, 11, PALETTE.text);
    }
    assessed.forEach((row, i) => {
      const y = P2.rowTopY + i * P2.rowStep;
      // Verdicts are words; amber only marks the ones the engagement used.
      const verdictColour = row.verdict === 'NOT EXERCISED' ? PALETTE.text : PALETTE.amber;
      text(cols.control, y, row.name, 11, PALETTE.text);
      text(cols.verdict, y, row.verdict, 11, verdictColour);
      text(cols.basis, y, row.basis, 11, PALETTE.text);
    });
    text(cols.control, P2.note.y, P2.note.text, 10, PALETTE.text);

    const sig = P2.signature;
    drawOperativePhoto(this, OPERATIVE.photo.report);
    this.add.text(sig.x, sig.nameY, OPERATIVE.fullName, {
      fontFamily: FONTS.display,
      fontSize: '24px',
      color: PALETTE.amber,
    });
    this.add.rectangle(sig.rule.cx, sig.rule.y, sig.rule.w, 1, PALETTE_HEX.amber, 0.4);
    const lines = [
      OPERATIVE.fullName.toUpperCase(),
      'RED TEAM CONSULTANT',
      model.header.consultant,
      `DATE: ${model.header.date}`,
    ];
    lines.forEach((line, i) => text(sig.x, sig.lineTopY + i * sig.lineStep, line, 10, PALETTE.text));
  }

  /**
   * Brings the page up line by line, in the order it was laid out, so it reads
   * as printing rather than fading. The rating stamp is deliberately not part
   * of it: it lands on top once the page is done.
   */
  private startPrint(): void {
    const targets = this.printed.filter((line) => line.active);
    this.stampTimer = this.time.delayedCall(KIOSK.print.reportMs, () => this.landStamp(false));
    if (targets.length === 0) {
      return;
    }
    for (const line of targets) {
      line.setAlpha(0);
    }
    this.printing = true;
    const step = (KIOSK.print.reportMs - KIOSK.print.lineFadeMs) / Math.max(1, targets.length - 1);
    this.printTween = this.tweens.add({
      targets,
      alpha: 1,
      duration: KIOSK.print.lineFadeMs,
      delay: this.tweens.stagger(Math.max(0, step), {}),
      onComplete: () => {
        this.printing = false;
        this.printTween = undefined;
      },
    });
  }

  /**
   * Jumps to the finished page: every line up, the stamp landed. Used by the
   * skip and by the export, so a snapshot is never half printed.
   */
  private finishReveal(): void {
    if (this.printing) {
      this.printing = false;
      this.printTween?.stop();
      this.printTween = undefined;
      for (const line of this.printed) {
        if (line.active) {
          line.setAlpha(1);
        }
      }
    }
    this.landStamp(true);
  }

  /** Any key, pad button or click completes the whole reveal on the spot. */
  private armSkip(): void {
    const finish = (): void => this.finishReveal();
    this.input.keyboard?.once('keydown', finish);
    this.input.once('padbutton', finish);
    this.input.once('pointerdown', finish);
  }

  /**
   * Drops the rating stamp on the page, the last thing to land, with the
   * document-stamp foley under it. The foley fires exactly once, whether the
   * page printed itself out or the player skipped straight to the end.
   */
  private landStamp(immediate: boolean): void {
    const group = this.stampGroup;
    if (!group) {
      return;
    }
    this.stampTimer?.remove();
    this.stampTimer = undefined;
    // The stamp is the last thing to land, so this is "reveal finished".
    this.pageState = markRevealDone(this.pageState, this.game.loop.frame);

    if (immediate) {
      // A skip or an export wants the finished page, not a stamp mid-air.
      this.tweens.killTweensOf(group);
      group.setScale(1).setRotation(STAMP_TILT).setAlpha(STAMP_ALPHA);
    } else if (!this.stampLanded) {
      group.setAlpha(STAMP_ALPHA * KIOSK.stamp.fromAlpha);
      this.tweens.add({
        targets: group,
        scale: 1,
        rotation: STAMP_TILT,
        alpha: STAMP_ALPHA,
        duration: KIOSK.stamp.durationMs,
        ease: 'Cubic.easeOut',
      });
    }

    if (!this.stampLanded) {
      this.stampLanded = true;
      this.audio.playFoley('document-stamp', 0.62);
    }
  }

  /** Draws the confidential caption, big title and the header fields. */
  private drawHeader(left: number, top: number, model: ReportModel): number {
    let y = top;
    this.mono(left, y, 'PHYSICAL SECURITY ASSESSMENT / PRIVATE AND CONFIDENTIAL', 10, PALETTE.text);
    y += 16;

    this.printed.push(
      this.add.text(left, y, 'ENGAGEMENT REPORT', {
        fontFamily: FONTS.display,
        fontSize: '34px',
        color: PALETTE.amber,
      })
    );
    y += 40;

    const { header } = model;
    this.mono(left, y, `CLIENT:     ${header.client}`, 11, PALETTE.text);
    this.mono(left + 440, y, `REF:  ${header.ref}`, 11, PALETTE.text);
    y += 15;
    this.mono(left, y, `SITE:       ${header.site}`, 11, PALETTE.text);
    this.mono(left + 440, y, `DATE: ${header.date}`, 11, PALETTE.text);
    y += 15;
    this.mono(left, y, `CONSULTANT: ${consultantByline(OPERATIVE.fullName, header.consultant)}`, 11, PALETTE.text);
    y += 22;

    return y;
  }

  /**
   * Draws the FINDINGS section. Line height tightens if there are many, and
   * the list is capped at maxY: findings that will not fit collapse into one
   * "further findings on file" line, so a kitchen-sink run stays on the page.
   */
  private drawFindings(left: number, top: number, findings: Finding[], maxY: number): number {
    let y = top;
    this.mono(left, y, 'FINDINGS', 12, PALETTE.amber);
    y += 18;

    if (findings.length === 0) {
      this.mono(left, y, 'No exploitable findings recorded this engagement.', 11, PALETTE.text);
      return y + 20;
    }

    // Reserve vertical room so findings never collide with the sections below.
    const lineGap = findings.length > 5 ? 13 : 15;
    const blockGap = findings.length > 5 ? 4 : 7;
    const overflowLineHeight = 15;

    for (let i = 0; i < findings.length; i++) {
      const finding = findings[i];
      const isSevere = finding.severity === 'CRITICAL' || finding.severity === 'HIGH';
      const label = this.mono(
        left,
        y,
        `${finding.ref}  [${finding.severity}]`,
        11,
        isSevere ? PALETTE.amber : PALETTE.text
      );

      const body = this.add.text(left + 130, y, finding.text, {
        fontFamily: FONTS.mono,
        fontSize: '11px',
        color: PALETTE.text,
        wordWrap: { width: WRAP_WIDTH },
        lineSpacing: 2,
      });
      this.printed.push(body);
      const advance = Math.max(lineGap, body.height) + blockGap;

      // Every finding but the last must also leave room for the overflow line.
      const isLast = i === findings.length - 1;
      const fits = y + advance + (isLast ? 0 : overflowLineHeight) <= maxY;
      if (!fits) {
        label.destroy();
        body.destroy();
        const remaining = findings.length - i;
        this.mono(left, y, `Plus ${remaining} further finding(s) on file with the client.`, 11, PALETTE.text);
        y += overflowLineHeight;
        break;
      }
      y += advance;
    }

    return y + 4;
  }

  /** Draws the CLIENT DETECTIONS section. Red only when something was noticed. */
  private drawClientDetections(left: number, top: number, model: ReportModel): number {
    let y = top;
    this.mono(left, y, 'CLIENT DETECTIONS', 12, PALETTE.amber);
    y += 18;

    // Red only if the client actually detected something. The "None" line is grey.
    const detected = !model.clientDetections[0]?.startsWith('None');
    const colour = detected ? PALETTE.alarm : PALETTE.text;
    for (const line of model.clientDetections) {
      this.mono(left, y, line, 11, colour);
      y += 14;
    }

    return y + 8;
  }

  /**
   * Draws the SUMMARY row and the dry closing remark beneath it, in the fixed
   * slot above the menu (see SLOTS), so the flow above can never reach it.
   */
  private drawSummary(left: number, top: number, model: ReportModel): void {
    let y = top;
    this.mono(left, y, 'SUMMARY', 12, PALETTE.amber);
    y += 18;

    const { summary } = model;
    this.mono(left, y, `TIME ON SITE:  ${summary.timeOnSite}`, 11, PALETTE.text);
    this.mono(left + 240, y, `ALERT LEVEL:  ${summary.alertLevel}`, 11, PALETTE.text);
    this.mono(left + 480, y, `PHOTOS:  ${summary.secondaries}`, 11, PALETTE.text);
    y += 20;

    this.printed.push(
      this.add.text(left, y, model.ratingRemark, {
        fontFamily: FONTS.mono,
        fontSize: '11px',
        color: PALETTE.text,
        wordWrap: { width: PAGE.width - PAGE.padX * 2 },
      })
    );
  }

  /**
   * The outcome rating as a rubber stamp across the header's empty top-right
   * corner. A fixed slot over fixed content, so however many findings the run
   * produced, the stamp can never sit on top of flowing text again. It starts
   * invisible and lands once the page has finished printing, see landStamp().
   */
  private drawRatingStamp(centreX: number, centreY: number, model: ReportModel): void {
    // Red is reserved for detection states; DETAINED is one, the rest amber.
    const detained = model.rating === 'DETAINED';
    const colour = detained ? PALETTE.alarm : PALETTE.amber;
    const tint = detained ? PALETTE_HEX.alarm : PALETTE_HEX.amber;

    const x = centreX + PAGE.width / 2 - PAGE.padX - 150;
    const y = centreY - PAGE.height / 2 + 44;

    const label = this.add
      .text(0, 0, `RATING: ${model.rating}`, {
        fontFamily: FONTS.mono,
        fontSize: '22px',
        color: colour,
      })
      .setOrigin(0.5);

    const border = this.add
      .rectangle(0, 0, label.width + 28, label.height + 14)
      .setStrokeStyle(2, tint, 0.9)
      .setFillStyle(0, 0);

    // The slight anticlockwise tilt and uneven alpha sell "stamped in a hurry".
    // It is held off the page at a touch oversized until it lands.
    this.stampGroup = this.add
      .container(x, y, [border, label])
      .setScale(KIOSK.stamp.fromScale)
      .setRotation(STAMP_TILT + KIOSK.stamp.fromRotationRad)
      .setAlpha(0);
  }

  /** The end-of-run actions, navigable on pad, keyboard and mouse alike. */
  private buildMenu(centreX: number): void {
    const top = UI_HEIGHT / 2 + PAGE.height / 2 - SLOTS.menuTop;
    const afterReveal = (action: () => void) => () => {
      if (!this.stampLanded) this.finishReveal();
      if (canFlip(this.pageState, this.game.loop.frame, this.exporting)) action();
    };
    this.menu = new MenuController(
      this,
      [
        { kind: 'action', label: '[ CHOOSE ENGAGEMENT ]', onSelect: afterReveal(() => this.contracts()) },
        { kind: 'action', label: '[ RE-RUN ENGAGEMENT ]', onSelect: afterReveal(() => this.newEngagement()) },
        { kind: 'action', label: '[ EXPORT REPORT ]', onSelect: afterReveal(() => this.exportReport()) },
        { kind: 'action', label: '[ MAIN MENU ]', onSelect: afterReveal(() => this.mainMenu()) },
      ],
      { x: centreX, top, rowHeight: 26, width: 340, labelSize: 15 }
    );
  }

  /**
   * Saves the report as a PNG for sharing: hide the menu so the page reads as
   * a clean document, snapshot the canvas, trigger a download, put the menu
   * back. No services involved; the file comes straight off the renderer.
   */
  private exportReport(): void {
    if (this.exporting) {
      return;
    }
    const ref = getActiveLevel().ref.replace(/[^A-Za-z0-9-]+/g, '');
    // The exported PNG must always show the finished page, never a half print.
    this.finishReveal();
    this.exporting = true;
    // A still-fading note from a previous export must not end up in the file.
    this.exportNote?.destroy();
    this.exportNote = undefined;
    this.menu.setVisible(false);
    // The hint is a control, not part of the document; the marker stays.
    this.pageHint?.setVisible(false);
    this.game.renderer.snapshot((image) => {
      // The snapshot lands a frame or more later. If the scene is gone by
      // then, the capture shows some other screen: do nothing with it.
      if (!this.scene.isActive()) {
        return;
      }
      this.menu.setVisible(true);
      this.pageHint?.setVisible(true);
      this.exporting = false;
      const src = (image as HTMLImageElement).src;
      if (!src) {
        return;
      }
      const link = document.createElement('a');
      link.href = src;
      link.download = exportFileName(ref, this.pageState.page);
      link.click();
      this.flashExportNote();
    });
  }

  /** A brief EXPORTED confirmation under the page, fading itself out. */
  private flashExportNote(): void {
    const note = this.add
      .text(UI_WIDTH / 2, UI_HEIGHT / 2 + PAGE.height / 2 + 11, 'REPORT EXPORTED', {
        fontFamily: FONTS.mono,
        fontSize: '11px',
        color: PALETTE.amber,
      })
      .setOrigin(0.5);
    this.exportNote = note;
    this.tweens.add({
      targets: note,
      alpha: 0,
      delay: 1400,
      duration: 600,
      onComplete: () => {
        note.destroy();
        if (this.exportNote === note) {
          this.exportNote = undefined;
        }
      },
    });
  }

  /** Re-runs the same contract from the van, chasing a better rating. */
  private newEngagement(): void {
    resetRunStats();
    resetMission(getActiveLevel().id);
    fadeToScene(this, 'building');
  }

  /** Clears the run and returns to the contract schedule. */
  private contracts(): void {
    resetRunStats();
    resetMission();
    fadeToScene(this, 'contracts');
  }

  /** Clears the run and returns to the sign-in kiosk. */
  private mainMenu(): void {
    resetRunStats();
    resetMission();
    fadeToScene(this, 'menu');
  }

  /**
   * Small helper for a left-aligned mono line, keeping create() readable.
   * Every line joins the print list so the page reveals in layout order.
   */
  private mono(
    x: number,
    y: number,
    text: string,
    size: number,
    colour: string
  ): Phaser.GameObjects.Text {
    const line = this.add.text(x, y, text, {
      fontFamily: FONTS.mono,
      fontSize: `${size}px`,
      color: colour,
    });
    this.printed.push(line);
    return line;
  }
}
