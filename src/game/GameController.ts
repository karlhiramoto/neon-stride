import * as THREE from 'three';
import { AudioEngine, renderAuditAudioClip, type MusicThemeId } from './audio/AudioEngine';
import {
  ARCADE_SOUNDTRACK_TRACKS,
  getNextPlaylistTrack,
  getSoundtrackTrackDef,
  isValidArcadeTrackSelection,
} from './audio/SoundtrackCatalog';
import { DEFAULT_TUNING, decodeVariantParam, mergeTuning, type TuningConfig } from './core/TuningConfig';
import {
  FIXED_DT,
  type ArcadeTrackSelection,
  type FigureDifficultyId,
  type FigureRoutineId,
  type GameModeId,
  type InputFrame,
  type MobileControlMode,
  type RunResult,
  type SoundtrackTrackId,
} from './core/types';
import { InputManager } from './input/InputManager';
import { DownhillBombMode } from './modes/DownhillBombMode';
import {
  FIGURE_ROUTINES,
  getDailyFigureRoutine,
  getFigureDifficultyDef,
  getFigureRoutineDef,
  isValidFigureDifficultyId,
  isValidFigureRoutineId,
} from './modes/FigureChart';
import { FigureFreestyleMode, formatNextRank } from './modes/FigureFreestyleMode';
import type { MiniGameMode, ModeHudSnapshot } from './modes/MiniGameMode';
import { SpeedCardioMode } from './modes/SpeedCardioMode';
import { createBotPolicy, type BotPersonaId, type BotPolicy } from './playtest/BotPolicies';
import { SynthwaveScene } from './render/SynthwaveScene';
import { getDailyChallengeInfo, getDailySeed } from './social/DailyChallenge';
import {
  decodeGhostHash,
  encodeGhostHash,
  GhostPlayer,
  GhostRecorder,
  type GhostRecording,
} from './social/GhostCodec';
import {
  ACHIEVEMENT_CATALOG,
  getUtcDateKey,
  PALETTE_CATALOG,
  ProgressionStore,
  SKATE_CATALOG,
  TRAIL_CATALOG,
} from './social/ProgressionStore';
import { formatScorecardText, shareScorecardText } from './social/ShareCard';
import { TutorialDirector } from './tutorial/TutorialDirector';
import { closeDialogAnimated, enhanceDialog } from '../ui/DialogHelpers';
import { initModeCarousel } from '../ui/ModeCarousel';
import { RhythmTrackRenderer } from '../ui/RhythmTrackRenderer';
import { ToastManager } from '../ui/ToastManager';

export type AppScreen = 'hub' | 'playing' | 'paused' | 'results' | 'tutorial_complete';

export interface AgentDebugAPI {
  getState: () => {
    screen: AppScreen;
    mode: GameModeId;
    seed: number;
    hud: ModeHudSnapshot;
    skater: {
      s: number;
      lateral: number;
      x: number;
      y: number;
      z: number;
      speed: number;
      pose: string;
      score: number;
      combo: number;
      flowActive: boolean;
      powersliding: boolean;
      slideCharge: number;
      ducking: boolean;
    };
    viewport: { width: number; height: number; aspect: number; vFov: number };
    lastResult: RunResult | null;
    consoleErrors: number;
    webglErrors: number;
    elapsedSec: number;
  };
  startRun: (mode?: GameModeId, seed?: number, routineId?: FigureRoutineId, difficulty?: FigureDifficultyId) => void;
  startTutorial: (mode?: GameModeId) => void;
  setAutopilot: (persona: BotPersonaId | null) => void;
  injectInput: (frame: Partial<InputFrame> | null) => void;
  stepFrames: (count: number) => void;
  renderAudioClipB64: (
    bpm: number,
    bars: number,
    layer: 1 | 2 | 3 | 4,
    theme?: MusicThemeId,
  ) => Promise<{ b64: string; sampleRate: number; channels: number; durationSec: number }>;
  getPerfStats: () => {
    samples: number;
    p50Ms: number;
    p95Ms: number;
    worstHitchMs: number;
    avgFps: number;
    coldLoadMs: number;
  };
  resetPerfStats: () => void;
  setPaused: (paused: boolean) => void;
  setAttractPaused: (paused: boolean) => void;
  resizeNow: (w: number, h: number) => void;
  setControlMode: (mode: MobileControlMode) => void;
  applyTiltSample: (gamma: number, beta: number, screenAngle: number) => number;
}

declare global {
  interface Window {
    __NEON_STRIDE_AGENT__?: AgentDebugAPI;
  }
}

let devInputOverride: Partial<InputFrame> | null = null;

export class GameController {
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: SynthwaveScene;
  private readonly input: InputManager;
  private readonly audio = new AudioEngine();
  private readonly toasts: ToastManager | null;
  private readonly store = new ProgressionStore();
  private readonly ghostRecorder = new GhostRecorder();
  private readonly ghostPlayer = new GhostPlayer();
  private readonly ghostScratchPos = new THREE.Vector3();
  private readonly experimentalRun: boolean;
  private isDailyMode = false;
  private runUtcDate = getUtcDateKey();
  private lastGhostHash = '';
  private rivalGhost: GhostRecording | null = null;
  private ghostLoadToken = 0;
  private ghostEncodeToken = 0;
  private mode: MiniGameMode;
  private tuning: TuningConfig;
  private screen: AppScreen = 'hub';
  private activeSeed = 20261229;
  private lastResult: RunResult | null = null;
  private attractPaused = false;
  private reducedMotion = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private contextLost = false;
  private muted = false;
  private autopilot: BotPolicy | null = null;

  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private totalElapsedSec = 0;
  private readonly coldBootStartMs = performance.now();
  private coldLoadMs = 0;
  private readonly frameTimesMs: number[] = [];
  private consoleErrors = 0;
  private webglErrors = 0;
  private resizeObserver: ResizeObserver | null = null;

  // DOM refs
  private readonly hudEl: HTMLElement | null;
  private readonly hubEl: HTMLElement | null;
  private readonly padsEl: HTMLElement | null;
  private readonly rhythmHudEl: HTMLElement | null;
  private readonly rhythmPadsEl: HTMLElement | null;
  private readonly rhythmRenderer: RhythmTrackRenderer | null;
  private readonly tutorial = new TutorialDirector();
  private tutorialPrevLat = 0;
  private tutorialLastStepIndex = -1;
  private tutorialBannerEl: HTMLElement | null;
  private tutorialStepBadgeEl: HTMLElement | null;
  private tutorialTitleEl: HTMLElement | null;
  private tutorialHintDesktopEl: HTMLElement | null;
  private tutorialHintTouchEl: HTMLElement | null;
  private tutorialProgressFillEl: HTMLElement | null;
  private selectedFigureRoutine: FigureRoutineId = 'midnight_waltz';
  private selectedFigureDifficulty: FigureDifficultyId = 'showcase';
  private selectedCardioTrack: ArcadeTrackSelection = 'playlist';
  private selectedDownhillTrack: ArcadeTrackSelection = 'playlist';
  private activeFigureRoutine: FigureRoutineId | null = null;
  private activeFigureDifficulty: FigureDifficultyId | null = null;
  private activeArcadeTrack: SoundtrackTrackId | null = null;
  private arcadePlaylistIndex = 0;
  private readonly pauseDialog: HTMLDialogElement | null;
  private readonly resultsDialog: HTMLDialogElement | null;
  private readonly tutorialCompleteDialog: HTMLDialogElement | null;
  private readonly garageDialog: HTMLDialogElement | null;
  private readonly careerDialog: HTMLDialogElement | null;
  private readonly resetDialog: HTMLDialogElement | null;
  private readonly scoreEl: HTMLElement | null;
  private readonly speedEl: HTMLElement | null;
  private readonly comboEl: HTMLElement | null;
  private readonly timerEl: HTMLElement | null;
  private readonly bpmValEl: HTMLElement | null;
  private readonly bpmWrapEl: HTMLElement | null;
  private readonly bpmUnitEl: HTMLElement | null;
  private readonly beatDotEl: HTMLElement | null;
  private readonly waveEl: HTMLElement | null;
  private readonly shieldsEl: HTMLElement | null;
  private readonly flowFillEl: HTMLElement | null;
  private readonly flowLabelEl: HTMLElement | null;
  private readonly slideFillEl: HTMLElement | null;
  private readonly calloutEl: HTMLElement | null;
  private readonly turnWarnEl: HTMLElement | null;

  private readonly handleResize = (): void => {
    const w = window.visualViewport?.width || window.innerWidth || 1280;
    const h = window.visualViewport?.height || window.innerHeight || 720;
    this.scene.resize(w, h);
  };

  private readonly handleOrientationChange = (): void => {
    requestAnimationFrame(this.handleResize);
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.webglErrors += 1;
    cancelAnimationFrame(this.rafId);
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private readonly handleWindowError = (): void => {
    this.consoleErrors += 1;
  };

  private readonly handleReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches || this.store.getData().settings.reducedMotion;
    this.attractPaused = this.reducedMotion;
    this.syncMotionButton();
  };

  private syncMotionButton(): void {
    const motionBtn = document.getElementById('btn-motion-toggle');
    if (!motionBtn) return;
    motionBtn.setAttribute('aria-pressed', String(this.reducedMotion));
    motionBtn.textContent = this.reducedMotion ? 'On' : 'Off';
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = this.reducedMotionQuery?.matches ?? false;
    this.reducedMotionQuery?.addEventListener?.('change', this.handleReducedMotionChange);

    const params = new URLSearchParams(window.location.search);
    const variantPatch = decodeVariantParam(params.get('variant'));
    this.experimentalRun = Boolean(variantPatch);
    this.tuning = variantPatch ? mergeTuning(DEFAULT_TUNING, variantPatch) : DEFAULT_TUNING;
    this.activeSeed = Number(params.get('seed') ?? 20261229) || 20261229;

    this.hudEl = document.getElementById('hud-layer');
    this.hubEl = document.getElementById('hub-overlay');
    this.padsEl = document.getElementById('arcade-pads');
    this.rhythmHudEl = document.getElementById('rhythm-hud');
    this.rhythmPadsEl = document.getElementById('rhythm-pads');
    const rhythmCanvas = document.getElementById('rhythm-canvas') as HTMLCanvasElement | null;
    this.rhythmRenderer = rhythmCanvas ? new RhythmTrackRenderer(rhythmCanvas) : null;
    this.tutorialBannerEl = document.getElementById('tutorial-banner');
    this.tutorialStepBadgeEl = document.getElementById('tutorial-step-badge');
    this.tutorialTitleEl = document.getElementById('tutorial-title');
    this.tutorialHintDesktopEl = document.getElementById('tutorial-hint-desktop');
    this.tutorialHintTouchEl = document.getElementById('tutorial-hint-touch');
    this.tutorialProgressFillEl = document.getElementById('tutorial-progress-fill');
    this.pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement | null;
    this.resultsDialog = document.getElementById('results-dialog') as HTMLDialogElement | null;
    this.tutorialCompleteDialog = document.getElementById('tutorial-complete-dialog') as HTMLDialogElement | null;
    this.garageDialog = document.getElementById('garage-dialog') as HTMLDialogElement | null;
    this.careerDialog = document.getElementById('career-dialog') as HTMLDialogElement | null;
    this.resetDialog = document.getElementById('confirm-reset-dialog') as HTMLDialogElement | null;
    this.scoreEl = document.getElementById('hud-score');
    this.speedEl = document.getElementById('hud-speed');
    this.comboEl = document.getElementById('hud-combo');
    this.timerEl = document.getElementById('hud-timer');
    this.bpmValEl = document.getElementById('hud-bpm-val');
    this.bpmWrapEl = document.getElementById('hud-bpm');
    this.bpmUnitEl = document.getElementById('hud-bpm-unit');
    this.beatDotEl = document.querySelector('.beat-dot');
    this.waveEl = document.getElementById('hud-wave');
    this.shieldsEl = document.getElementById('hud-shields');
    this.flowFillEl = document.getElementById('hud-flow-fill');
    this.flowLabelEl = document.getElementById('hud-flow-label');
    this.slideFillEl = document.getElementById('hud-slide-fill');
    this.calloutEl = document.getElementById('hud-callout');
    this.turnWarnEl = document.getElementById('hud-turn-warning');

    const toastRegion = document.getElementById('toast-region');
    const liveFallback = document.getElementById('aria-live-fallback');
    this.toasts =
      toastRegion && liveFallback ? new ToastManager(toastRegion, liveFallback) : null;

    const carouselRoot = document.getElementById('mode-carousel');
    if (carouselRoot) initModeCarousel(carouselRoot);

    if (this.pauseDialog) {
      enhanceDialog(this.pauseDialog, () => {
        if (this.screen === 'paused' && !this.pauseDialog?.open) {
          this.screen = 'playing';
          this.syncOverlays();
        }
        this.toasts?.flushQueue();
      });
    }
    if (this.resultsDialog) {
      enhanceDialog(this.resultsDialog, () => {
        if (this.screen === 'results') {
          this.goToHub();
        }
        this.toasts?.flushQueue();
      });
    }
    if (this.tutorialCompleteDialog) {
      enhanceDialog(this.tutorialCompleteDialog, () => {
        if (this.screen === 'tutorial_complete') {
          this.goToHub();
        }
        this.toasts?.flushQueue();
      });
    }
    if (this.garageDialog) {
      enhanceDialog(this.garageDialog, () => {
        if (this.hubEl && this.screen === 'hub') this.hubEl.hidden = false;
        this.toasts?.flushQueue();
      });
    }
    if (this.careerDialog) {
      enhanceDialog(this.careerDialog, () => {
        if (this.hubEl && this.screen === 'hub') this.hubEl.hidden = false;
        this.toasts?.flushQueue();
      });
    }
    if (this.resetDialog) enhanceDialog(this.resetDialog, () => this.toasts?.flushQueue());

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.scene = new SynthwaveScene(canvas, w, h);
    this.mode = new SpeedCardioMode();
    this.mode.init(this.activeSeed, this.tuning);

    this.input = new InputManager({
      onFirstGesture: () => this.audio.unlock(),
      onRestart: () => {
        if (this.screen !== 'hub' && this.screen !== 'tutorial_complete') {
          this.startRun(this.mode.id, this.activeSeed);
        }
      },
      onPause: () => {
        if (this.screen === 'playing') this.setPaused(true);
        else if (this.screen === 'paused') this.setPaused(false);
      },
      isGameplayActive: () => this.screen === 'playing',
    });
    const gestureSurface = document.getElementById('gesture-surface') ?? canvas;
    const anchor = document.getElementById('touch-anchor');
    this.input.attach(gestureSurface, anchor);
    if (this.padsEl) {
      this.input.attachPads(this.padsEl);
    }
    if (this.rhythmPadsEl) {
      this.input.attachRhythmPads(this.rhythmPadsEl);
    }

    this.bindButtons();
    this.bindResize();
    this.applySavedState();
    this.loadGhostFromHash();

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('error', this.handleWindowError);

    // Audit/Dev-only autopilot & inspection hook (completely stripped from clean prod dist/)
    if (import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1') {
      const auto = params.get('autopilot') as BotPersonaId | null;
      if (auto && ['casual_novice', 'skilled_arcade', 'pro_speedrunner', 'chaos_fuzzer'].includes(auto)) {
        this.autopilot = createBotPolicy(auto);
        this.autopilot.reset(this.activeSeed);
        this.startRun('cardio', this.activeSeed);
      }
      window.__NEON_STRIDE_AGENT__ = {
        getState: () => ({
          screen: this.screen,
          mode: this.mode.id,
          seed: this.activeSeed,
          hud: this.mode.getHudState(),
          skater: {
            s: this.mode.skater.s,
            lateral: this.mode.skater.lateral,
            x: this.mode.skater.x,
            y: this.mode.skater.y,
            z: this.mode.skater.z,
            speed: this.mode.skater.speed,
            pose: this.mode.skater.pose,
            score: this.mode.skater.score,
            combo: this.mode.skater.combo,
            flowActive: this.mode.skater.flowActive,
            powersliding: this.mode.skater.powersliding,
            slideCharge: this.mode.skater.slideCharge,
            ducking: this.mode.skater.ducking,
          },
          viewport: {
            width: window.innerWidth,
            height: window.innerHeight,
            aspect: this.scene.cameraRig.camera.aspect,
            vFov: this.scene.cameraRig.camera.fov,
          },
          lastResult: this.lastResult,
          consoleErrors: this.consoleErrors,
          webglErrors: this.webglErrors,
          elapsedSec: this.totalElapsedSec,
        }),
        startRun: (mode = 'cardio', seed = this.activeSeed, routineId, difficulty) => {
          this.startRun(mode, seed, { routineId, difficulty, skipTutorial: true });
        },
        startTutorial: (mode = 'cardio') => {
          this.startTutorial(mode);
        },
        setAutopilot: (persona) => {
          if (!persona) {
            this.autopilot = null;
            return;
          }
          this.autopilot = createBotPolicy(persona);
          this.autopilot.reset(this.activeSeed);
        },
        injectInput: (frame) => {
          devInputOverride = frame;
        },
        stepFrames: (count) => {
          const n = Math.max(0, Math.min(3600, Math.floor(count)));
          for (let i = 0; i < n; i += 1) {
            this.stepSimulation(FIXED_DT);
            this.totalElapsedSec += FIXED_DT;
            // Sample trails smoothly during headless frame skips to match 60 Hz runtime
            const sampleTrails = this.mode.id === 'figure' && i % 3 === 0;
            if (sampleTrails) {
              this.scene.skaterMesh.root.position.set(this.mode.skater.x, this.mode.skater.y, this.mode.skater.z);
              this.scene.skaterMesh.root.rotation.set(0, -this.mode.skater.heading, 0);
            }
            // Pose smoothing and push detection are stateful, so advance them on every skipped frame
            this.scene.skaterMesh.updatePose(
              this.mode.skater,
              this.mode.getRenderSnapshot().beatPhase,
              sampleTrails,
              FIXED_DT,
            );
          }
          this.scene.renderFrame({
            dt: FIXED_DT,
            elapsedSec: this.totalElapsedSec,
            skater: this.mode.skater,
            snapshot: this.mode.getRenderSnapshot(),
            attractMode: this.screen === 'hub',
            attractPaused: this.attractPaused,
            garageMode: Boolean(this.garageDialog?.open),
            resultsMode: this.screen === 'results' || this.screen === 'tutorial_complete',
            reducedMotion: this.reducedMotion,
            emittingVfx: this.screen === 'playing',
          });
          this.updateHud(FIXED_DT);
        },
        renderAudioClipB64: async (bpm, bars, layer, theme) => {
          const clip = await renderAuditAudioClip({ bpm, bars, layer, theme });
          let binary = '';
          const bytes = clip.wavBytes;
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
          }
          return {
            b64: btoa(binary),
            sampleRate: clip.sampleRate,
            channels: clip.channels,
            durationSec: clip.durationSec,
          };
        },
        getPerfStats: () => {
          const sorted = [...this.frameTimesMs].sort((a, b) => a - b);
          const n = sorted.length;
          const p50 = n > 0 ? sorted[Math.floor(n * 0.5)] ?? 0 : 0;
          const p95 = n > 0 ? sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? 0 : 0;
          const worst = n > 0 ? sorted[n - 1] ?? 0 : 0;
          const mean = n > 0 ? sorted.reduce((a, b) => a + b, 0) / n : 16.6;
          return {
            samples: n,
            p50Ms: Math.round(p50 * 100) / 100,
            p95Ms: Math.round(p95 * 100) / 100,
            worstHitchMs: Math.round(worst * 100) / 100,
            avgFps: mean > 0 ? Math.round((1000 / mean) * 10) / 10 : 0,
            coldLoadMs: Math.round(this.coldLoadMs * 10) / 10,
          };
        },
        resetPerfStats: () => {
          this.frameTimesMs.length = 0;
        },
        setPaused: (paused) => this.setPaused(paused),
        setAttractPaused: (paused) => {
          this.attractPaused = paused;
        },
        resizeNow: (w, h) => {
          this.scene.resize(w, h);
        },
        setControlMode: (mode) => {
          this.input.setControlMode(mode);
          const sel = document.getElementById('opt-control-mode') as HTMLSelectElement | null;
          if (sel) sel.value = mode;
          const tiltRow = document.getElementById('tilt-settings-row');
          if (tiltRow) tiltRow.hidden = mode !== 'tilt';
          this.syncOverlays();
        },
        applyTiltSample: (gamma, beta, screenAngle) => {
          return this.input.getTiltController().applySample(gamma, beta, screenAngle);
        },
      };
    }

    this.syncOverlays();
    this.lastFrameMs = performance.now();
    this.coldLoadMs = this.lastFrameMs - this.coldBootStartMs;
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindButtons(): void {
    document.getElementById('btn-play-cardio')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun('cardio', this.isDailyMode ? getDailySeed('cardio') : this.activeSeed);
    });
    document.getElementById('btn-play-figure')?.addEventListener('click', () => {
      this.audio.unlock();
      if (this.isDailyMode) {
        const seed = getDailySeed('figure');
        this.startRun('figure', seed, { routineId: getDailyFigureRoutine(seed), difficulty: 'freestyle' });
      } else {
        this.startRun('figure', this.activeSeed, {
          routineId: this.selectedFigureRoutine,
          difficulty: this.selectedFigureDifficulty,
        });
      }
    });
    const routineSel = document.getElementById('sel-figure-routine') as HTMLSelectElement | null;
    routineSel?.addEventListener('change', () => {
      if (!isValidFigureRoutineId(routineSel.value)) return;
      this.selectedFigureRoutine = routineSel.value;
      this.store.updateSettings({ figureRoutine: routineSel.value });
      void this.audio.preloadTrack(routineSel.value, this.getTrackUrl(routineSel.value));
    });
    const cardioTrackSel = document.getElementById('sel-cardio-track') as HTMLSelectElement | null;
    cardioTrackSel?.addEventListener('change', () => {
      if (!isValidArcadeTrackSelection(cardioTrackSel.value)) return;
      this.selectedCardioTrack = cardioTrackSel.value;
      this.store.updateSettings({ cardioTrack: cardioTrackSel.value });
      const preloadId =
        cardioTrackSel.value === 'playlist'
          ? (ARCADE_SOUNDTRACK_TRACKS[this.arcadePlaylistIndex]?.id ?? 'jungle_dnb')
          : cardioTrackSel.value;
      void this.audio.preloadTrack(preloadId, this.getTrackUrl(preloadId));
    });
    const downhillTrackSel = document.getElementById('sel-downhill-track') as HTMLSelectElement | null;
    downhillTrackSel?.addEventListener('change', () => {
      if (!isValidArcadeTrackSelection(downhillTrackSel.value)) return;
      this.selectedDownhillTrack = downhillTrackSel.value;
      this.store.updateSettings({ downhillTrack: downhillTrackSel.value });
      const preloadId =
        downhillTrackSel.value === 'playlist'
          ? (ARCADE_SOUNDTRACK_TRACKS[this.arcadePlaylistIndex]?.id ?? 'jungle_dnb')
          : downhillTrackSel.value;
      void this.audio.preloadTrack(preloadId, this.getTrackUrl(preloadId));
    });
    const pauseTrackSel = document.getElementById('opt-arcade-track') as HTMLSelectElement | null;
    pauseTrackSel?.addEventListener('change', () => {
      if (!isValidArcadeTrackSelection(pauseTrackSel.value)) return;
      if (this.mode.id !== 'cardio' && this.mode.id !== 'downhill') return;
      const nextSel = pauseTrackSel.value;
      if (this.mode.id === 'cardio') {
        this.selectedCardioTrack = nextSel;
        this.store.updateSettings({ cardioTrack: nextSel });
      } else {
        this.selectedDownhillTrack = nextSel;
        this.store.updateSettings({ downhillTrack: nextSel });
      }
      this.syncArcadeTrackSelectors();
      const nextTrackId = this.resolveArcadeTrackForSelection(nextSel);
      this.startArcadeSoundtrack(nextTrackId, {
        loop: nextSel !== 'playlist' || this.tutorial.isActive(),
        startPaused: this.screen === 'paused',
      });
    });
    const diffSel = document.getElementById('sel-figure-diff') as HTMLSelectElement | null;
    diffSel?.addEventListener('change', () => {
      if (!isValidFigureDifficultyId(diffSel.value)) return;
      this.selectedFigureDifficulty = diffSel.value;
      this.store.updateSettings({ figureDifficulty: diffSel.value });
    });
    document.getElementById('btn-play-downhill')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun('downhill', this.isDailyMode ? getDailySeed('downhill') : this.activeSeed);
    });
    document.getElementById('btn-tutorial-cardio')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startTutorial('cardio');
    });
    document.getElementById('btn-tutorial-figure')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startTutorial('figure');
    });
    document.getElementById('btn-tutorial-downhill')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startTutorial('downhill');
    });
    document.getElementById('btn-tutorial-skip')?.addEventListener('click', () => {
      if (!this.tutorial.isActive()) return;
      const m = this.mode.id;
      this.tutorial.skip();
      this.store.markTutorialCompleted(m);
      this.startRun(m, this.activeSeed, { skipTutorial: true });
    });
    document.getElementById('btn-tutorial-continue')?.addEventListener('click', () => {
      this.audio.unlock();
      const m = this.mode.id;
      this.store.markTutorialCompleted(m);
      if (m === 'figure') {
        this.startRun('figure', this.activeSeed, {
          routineId: this.activeFigureRoutine ?? this.selectedFigureRoutine,
          difficulty: this.activeFigureDifficulty ?? this.selectedFigureDifficulty,
          skipTutorial: true,
        });
      } else {
        this.startRun(m, this.activeSeed, { skipTutorial: true });
      }
    });
    document.getElementById('btn-tutorial-repeat')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startTutorial(this.mode.id);
    });
    document.getElementById('btn-tutorial-hub')?.addEventListener('click', () => {
      if (this.tutorialCompleteDialog?.open) void closeDialogAnimated(this.tutorialCompleteDialog);
      this.goToHub();
    });
    document.getElementById('btn-pause-tutorial')?.addEventListener('click', () => {
      if (this.pauseDialog?.open) void closeDialogAnimated(this.pauseDialog);
      this.startTutorial(this.mode.id);
    });
    const dailyBtn = document.getElementById('btn-daily-toggle');
    if (dailyBtn) {
      dailyBtn.textContent = `Daily #${getDailyChallengeInfo().challengeNumber}`;
      dailyBtn.addEventListener('click', () => {
        const info = getDailyChallengeInfo();
        dailyBtn.textContent = `Daily #${info.challengeNumber}`;
        this.isDailyMode = !this.isDailyMode;
        dailyBtn.setAttribute('aria-pressed', this.isDailyMode ? 'true' : 'false');
        this.toasts?.show(
          this.isDailyMode
            ? `Daily #${info.challengeNumber} seeds active`
            : 'Standard arcade seeds active',
          2000,
        );
      });
    }
    const resStatusEl = document.getElementById('results-status');
    const setResStatus = (msg: string) => {
      if (resStatusEl) resStatusEl.textContent = msg;
    };
    document.getElementById('btn-share-scorecard')?.addEventListener('click', () => {
      if (!this.lastResult) return;
      const ghostUrl = this.lastGhostHash
        ? `${window.location.origin}${window.location.pathname}${this.lastGhostHash}`
        : undefined;
      const text = formatScorecardText(this.lastResult, {
        isDaily: this.isDailyMode,
        utcDate: this.runUtcDate,
        streak: this.store.getData().streaks.currentDailyStreak,
        ghostUrl,
      });
      void shareScorecardText(text).then((outcome) => {
        if (outcome === 'cancelled') {
          setResStatus('Share cancelled.');
          return;
        }
        setResStatus(
          outcome === 'shared'
            ? 'Scorecard shared!'
            : outcome === 'copied'
              ? 'Scorecard copied to clipboard!'
              : 'Share unavailable in this browser.',
        );
      });
    });
    document.getElementById('btn-copy-ghost')?.addEventListener('click', () => {
      if (!this.lastGhostHash) {
        setResStatus('Ghost still encoding…');
        return;
      }
      const url = `${window.location.origin}${window.location.pathname}${this.lastGhostHash}`;
      void (navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(url).then(() => true, () => false)
        : Promise.resolve(false)
      ).then((ok) => {
        setResStatus(ok ? 'Ghost replay link copied!' : `Link ready (${this.lastGhostHash.length} chars).`);
      });
    });
    document.getElementById('btn-retry')?.addEventListener('click', () => {
      if (this.resultsDialog?.open) void closeDialogAnimated(this.resultsDialog);
      this.startRun(this.mode.id, this.activeSeed);
    });
    document.getElementById('btn-next-routine')?.addEventListener('click', () => {
      this.audio.unlock();
      const nextId = this.getNextFigureRoutine(this.activeFigureRoutine ?? this.selectedFigureRoutine);
      this.selectedFigureRoutine = nextId;
      this.store.updateSettings({ figureRoutine: nextId });
      this.syncFigureSelectors();
      if (this.resultsDialog?.open) void closeDialogAnimated(this.resultsDialog);
      this.startRun('figure', this.activeSeed, {
        routineId: nextId,
        difficulty: this.selectedFigureDifficulty,
        skipTutorial: true,
      });
    });
    document.getElementById('btn-back-hub')?.addEventListener('click', () => {
      if (this.resultsDialog?.open) void closeDialogAnimated(this.resultsDialog);
      this.goToHub();
    });
    document.getElementById('btn-pause-toggle')?.addEventListener('click', () => {
      this.setPaused(this.screen === 'playing');
    });
    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.setPaused(false);
    });
    document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
      if (this.pauseDialog?.open) void closeDialogAnimated(this.pauseDialog);
      this.startRun(this.mode.id, this.activeSeed);
    });
    document.getElementById('btn-pause-hub')?.addEventListener('click', () => {
      if (this.pauseDialog?.open) void closeDialogAnimated(this.pauseDialog);
      this.goToHub();
    });
    const muteBtn = document.getElementById('btn-mute-toggle');
    muteBtn?.addEventListener('click', () => {
      this.audio.unlock();
      this.muted = !this.muted;
      this.audio.setMuted(this.muted);
      muteBtn.textContent = this.muted ? '✕' : '♪';
      this.store.updateSettings({ muted: this.muted });
      this.toasts?.show(this.muted ? 'Audio muted' : 'Audio enabled', 1800);
    });
    const volInput = document.getElementById('opt-volume') as HTMLInputElement | null;
    volInput?.addEventListener('input', () => {
      this.audio.unlock();
      const v = Number(volInput.value) / 100;
      this.audio.setVolume(v);
      this.store.updateSettings({ volume: v });
    });
    const pauseStatusEl = document.getElementById('pause-status');
    const setPauseStatus = (msg: string) => {
      if (pauseStatusEl) pauseStatusEl.textContent = msg;
    };
    const saveStatusEl = document.getElementById('save-status');
    const setSaveStatus = (msg: string) => {
      if (saveStatusEl) saveStatusEl.textContent = msg;
    };
    const garageStatusEl = document.getElementById('garage-status');
    document.getElementById('btn-open-garage')?.addEventListener('click', () => {
      if (garageStatusEl) garageStatusEl.textContent = '';
      this.renderGarage();
      if (this.hubEl) this.hubEl.hidden = true;
      if (this.garageDialog) {
        this.garageDialog.scrollTop = 0;
        if (!this.garageDialog.open) this.garageDialog.showModal();
      }
    });
    document.getElementById('btn-close-garage')?.addEventListener('click', () => {
      if (this.garageDialog?.open) void closeDialogAnimated(this.garageDialog);
    });
    document.getElementById('btn-open-career')?.addEventListener('click', () => {
      this.renderCareer();
      if (this.careerDialog) {
        if (this.hubEl) this.hubEl.hidden = true;
        this.careerDialog.scrollTop = 0;
        if (!this.careerDialog.open) this.careerDialog.showModal();
      }
    });
    document.getElementById('btn-close-career')?.addEventListener('click', () => {
      if (this.careerDialog?.open) void closeDialogAnimated(this.careerDialog);
    });
    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      const blob = new Blob([this.store.exportJson()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'neon-stride-save.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setSaveStatus('Save exported as JSON.');
      this.toasts?.show('Save exported as JSON', 2000);
    });
    const fileInput = document.getElementById('file-import-save') as HTMLInputElement | null;
    document.getElementById('btn-import-save')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (file.size > 256 * 1024) {
        setSaveStatus('Save file exceeds 256 KB limit.');
        this.toasts?.show('Save file too large', 2400);
        fileInput.value = '';
        return;
      }
      void file.text().then((txt) => {
        if (this.store.importJson(txt)) {
          this.applySavedState();
          this.renderCareer();
          setSaveStatus('Save restored!');
          this.toasts?.show('Save restored!', 2200);
        } else {
          setSaveStatus('Invalid save file.');
          this.toasts?.show('Invalid save file', 2400);
        }
        fileInput.value = '';
      });
    });
    document.getElementById('btn-reset-save')?.addEventListener('click', () => {
      if (this.resetDialog && !this.resetDialog.open) this.resetDialog.showModal();
    });
    document.getElementById('btn-cancel-reset')?.addEventListener('click', () => {
      if (this.resetDialog?.open) void closeDialogAnimated(this.resetDialog);
    });
    document.getElementById('btn-confirm-reset')?.addEventListener('click', () => {
      this.store.resetAll();
      this.applySavedState();
      this.renderCareer();
      if (this.resetDialog?.open) void closeDialogAnimated(this.resetDialog);
      setSaveStatus('All local progress reset.');
      this.toasts?.show('Progress reset', 2000);
    });
    const motionBtn = document.getElementById('btn-motion-toggle');
    motionBtn?.addEventListener('click', () => {
      const next = !this.reducedMotion;
      this.reducedMotion = next;
      this.attractPaused = next;
      this.store.updateSettings({ reducedMotion: next });
      this.syncMotionButton();
    });
    const ctrlSelect = document.getElementById('opt-control-mode') as HTMLSelectElement | null;
    const tiltRow = document.getElementById('tilt-settings-row');
    ctrlSelect?.addEventListener('change', () => {
      const next = ctrlSelect.value as MobileControlMode;
      if (next === 'tilt') {
        void this.input.enableTilt().then((res) => {
          if (res.reason === 'cancelled' || ctrlSelect.value !== 'tilt') return;
          if (!res.ok) {
            this.input.setControlMode('gesture');
            this.store.updateSettings({ mobileControl: 'gesture' });
            ctrlSelect.value = 'gesture';
            if (tiltRow) tiltRow.hidden = true;
            setPauseStatus(
              res.reason === 'denied'
                ? 'Motion permission denied — using Gesture Flow.'
                : 'Tilt sensor unavailable — using Gesture Flow.',
            );
          } else {
            this.store.updateSettings({ mobileControl: 'tilt' });
            if (tiltRow) tiltRow.hidden = false;
            setPauseStatus('Tilt-to-Carve enabled! Tap Calibrate to zero.');
          }
          this.syncOverlays();
        });
      } else {
        this.input.setControlMode(next);
        this.store.updateSettings({ mobileControl: next });
        if (tiltRow) tiltRow.hidden = true;
        this.syncOverlays();
      }
    });
    const tiltSens = document.getElementById('opt-tilt-sens') as HTMLInputElement | null;
    tiltSens?.addEventListener('input', () => {
      const s = Number(tiltSens.value) / 100;
      this.input.setTiltSensitivity(s);
      this.store.updateSettings({ tiltSensitivity: s });
    });
    document.getElementById('btn-tilt-calibrate')?.addEventListener('click', () => {
      this.input.calibrateTiltNeutral();
      this.store.updateSettings({ tiltNeutralDeg: this.input.getTiltController().getNeutralDeg() });
      setPauseStatus('Neutral tilt calibrated.');
    });
  }

  private getNextFigureRoutine(current: FigureRoutineId): FigureRoutineId {
    const idx = FIGURE_ROUTINES.findIndex((r) => r.id === current);
    const next = FIGURE_ROUTINES[(idx + 1) % FIGURE_ROUTINES.length];
    return next?.id ?? 'midnight_waltz';
  }

  private getTrackUrl(trackId: SoundtrackTrackId): string {
    const def = getSoundtrackTrackDef(trackId);
    const base = import.meta.env.BASE_URL || '/';
    const norm = base.endsWith('/') ? base : `${base}/`;
    return `${norm}audio/${def.audioFile}`;
  }

  private resolveArcadeTrackForSelection(selection: ArcadeTrackSelection): SoundtrackTrackId {
    if (selection !== 'playlist') return selection;
    const picked = ARCADE_SOUNDTRACK_TRACKS[this.arcadePlaylistIndex]?.id ?? 'jungle_dnb';
    this.arcadePlaylistIndex = (this.arcadePlaylistIndex + 1) % ARCADE_SOUNDTRACK_TRACKS.length;
    return picked;
  }

  private startArcadeSoundtrack(
    trackId: SoundtrackTrackId,
    opts: { loop: boolean; startPaused?: boolean },
  ): void {
    const trackDef = getSoundtrackTrackDef(trackId);
    this.activeArcadeTrack = trackId;
    if (this.mode instanceof SpeedCardioMode || this.mode instanceof DownhillBombMode) {
      this.mode.setSoundtrack(trackDef);
    }
    this.audio.setMusicTheme('default');
    this.audio.startTrack(trackId, this.getTrackUrl(trackId), {
      offsetSec: 0,
      loop: opts.loop,
      loopEndSec: trackDef.audibleDurationSec,
      stopAtSec: opts.loop ? undefined : trackDef.audibleDurationSec,
      fadeOutStartSec: opts.loop ? undefined : Math.max(0, trackDef.audibleDurationSec - 1.0),
      fadeOutDurSec: opts.loop ? 0 : 1.0,
      startPaused: opts.startPaused,
    });
  }

  private syncArcadeTrackSelectors(): void {
    const cardioSel = document.getElementById('sel-cardio-track') as HTMLSelectElement | null;
    if (cardioSel) cardioSel.value = this.selectedCardioTrack;
    const downhillSel = document.getElementById('sel-downhill-track') as HTMLSelectElement | null;
    if (downhillSel) downhillSel.value = this.selectedDownhillTrack;
    const pauseSel = document.getElementById('opt-arcade-track') as HTMLSelectElement | null;
    if (pauseSel) {
      pauseSel.value =
        this.mode.id === 'downhill' ? this.selectedDownhillTrack : this.selectedCardioTrack;
    }
  }

  private goToHub(): void {
    this.screen = 'hub';
    if (this.tutorialCompleteDialog?.open && !this.tutorialCompleteDialog.hasAttribute('data-closing')) {
      this.tutorialCompleteDialog.close();
    }
    this.tutorial.skip();
    this.scene.particles.clear();
    this.input.clearHeld();
    this.audio.stopTrack();
    this.audio.setMusicTheme('default');
    this.rhythmRenderer?.reset();
    this.activeFigureRoutine = null;
    this.activeFigureDifficulty = null;
    this.activeArcadeTrack = null;
    if (this.mode.id !== 'cardio') {
      this.mode = new SpeedCardioMode();
      this.mode.init(this.activeSeed, this.tuning);
    }
    this.syncOverlays();
  }

  private bindResize(): void {
    window.addEventListener('resize', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.screen?.orientation?.addEventListener?.('change', this.handleOrientationChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(document.documentElement);
    }
  }

  private syncFigureSelectors(): void {
    const routineSel = document.getElementById('sel-figure-routine') as HTMLSelectElement | null;
    if (routineSel) routineSel.value = this.selectedFigureRoutine;
    const diffSel = document.getElementById('sel-figure-diff') as HTMLSelectElement | null;
    if (diffSel) diffSel.value = this.selectedFigureDifficulty;
  }

  startTutorial(modeId: GameModeId): void {
    this.startRun(modeId, this.activeSeed, { tutorial: true });
  }

  startRun(
    modeId: GameModeId = 'cardio',
    seed = this.activeSeed,
    opts?: {
      routineId?: FigureRoutineId;
      difficulty?: FigureDifficultyId;
      tutorial?: boolean;
      skipTutorial?: boolean;
    },
  ): void {
    this.activeSeed = seed;
    this.lastResult = null;
    if (this.pauseDialog?.open) {
      this.pauseDialog.removeAttribute('data-closing');
      this.pauseDialog.close();
    }
    if (this.resultsDialog?.open) {
      this.resultsDialog.removeAttribute('data-closing');
      this.resultsDialog.close();
    }
    if (this.tutorialCompleteDialog?.open) {
      this.tutorialCompleteDialog.removeAttribute('data-closing');
      this.tutorialCompleteDialog.close();
    }
    const shouldRunTutorial =
      Boolean(opts?.tutorial) ||
      (!opts?.skipTutorial &&
        !this.isDailyMode &&
        !this.rivalGhost &&
        !this.autopilot &&
        !this.store.isTutorialCompleted(modeId));
    if (shouldRunTutorial) {
      this.tutorial.start(modeId);
      this.tutorialLastStepIndex = -1;
    } else {
      this.tutorial.skip();
    }
    this.audio.resetSequencer();
    if (modeId === 'figure') {
      const fig = new FigureFreestyleMode();
      const routine =
        opts?.routineId ??
        (this.mode.id === 'figure' && this.activeFigureRoutine
          ? this.activeFigureRoutine
          : this.isDailyMode
            ? getDailyFigureRoutine(seed)
            : this.selectedFigureRoutine);
      const diff =
        opts?.difficulty ??
        (this.mode.id === 'figure' && this.activeFigureDifficulty
          ? this.activeFigureDifficulty
          : this.isDailyMode
            ? 'freestyle'
            : this.selectedFigureDifficulty);
      this.activeFigureRoutine = routine;
      this.activeFigureDifficulty = diff;
      fig.configureRoutine(routine, diff);
      fig.setTutorialPractice(shouldRunTutorial);
      this.mode = fig;
      const trackId: FigureRoutineId = shouldRunTutorial ? 'midnight_waltz' : routine;
      const routineDef = getFigureRoutineDef(trackId);
      this.activeArcadeTrack = null;
      this.audio.setMusicTheme(trackId);
      this.audio.startTrack(trackId, this.getTrackUrl(trackId), {
        offsetSec: 0,
        loop: false,
        stopAtSec: shouldRunTutorial ? 24 : undefined,
        fadeOutStartSec: shouldRunTutorial ? 23.0 : Math.max(0, routineDef.durationSec - 1.0),
        fadeOutDurSec: 1.0,
        getOffsetSec: () => (this.mode instanceof FigureFreestyleMode ? this.mode.skater.elapsedSec : 0),
      });
      this.rhythmRenderer?.reset();
    } else {
      this.activeFigureRoutine = null;
      this.activeFigureDifficulty = null;
      this.mode = modeId === 'downhill' ? new DownhillBombMode() : new SpeedCardioMode();
      if (this.mode instanceof SpeedCardioMode) {
        this.mode.setTutorialPractice(shouldRunTutorial);
      }
      const selection = modeId === 'downhill' ? this.selectedDownhillTrack : this.selectedCardioTrack;
      const trackId = this.resolveArcadeTrackForSelection(selection);
      this.startArcadeSoundtrack(trackId, {
        loop: selection !== 'playlist' || shouldRunTutorial,
      });
    }
    this.mode.init(this.activeSeed, this.tuning);
    this.tutorialPrevLat = this.mode.skater.lateral;
    this.runUtcDate = getUtcDateKey();
    this.ghostRecorder.reset(modeId, this.activeSeed);
    this.lastGhostHash = '';
    this.ghostEncodeToken += 1;
    const loadTok = ++this.ghostLoadToken;
    if (this.rivalGhost && this.rivalGhost.mode === modeId && this.rivalGhost.seed === this.activeSeed) {
      this.ghostPlayer.load(this.rivalGhost);
    } else {
      const savedHash = this.store.getData().pbGhosts[modeId];
      if (savedHash) {
        void decodeGhostHash(savedHash).then((rec) => {
          if (loadTok !== this.ghostLoadToken) return;
          if (rec && rec.mode === this.mode.id && rec.seed === this.activeSeed) {
            this.ghostPlayer.load(rec);
          } else {
            this.ghostPlayer.load(null);
          }
        });
      } else {
        this.ghostPlayer.load(null);
      }
    }
    this.autopilot?.reset(this.activeSeed);
    if (import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1') {
      devInputOverride = null;
    }
    this.scene.particles.clear();
    this.input.clearHeld();
    this.screen = 'playing';
    this.syncOverlays();
    if (this.mode.spline) {
      const wp = this.mode.spline.trackToWorld(0, 0, 0);
      this.scene.skaterMesh.resetTrails(
        this.scene.skaterMesh.root.position.set(wp.x, wp.y, wp.z),
      );
    } else {
      this.scene.skaterMesh.resetTrails(
        this.scene.skaterMesh.root.position.set(this.mode.skater.x, 0, this.mode.skater.z),
      );
    }
  }

  setPaused(paused: boolean): void {
    if (this.screen === 'hub' || this.screen === 'results' || this.screen === 'tutorial_complete') return;
    this.screen = paused ? 'paused' : 'playing';
    this.input.clearHeld();
    if (paused) {
      this.audio.pauseTrack();
      this.syncArcadeTrackSelectors();
      if (this.pauseDialog) {
        this.pauseDialog.removeAttribute('data-closing');
        if (!this.pauseDialog.open) this.pauseDialog.showModal();
      }
    } else {
      this.audio.resumeTrack();
      if (this.pauseDialog?.open) {
        void closeDialogAnimated(this.pauseDialog);
      }
    }
    this.syncOverlays();
  }

  private syncOverlays(): void {
    if (this.hubEl) this.hubEl.hidden = this.screen !== 'hub';
    if (this.hudEl) this.hudEl.hidden = this.screen !== 'playing' && this.screen !== 'paused';
    document.body.dataset['mode'] = this.screen === 'playing' || this.screen === 'paused' ? this.mode.id : 'hub';
    const showRhythm =
      this.mode.id === 'figure' && (this.screen === 'playing' || this.screen === 'paused');
    if (this.rhythmHudEl) {
      this.rhythmHudEl.hidden = !showRhythm;
    }
    const pauseTrackRow = document.getElementById('pause-track-row');
    if (pauseTrackRow) {
      pauseTrackRow.hidden = this.mode.id === 'figure';
    }
    this.syncArcadeTrackSelectors();
    if (this.tutorialBannerEl) {
      const tutOn = this.screen === 'playing' && this.tutorial.isActive();
      this.tutorialBannerEl.hidden = !tutOn;
      document.body.dataset['tutorial'] = tutOn ? 'true' : 'false';
    }
    if (this.padsEl) {
      const showPads =
        this.screen === 'playing' &&
        this.input.getControlMode() === 'pads' &&
        this.mode.id !== 'figure';
      this.padsEl.hidden = !showPads;
      this.padsEl.querySelectorAll<HTMLElement>('.pad-btn-spin').forEach((btn) => {
        btn.hidden = this.mode.id !== 'figure';
      });
      this.padsEl.querySelectorAll<HTMLElement>('.pad-btn-duck').forEach((btn) => {
        btn.hidden = this.mode.id === 'figure';
      });
    }
  }

  private sampleInput(): InputFrame {
    if (this.autopilot) {
      return this.autopilot.decide(this.mode.getObservation());
    }
    const base = this.input.sample();
    if ((import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1') && devInputOverride) {
      return { ...base, ...devInputOverride };
    }
    return base;
  }

  private stepSimulation(dt: number): void {
    if (this.screen === 'hub') {
      if (!this.attractPaused && !this.reducedMotion) {
        this.mode.skater.elapsedSec += dt;
        const prevS = this.mode.skater.s;
        this.mode.skater.s = (prevS + 14 * dt) % 1200;
        if (this.mode.skater.s < prevS) {
          const wp = this.mode.spline?.trackToWorld(this.mode.skater.s, 0, 0);
          if (wp) {
            this.scene.skaterMesh.resetTrails(
              this.scene.skaterMesh.root.position.set(wp.x, wp.y, wp.z),
            );
          }
        }
        this.mode.skater.stridePhase += dt * 4.5;
        this.mode.skater.speed = 21;
      }
      this.audio.update({
        dt,
        playing: false,
        speed: 0,
        grounded: true,
        powersliding: false,
        slideCharge: 0,
        bpm: 118,
        flowActive: false,
        combo: 1,
      });
      return;
    }
    if (this.screen !== 'playing') {
      this.audio.update({
        dt,
        playing: false,
        speed: 0,
        grounded: true,
        powersliding: false,
        slideCharge: 0,
        bpm: 118,
        flowActive: false,
        combo: 1,
      });
      return;
    }

    if (
      this.mode instanceof FigureFreestyleMode ||
      this.mode instanceof SpeedCardioMode ||
      this.mode instanceof DownhillBombMode
    ) {
      this.mode.syncAudioTime(this.audio.getTrackTimeSec());
    }
    const inputFrame = this.sampleInput();
    const out = this.mode.step(dt, inputFrame);
    const hud = this.mode.getHudState();
    const sk = this.mode.skater;
    const isTutActive = this.tutorial.isActive();

    // Audio-end safety guard: if the real MP3 ends naturally before durationSec,
    // finish Figure routines immediately so players never skate in silence;
    // in Cardio/Downhill playlist mode, advance cleanly to the next track.
    if (
      this.mode instanceof FigureFreestyleMode &&
      !isTutActive &&
      !out.finished &&
      this.audio.hasTrackEnded()
    ) {
      this.mode.finishNow();
      out.finished = true;
    } else if (
      (this.mode instanceof SpeedCardioMode || this.mode instanceof DownhillBombMode) &&
      !isTutActive &&
      !out.finished &&
      this.audio.hasTrackEnded()
    ) {
      const sel = this.mode.id === 'downhill' ? this.selectedDownhillTrack : this.selectedCardioTrack;
      if (sel === 'playlist') {
        const nextId = getNextPlaylistTrack(this.activeArcadeTrack);
        const nextIdx = ARCADE_SOUNDTRACK_TRACKS.findIndex((t) => t.id === nextId);
        if (nextIdx >= 0) {
          this.arcadePlaylistIndex = (nextIdx + 1) % ARCADE_SOUNDTRACK_TRACKS.length;
        }
        const nextDef = getSoundtrackTrackDef(nextId);
        this.startArcadeSoundtrack(nextId, { loop: false });
        this.toasts?.show(`♪ ${nextDef.shortLabel} — ${nextDef.artist}`, 2200);
      }
    }

    if (isTutActive) {
      // No-fail safety during guided practice drills (zero shield-outs, zero wipeout stun locks)
      if (sk.wipeoutTimer > 0) {
        sk.wipeoutTimer = 0;
        sk.invulnTimer = 0.5;
      }
      const latDelta = sk.lateral - this.tutorialPrevLat;
      this.tutorialPrevLat = sk.lateral;
      const prevIdx = this.tutorial.getSnapshot().stepIndex;
      this.tutorial.update({
        dt,
        skater: sk,
        events: out.events,
        releasedSnapBoost: out.releasedSnapBoost,
        slalomHit: out.events.some((e) => e.type === 'slalom_gate'),
        lateralDelta: latDelta,
      });
      const tutSnap = this.tutorial.getSnapshot();
      if (tutSnap.stepIndex !== prevIdx || (tutSnap.celebrating && this.tutorialLastStepIndex !== 999)) {
        this.audio.playSfx('perfect_push');
        this.tutorialLastStepIndex = tutSnap.celebrating ? 999 : tutSnap.stepIndex;
      }
      if ((tutSnap.finished && !tutSnap.skipped) || out.finished) {
        const allStepsDone = (tutSnap.finished && !tutSnap.skipped) || tutSnap.celebrating;
        const clearedSteps = allStepsDone ? tutSnap.stepCount : tutSnap.stepIndex;
        this.openTutorialCompleteModal(allStepsDone, clearedSteps, tutSnap.stepCount);
        return;
      }
    } else if (this.mode.spline) {
      const frame = this.mode.spline.sample(sk.s);
      const wp = this.mode.spline.trackToWorld(sk.s, sk.lateral, sk.y);
      const yaw = -Math.atan2(frame.tangent.x, -frame.tangent.z);
      this.ghostRecorder.record(dt, wp.x, wp.y, wp.z, yaw, sk.pose);
    } else {
      this.ghostRecorder.record(dt, sk.x, sk.y, sk.z, -sk.heading, sk.pose);
    }

    this.audio.update({
      dt,
      playing: true,
      speed: this.mode.skater.speed,
      grounded: this.mode.skater.grounded,
      powersliding: this.mode.skater.powersliding,
      slideCharge: this.mode.skater.slideCharge,
      bpm: hud.bpm,
      flowActive: this.mode.skater.flowActive,
      combo: this.mode.skater.combo,
    });

    for (const ev of out.events) {
      if (ev.type === 'perfect_push') this.audio.playSfx('perfect_push');
      else if (ev.type === 'good_push') this.audio.playSfx('push');
      else if (ev.type === 'jump' || ev.type === 'ramp_launch') this.audio.playSfx('jump');
      else if (ev.type === 'snap_boost') this.audio.playSfx('snap_boost');
      else if (ev.type === 'near_miss') this.audio.playSfx('near_miss');
      else if (ev.type === 'flow_enter') this.audio.playSfx('flow_enter');
      else if (ev.type === 'rhythm_perfect') {
        this.audio.playSfx('rhythm_perfect');
        this.scene.particles.emitBurst(this.scene.skaterMesh.root.position.clone(), 0xffd84d, 10, 7);
      } else if (ev.type === 'rhythm_great') {
        this.audio.playSfx('rhythm_great');
        this.scene.particles.emitBurst(this.scene.skaterMesh.root.position.clone(), 0x00e5ff, 6, 5);
      } else if (ev.type === 'rhythm_good') {
        this.audio.playSfx('rhythm_good');
      } else if (ev.type === 'rhythm_miss') {
        this.audio.playSfx('rhythm_miss');
      } else if (ev.type === 'rhythm_spin_complete') {
        this.audio.playSfx('rhythm_spin');
        this.scene.particles.emitBurst(this.scene.skaterMesh.root.position.clone(), 0xff2bd6, 20, 10);
      } else if (ev.type === 'finale_stop') {
        this.audio.playSfx('rhythm_finale');
        this.scene.particles.emitBurst(this.scene.skaterMesh.root.position.clone(), 0xffd84d, 28, 11);
      }
    }

    if (out.shieldHit && !isTutActive) {
      this.audio.playSfx('shield_hit');
      this.scene.cameraRig.triggerShake(0.42, 0.25);
      const wp = this.mode.spline?.trackToWorld(
        this.mode.skater.s,
        this.mode.skater.lateral,
        this.mode.skater.y + 1,
      );
      if (wp) {
        this.scene.particles.emitBurst(
          this.scene.skaterMesh.root.position.clone().set(wp.x, wp.y, wp.z),
          0xff3055,
          24,
          10,
        );
      }
    }
    if (out.releasedSnapBoost) {
      this.scene.cameraRig.triggerShake(0.2, 0.18);
      this.scene.particles.emitBurst(
        this.scene.skaterMesh.root.position.clone(),
        0xffb800,
        18,
        9,
      );
    }
    if (out.finished && !isTutActive) {
      this.audio.playSfx('finish');
      this.lastResult = this.mode.buildResult();
      const scoreInt =
        this.lastResult.mode === 'figure' && this.lastResult.judgeScores
          ? Math.round(this.lastResult.judgeScores.total * 10)
          : this.lastResult.score;
      const recordedGhost = this.ghostRecorder.finish(scoreInt);
      const prog = this.store.recordRun(this.lastResult, {
        experimental: this.experimentalRun,
        utcDate: this.runUtcDate,
      });
      const resMode = this.lastResult.mode;
      const shouldSavePbGhost = prog.newPb && !this.experimentalRun;
      const encTok = ++this.ghostEncodeToken;
      void encodeGhostHash(recordedGhost).then((hash) => {
        if (encTok !== this.ghostEncodeToken) return;
        this.lastGhostHash = hash;
        if (shouldSavePbGhost) this.store.setPbGhost(resMode, hash);
      });
      this.applySavedState();
      const badgesEl = document.getElementById('results-badges');
      if (badgesEl) {
        badgesEl.replaceChildren();
        const addBadge = (text: string, variant: 'pb' | 'ach') => {
          const span = document.createElement('span');
          span.className = variant === 'pb' ? 'result-badge result-badge-pb' : 'result-badge result-badge-ach';
          span.textContent = text;
          badgesEl.appendChild(span);
        };
        if (prog.newPb) addBadge('NEW PB', 'pb');
        for (const a of prog.unlockedAchievements) {
          addBadge(`★ ${a.label} +${a.rewardNc} NC`, 'ach');
        }
      }
      const resStatus = document.getElementById('results-status');
      if (resStatus) resStatus.textContent = '';
      this.screen = 'results';
      this.activeArcadeTrack = null;
      this.audio.stopTrack();
      this.scene.particles.clear();
      this.input.clearHeld();
      this.renderResults();
      this.syncOverlays();
      if (this.resultsDialog && !this.resultsDialog.open) this.resultsDialog.showModal();
    }
  }

  private loadGhostFromHash(): void {
    const hash = window.location.hash;
    if (!hash || !hash.includes('ghost=')) return;
    void decodeGhostHash(hash).then((rec) => {
      if (!rec) return;
      this.rivalGhost = rec;
      if (this.screen === 'hub') {
        this.ghostPlayer.load(rec);
        this.activeSeed = rec.seed;
      }
      this.toasts?.show(`Rival ghost loaded (${rec.mode.toUpperCase()})!`, 2600);
    });
  }

  private applySavedState(): void {
    const data = this.store.getData();
    this.scene.skaterMesh.setStyle(data.equipped.skate, data.equipped.palette, data.equipped.trail);
    this.audio.setSkateStyle(data.equipped.skate);
    this.audio.setVolume(data.settings.volume);
    this.muted = data.settings.muted;
    this.audio.setMuted(this.muted);
    this.input.setTiltSensitivity(data.settings.tiltSensitivity);
    this.input.getTiltController().setNeutralDeg(data.settings.tiltNeutralDeg);
    // Restore non-permission control modes cleanly without clobbering active session tilt
    const currentCtrl = this.input.getControlMode();
    const restoredCtrl: MobileControlMode =
      currentCtrl === 'tilt'
        ? 'tilt'
        : data.settings.mobileControl === 'tilt'
          ? 'gesture'
          : data.settings.mobileControl;
    if (restoredCtrl !== currentCtrl) {
      this.input.setControlMode(restoredCtrl);
    }
    const ctrlSelect = document.getElementById('opt-control-mode') as HTMLSelectElement | null;
    if (ctrlSelect) ctrlSelect.value = restoredCtrl;
    const tiltSens = document.getElementById('opt-tilt-sens') as HTMLInputElement | null;
    if (tiltSens) tiltSens.value = String(Math.round(data.settings.tiltSensitivity * 100));
    const tiltRow = document.getElementById('tilt-settings-row');
    if (tiltRow) tiltRow.hidden = restoredCtrl !== 'tilt';
    const muteBtn = document.getElementById('btn-mute-toggle');
    if (muteBtn) muteBtn.textContent = this.muted ? '✕' : '♪';
    const volInput = document.getElementById('opt-volume') as HTMLInputElement | null;
    if (volInput) volInput.value = String(Math.round(data.settings.volume * 100));
    const creditsEl = document.getElementById('hub-credits-pill');
    if (creditsEl) creditsEl.textContent = `${data.credits.toLocaleString()} NC`;
    const gCredits = document.getElementById('garage-credits');
    if (gCredits) gCredits.textContent = `${data.credits.toLocaleString()} NC`;
    this.reducedMotion = data.settings.reducedMotion || (this.reducedMotionQuery?.matches ?? false);
    this.attractPaused = this.reducedMotion;
    if (isValidFigureRoutineId(data.settings.figureRoutine)) {
      this.selectedFigureRoutine = data.settings.figureRoutine;
    }
    if (isValidFigureDifficultyId(data.settings.figureDifficulty)) {
      this.selectedFigureDifficulty = data.settings.figureDifficulty;
    }
    if (isValidArcadeTrackSelection(data.settings.cardioTrack)) {
      this.selectedCardioTrack = data.settings.cardioTrack;
    }
    if (isValidArcadeTrackSelection(data.settings.downhillTrack)) {
      this.selectedDownhillTrack = data.settings.downhillTrack;
    }
    this.syncFigureSelectors();
    this.syncArcadeTrackSelectors();
    this.syncMotionButton();
    this.syncOverlays();
  }

  private renderGarage(focusKey?: string): void {
    const body = document.getElementById('garage-body');
    if (!body) return;
    const statusEl = document.getElementById('garage-status');
    const data = this.store.getData();
    body.replaceChildren();

    const sections: Array<{
      title: string;
      category: 'skate' | 'palette' | 'trail';
      items: readonly { id: string; label: string; price: number; note: string }[];
      unlocked: string[];
      equipped: string;
    }> = [
      { title: 'SKATE MODELS', category: 'skate', items: SKATE_CATALOG, unlocked: data.unlocked.skates, equipped: data.equipped.skate },
      { title: 'LED PALETTES', category: 'palette', items: PALETTE_CATALOG, unlocked: data.unlocked.palettes, equipped: data.equipped.palette },
      { title: 'TRAIL STYLES', category: 'trail', items: TRAIL_CATALOG, unlocked: data.unlocked.trails, equipped: data.equipped.trail },
    ];

    const SKATE_SPECS: Record<string, string> = {
      urban_inline: '4×80',
      speed_3x110: '3×110',
      retro_quads: 'QUAD',
      figure_blades: 'BLADE',
    };
    const SWATCH_BG: Record<string, string> = {
      cyber_cyan: '#00e5ff',
      vapor_magenta: '#ff2bd6',
      solar_gold: '#ffb800',
      hyper_lime: '#39ff88',
      neon_ribbon: 'linear-gradient(90deg, #00e5ff, #00b8d4)',
      spark_plasma: 'linear-gradient(90deg, #00e5ff, #ff2bd6, #ffb800)',
      holo_grid: 'linear-gradient(90deg, #7c4dff, #00e5ff)',
      prism_wave: 'linear-gradient(90deg, #ffb800, #ff2bd6, #39ff88)',
    };

    let focusTarget: HTMLButtonElement | null = null;
    for (const sec of sections) {
      const wrap = document.createElement('div');
      const h = document.createElement('div');
      h.className = 'garage-section-title';
      h.textContent = sec.title;
      wrap.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'garage-grid';
      for (const item of sec.items) {
        const isUnlocked = sec.unlocked.includes(item.id);
        const isEq = sec.equipped === item.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'garage-item';
        const key = `${sec.category}:${item.id}`;
        btn.dataset['equipped'] = isEq ? 'true' : 'false';
        btn.dataset['locked'] = !isUnlocked && data.credits < item.price ? 'true' : 'false';
        btn.dataset['itemKey'] = key;
        const row = document.createElement('div');
        row.className = 'garage-item-row';
        const swatchBg = SWATCH_BG[item.id];
        if (swatchBg) {
          const sw = document.createElement('span');
          sw.className = 'garage-swatch';
          sw.style.background = swatchBg;
          row.appendChild(sw);
        }
        const title = document.createElement('strong');
        title.textContent = item.label;
        row.appendChild(title);
        const spec = SKATE_SPECS[item.id];
        if (spec) {
          const sp = document.createElement('span');
          sp.className = 'garage-spec';
          sp.textContent = spec;
          row.appendChild(sp);
        }
        const meta = document.createElement('span');
        meta.className = 'garage-item-meta';
        meta.textContent = isEq ? 'EQUIPPED' : isUnlocked ? 'OWNED' : `${item.price} NC`;
        btn.append(row, meta);
        btn.addEventListener('click', () => {
          const res = this.store.equipOrBuy(sec.category, item.id);
          if (res.ok) {
            this.applySavedState();
            this.renderGarage(key);
            if (statusEl) {
              statusEl.textContent = `${item.label} ${isUnlocked ? 'equipped!' : 'unlocked & equipped!'}`;
            }
          } else if (statusEl) {
            statusEl.textContent = `Need ${item.price} NC (have ${res.creditsRemaining} NC).`;
          }
        });
        if (focusKey && key === focusKey) focusTarget = btn;
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);
      body.appendChild(wrap);
    }
    focusTarget?.focus();
  }

  private renderCareer(): void {
    const body = document.getElementById('career-body');
    if (!body) return;
    const data = this.store.getData();
    body.replaceChildren();

    const stats = document.createElement('div');
    stats.className = 'results-grid';
    const cells: Array<[string, string]> = [
      ['TOTAL RUNS', String(data.careerStats.totalRuns)],
      ['DAILY STREAK', `${data.streaks.currentDailyStreak}d`],
      ['CARDIO PB', data.personalBests.cardio.bestScore > 0 ? data.personalBests.cardio.bestScore.toLocaleString() : '—'],
      ['FIGURE PB', data.personalBests.figure.bestTotal > 0 ? `${data.personalBests.figure.bestTotal.toFixed(1)} (${data.personalBests.figure.bestGrade})` : '—'],
      ['DOWNHILL PB', data.personalBests.downhill.bestTimeMs ? `${(data.personalBests.downhill.bestTimeMs / 1000).toFixed(2)}s` : '—'],
      ['SNAP BOOSTS', String(data.careerStats.totalSnapBoosts)],
    ];
    for (const [k, v] of cells) {
      const box = document.createElement('div');
      const lab = document.createElement('span');
      lab.className = 'hud-label';
      lab.textContent = k;
      const val = document.createElement('strong');
      val.textContent = v;
      box.append(lab, val);
      stats.appendChild(box);
    }
    body.appendChild(stats);

    const achTitle = document.createElement('div');
    achTitle.className = 'garage-section-title';
    achTitle.textContent = `ACHIEVEMENTS (${data.achievements.length}/${ACHIEVEMENT_CATALOG.length})`;
    body.appendChild(achTitle);

    const achGrid = document.createElement('div');
    achGrid.className = 'ach-grid';
    for (const a of ACHIEVEMENT_CATALOG) {
      const un = data.achievements.includes(a.id);
      const card = document.createElement('div');
      card.className = 'ach-card';
      card.dataset['unlocked'] = un ? 'true' : 'false';
      const t = document.createElement('strong');
      t.textContent = `${un ? '★ ' : ''}${a.label}`;
      const d = document.createElement('span');
      d.textContent = `${a.desc} (+${a.rewardNc} NC)`;
      card.append(t, d);
      achGrid.appendChild(card);
    }
    body.appendChild(achGrid);
  }

  private openTutorialCompleteModal(
    allStepsDone: boolean,
    clearedSteps: number,
    totalSteps: number,
  ): void {
    const m = this.mode.id;
    this.tutorial.skip();
    if (allStepsDone) {
      this.store.markTutorialCompleted(m);
    }
    this.audio.stopTrack();
    this.audio.playSfx('finish');
    this.scene.particles.clear();
    this.input.clearHeld();
    this.activeArcadeTrack = null;
    this.screen = 'tutorial_complete';

    const tagEl = document.getElementById('tut-complete-tag');
    const titleEl = document.getElementById('tut-complete-title');
    const subEl = document.getElementById('tut-complete-sub');
    const contBtn = document.getElementById('btn-tutorial-continue');

    if (m === 'figure') {
      const routineLabel = getFigureRoutineDef(
        this.activeFigureRoutine ?? this.selectedFigureRoutine,
      ).label;
      const diffLabel = getFigureDifficultyDef(
        this.activeFigureDifficulty ?? this.selectedFigureDifficulty,
      ).label;
      if (tagEl) tagEl.textContent = 'FIGURE & FREESTYLE JAM · TUTORIAL';
      if (titleEl) titleEl.textContent = allStepsDone ? 'WARMUP COMPLETE!' : 'PRACTICE ROUND FINISHED';
      if (subEl) {
        subEl.textContent = allStepsDone
          ? `All ${totalSteps} Figure drills cleared! Ready for ${routineLabel} (${diffLabel}) — Act 1?`
          : `Warmup track finished (${clearedSteps}/${totalSteps} drills cleared). Continue to ${routineLabel} (${diffLabel}) — Act 1 or repeat the tutorial to practice more.`;
      }
      if (contBtn) contBtn.textContent = 'Continue to Act 1';
    } else if (m === 'downhill') {
      if (tagEl) tagEl.textContent = 'DOWNHILL POWERSLIDE BOMB · TUTORIAL';
      if (titleEl) titleEl.textContent = allStepsDone ? 'DRILL COMPLETE!' : 'PRACTICE RUN FINISHED';
      if (subEl) {
        subEl.textContent = allStepsDone
          ? `All ${totalSteps} Downhill drills cleared! Ready to drop into the 2,600m descent or repeat the tutorial?`
          : `Practice descent finished (${clearedSteps}/${totalSteps} drills cleared). Drop into the real run or repeat the tutorial.`;
      }
      if (contBtn) contBtn.textContent = 'Drop Into Run';
    } else {
      if (tagEl) tagEl.textContent = 'SPEED CARDIO RUSH · TUTORIAL';
      if (titleEl) titleEl.textContent = allStepsDone ? 'DRILL COMPLETE!' : 'PRACTICE ROUND FINISHED';
      if (subEl) {
        subEl.textContent = allStepsDone
          ? `All ${totalSteps} Speed Cardio drills cleared! Ready to start your 90s run or repeat the tutorial?`
          : `Practice run finished (${clearedSteps}/${totalSteps} drills cleared). Continue to your 90s run or repeat the tutorial.`;
      }
      if (contBtn) contBtn.textContent = 'Continue to Run';
    }

    this.syncOverlays();
    if (this.tutorialCompleteDialog) {
      this.tutorialCompleteDialog.removeAttribute('data-closing');
      if (!this.tutorialCompleteDialog.open) this.tutorialCompleteDialog.showModal();
    }
  }

  private renderResults(): void {
    const res = this.lastResult;
    if (!res) return;
    const set = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set(
      'res-mode-tag',
      res.mode === 'figure'
        ? 'FIGURE & FREESTYLE JAM'
        : res.mode === 'downhill'
          ? 'DOWNHILL POWERSLIDE BOMB'
          : 'SPEED CARDIO RUSH',
    );
    set(
      'res-title',
      res.mode === 'figure'
        ? 'ROUTINE COMPLETE!'
        : res.mode === 'downhill'
          ? `${res.completed ? 'FINISH' : 'DNF'} · ${((res.downhillTimeMs ?? 0) / 1000).toFixed(2)}s`
          : res.survived
            ? 'RUN COMPLETE!'
            : 'SHIELDS DEPLETED',
    );
    set('res-score', res.score.toLocaleString());
    set('res-combo', `x${res.maxCombo}`);
    if (res.mode === 'figure' && res.judgeScores) {
      set('res-speed-label', 'NEXT RANK');
      set('res-speed', formatNextRank(res.judgeScores.total));
      set('res-snaps-label', 'ACCURACY');
      set(
        'res-snaps',
        res.rhythmStats
          ? `${Math.round(res.rhythmStats.accuracyPct)}% · ${res.rhythmStats.perfect}P`
          : '—',
      );
    } else {
      set('res-speed-label', 'TOP SPEED');
      set('res-speed', `${Math.round(res.maxSpeed * 3.6)} KM/H`);
      set('res-snaps-label', 'SNAP BOOSTS');
      set('res-snaps', String(res.snapBoostCount));
    }
    set('res-credits', `+${res.creditsEarned} NC`);
    const judgePanel = document.getElementById('res-judges');
    if (judgePanel) {
      if (res.judgeScores) {
        judgePanel.hidden = false;
        set('judge-tech', res.judgeScores.technical.toFixed(1));
        set('judge-flow', res.judgeScores.flow.toFixed(1));
        set('judge-style', res.judgeScores.style.toFixed(1));
        set('judge-total', `${res.judgeScores.total.toFixed(1)} / 30`);
        set('judge-grade', res.judgeScores.grade);
      } else {
        judgePanel.hidden = true;
      }
    }
    const nextBtn = document.getElementById('btn-next-routine');
    const retryBtn = document.getElementById('btn-retry');
    if (nextBtn) {
      if (res.mode === 'figure') {
        const nextId = this.getNextFigureRoutine(res.figureRoutineId ?? this.selectedFigureRoutine);
        nextBtn.hidden = false;
        nextBtn.textContent = `Next: ${getFigureRoutineDef(nextId).shortLabel} →`;
        retryBtn?.classList.remove('btn-primary');
        retryBtn?.classList.add('btn-ghost');
      } else {
        nextBtn.hidden = true;
        retryBtn?.classList.remove('btn-ghost');
        retryBtn?.classList.add('btn-primary');
      }
    }
  }

  private updateHud(dt = FIXED_DT): void {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    const h = this.mode.getHudState();
    const snap = this.mode.getRenderSnapshot();
    if (h.mode === 'figure' && h.rhythm && this.rhythmRenderer) {
      this.rhythmRenderer.render(h.rhythm, dt, this.reducedMotion);
    }
    if (this.scoreEl) this.scoreEl.textContent = h.score.toLocaleString();
    if (this.speedEl) this.speedEl.textContent = `${h.speedKmh}`;
    if (this.comboEl) this.comboEl.textContent = `x${h.combo}`;
    if (this.timerEl) {
      this.timerEl.textContent =
        h.mode === 'downhill'
          ? `${h.timeRemainingSec.toFixed(1)}s`
          : `${Math.ceil(h.timeRemainingSec)}s`;
    }
    if (this.bpmValEl) {
      if (h.mode === 'cardio' && h.cardioBpm !== undefined) {
        this.bpmValEl.textContent = h.inTargetZone ? `${h.cardioBpm} ♥` : `${h.cardioBpm}`;
        if (this.bpmUnitEl) this.bpmUnitEl.textContent = 'HR';
        if (this.bpmWrapEl) this.bpmWrapEl.dataset['zone'] = h.inTargetZone ? 'true' : 'false';
      } else {
        this.bpmValEl.textContent = `${h.bpm}`;
        if (this.bpmUnitEl) this.bpmUnitEl.textContent = 'BPM';
        if (this.bpmWrapEl) this.bpmWrapEl.dataset['zone'] = 'false';
      }
    }
    if (this.beatDotEl) {
      const pulse = Math.max(0, 1 - snap.beatPhase * 4);
      this.beatDotEl.style.transform = `scale(${1 + pulse * 0.65})`;
    }
    if (this.waveEl) {
      this.waveEl.textContent =
        h.mode === 'downhill' ? `${h.waveLabel ?? 'SECTOR'} · TIME` : (h.waveLabel ?? 'CARDIO');
    }
    if (this.shieldsEl) {
      if (h.mode === 'figure') {
        this.shieldsEl.setAttribute('aria-label', 'Rhythm Accuracy');
        this.shieldsEl.textContent = h.rhythm
          ? `${Math.round(h.rhythm.accuracyPct)}% ACC`
          : h.spinRpm && h.spinRpm > 0
            ? `${h.spinRpm} RPM`
            : '3 JUDGES';
      } else if (h.mode === 'downhill') {
        this.shieldsEl.setAttribute('aria-label', 'Distance Remaining');
        const remM = Math.max(0, (h.courseLengthM ?? 2600) - h.distanceM);
        this.shieldsEl.textContent = `${remM}m LEFT`;
      } else {
        this.shieldsEl.setAttribute('aria-label', 'Energy Shields');
        const cur = h.shieldsRemaining ?? 0;
        const max = h.maxShields ?? 3;
        this.shieldsEl.textContent = '◆'.repeat(cur) + '◇'.repeat(Math.max(0, max - cur));
      }
    }
    const slideLabelEl = document.getElementById('hud-slide-label');
    if (slideLabelEl) {
      slideLabelEl.textContent =
        h.mode === 'figure'
          ? (h.rhythm?.activeMoveLabel ?? (h.finaleActive ? 'FINALE POSE' : 'DANCE FLOW'))
          : 'SLIDE CHARGE';
    }
    if (this.flowFillEl) {
      this.flowFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, h.flowMeter))})`;
      this.flowFillEl.dataset['active'] = h.flowActive ? 'true' : 'false';
    }
    if (this.flowLabelEl) {
      this.flowLabelEl.textContent = h.flowActive ? 'FLOW OVERDRIVE x2' : 'FLOW METER';
    }
    if (this.slideFillEl) {
      this.slideFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, h.slideCharge))})`;
    }
    if (this.calloutEl) {
      const latest = this.screen === 'playing' ? h.callouts[h.callouts.length - 1] : undefined;
      this.calloutEl.textContent = latest?.label ?? '';
      this.calloutEl.hidden = !latest;
    }
    if (this.turnWarnEl) {
      if (this.screen === 'playing' && h.turnWarning) {
        this.turnWarnEl.hidden = false;
        this.turnWarnEl.textContent =
          h.turnWarning.dir > 0 ? 'SLIDE RIGHT »»' : '«« SLIDE LEFT';
      } else {
        this.turnWarnEl.hidden = true;
      }
    }
    if (this.tutorialBannerEl) {
      const tut = this.tutorial.getSnapshot();
      const showTut = this.screen === 'playing' && tut.active;
      this.tutorialBannerEl.hidden = !showTut;
      document.body.dataset['tutorial'] = showTut ? 'true' : 'false';
      if (showTut) {
        this.tutorialBannerEl.dataset['celebrating'] = tut.celebrating ? 'true' : 'false';
        if (this.tutorialStepBadgeEl) {
          this.tutorialStepBadgeEl.textContent = tut.celebrating
            ? 'TUTORIAL COMPLETE'
            : `PRACTICE · STEP ${tut.stepIndex + 1} / ${tut.stepCount}`;
        }
        if (this.tutorialTitleEl) this.tutorialTitleEl.textContent = tut.title;
        if (this.tutorialHintDesktopEl) this.tutorialHintDesktopEl.textContent = tut.desktopHint;
        if (this.tutorialHintTouchEl) this.tutorialHintTouchEl.textContent = tut.touchHint;
        if (this.tutorialProgressFillEl) {
          this.tutorialProgressFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, tut.progress01))})`;
        }
      }
    }
  }

  private readonly loop = (nowMs: number): void => {
    if (this.contextLost) return;
    const rawDtMs = nowMs - this.lastFrameMs;
    this.lastFrameMs = nowMs;
    if (rawDtMs > 0 && rawDtMs < 5000) {
      this.frameTimesMs.push(rawDtMs);
      if (this.frameTimesMs.length > 600) this.frameTimesMs.shift();
    }

    const dt = Math.min(0.1, Math.max(0, rawDtMs / 1000));
    this.totalElapsedSec += dt;
    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const snapshot = this.mode.getRenderSnapshot();
    const ghostMeta = this.ghostPlayer.getMetadata();
    const showGhost =
      this.screen === 'playing' &&
      ghostMeta !== null &&
      ghostMeta.mode === this.mode.id &&
      ghostMeta.seed === this.activeSeed;
    const gf = showGhost ? this.ghostPlayer.sample(this.mode.skater.elapsedSec) : null;
    this.scene.renderFrame({
      dt,
      elapsedSec: this.totalElapsedSec,
      skater: this.mode.skater,
      snapshot,
      attractMode: this.screen === 'hub',
      attractPaused: this.attractPaused,
      garageMode: Boolean(this.garageDialog?.open),
      resultsMode: this.screen === 'results' || this.screen === 'tutorial_complete',
      reducedMotion: this.reducedMotion,
      emittingVfx: this.screen === 'playing',
      ghostState:
        gf && gf.visible
          ? {
              visible: true,
              pos: this.ghostScratchPos.set(gf.x, gf.y, gf.z),
              yaw: gf.yaw,
              pose: gf.pose,
            }
          : undefined,
    });
    this.updateHud(dt);
    this.rafId = requestAnimationFrame(this.loop);
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.rhythmRenderer?.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.screen?.orientation?.removeEventListener?.('change', this.handleOrientationChange);
    this.reducedMotionQuery?.removeEventListener?.('change', this.handleReducedMotionChange);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('error', this.handleWindowError);
    this.input.detach();
    this.audio.dispose();
    this.scene.dispose();
  }
}
