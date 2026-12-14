import { readController, type Controller } from '../input/controller';
import { coinResponse } from '../systems/coin';
import { actionFor } from '../systems/missionGoals';
import { objectiveBearing } from '../systems/survey';
import Phaser from 'phaser';
import {
  AudioManager,
  setAudioGameplayPaused,
  setAudioMasterVolume,
  setAudioMuted,
} from '../audio/AudioManager';
import { zoneAt } from '../audio/zoneAt';
import { createStepVelocity, sampleStepVelocity } from '../systems/physicsVelocity';
import { BadgeAttemptEdges } from '../audio/foleyPolicy';
import { ART } from '../config/art';
import { CHARACTER_GAIT } from '../config/characters';
import { CAMERAS } from '../config/cameras';
import { DETECTION } from '../config/detection';
import { HIJACK } from '../config/hijack';
import { HUD } from '../config/hud';
import { INPUT } from '../config/input';
import { READABILITY } from '../config/readability';
import { NoiseRings } from '../systems/NoiseRings';
import { JUICE } from '../config/juice';
import { LIGHTING } from '../config/lighting';
import { MOVEMENT } from '../config/movement';
import { PALETTE_HEX } from '../config/palette';
import { THROW } from '../config/throw';
import { IMAGE_ASSETS } from '../config/tiles';
import { NOISE_RING_TINT } from '../config/zones';
import { InsideRelease } from '../systems/insideRelease';
import { Door } from '../entities/Door';
import type { Guard, GuardState } from '../entities/Guard';
import { Player } from '../entities/Player';
import { Staff, type StaffDef } from '../entities/Staff';
import type { KeyboardKeys } from '../input/KeyboardInput';
import { MovementController } from '../input/MovementController';
import { getActiveLevel, type LevelDef } from '../state/levels';
import { getSettings } from '../state/settings';
import {
  CameraSystem,
  type CamerasData,
  type ConsoleDef,
  type FeedInfo,
  type FreezeResult,
} from '../systems/CameraSystem';
import { AmbientParticles } from '../systems/AmbientParticles';
import { padInputTimeAtStart, pointerIsLive, pointerLookAhead } from '../systems/cameraLookAhead';
import type { FeedTreatment } from '../systems/FeedTreatment';
import { guardCrossing, returnToSite } from '../systems/guardReturn';
import { GuardAwareness } from '../systems/GuardAwareness';
import { GuardRoster, type GuardDef } from '../systems/GuardRoster';
import { LightBakeCache } from '../systems/LightBakeCache';
import { LightModel } from '../systems/LightModel';
import { LightingRenderer } from '../systems/LightingRenderer';
import { addRackGlows } from '../systems/rackGlows';
import { SurfaceLight } from '../systems/surfaceLight';
import { NavGrid } from '../systems/NavGrid';
import type { Rect } from '../systems/occlusion';
import { furnitureBounds } from '../world/footprints';
import type { PickupPoint, WallRect, ZoneRect } from '../world/BuildingMap';
import {
  getMission,
  raiseAlert,
  decayAlert,
  lockdownRemainingMs,
  touchAlert,
  setCheckpoint,
  useHijackCharge,
  wearDisguise,
  blowDisguise,
} from '../state/mission';
import {
  getRunStats,
  recordAlertLevel,
  recordBreakerThrown,
  recordCameraCover,
  recordDetain,
  recordDisguiseBlown,
  recordDisguiseWorn,
  recordExfil,
  recordFeedFrozen,
  recordIngress,
  recordSpotted,
  type IngressRoute,
} from '../state/runStats';
import { ArrivalPractice } from '../systems/ArrivalPractice';
import { ObjectiveSystem } from '../systems/ObjectiveSystem';
import { ThrowController } from '../systems/ThrowController';
import type { AlertBanner } from '../ui/AlertBanner';
import type { FieldHud, HudFrame } from '../ui/FieldHud';
import type { ScreenEdgeMarkers } from '../ui/ScreenEdgeMarkers';
import { fadeIn, fadeOutThen, fadeToScene } from '../ui/transitions';
import { shakeIntensityFor } from '../ui/cameraShake';
import { refreshTextResolution, sideSpace, uiZoomOf } from '../ui/uiCamera';
import type { HintSystem } from '../systems/HintSystem';
import { BuildingMap } from '../world/BuildingMap';
import { WorldRenderer } from '../world/WorldRenderer';
import { getRenderedManifest, queueRenderedAssets } from '../world/renderedLoader';
import { decorationAngle, decorationScale, resolveDecoration } from '../world/decorationSource';
import type { DecorationPoint } from '../world/mapPresentation';
import { drawWetSheen } from '../world/wetSurface';
import type { FieldOverlayScene } from './FieldOverlayScene';

/** How close authorised staff must be to a badge door to open it. */
const STAFF_BADGE_DISTANCE = 75;

/** How close a staff member counts as bumping the player (cancels a hold). */
const STAFF_BUMP_DISTANCE = 26;

/** The building alert level names, indexed by level. */
const SITE_LABELS = ['CALM', 'CAUTIOUS', 'LOCKDOWN'] as const;

interface GuardsData {
  guards: GuardDef[];
}
interface StaffData {
  staff: StaffDef[];
}

/**
 * The gameplay scene. The player at the van, every guard in the level's
 * guards.json on their rounds, staff on theirs, and three gated ways in: a
 * badge gate you tailgate, a timed smokers' door and a timed loading-dock
 * shutter. The player can throw coins to distract guards, and running
 * footsteps make noise the guards hear.
 */
export class BuildingScene extends Phaser.Scene {
  private player!: Player;
  private controller!: MovementController;
  private hud!: FieldHud;
  private world!: WorldRenderer;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private keys?: KeyboardKeys;
  /** Every guard on site. Phase 21: as many as the data lists, not one. */
  private guards!: GuardRoster;
  /** What each guard is thinking, drawn over their head. */
  private awareness!: GuardAwareness;
  private doors: Door[] = [];
  private staff: Staff[] = [];
  private throwController!: ThrowController;
  private objectives!: ObjectiveSystem;
  private practice?: ArrivalPractice;
  private cameraSystem!: CameraSystem;
  private lightModel!: LightModel;
  /** Each static light baked with its wall shadows, for the veil to draw. */
  private bakeCache!: LightBakeCache;
  private lightingRenderer!: LightingRenderer;
  /** Dust, steam, haze and rain. Kept so update can follow SCREEN EFFECTS for the rain. */
  private ambient!: AmbientParticles;
  private feedTreatment!: FeedTreatment;
  private audio!: AudioManager;
  private mapZones: ZoneRect[] = [];
  private obstacles: WallRect[] = [];
  private mapWalls: WallRect[] = [];
  /**
   * What stops the guards' torch beams on screen: the walls plus the doors
   * that were closed on the last normal frame. Doors do not move while the
   * game is frozen, so a frozen frame or a resize reuses the last list.
   */
  private beamOccluders: readonly Rect[] = [];
  /** The walkable map guards path across. Rebuilt with the level on every restart. */
  private navGrid!: NavGrid;
  private followOffset = new Phaser.Math.Vector2(0, 0);
  /** The eased lean toward the mouse or right stick, added to the travel look-ahead. */
  private pointerOffset = new Phaser.Math.Vector2(0, 0);
  private fieldNote = { line: '', until: 0 };
  private promptText!: Phaser.GameObjects.Text;
  private guardDebug!: Phaser.GameObjects.Graphics;
  private guardDebugOn = false;
  private lightingHidden = false;
  private detained = false;
  private retryArmed = false;
  private retryAfter = 0;
  private retryKey?: Phaser.Input.Keyboard.Key;
  private missionOver = false;
  private appliedAlertLevel = -1;
  private closingRounds = false;
  private playerWasOutside = true;
  private gridKey?: Phaser.Input.Keyboard.Key;
  private guardDebugKey?: Phaser.Input.Keyboard.Key;
  private lightingKey?: Phaser.Input.Keyboard.Key;
  private surfaceKey?: Phaser.Input.Keyboard.Key;
  private surfaceLight?: SurfaceLight;
  private surfaceLightOn = false;
  private interactKey?: Phaser.Input.Keyboard.Key;
  private pauseKey?: Phaser.Input.Keyboard.Key;
  /** Last frame's pad A state, so the breaker sees a fresh press not a hold. */
  private padInteractWasDown = false;
  private blockHeldInteract = false;
  /** Last frame's pad Start state, so pause fires on a fresh press not a hold. */
  private padStartWasDown = false;
  /**
   * When the pad last showed any input, in ms on the page clock that also
   * stamps the mouse's move time, or 0 if it never has. A mouse that has not
   * moved since then is treated as parked and leans nothing. Unlike the other
   * per-life fields it is not reset on a restart (see create).
   */
  private lastPadInputTimeMs = 0;
  /** The contract being played, pinned in init before any loading happens. */
  private level!: LevelDef;
  /** The security office console, if this level has one. */
  private consoleDef?: ConsoleDef;
  /** Names of zones flagged restricted in Tiled: no hi-vis excuse inside. */
  private restrictedZoneNames = new Set<string>();
  /** Names of zones flagged exterior in Tiled: the outdoors, for ingress. */
  private exteriorZoneNames = new Set<string>();
  /** Hi-vis pickups still on the floor, with their greybox marker objects. */
  private hivisPickups: { x: number; y: number; objects: Phaser.GameObjects.GameObject[] }[] = [];
  /** True while the CCTV multiplexer overlay is open. */
  private consoleOpen = false;
  /**
   * Ignore pause presses until this time. Set when the console closes, because
   * the Escape that exits the multiplexer must not also open the pause badge.
   */
  private pauseSwallowUntil = 0;
  private readonly doorAudioState = new Map<string, boolean>();
  private readonly badgeAttemptEdges = new BadgeAttemptEdges();
  /** The doorway the player most recently stood in, naming the checkpoint. */
  private lastDoorId: string | null = null;
  /** The last camera ping, so the DETAINED banner can name the tip-off. */
  private lastCameraCue: { id: string; atMs: number } | null = null;
  /** Screen-border markers: agitated off-screen guards and the objective. */
  private edgeMarkers!: ScreenEdgeMarkers;
  /** The site-alert banner that announces a change of alert level. */
  private alertBanner!: AlertBanner;
  /** The visual ear: rings at guard footfalls within hearing range. */
  private noiseRings!: NoiseRings;
  /** The player's own steady noise ring. */
  private playerRing!: Phaser.GameObjects.Graphics;
  /** Footstep cadence for the player's noise ripples, ms accumulated. */
  private playerStepPhase = 0;
  /** How fast the player really moved, for audio and the noise ring (ruling W-2). */
  private playerActualVelocity = createStepVelocity();
  /** First-run consultant notes at points of interest, once per profile. */
  private hintSystem!: HintSystem;
  /** The secondary camera rendering the live feed inside the multiplexer. */
  private feedCam?: Phaser.Cameras.Scene2D.Camera;
  /**
   * The field overlay scene drawn over this one, which owns every screen-fixed
   * object: the HUD, prompt, alert banner, hints, edge markers and feed
   * treatment. It hands them over in attachOverlay; until then update waits.
   */
  private overlay!: FieldOverlayScene;
  private overlayReady = false;

  constructor() {
    super('building');
  }

  /** Runs before preload on every start and restart: pin the active contract. */
  init(): void {
    this.level = getActiveLevel();
  }

  // Cache keys are namespaced by level id so two contracts never collide.
  private get mapKey(): string {
    return `map:${this.level.id}`;
  }
  private get guardDataKey(): string {
    return `guards:${this.level.id}`;
  }
  private get staffDataKey(): string {
    return `staff:${this.level.id}`;
  }
  private get cameraDataKey(): string {
    return `cameras:${this.level.id}`;
  }

  preload(): void {
    this.load.tilemapTiledJSON(this.mapKey, this.level.map);
    this.load.json(this.guardDataKey, this.level.guards);
    this.load.json(this.staffDataKey, this.level.staff);
    this.load.json(this.cameraDataKey, this.level.cameras);
    for (const [key, path] of Object.entries(IMAGE_ASSETS)) {
      this.load.image(key, path);
    }
    // The CCTV prop art. It lives with the camera tuning rather than in the
    // tile manifest because Camera.ts owns it, not the map's props layer.
    this.load.image(CAMERAS.art.housingKey, CAMERAS.art.housingPath);
    this.load.image(CAMERAS.art.lensKey, CAMERAS.art.lensPath);
    // Phase 24: this site's rendered art, queued from the render manifest. On a
    // restart every key already exists, so nothing is fetched again.
    queueRenderedAssets(this, {
      levelId: this.level.id,
      staffDataKey: this.staffDataKey,
      withNormals: import.meta.env.DEV || LIGHTING.surfaceLight.shipToPlayers,
    });
  }

  create(): void {
    // Zoom the world camera before anything makes text, so door labels, guard
    // glyphs and floor labels are drawn at the zoom they are shown at.
    this.fitWorldCamera();
    this.fieldNote = { line: '', until: 0 };
    this.detained = false;
    this.missionOver = false;
    this.appliedAlertLevel = -1;
    this.closingRounds = false;
    this.doors = [];
    this.staff = [];
    this.followOffset.set(0, 0);
    this.pointerOffset.set(0, 0);
    // Deliberately not reset to 0: the mouse's move time survives a restart, so
    // a reset would let a parked cursor lean a pad player's view again after
    // every detain. A connected pad counts as just used.
    this.lastPadInputTimeMs = padInputTimeAtStart({
      previousMs: this.lastPadInputTimeMs,
      padConnected: !!readController(this),
      nowMs: window.performance.now(),
    });
    // The scene instance persists across restart(), so every per-life field
    // must reset here. A camera cue from the previous life must not be blamed
    // on the next banner.
    this.lastCameraCue = null;
    this.lastDoorId = null;
    this.playerStepPhase = 0;
    this.playerActualVelocity = createStepVelocity();
    // The HUD belongs to the overlay scene launched at the end of create;
    // update holds off until the overlay has handed its objects over.
    this.overlayReady = false;

    const map = new BuildingMap(this, this.mapKey);
    this.mapZones = map.zones;
    const camerasData = this.cache.json.get(this.cameraDataKey) as CamerasData | undefined;
    const furniture = furnitureBounds(map.props, camerasData?.console);
    this.obstacles = [...map.walls, ...furniture];
    this.mapWalls = map.walls;
    // The first frame's beams need something to stop at before any door is read.
    this.beamOccluders = map.walls;
    // Phase 20 playtest fix: guards need a real map to walk, not a straight line
    // at whatever they are chasing. Built once here from the wall data, before
    // anything that navigates exists.
    this.navGrid = new NavGrid(map.widthInPixels, map.heightInPixels, this.obstacles);
    this.world = new WorldRenderer(this, map, this.level.id);
    this.lightModel = new LightModel(map.zones, map.lights, map.walls);
    // The light the player sees stops at the same walls and shut doors. Its
    // textures are freed on SHUTDOWN, so a detain restart bakes afresh and
    // nothing leaks.
    this.bakeCache = new LightBakeCache(this, this.lightModel.sources, map.walls, map.doors);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.bakeCache.destroy());
    // Wet tarmac wherever a lamp's light reaches the outdoor ground.
    if (this.level.weather === 'rain') drawWetSheen(this, map.zones, this.lightModel.sources);
    // LED glows on the server racks, above the darkness so they shine in the dark.
    addRackGlows(this, this.lightModel.sources);

    // A detain restarts here: resume from the last checkpoint if there is one.
    // Checkpoints are always indoors, so a checkpoint start begins inside. A
    // checkpoint from a different contract never applies.
    const mission = getMission();
    const checkpoint = mission.levelId === this.level.id ? mission.checkpoint : null;
    this.playerWasOutside = !checkpoint;
    const startX = checkpoint?.x ?? map.spawn.x;
    const startY = checkpoint?.y ?? map.spawn.y;
    this.player = new Player(this, startX, startY);
    this.buildWalls();
    this.spawnGuards(map);
    this.spawnDoors(map);
    this.spawnStaff();
    this.wireDoorColliders();
    this.practice = this.level.practiceSign
      ? new ArrivalPractice(this, this.level.id, this.level.practiceSign, !!checkpoint) : undefined;
    const van = map.walls.find(wall => wall.name === 'van');
    this.objectives = new ObjectiveSystem(this, map.objectives, van ?? map.spawn, this.level.requiredPhotos);
    this.cameraSystem = new CameraSystem(this, map.walls, camerasData);
    this.consoleOpen = false;
    this.feedCam = undefined;
    this.consoleDef = camerasData?.console;
    if (this.consoleDef) {
      this.drawConsoleMarker(this.consoleDef);
    }
    this.restrictedZoneNames = new Set(
      map.zones.filter((zone) => zone.restricted).map((zone) => zone.name)
    );
    this.exteriorZoneNames = new Set(
      map.zones.filter((zone) => zone.exterior).map((zone) => zone.name)
    );
    this.spawnHivisPickups(map);
    // Atmosphere: dust in the pool lights, steam and haze from the map data,
    // and rain over the exterior zones (switched by SCREEN EFFECTS in update).
    this.ambient = new AmbientParticles(this, map.lights, map.effects, map.zones, this.level.weather);

    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.cameras.main.startFollow(
      this.player.sprite,
      true,
      MOVEMENT.camera.lerp,
      MOVEMENT.camera.lerp
    );
    this.cameras.main.setDeadzone(JUICE.camera.deadzoneW, JUICE.camera.deadzoneH);

    this.keys = this.buildKeyboard();
    this.controller = new MovementController(this.player);
    this.guardDebug = this.add.graphics().setDepth(50);
    this.playerRing = this.add.graphics().setDepth(30);
    this.noiseRings = new NoiseRings(this);
    this.awareness = new GuardAwareness(this);
    this.throwController = new ThrowController(
      this,
      (x, y, practice) => this.onNoise(x, y, practice),
      checkpoint?.bolts,
      () => this.audio.playFoley('bolt-throw', 0.13),
      (x, y) => this.playWorldFoley('metal-impact', x, y, 600)
    );
    this.refreshDisguiseCast();

    // Lighting and audio. The renderer draws last each frame; audio arms its
    // autoplay unlock on the first input and makes no sound before that.
    this.lightingRenderer = new LightingRenderer(this, this.bakeCache);
    this.audio = new AudioManager();
    setAudioGameplayPaused(false);
    this.audio.init(this);
    this.audio.unlockAudio();
    // Apply the saved audio preferences to the shared mix. Safe before unlock:
    // the values are stored and take effect when the graph is first built.
    setAudioMasterVolume(getSettings().masterVolume);
    setAudioMuted(getSettings().muted);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.audio.suspendForRestart());

    // Debug toggles, dev builds only: production players get no grid, guard
    // internals or lighting-off cheats. Edge-triggered keys so nothing stacks
    // up on scene.restart.
    if (import.meta.env.DEV) {
      this.gridKey = this.input.keyboard?.addKey('G');
      this.guardDebugKey = this.input.keyboard?.addKey('H');
      this.lightingKey = this.input.keyboard?.addKey('L');
      // K: Light2D surface lighting, to measure its frame cost (Phase 23 spike).
      this.surfaceKey = this.input.keyboard?.addKey('K');
      this.surfaceLight = new SurfaceLight(this, this.lightModel.sources, [
        ...this.world.litObjects,
        ...this.staff.map(member => member.sprite),
        this.player.sprite,
        ...this.guards.guards.map((guard) => guard.sprite),
      ]);
      this.surfaceLightOn = false;
    }
    this.interactKey = this.input.keyboard?.addKey('E');
    this.pauseKey = this.input.keyboard?.addKey('ESC');
    this.retryKey = this.input.keyboard?.addKey('ENTER');

    if (import.meta.env.DEV) {
      const dev = this as unknown as {
        __lightModel: LightModel;
        __cameras: CameraSystem;
        __audio: AudioManager;
        __guards: GuardRoster;
        __fillMultiplierAt: (x: number, y: number) => number;
      };
      dev.__lightModel = this.lightModel;
      dev.__cameras = this.cameraSystem;
      dev.__audio = this.audio;
      dev.__guards = this.guards;
      dev.__fillMultiplierAt = (x, y) =>
        Phaser.Math.Linear(LIGHTING.concealmentFloor, 1, this.lightModel.computeLightAt(x, y));
    }

    // Every arrival on site, first start or detain restart, comes up from black.
    fadeIn(this);

    // The canvas can change size at any time, even while paused (the scale
    // manager belongs to the whole game), so the world camera, the veil and
    // any live CCTV feed re-fit whenever it does.
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onCanvasResize, this);
    // Pausing the building pauses the overlay with it, so the overlay's own
    // tweens (an alert banner, a hint easing in) hold still behind the pause
    // badge instead of playing out unseen. A paused scene still draws, so the
    // HUD stays on screen.
    const pauseOverlay = (): void => {
      if (this.scene.isActive('fieldOverlay')) {
        this.scene.pause('fieldOverlay');
      }
    };
    const resumeOverlay = (): void => {
      // Resuming at a console must not count as using it. Also consume
      // Start if a controller resumed a keyboard-initiated pause.
      const pad = readController(this);
      this.padStartWasDown = !!pad?.buttons[9]?.pressed;
      this.padInteractWasDown = this.blockHeldInteract = !!pad?.A;
      this.throwController.discardQueued(pad);
      if (this.scene.isPaused('fieldOverlay')) {
        this.scene.resume('fieldOverlay');
      }
    };
    this.events.on(Phaser.Scenes.Events.PAUSE, pauseOverlay);
    this.events.on(Phaser.Scenes.Events.RESUME, resumeOverlay);
    // Leaving the building, by detain restart, exfil or quit, takes the
    // overlay with it, paused or not; the next create launches a fresh one.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onCanvasResize, this);
      this.events.off(Phaser.Scenes.Events.PAUSE, pauseOverlay);
      this.events.off(Phaser.Scenes.Events.RESUME, resumeOverlay);
      this.overlayReady = false;
      this.scene.stop('fieldOverlay');
    });
    // Everything fixed to the screen lives in the overlay scene on top, so the
    // world camera can zoom under it. The overlay calls attachOverlay back.
    this.scene.launch('fieldOverlay', { levelId: this.level.id, hints: this.level.hints ?? [] });
  }

  /**
   * Called by the field overlay once its objects exist. The building keeps
   * driving them from update, exactly as when they lived in this scene.
   */
  attachOverlay(overlay: FieldOverlayScene): void {
    this.overlay = overlay;
    this.hud = overlay.hud;
    this.promptText = overlay.promptText;
    this.alertBanner = overlay.alertBanner;
    this.hintSystem = overlay.hintSystem;
    this.edgeMarkers = overlay.edgeMarkers;
    this.feedTreatment = overlay.feedTreatment;
    this.overlayReady = true;
  }

  /** Zooms the world camera so the building fills the canvas at the tuned closeness. */
  private fitWorldCamera(): void {
    this.cameras.main.setZoom(uiZoomOf(this) * JUICE.camera.worldZoom);
  }

  /** The canvas changed size: re-fit the world camera, the veil and any live feed. */
  private onCanvasResize(): void {
    // Phaser resizes the camera but keeps its scroll, which would throw the
    // view off the player by half the size change. Hold the centre instead,
    // then redraw the veil around that same centre.
    const main = this.cameras.main;
    const { x: centreX, y: centreY } = main.midPoint;
    this.fitWorldCamera();
    main.centerOn(centreX, centreY);
    this.lightingRenderer.resize();
    // Door labels, guard glyphs and barks and floor labels are text in the world,
    // so re-sharpen them at the new world zoom (the menu scenes do this in
    // fitUiCamera).
    refreshTextResolution(this);
    if (this.feedCam) {
      // Keep the same spot centred: the viewport changes size around it.
      const { x, y } = this.feedCam.midPoint;
      this.fitFeedView(this.feedCam);
      this.feedCam.centerOn(x, y);
    }
  }

  update(_time: number, delta: number): void {
    if (!this.overlayReady) {
      return; // the HUD scene is still starting; it attaches within a frame
    }
    // Rain is motion, so it follows SCREEN EFFECTS, even on frozen frames.
    this.ambient.setWeatherEnabled(getSettings().screenEffects);
    // So do the dust motes, kettle steam and rack haze.
    this.ambient.setAtmosphereEnabled(getSettings().screenEffects);
    if (this.gridKey && Phaser.Input.Keyboard.JustDown(this.gridKey)) {
      this.world.toggleGrid();
    }
    if (this.guardDebugKey && Phaser.Input.Keyboard.JustDown(this.guardDebugKey)) {
      this.guardDebugOn = !this.guardDebugOn;
      if (!this.guardDebugOn) {
        this.guardDebug.clear();
      }
    }
    if (this.lightingKey && Phaser.Input.Keyboard.JustDown(this.lightingKey)) {
      this.lightingHidden = !this.lightingHidden;
      this.lightingRenderer.setVisible(!this.lightingHidden);
    }
    if (this.surfaceKey && Phaser.Input.Keyboard.JustDown(this.surfaceKey)) {
      this.surfaceLightOn = !this.surfaceLightOn;
    }
    this.surfaceLight?.setEnabled(this.surfaceLightOn && getSettings().screenEffects && this.sys.renderer.type === Phaser.WEBGL);

    const pad = readController(this);
    // Note when the pad was last used, so a parked mouse stops leaning the view
    // for a pad player. Phaser stamps the mouse's move time from the DOM event's
    // timeStamp, which is the same clock as performance.now().
    if (pad && this.padShowsInput(pad)) {
      this.lastPadInputTimeMs = window.performance.now();
    }

    // Pause on Escape or the pad Start button. Read the edge every frame so the
    // held state never goes stale, but only act when actually in play. While
    // the console is open, Escape and B belong to the multiplexer instead, and
    // for a beat after it closes the same press must not reopen as pause.
    const wantsPause = this.pausePressed(pad) && this.time.now >= this.pauseSwallowUntil;
    if (wantsPause && !this.detained && !this.missionOver && !this.consoleOpen) {
      this.openPause();
      return;
    }

    if (this.detained || this.missionOver) {
      if (this.detained && !this.missionOver) {
        const held = pad?.A || this.retryKey?.isDown || this.input.activePointer.isDown;
        if (!held) this.retryArmed = true;
        else if (this.retryArmed && this.time.now >= this.retryAfter) {
          this.missionOver = true;
          fadeOutThen(this, () => this.scene.restart());
        }
      }
      // Frozen during the DETAINED flash or the handover to the report. The
      // camera's follow still eases on, and the veil is pinned to the world,
      // so it keeps being laid over the view.
      this.drawVeil();
      return;
    }

    const now = this.time.now;
    // Read the interact edge exactly once per frame (it latches key and pad state).
    const interactPressed = this.isInteractJustPressed(pad);
    // At the console the player stands still, but the world keeps moving: that
    // is the whole point of watching the feeds.
    const intent = this.consoleOpen
      ? this.controller.update(undefined, undefined)
      : this.controller.update(pad, this.keys);
    // Arcade Physics has already completed this frame's movement. Read how
    // fast the player really moved (every step and wall push included, held
    // over frames with no physics step) before applyMotion writes the next
    // requested velocity. Audio and the noise ring only (ruling W-2).
    const world = this.physics.world;
    const playerActualVelocity = sampleStepVelocity(
      this.playerActualVelocity,
      this.player.body,
      world.stepsLastFrame,
      1 / world.fps
    );
    this.player.applyMotion(intent, delta);
    this.updateLookAhead(intent.direction, pad);

    this.updateAlertLevel(now);
    // Lockdown slams the console session shut mid-use.
    if (this.consoleOpen && getMission().alertLevel >= HIJACK.lockoutAlertLevel) {
      this.closeConsole('denied');
    }
    for (const door of this.doors) {
      door.release?.update(now, this.player, getMission().planted, interactPressed && !this.consoleOpen);
    }
    this.updateDoorsAndStaff(now, delta);
    this.world.brushChairs(this.player.x, this.player.y, delta, getSettings().screenEffects);
    this.trackIngressAndCheckpoint();
    this.hearFootsteps();

    // Shared occluder set for the guards, cameras and audio this frame.
    const closedDoors = this.doors.filter((d) => !d.isOpen).map((d) => d.rect);
    this.lightModel.setClosedDoors(closedDoors);
    this.bakeCache.setClosedDoors(closedDoors, now);
    this.beamOccluders = [...this.mapWalls, ...closedDoors];

    // Every guard's sightline lights where it looks; darkness elsewhere is
    // cover, so sample the light at the player and feed it into perception.
    // Each guard reads its own real velocity at the start of Guard.update,
    // before it writes the next requested velocity.
    const nearest = this.guards.nearestTo(this.player.x, this.player.y);
    this.lightModel.setGuardTorches(this.guards.torches());
    const lightAtPlayer = this.lightModel.computeLightAt(this.player.x, this.player.y);
    const disguised = this.isDisguisePlausible();
    const rosterTick = this.guards.update(now, delta, guard => ({
      returnPoint: returnToSite(guard, this.mapZones, this.doors, getMission().alertLevel >= 2),
      playerX: this.player.x,
      playerY: this.player.y,
      playerSpeed: intent.speed,
      footstepRadius: this.player.noiseRadius,
      closedDoors,
      lightLevel: lightAtPlayer,
      disguised,
    }));
    if (rosterTick.spottedNow) {
      recordSpotted();
    }
    if (rosterTick.caughtBy) {
      this.detain();
      return;
    }
    this.witnessTailgate();
    this.updateRadio(now);

    // Cameras run after the guards so a curious ping targets their fresh state
    // and a camera-driven alert lands in the same escalation slot as the radio.
    const camTick = this.cameraSystem.update(
      now,
      delta,
      this.player.x,
      this.player.y,
      closedDoors,
      this.consoleOpen ? false : interactPressed
    );
    for (const id of camTick.playerInViewIds) recordCameraCover(id, 'crossed');
    for (const p of camTick.investigatePoints) recordCameraCover(p.id, 'noticed');
    for (const p of camTick.alarmPoints) recordCameraCover(p.id, 'noticed');
    for (const p of camTick.investigatePoints) {
      // The nearest unit answers the camera's call; the rest keep their rounds.
      this.guards.dispatchNearest(p.investigateX, p.investigateY);
      this.lastCameraCue = { id: p.id, atMs: now };
      this.offerSecurityCue('camera-ping', now, p.sourceX, p.sourceY, closedDoors);
    }
    if (camTick.raisedAlert) {
      const level = raiseAlert(now);
      recordAlertLevel(level);
      this.triggerAlarmShake();
      const alarm = camTick.alarmPoints[0];
      if (alarm) this.offerSecurityCue('camera-alarm', now, alarm.x, alarm.y, closedDoors);
    }

    if (camTick.breakerPoint && camTick.breakerTrippedNow) {
      recordBreakerThrown();
      this.playWorldFoley('breaker-trip', camTick.breakerPoint.x, camTick.breakerPoint.y, 600);
    }
    if (camTick.breakerPoint && camTick.cameraPowerReturnedNow) {
      this.playWorldFoley('camera-return', camTick.breakerPoint.x, camTick.breakerPoint.y, 600);
    }

    if (this.practice?.active && !this.playerWasOutside) this.practice.finish();
    const objTick = this.objectives.update({
      walls: this.beamOccluders,
      practiceTarget: this.practice?.update(this.player.x, this.player.y, !!pad?.X, this.player.noiseRadius),
      now,
      dtMs: delta,
      playerX: this.player.x,
      playerY: this.player.y,
      interactHeld: this.consoleOpen ? false : this.isInteractHeld(pad),
      playerMoving: intent.speed !== 'idle',
      seenByGuard: this.guards.anyCanSeePlayer(),
      bumped: this.isBumped(),
    });
    if (objTick.practiceNow) {
      this.practice?.photoTaken();
      this.audio.playPhotographCue();
    }
    if (objTick.actionNow) {
      const { kind, id } = objTick.actionNow;
      if (kind === 'scan') this.audio.playConsoleCue('freeze');
      else this.playWorldFoley('plant-complete', this.player.x, this.player.y, 500);
      const next = this.objectives.guidance(this.player).target;
      const notice = this.level.closingNotice ?? 'RETURN TO THE CAR PARK.';
      const line = kind === 'plant'
        ? 'PROBE IN. ' + (next?.kind === 'photo' ? 'PHOTOGRAPH THE OFFICE SCREEN OR PASSWORD NOTE.' : notice)
        : kind === 'collect' ? 'PARCEL COLLECTED. TAKE IT TO BAY 02 IN DISPATCH.'
          : next?.kind === 'scan' ? id.toUpperCase() + ' SAVED. NOW SCAN ' + next.id.toUpperCase() + '.' : notice;
      this.fieldNote = { line, until: now + 4200 };
      if (objTick.plantedNow) {
        setCheckpoint({
          x: this.player.x,
          y: this.player.y,
          bolts: this.throwController.remaining,
          label: kind === 'plant' ? 'RACK 4' : id.toUpperCase(),
        });
      }
    }
    if (objTick.photographedNow) {
      this.audio.playPhotographCue();
      this.fieldNote = {
        line: this.level.photoNotes?.[objTick.photographedNow] ?? 'PHOTO SAVED.',
        until: now + 3200,
      };
    }
    if (objTick.exfilNow) {
      this.missionOver = true;
      recordExfil();
      fadeToScene(this, 'report');
      return;
    }
    // The objective prompt wins, then the console, then a pickup, then the
    // breaker. The multiplexer overlay owns the screen while it is open.
    // The NOC desk and console ranges overlap. Honour the visible photo prompt.
    const consoleLine = objTick.prompt ? null : this.updateConsole(interactPressed, now);
    const pickupLine = this.consoleOpen ? null : this.updateHivisPickups(interactPressed);
    const exitPrompt = this.doors.find(door => door.release?.prompt)?.release?.prompt;
    this.promptText.setText(
      this.consoleOpen ? '' : (objTick.prompt ?? (this.practice?.active ? this.practice.prompt : null) ??
        exitPrompt ?? consoleLine ?? pickupLine ?? camTick.prompt ?? (now < this.fieldNote.until ? this.fieldNote.line : ''))
    );
    this.promptText.setScale(getSettings().hudScale).setVisible(!!this.promptText.text);

    if (this.consoleOpen) {
      // Clicks made on the multiplexer belong to the multiplexer: drop them,
      // or the first frame after it closes would throw a bolt at the cursor.
      this.throwController.discardQueued(pad);
    } else {
      const thrown = this.throwController.update(this, delta, this.player.x, this.player.y, pad,
        intent.direction, [...this.obstacles, ...closedDoors], this.practice?.active);
      if (thrown && this.practice?.active && this.practice.step === 'coin') {
        this.practice.finish();
        this.fieldNote = { line: 'PRACTICE COMPLETE. REAL COINS DRAW GUARDS TO THE SOUND.', until: now + 4000 };
      }
    }

    this.audio.update({
      nowMs: now,
      player: {
        x: this.player.x,
        y: this.player.y,
        velocityX: playerActualVelocity.x,
        velocityY: playerActualVelocity.y,
      },
      // The audio follows whichever guard is nearest: their footsteps through
      // the walls and their radio are the ones the player can actually hear.
      guard: nearest
        ? {
            id: nearest.id,
            x: nearest.x,
            y: nearest.y,
            velocityX: nearest.actualVelocityX,
            velocityY: nearest.actualVelocityY,
            state: nearest.state,
          }
        : null,
      playerSpeed: intent.speed,
      zones: this.mapZones,
      walls: this.mapWalls,
      closedDoorRects: closedDoors,
      alertLevel: getMission().alertLevel,
      venueAudio: this.level.audio,
      raining: this.level.weather === 'rain',
    });

    this.edgeMarkers.update(
      this.cameras.main,
      uiZoomOf(this),
      this.player.x,
      this.player.y,
      this.guards.guards
    );
    this.updateNoiseRings(now, delta, intent.speed, playerActualVelocity);
    this.awareness.update(now, this.guards.guards, this.player, (guard) => this.radioProgress(guard, now));
    this.hintSystem.update(now, this.player.x, this.player.y,
      !!this.practice?.active || this.consoleOpen || getMission().planted || now < this.fieldNote.until);

    this.hud.update(this.buildHudFrame(now, intent.speed, lightAtPlayer, nearest));
    this.drawGuardDebug();

    // Lighting draws last so it reflects this frame's final positions, then the
    // feed treatment tints the finished picture and carries the alert level.
    this.drawVeil();
    this.feedTreatment.update(now, delta, getMission().alertLevel);
  }

  /** Redraws the lighting veil over the world camera's current view. */
  private drawVeil(): void {
    this.lightingRenderer.update(
      this.cameras.main,
      this.player,
      this.guards.guards,
      this.beamOccluders
    );
  }

  /**
   * Eases the camera to lead the player's travel a touch, for comfort, and to
   * lean toward the mouse or right stick. The two are separate eased offsets
   * that add together. The lean is switched off by the SCREEN EFFECTS setting,
   * and switching it off eases back rather than snapping.
   */
  private updateLookAhead(
    dir: Phaser.Math.Vector2,
    pad: Controller | undefined
  ): void {
    const targetX = dir.x * JUICE.camera.lookAheadPx;
    const targetY = dir.y * JUICE.camera.lookAheadPx;
    this.followOffset.x = Phaser.Math.Linear(this.followOffset.x, targetX, JUICE.camera.lookAheadLerp);
    this.followOffset.y = Phaser.Math.Linear(this.followOffset.y, targetY, JUICE.camera.lookAheadLerp);

    // The mouse only counts once it has moved, while it is over the canvas, and
    // when it moved more recently than the pad was used. So a keyboard player is
    // not pulled toward the top-left corner, and a cursor left parked after the
    // click that focused the tab does not lean a pad player's view.
    const pointer = this.input.activePointer;
    const zoom = uiZoomOf(this);
    const mouseUsable = pointerIsLive({
      overCanvas: this.input.isOver,
      pointerMoveTimeMs: pointer.moveTime,
      lastPadInputTimeMs: this.lastPadInputTimeMs,
    });
    const stick =
      pad !== undefined && pad.rightStick.length() >= THROW.aimDeadzone
        ? { x: pad.rightStick.x, y: pad.rightStick.y }
        : null;
    const lean = pointerLookAhead({
      pointerUi: mouseUsable ? { x: pointer.x / zoom - sideSpace(this), y: pointer.y / zoom } : null,
      stick,
      enabled: getSettings().screenEffects,
      maxPx: JUICE.camera.pointerLookAheadPx,
    });
    this.pointerOffset.x = Phaser.Math.Linear(this.pointerOffset.x, lean.x, JUICE.camera.pointerLookAheadLerp);
    this.pointerOffset.y = Phaser.Math.Linear(this.pointerOffset.y, lean.y, JUICE.camera.pointerLookAheadLerp);

    this.cameras.main.setFollowOffset(
      -(this.followOffset.x + this.pointerOffset.x),
      -(this.followOffset.y + this.pointerOffset.y)
    );
  }

  /** Fires the alarm screen shake, unless the player has turned shake off. */
  private triggerAlarmShake(): void {
    if (!getSettings().screenShake) {
      return;
    }
    // Phaser grows a shake by the zoom twice over, so the tuned intensity is
    // scaled back down to keep the shake as tiny as it was at zoom 1.
    const intensity = shakeIntensityFor(JUICE.shake.intensity, this.cameras.main.zoom);
    this.cameras.main.shake(JUICE.shake.durationMs, intensity);
  }

  /** True when the pad is in use this frame: a stick pushed past the aim deadzone or any button down. */
  private padShowsInput(pad: Controller): boolean {
    return (
      pad.leftStick.length() >= THROW.aimDeadzone ||
      pad.rightStick.length() >= THROW.aimDeadzone ||
      pad.buttons.some((button) => button.pressed)
    );
  }

  /** True while the interact control is held: E on keyboard, A on the pad. */
  private isInteractHeld(pad: Controller | undefined): boolean {
    if (this.interactKey?.isDown) {
      return true;
    }
    return !!pad?.A && !this.blockHeldInteract;
  }

  /**
   * True only on the frame the interact control goes down: a fresh press of E
   * or pad A, never a hold. Used for one-shot actions like the breaker so
   * holding the key cannot refire them. Must be called exactly once per frame
   * because it latches the keyboard edge and tracks the pad button's last state.
   */
  private isInteractJustPressed(pad: Controller | undefined): boolean {
    const keyEdge = this.interactKey ? Phaser.Input.Keyboard.JustDown(this.interactKey) : false;
    const aDown = pad ? pad.A : false;
    if (!aDown) this.blockHeldInteract = false;
    const padEdge = aDown && !this.padInteractWasDown;
    this.padInteractWasDown = aDown;
    return keyEdge || padEdge;
  }

  /** True on the frame Escape or the pad Start button is freshly pressed. */
  private pausePressed(pad: Controller | undefined): boolean {
    const escEdge = this.pauseKey ? Phaser.Input.Keyboard.JustDown(this.pauseKey) : false;
    const startDown = pad?.buttons?.[9]?.pressed ?? false;
    const startEdge = startDown && !this.padStartWasDown;
    this.padStartWasDown = startDown;
    return escEdge || startEdge;
  }

  /** Freezes the building and opens the lanyard pause badge over the top. */
  private openPause(): void {
    setAudioGameplayPaused(true);
    this.scene.launch('pause');
    this.scene.pause();
  }

  /** The console and site readout share the same deadline. */
  private lockdownSeconds(now: number): number {
    return Math.ceil(lockdownRemainingMs(now, DETECTION.alert.level2DecayMs) / 1000);
  }

  private updateConsole(interactPressed: boolean, now: number): string | null {
    const def = this.consoleDef;
    if (!def || this.consoleOpen) {
      return null;
    }
    const inRange =
      Phaser.Math.Distance.Between(this.player.x, this.player.y, def.x, def.y) <=
      HIJACK.console.interactRangePx;
    if (!inRange) {
      return null;
    }
    if (getMission().alertLevel >= HIJACK.lockoutAlertLevel) {
      return 'LOCKDOWN   /   CONSOLE REOPENS IN ' + this.lockdownSeconds(now) + 's';
    }
    if (interactPressed) {
      this.openConsole();
      return null;
    }
    return '[A / E] SECURITY CONSOLE';
  }

  private openConsole(): void {
    this.consoleOpen = true;
    this.audio.playConsoleCue('open');
    // The overlay draws above this scene, so left showing it would paint the
    // HUD and the feed treatment over the live CCTV picture in the cut-out.
    // The multiplexer owns the screen while it is open, so the overlay hides.
    this.scene.setVisible(false, 'fieldOverlay');
    this.scene.launch('hijack');
  }

  /** Closes the multiplexer, optionally with a cue ('denied' on lockdown). */
  closeConsole(cue: 'denied' | null = null): void {
    if (!this.consoleOpen) {
      return;
    }
    this.consoleOpen = false;
    // The press that closed the console (Escape or B) is still fresh; give it
    // time to fully release so it cannot double as a pause press.
    this.pauseSwallowUntil = this.time.now + INPUT.swallowWindowMs;
    if (cue) {
      this.audio.playConsoleCue(cue);
    }
    this.scene.stop('hijack');
    this.scene.setVisible(true, 'fieldOverlay');
    this.cameraSystem.selectFeed();
    this.destroyFeedView();
  }

  /** Feed list plus remaining loop charges, for the multiplexer UI. */
  hijackFeeds(): { feeds: FeedInfo[]; chargesRemaining: number } {
    return {
      feeds: this.cameraSystem.feedInfos(this.time.now),
      chargesRemaining: Math.max(0, HIJACK.charges - getMission().hijackChargesUsed),
    };
  }

  /** Spends a charge to loop the named feed, with cues for every outcome. */
  hijackFreeze(id: string): FreezeResult | 'no-charges' {
    if (HIJACK.charges - getMission().hijackChargesUsed <= 0) {
      this.audio.playConsoleCue('denied');
      return 'no-charges';
    }
    const result = this.cameraSystem.freezeCamera(id, this.time.now);
    if (result === 'frozen') {
      useHijackCharge();
      recordFeedFrozen(id);
      this.audio.playConsoleCue('freeze');
    } else {
      this.audio.playConsoleCue('denied');
    }
    return result;
  }

  /** Points the live feed at the named camera, creating the view on demand. */
  hijackShowFeed(cameraId: string): void {
    const feed = this.cameraSystem
      .feedInfos(this.time.now)
      .find((f) => f.id === cameraId);
    if (!feed) {
      return;
    }
    this.cameraSystem.selectFeed(cameraId);
    this.ensureFeedView();
    this.feedCam?.centerOn(feed.x, feed.y);
  }

  /** The multiplexer's exit path (B or Escape on the console). */
  hijackClose(): void {
    this.closeConsole();
  }

  /**
   * The feed view is a second scene camera with a small viewport, scrolled to
   * whichever CCTV the multiplexer is showing. It skips the lighting veil and
   * the player's own overlays: a camera shows the room, not the consultant's
   * readouts. The HUD lives in the overlay scene, so it never needs skipping.
   */
  private ensureFeedView(): void {
    if (this.feedCam) {
      return;
    }
    this.feedCam = this.cameras.add();
    this.fitFeedView(this.feedCam);
    this.feedCam.setBounds(
      0,
      0,
      this.physics.world.bounds.width,
      this.physics.world.bounds.height
    );
    this.feedCam.ignore([
      this.lightingRenderer.veil,
      this.guardDebug,
      this.noiseRings.gameObject,
      this.playerRing,
    ]);
  }

  /**
   * Lines the feed camera up with the multiplexer's cut-out. The cut-out is in
   * 960 by 540 UI units, so its box and the zoom both scale by the UI zoom,
   * which keeps the same 600 by 320 patch of world on screen at any canvas size.
   */
  private fitFeedView(cam: Phaser.Cameras.Scene2D.Camera): void {
    const zoom = uiZoomOf(this);
    const { x, y, width, height } = HIJACK.feed;
    cam.setViewport((x + sideSpace(this)) * zoom, y * zoom, width * zoom, height * zoom);
    cam.setZoom(zoom);
  }

  private destroyFeedView(): void {
    if (this.feedCam) {
      this.cameras.remove(this.feedCam);
      this.feedCam = undefined;
    }
  }

  /** The dressed console: a desk unit, an amber monitor and a patient pip. */
  private drawConsoleMarker(def: ConsoleDef): void {
    // A real desk under the monitor: the rendered small desk where this site
    // has it loaded, else the legacy Kenney prop, else none (never Phaser's
    // missing-texture box).
    const manifest = getRenderedManifest(this);
    const deskPoint: DecorationPoint = { key: 'prop_desk_small', x: def.x, y: def.y + 4, rotation: 0, scale: 1, alpha: 1 };
    const desk = resolveDecoration(deskPoint.key, {
      manifest,
      hasTexture: (key) => this.textures.exists(key),
    });
    if (desk.kind === 'rendered' || desk.kind === 'legacy') {
      this.add
        .image(deskPoint.x, deskPoint.y, desk.key)
        .setScale(decorationScale(desk, deskPoint, manifest?.renderPxPerGamePx ?? 1))
        .setAngle(decorationAngle(desk, deskPoint))
        .setDepth(15);
    }
    // The monitor: dark slab, amber screen and a soft standby glow.
    this.add
      .rectangle(def.x, def.y - 6, 22, 14, 0x2a2f38)
      .setStrokeStyle(1.5, PALETTE_HEX.amber, 0.9)
      .setDepth(16);
    this.add.circle(def.x, def.y - 6, 15, PALETTE_HEX.amber, ART.console.screenGlowAlpha).setDepth(16);
    this.add.rectangle(def.x, def.y - 7, 16, 8, PALETTE_HEX.amber, 0.45).setDepth(17);
    // A slow blinking status pip: gentle, nothing like a strobe.
    const pip = this.add.circle(def.x + 8, def.y - 11, 1.5, PALETTE_HEX.amber, 1).setDepth(18);
    this.tweens.add({
      targets: pip,
      alpha: 0.15,
      duration: ART.console.pipBlinkMs,
      yoyo: true,
      repeat: -1,
    });
  }

  /**
   * True while the hi-vis actually fools anyone: worn, not blown, the site
   * calm, and the player somewhere a contractor plausibly belongs. The guard
   * adds the close-range override on top.
   */
  private isDisguisePlausible(): boolean {
    const disguise = getMission().disguise;
    if (!disguise.worn || disguise.blown || getMission().alertLevel > 0) {
      return false;
    }
    const zone = zoneAt(this.mapZones, this.player.x, this.player.y);
    return !(zone && this.restrictedZoneNames.has(zone));
  }

  /**
   * Places hi-vis pickups from the map's pickups layer. Vests exist only
   * where a level authors them; the warehouse is the disguise's home.
   */
  private spawnHivisPickups(map: BuildingMap): void {
    this.hivisPickups = [];
    if (getMission().disguise.worn) {
      return; // already wearing it; a checkpoint restart must not respawn one
    }
    const pickups: PickupPoint[] = map.pickups.filter((p) => p.kind === 'hivis');
    for (const p of pickups) {
      this.hivisPickups.push(this.drawHivisMarker(p.x, p.y));
    }
  }

  /** The greybox vest: an amber tabard with a grey reflective band. */
  private drawHivisMarker(
    x: number,
    y: number
  ): { x: number; y: number; objects: Phaser.GameObjects.GameObject[] } {
    const body = this.add.rectangle(x, y, 14, 16, PALETTE_HEX.amber, 0.9).setDepth(15);
    const band = this.add.rectangle(x, y, 14, 3, 0xc7cdd4, 1).setDepth(16);
    return { x, y, objects: [body, band] };
  }

  /** Pickup prompt and interact: taking the vest puts it on for the run. */
  private updateHivisPickups(interactPressed: boolean): string | null {
    for (let i = 0; i < this.hivisPickups.length; i += 1) {
      const pickup = this.hivisPickups[i];
      const inRange =
        Phaser.Math.Distance.Between(this.player.x, this.player.y, pickup.x, pickup.y) <= 48;
      if (!inRange) {
        continue;
      }
      if (interactPressed) {
        // One vest is all anyone needs: taking it clears every other pickup,
        // so a blown disguise can never dangle the false hope of a fresh one.
        for (const remaining of this.hivisPickups) {
          for (const obj of remaining.objects) {
            obj.destroy();
          }
        }
        this.hivisPickups = [];
        wearDisguise();
        recordDisguiseWorn();
        this.refreshDisguiseCast();
        return null;
      }
      return '[A / E] TAKE HI-VIS VEST';
    }
    return null;
  }

  /**
   * The vest reads on the sprite: the player swaps to the rendered hi-vis
   * sheets while it is worn (P24-3, no tint). The HUD's HI-VIS line stays the
   * authoritative signal, per the never-colour-alone rule.
   */
  private refreshDisguiseCast(): void {
    this.player.setOutfit(getMission().disguise.worn ? 'hivis' : 'plain');
  }

  /** True if a staff member or a guard is pressed up against the player. */
  private isBumped(): boolean {
    if (this.guards.anyWithin(this.player.x, this.player.y, STAFF_BUMP_DISTANCE)) {
      return true;
    }
    for (const member of this.staff) {
      if (
        Phaser.Math.Distance.Between(member.x, member.y, this.player.x, this.player.y) <=
        STAFF_BUMP_DISTANCE
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * The guard radio rule: an ALERT guard raises the building alert level once
   * its alert has lasted radioAfterMs, unless the player broke line of sight
   * first. Each radio raises one level, and each guard radios once per episode.
   */
  private updateRadio(now: number): void {
    const tick = this.guards.radio(now, DETECTION.alert.radioAfterMs);
    if (tick.anyAlert) {
      touchAlert(now);
    }
    for (const guard of tick.radioed) {
      const level = raiseAlert(now);
      recordAlertLevel(level);
      this.triggerAlarmShake();
      this.awareness.bark(guard, 'radio', now, this.player.x, this.player.y);
    }
  }

  /**
   * How far along a guard's radio call is, 0..1, for the ring over their
   * head. -1 when there is no call to show: not alert, cannot see the player,
   * or already made the call this episode.
   */
  private radioProgress(guard: Guard, now: number): number {
    if (
      guard.state !== 'alert' ||
      !guard.canSeePlayer ||
      guard.alertSince <= 0 ||
      this.guards.hasRadioed(guard)
    ) {
      return -1;
    }
    return Phaser.Math.Clamp((now - guard.alertSince) / DETECTION.alert.radioAfterMs, 0, 1);
  }

  /**
   * Applies level decay and (re)applies guard effects when the level changes.
   * A change after the first application also raises the banner: the first
   * application is the scene settling in (a fresh start or a detain restart
   * on an already-raised site), which is not news.
   */
  private updateAlertLevel(now: number): void {
    decayAlert(now, DETECTION.alert.level1DecayMs, DETECTION.alert.level2DecayMs);
    const level = getMission().alertLevel;
    const closing = getMission().planted;
    if (level === this.appliedAlertLevel && closing === this.closingRounds) {
      return;
    }
    const previous = this.appliedAlertLevel;
    this.appliedAlertLevel = level;
    this.closingRounds = closing;
    this.guards.applyAlertLevel(level, closing);
    if (previous !== -1 && previous !== level) {
      this.alertBanner.show(level, previous);
    }
  }

  /**
   * Records which entrance the player uses and sets the first checkpoint.
   * Driven entirely by zones flagged exterior in the map data, so every level
   * defines its own outdoors; nothing about the geometry lives in code.
   */
  private trackIngressAndCheckpoint(): void {
    // Ingress only counts INWARD: the player must have been outside (in the car
    // park) when they reach the doorway, so walking out again is not a finding.
    if (this.playerWasOutside) {
      for (const door of this.doors) {
        if (door.isOpen && door.contains(this.player.x, this.player.y)) {
          recordIngress(door.id as IngressRoute);
        }
      }
    }
    // Doorways are hysteresis: while the player stands in any door rect, the
    // outside flag and the checkpoint hold their state. This stops an EXIT
    // from reading as a fresh ingress (some maps' zones touch the door band),
    // and keeps the checkpoint from ever being saved inside a door, where a
    // detain restart would respawn the player embedded in a closed barrier.
    for (const door of this.doors) {
      if (door.contains(this.player.x, this.player.y)) {
        // Remember which doorway this was: the first interior checkpoint set
        // just after clearing it takes this door's name for the banner.
        this.lastDoorId = door.id;
        return;
      }
    }
    // Wall bands sit outside every zone rectangle, so a null zone also keeps
    // the last known side of the threshold.
    const zone = zoneAt(this.mapZones, this.player.x, this.player.y);
    if (!zone) {
      return;
    }
    const outside = this.exteriorZoneNames.has(zone);
    // First checkpoint: the first time the player stands in an interior zone,
    // guaranteed clear of every doorway by the hold above.
    if (this.playerWasOutside && !outside && !getMission().checkpoint) {
      // A reset starts every shift at its first stop. Keep clear of that
      // queue and the closed door while staying in the same entrance room.
      const entry = this.lastDoorId ? this.level.restartPoints?.[this.lastDoorId] : undefined;
      setCheckpoint({
        x: entry?.x ?? this.player.x,
        y: entry?.y ?? this.player.y,
        bolts: this.throwController.remaining,
        label: entry?.label ?? 'SIGN-IN POINT',
      });
    }
    this.playerWasOutside = outside;
  }

  private spawnDoors(map: BuildingMap): void {
    this.doors = map.doors.map(rect => {
      const panel = this.level.exitReleases?.find(item => item.door === rect.id);
      const room = map.zones.find(zone => zone.name === panel?.zone);
      const release = panel && room && rect.kind === 'badge' ? new InsideRelease(panel, room, rect) : undefined;
      return new Door(this, rect, release);
    });
  }

  private spawnStaff(): void {
    const data = this.cache.json.get(this.staffDataKey) as StaffData | undefined;
    for (const def of data?.staff ?? []) {
      const member = new Staff(this, def);
      this.staff.push(member);
      // Staff collide with walls like everyone else, so a route authored
      // through a wall strands visibly in playtesting instead of ghosting.
      this.physics.add.collider(member.sprite, this.walls);
      this.physics.add.collider(
        this.player.sprite,
        member.sprite,
        () => {
          member.sprite.setImmovable(false);
        },
        () => {
          // Circle-to-circle separation otherwise moves both bodies even when
          // staff are not pushable. Anchor only for this contact, then release
          // them so wall and closed-door collision still works normally.
          member.sprite.setImmovable(true);
          return true;
        }
      );
    }
  }

  private wireDoorColliders(): void {
    for (const door of this.doors) {
      this.physics.add.collider(this.player.sprite, door.gameObject);
      for (const guard of this.guards.guards) {
        this.physics.add.collider(guard.sprite, door.gameObject);
      }
      for (const member of this.staff) {
        this.physics.add.collider(member.sprite, door.gameObject);
      }
    }
  }

  /** Advances doors and staff, and lets authorised staff badge open badge doors. */
  private updateDoorsAndStaff(now: number, dtMs: number): void {
    const lockdown = getMission().alertLevel >= 2;
    for (const member of this.staff) {
      member.update(now, dtMs, lockdown);
    }
    for (const door of this.doors) {
      const wasOpen = this.doorAudioState.get(door.id) ?? door.isOpen;
      let badgeEntered = false;
      if (door.kind === 'badge') {
        // Any authorised staff standing near a badge door opens it (the tailgate
        // window keeps it open for a moment after they walk on). In lockdown the
        // badge readers deny everyone, staff included.
        for (const member of this.staff) {
          const authorised = member.isAuthorisedFor(door.id);
          const inRange = authorised && Phaser.Math.Distance.Between(
            member.x, member.y, door.centreX, door.centreY
          ) < STAFF_BADGE_DISTANCE;
          if (this.badgeAttemptEdges.entered(`${member.id}:${door.id}`, inRange)) {
            badgeEntered = true;
          }
          if (inRange) {
            door.badge(now, lockdown);
          }
        }
      }
      const crossing = door.isOpen && this.guards.guards.some(g => guardCrossing(g, door.rect));
      door.update(now, lockdown, this.player.x, this.player.y, dtMs, crossing);
      if (door.isOpen !== wasOpen) {
        const group = door.kind === 'shutter' ? 'shutter' : 'door-latch';
        this.playWorldFoley(group, door.centreX, door.centreY, 600);
        if (door.kind === 'badge' && door.isOpen) {
          this.playWorldFoley('badge-accept', door.centreX, door.centreY, 600);
        }
      } else if (badgeEntered && lockdown) {
        this.playWorldFoley('badge-deny', door.centreX, door.centreY, 600);
      }
      this.doorAudioState.set(door.id, door.isOpen);
    }
  }

  /** Running (and, up close, walking) footsteps make noise the guards investigate. */
  private hearFootsteps(): void {
    if (this.player.noiseRadius <= 0) {
      return;
    }
    this.guards.hearNoise(this.player.x, this.player.y, this.player.noiseRadius);
  }

  /** A coin landed: pull any guard within earshot to investigate the spot. */
  private onNoise(x: number, y: number, practice: boolean): void {
    // Draw the reach of the noise whether or not anyone is close enough to
    // hear it. A throw that lands out of earshot is still information: it
    // shows the player how far a bolt carries, which is what made bolts feel
    // redundant in the Phase 20 playtest.
    this.noiseRings.spawn(x, y, this.time.now, {
      endRadiusPx: THROW.noiseRadiusPx,
      lifeMs: THROW.noiseRingLifeMs,
    });
    if (practice) return;
    const reactions = this.guards.hearNoise(x, y, THROW.noiseRadiusPx);
    this.fieldNote = { line: coinResponse(reactions), until: this.time.now + 2300 };
  }

  /** If the player slips through an open badge door in a guard's sight, it reacts. */
  private witnessTailgate(): void {
    for (const guard of this.guards.guards) {
      if (!guard.canSeePlayer) {
        continue;
      }
      for (const door of this.doors) {
        if (door.kind === 'badge' && !door.release?.open && door.isOpen && door.contains(this.player.x, this.player.y)) {
          guard.investigatePoint(this.player.x, this.player.y);
          break;
        }
      }
    }
  }

  private spawnGuards(map: BuildingMap): void {
    const data = this.cache.json.get(this.guardDataKey) as GuardsData | undefined;
    this.guards = new GuardRoster(
      this,
      data?.guards ?? [],
      map.walls,
      this.navGrid,
      (guard, state, previous) => this.onGuardStateCue(guard, state, previous)
    );
    for (const guard of this.guards.guards) {
      this.physics.add.collider(guard.sprite, this.walls);
    }
  }

  /** Hold the incident notice until the player is ready to retry. */
  private detain(): void {
    this.closeConsole();
    recordDetain();
    this.detained = true;
    this.physics.pause();
    setAudioGameplayPaused(true);
    this.edgeMarkers.clear();

    // Sudden-motion effects (flash + shake) obey the screen-shake setting.
    // Both stay on the world camera; the HUD and the card above it hold still.
    if (getSettings().screenShake) {
      this.cameras.main.flash(JUICE.detained.flashMs, 255, 59, 48);
    }
    this.triggerAlarmShake();

    // Why, and where the run picks up: the two questions the blind playtest
    // could not answer. A camera ping this recent gets named as the tip-off.
    const cue = this.lastCameraCue;
    const tipped =
      cue !== null && this.time.now - cue.atMs <= READABILITY.detain.cameraTipWindowMs;
    const cause = tipped
      ? `Caught after an alert from ${cue.id.toUpperCase()}`
      : 'A security patrol caught you.';
    const resumeAt = getMission().checkpoint?.label ?? 'THE VAN';
    // The card itself is screen fixed, so the overlay draws it.
    this.overlay.showDetained(cause, resumeAt);

    this.retryArmed = false;
    this.retryAfter = this.time.now + READABILITY.detain.retryDelayMs;
  }

  /**
   * The noise the player can see. Guard footfalls ring within hearing range
   * (Phase 15's visual ear, now one cadence per guard). The player's own noise
   * is a faint steady ring at the radius guards can hear, plus a ripple per
   * footstep that grows to that same radius, so a run visibly shouts and a
   * creep visibly says nothing.
   */
  private updateNoiseRings(
    now: number,
    dtMs: number,
    pace: 'idle' | 'creep' | 'walk' | 'run',
    playerVelocity: { x: number; y: number }
  ): void {
    for (const guard of this.guards.footfalls(
      now,
      this.player.x,
      this.player.y,
      READABILITY.noiseRings.rangePx,
      READABILITY.noiseRings.stepIntervalMs
    )) {
      this.noiseRings.spawn(guard.x, guard.y, now);
    }

    const radius = this.player.noiseRadius;
    this.playerRing.clear();
    const moving = Math.hypot(playerVelocity.x, playerVelocity.y) > 1;
    if (radius > 0 && pace !== 'idle') {
      this.playerRing.lineStyle(2, NOISE_RING_TINT, this.practice?.active ? 0.86 : HUD.playerNoise.ringAlpha);
      this.playerRing.strokeCircle(this.player.x, this.player.y, radius);
      if (moving) {
        const stride = pace === 'run' ? CHARACTER_GAIT.runPxPerLoop : CHARACTER_GAIT.walkPxPerLoop;
        this.playerStepPhase += Math.hypot(playerVelocity.x, playerVelocity.y) * dtMs / (500 * stride);
        if (this.playerStepPhase >= 1) {
          this.playerStepPhase %= 1;
          this.noiseRings.spawn(this.player.x, this.player.y, now, {
            endRadiusPx: radius,
            lifeMs: HUD.playerNoise.rippleLifeMs,
          });
        }
      }
    } else {
      this.playerStepPhase = 0;
    }
    this.noiseRings.update(now);
  }

  /**
   * A guard changed state: bark, offer one transition cue, and shake exactly
   * on ALERT. The bark event depends on where the guard came from, so a
   * guard losing sight of you says something different from one hearing a
   * noise for the first time.
   */
  private onGuardStateCue(guard: Guard, state: GuardState, previous: GuardState): void {
    const now = this.time.now;
    const px = this.player.x;
    const py = this.player.y;
    if (state === 'curious') {
      if (previous === 'alert') {
        this.awareness.bark(guard, 'lostSight', now, px, py);
      } else {
        this.awareness.bark(guard, 'curious', now, px, py);
        this.offerSecurityCue('guard-curious', now, guard.x, guard.y);
      }
    } else if (state === 'patrol') {
      this.awareness.bark(guard, 'giveUp', now, px, py);
    } else if (state === 'alert') {
      this.awareness.bark(guard, 'alert', now, px, py);
      // A guard going full ALERT on a disguised player burns the disguise for
      // the rest of the run: security now knows the vest.
      const disguise = getMission().disguise;
      if (disguise.worn && !disguise.blown) {
        blowDisguise();
        recordDisguiseBlown();
      }
      this.offerSecurityCue('guard-alert', now, guard.x, guard.y);
      this.triggerAlarmShake();
    }
  }

  private playWorldFoley(
    group: 'metal-impact' | 'badge-accept' | 'badge-deny' | 'door-latch' | 'shutter' |
      'breaker-trip' | 'camera-return' | 'plant-complete',
    sourceX: number,
    sourceY: number,
    rangePx: number
  ): void {
    this.audio.playWorldFoley(group, {
      sourceX,
      sourceY,
      playerX: this.player.x,
      playerY: this.player.y,
      walls: this.mapWalls,
      closedDoors: this.doors.filter((door) => !door.isOpen).map((door) => door.rect),
      rangePx,
    });
  }

  private offerSecurityCue(
    cue: 'guard-curious' | 'guard-alert' | 'camera-ping' | 'camera-alarm',
    now: number,
    sourceX: number,
    sourceY: number,
    closedDoors = this.doors.filter((door) => !door.isOpen).map((door) => door.rect)
  ): void {
    this.audio.offerSecurityCue(cue, now, {
      sourceX,
      sourceY,
      playerX: this.player.x,
      playerY: this.player.y,
      walls: this.mapWalls,
      closedDoors,
    });
  }

  /** Assembles everything the HUD shows this frame from live state. */
  private buildHudFrame(
    now: number,
    pace: 'idle' | 'creep' | 'walk' | 'run',
    lightAtPlayer: number,
    nearest: Guard | undefined
  ): HudFrame {
    const { target, evidence, actionCount, returnToVan } = this.objectives.guidance(this.player);
    const objective: HudFrame['objective'] = { heading: HUD.objective.exfil,
      detail: this.level.exfilDetail ?? HUD.objective.exfilDetail };
    if (target?.kind === 'photo') {
      objective.heading = 'TAKE ONE OFFICE PHOTO';
      objective.detail = 'UNLOCKED SCREEN OR PASSWORD NOTE';
      objective.instruction = 'HOLD A OR E FOR 1 SECOND';
    } else if (target && target.kind !== 'exfil') {
      const action = actionFor(target);
      objective.heading = action.verb;
      objective.detail = action.detail || (this.level.venue?.plantTarget ?? 'rack 4 in the server room').toUpperCase();
      if (target.kind === 'scan') {
        objective.heading += '   ' + getMission().completedActions.length + '/' + actionCount;
      }
      if (target.kind !== 'plant') objective.instruction = 'HOLD A OR E FOR ' + action.ms / 1000 + 's';
    }
    if (target?.kind === 'exfil' && !returnToVan) objective.heading = 'RETURN TO THE CAR PARK';
    const cage = this.doors.find(door => door.release?.panel.requiresScans)?.release;
    if (target?.kind === 'exfil' && cage?.inside && !cage.open) {
      objective.heading = 'OPEN THE CAGE GATE';
      objective.detail = 'EXIT SWITCH INSIDE THE CAGE';
      objective.instruction = cage.inReach ? 'PRESS A OR E' : 'MOVE CLOSER';
      objective.direction = objectiveBearing(this.player, cage.panel, []);
    } else if (target && !this.practice?.active) {
      objective.direction = objectiveBearing(this.player, target, this.beamOccluders);
    }
    if (this.practice?.active) {
      const step = this.practice.step;
      if (step === 'move') {
        objective.heading = '1 / 3   MOVE WITH LEFT STICK OR WASD';
        objective.detail = 'LIGHT / SHIFT   SILENT\nWALK            SMALL RING\nFULL / C        LARGE RING';
      } else if (step === 'photo') {
        objective.heading = '2 / 3   PHOTOGRAPH THE SIGN';
        objective.detail = 'STAND STILL AND HOLD A OR E';
      } else {
        objective.heading = '3 / 3   THROW A PRACTICE COIN';
        objective.detail = 'AIM WITH RIGHT STICK OR MOUSE';
      }
      objective.instruction = 'X OR Q   /   SKIP PRACTICE';
    }
    const disguise = getMission().disguise;
    return {
      pace,
      noiseRadiusPx: this.player.noiseRadius,
      noiseMaxPx: MOVEMENT.noiseRadii.run,
      bolts: this.throwController.remaining,
      site: SITE_LABELS[getMission().alertLevel] ?? 'CALM',
      lockdownSeconds: this.lockdownSeconds(now),
      exposure: lightAtPlayer,
      objective,
      evidence,
      disguise: !disguise.worn ? 'none' : disguise.blown ? 'blown' : 'worn',
      loops: this.cameraSystem
        .feedInfos(now)
        .filter((f) => f.frozenRemainingMs > 0)
        .map((f) => ({ id: f.number + '  ' + f.id.replace(/-/g, ' '), secondsLeft: Math.ceil(f.frozenRemainingMs / 1000) })),
      dev: import.meta.env.DEV
        ? { device: this.controller.activeDevice, lines: this.debugLines(nearest) }
        : null,
    };
  }

  /** The dev-build readouts under the HUD when the guard view (H) is on. */
  private debugLines(nearest: Guard | undefined): string[] {
    if (!this.guardDebugOn) {
      return [];
    }
    const stats = getRunStats();
    const lines: string[] = [];
    if (nearest) {
      lines.push(
        `GUARD   ${nearest.id} ${nearest.state.toUpperCase()}`,
        `SUSP    ${Math.round(nearest.suspicion)}%`,
        `SEES    ${nearest.canSeePlayer ? 'YES' : 'no'}`,
        `LIGHT   ${Math.round(this.lightModel.computeLightAt(this.player.x, this.player.y) * 100)}%`,
        `SPOTS   ${stats.timesSpotted}`,
        `CATCH   ${stats.detains}`,
        ''
      );
    }
    lines.push(...this.doors.map((d) => `${d.id.padEnd(7)} ${d.isOpen ? 'OPEN' : 'shut'}`));
    lines.push('', ...this.cameraSystem.debugLines());
    return lines;
  }

  /** Guard debug (H): each guard's sight line to the player and a suspicion bar. */
  private drawGuardDebug(): void {
    this.guardDebug.clear();
    if (!this.guardDebugOn) {
      return;
    }
    for (const g of this.guards.guards) {
      const seen = g.canSeePlayer;
      this.guardDebug.lineStyle(1.5, seen ? 0x36f06a : 0x555a63, seen ? 0.9 : 0.5);
      this.guardDebug.lineBetween(g.x, g.y, this.player.x, this.player.y);

      const barW = 40;
      const barH = 5;
      const bx = g.x - barW / 2;
      const by = g.y - 34;
      this.guardDebug.fillStyle(PALETTE_HEX.base, 0.5);
      this.guardDebug.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const colour =
        g.state === 'alert'
          ? PALETTE_HEX.alarm
          : g.state === 'curious'
            ? PALETTE_HEX.amber
            : PALETTE_HEX.text;
      this.guardDebug.fillStyle(colour, 1);
      this.guardDebug.fillRect(bx, by, barW * (g.suspicion / 100), barH);
    }
  }

  /** Turns each wall and furniture footprint into a static collision body. */
  private buildWalls(): void {
    this.walls = this.physics.add.staticGroup();
    for (const wall of this.obstacles) {
      // Tiled gives the top-left corner; Arcade bodies position by centre.
      const centreX = wall.x + wall.width / 2;
      const centreY = wall.y + wall.height / 2;
      const rect = this.add.rectangle(centreX, centreY, wall.width, wall.height);
      this.physics.add.existing(rect, true);
      this.walls.add(rect);
    }
    this.physics.add.collider(this.player.sprite, this.walls);
  }

  /** Sets up WASD, arrow keys, Shift (creep), C (run) and the debug toggles. */
  private buildKeyboard(): KeyboardKeys | undefined {
    const kb = this.input.keyboard;
    if (!kb) {
      return undefined;
    }

    // Stop these keys scrolling the page or triggering browser shortcuts.
    kb.addCapture('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,C,G,H,E,L');

    const cursors = kb.createCursorKeys();
    const codes = Phaser.Input.Keyboard.KeyCodes;
    const extra = kb.addKeys({
      w: codes.W,
      a: codes.A,
      s: codes.S,
      d: codes.D,
      run: codes.C,
    }) as Record<'w' | 'a' | 's' | 'd' | 'run', Phaser.Input.Keyboard.Key>;

    return {
      up: cursors.up,
      down: cursors.down,
      left: cursors.left,
      right: cursors.right,
      w: extra.w,
      a: extra.a,
      s: extra.s,
      d: extra.d,
      creep: cursors.shift,
      run: extra.run,
    };
  }
}
