import { AudioEngine, renderAuditAudioClip } from './audio/AudioEngine';
import { DEFAULT_TUNING, decodeVariantParam, mergeTuning, type TuningConfig } from './core/TuningConfig';
import { FIXED_DT, type GameModeId, type InputFrame, type MobileControlMode, type RunResult } from './core/types';
import { InputManager } from './input/InputManager';
import { DownhillBombMode } from './modes/DownhillBombMode';
import { FigureFreestyleMode } from './modes/FigureFreestyleMode';
import type { MiniGameMode, ModeHudSnapshot } from './modes/MiniGameMode';
import { SpeedCardioMode } from './modes/SpeedCardioMode';
import { createBotPolicy, type BotPersonaId, type BotPolicy } from './playtest/BotPolicies';
import { SynthwaveScene } from './render/SynthwaveScene';
import { closeDialogAnimated, enhanceDialog } from '../ui/DialogHelpers';
import { initModeCarousel } from '../ui/ModeCarousel';
import { ToastManager } from '../ui/ToastManager';

export type AppScreen = 'hub' | 'playing' | 'paused' | 'results';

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
  startRun: (mode?: GameModeId, seed?: number) => void;
  setAutopilot: (persona: BotPersonaId | null) => void;
  injectInput: (frame: Partial<InputFrame> | null) => void;
  stepFrames: (count: number) => void;
  renderAudioClipB64: (bpm: number, bars: number, layer: 1 | 2 | 3 | 4) => Promise<{ b64: string; sampleRate: number; channels: number; durationSec: number }>;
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

export class GameController {
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: SynthwaveScene;
  private readonly input: InputManager;
  private readonly audio = new AudioEngine();
  private readonly toasts: ToastManager | null;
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
  private auditSynthetic: Partial<InputFrame> | null = null;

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
  private readonly pauseDialog: HTMLDialogElement | null;
  private readonly resultsDialog: HTMLDialogElement | null;
  private readonly scoreEl: HTMLElement | null;
  private readonly speedEl: HTMLElement | null;
  private readonly comboEl: HTMLElement | null;
  private readonly timerEl: HTMLElement | null;
  private readonly bpmValEl: HTMLElement | null;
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
    this.reducedMotion = e.matches;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = this.reducedMotionQuery?.matches ?? false;
    this.reducedMotionQuery?.addEventListener?.('change', this.handleReducedMotionChange);

    const params = new URLSearchParams(window.location.search);
    const variantPatch = decodeVariantParam(params.get('variant'));
    this.tuning = variantPatch ? mergeTuning(DEFAULT_TUNING, variantPatch) : DEFAULT_TUNING;
    this.activeSeed = Number(params.get('seed') ?? 20261229) || 20261229;

    this.hudEl = document.getElementById('hud-layer');
    this.hubEl = document.getElementById('hub-overlay');
    this.padsEl = document.getElementById('arcade-pads');
    this.pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement | null;
    this.resultsDialog = document.getElementById('results-dialog') as HTMLDialogElement | null;
    this.scoreEl = document.getElementById('hud-score');
    this.speedEl = document.getElementById('hud-speed');
    this.comboEl = document.getElementById('hud-combo');
    this.timerEl = document.getElementById('hud-timer');
    this.bpmValEl = document.getElementById('hud-bpm-val');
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

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.scene = new SynthwaveScene(canvas, w, h);
    this.mode = new SpeedCardioMode();
    this.mode.init(this.activeSeed, this.tuning);

    this.input = new InputManager({
      onFirstGesture: () => this.audio.unlock(),
      onRestart: () => {
        if (this.screen !== 'hub') this.startRun(this.mode.id, this.activeSeed);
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

    this.bindButtons();
    this.bindResize();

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
        startRun: (mode = 'cardio', seed = this.activeSeed) => {
          this.startRun(mode, seed);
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
          this.auditSynthetic = frame;
        },
        stepFrames: (count) => {
          const n = Math.max(0, Math.min(3600, Math.floor(count)));
          for (let i = 0; i < n; i += 1) {
            this.stepSimulation(FIXED_DT);
            this.totalElapsedSec += FIXED_DT;
          }
          this.scene.renderFrame({
            dt: FIXED_DT,
            elapsedSec: this.totalElapsedSec,
            skater: this.mode.skater,
            snapshot: this.mode.getRenderSnapshot(),
            attractMode: this.screen === 'hub',
            attractPaused: this.attractPaused,
            garageMode: false,
            reducedMotion: this.reducedMotion,
          });
          this.updateHud();
        },
        renderAudioClipB64: async (bpm, bars, layer) => {
          const clip = await renderAuditAudioClip({ bpm, bars, layer });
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
      this.startRun('cardio', this.activeSeed);
    });
    document.getElementById('btn-play-figure')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun('figure', this.activeSeed);
    });
    document.getElementById('btn-play-downhill')?.addEventListener('click', () => {
      this.audio.unlock();
      this.startRun('downhill', this.activeSeed);
    });
    document.getElementById('btn-retry')?.addEventListener('click', () => {
      if (this.resultsDialog?.open) void closeDialogAnimated(this.resultsDialog);
      this.startRun(this.mode.id, this.activeSeed);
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
      this.toasts?.show(this.muted ? 'Audio muted' : 'Audio enabled', 1800);
    });
    const volInput = document.getElementById('opt-volume') as HTMLInputElement | null;
    volInput?.addEventListener('input', () => {
      this.audio.unlock();
      this.audio.setVolume(Number(volInput.value) / 100);
    });
    const motionBtn = document.getElementById('btn-motion-toggle');
    motionBtn?.addEventListener('click', () => {
      this.attractPaused = !this.attractPaused;
      motionBtn.textContent = this.attractPaused ? 'Play Motion' : 'Pause Motion';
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
            ctrlSelect.value = 'gesture';
            if (tiltRow) tiltRow.hidden = true;
            this.toasts?.show(
              res.reason === 'denied'
                ? 'Motion permission denied — using Gesture Flow'
                : 'Tilt sensor unavailable — using Gesture Flow',
              2800,
            );
          } else {
            if (tiltRow) tiltRow.hidden = false;
            this.toasts?.show('Tilt-to-Carve enabled! Tap Calibrate to zero', 2400);
          }
          this.syncOverlays();
        });
      } else {
        this.input.setControlMode(next);
        if (tiltRow) tiltRow.hidden = true;
        this.syncOverlays();
      }
    });
    const tiltSens = document.getElementById('opt-tilt-sens') as HTMLInputElement | null;
    tiltSens?.addEventListener('input', () => {
      this.input.setTiltSensitivity(Number(tiltSens.value) / 100);
    });
    document.getElementById('btn-tilt-calibrate')?.addEventListener('click', () => {
      this.input.calibrateTiltNeutral();
      this.toasts?.show('Neutral tilt calibrated', 1800);
    });
  }

  private goToHub(): void {
    this.screen = 'hub';
    this.input.clearHeld();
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

  startRun(modeId: GameModeId = 'cardio', seed = this.activeSeed): void {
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
    this.audio.resetSequencer();
    this.mode =
      modeId === 'figure'
        ? new FigureFreestyleMode()
        : modeId === 'downhill'
          ? new DownhillBombMode()
          : new SpeedCardioMode();
    this.mode.init(this.activeSeed, this.tuning);
    this.autopilot?.reset(this.activeSeed);
    this.auditSynthetic = null;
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
    if (this.screen === 'hub' || this.screen === 'results') return;
    this.screen = paused ? 'paused' : 'playing';
    this.input.clearHeld();
    if (paused) {
      if (this.pauseDialog) {
        this.pauseDialog.removeAttribute('data-closing');
        if (!this.pauseDialog.open) this.pauseDialog.showModal();
      }
    } else if (this.pauseDialog?.open) {
      void closeDialogAnimated(this.pauseDialog);
    }
    this.syncOverlays();
  }

  private syncOverlays(): void {
    if (this.hubEl) this.hubEl.hidden = this.screen !== 'hub';
    if (this.hudEl) this.hudEl.hidden = this.screen !== 'playing' && this.screen !== 'paused';
    if (this.padsEl) {
      const showPads = this.screen === 'playing' && this.input.getControlMode() === 'pads';
      this.padsEl.hidden = !showPads;
      this.padsEl.querySelectorAll<HTMLElement>('.pad-btn-spin').forEach((btn) => {
        btn.hidden = this.mode.id !== 'figure';
      });
    }
  }

  private sampleInput(): InputFrame {
    if (this.autopilot) {
      return this.autopilot.decide(this.mode.getObservation());
    }
    const base = this.input.sample();
    if ((import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1') && this.auditSynthetic) {
      return { ...base, ...this.auditSynthetic };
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

    const inputFrame = this.sampleInput();
    const out = this.mode.step(dt, inputFrame);
    const hud = this.mode.getHudState();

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
    }

    if (out.shieldHit) {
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
    if (out.finished) {
      this.audio.playSfx('finish');
      this.lastResult = this.mode.buildResult();
      this.screen = 'results';
      this.input.clearHeld();
      this.renderResults();
      this.syncOverlays();
      if (this.resultsDialog && !this.resultsDialog.open) this.resultsDialog.showModal();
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
          ? `FINISH · ${((res.downhillTimeMs ?? 0) / 1000).toFixed(2)}s`
          : res.survived
            ? 'RUN COMPLETE!'
            : 'SHIELDS DEPLETED',
    );
    set('res-score', res.score.toLocaleString());
    set('res-combo', `x${res.maxCombo}`);
    set('res-speed', `${Math.round(res.maxSpeed * 3.6)} KM/H`);
    set('res-snaps', String(res.snapBoostCount));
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
  }

  private updateHud(): void {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    const h = this.mode.getHudState();
    const snap = this.mode.getRenderSnapshot();
    if (this.scoreEl) this.scoreEl.textContent = h.score.toLocaleString();
    if (this.speedEl) this.speedEl.textContent = `${h.speedKmh}`;
    if (this.comboEl) this.comboEl.textContent = `x${h.combo}`;
    if (this.timerEl) {
      this.timerEl.textContent =
        h.mode === 'downhill'
          ? `${h.timeRemainingSec.toFixed(1)}s`
          : `${Math.ceil(h.timeRemainingSec)}s`;
    }
    if (this.bpmValEl) this.bpmValEl.textContent = `${h.bpm}`;
    if (this.beatDotEl) {
      const pulse = Math.max(0, 1 - snap.beatPhase * 4);
      this.beatDotEl.style.transform = `scale(${1 + pulse * 0.65})`;
    }
    if (this.waveEl) this.waveEl.textContent = h.waveLabel ?? 'CARDIO';
    if (this.shieldsEl) {
      if (h.mode === 'figure') {
        this.shieldsEl.setAttribute('aria-label', 'Judge Mode');
        this.shieldsEl.textContent = h.spinRpm && h.spinRpm > 0 ? `${h.spinRpm} RPM` : '3 JUDGES';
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
        h.mode === 'figure' ? (h.finaleActive ? 'FINALE CHARGE' : 'EDGE CHARGE') : 'SLIDE CHARGE';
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
    this.scene.renderFrame({
      dt,
      elapsedSec: this.totalElapsedSec,
      skater: this.mode.skater,
      snapshot,
      attractMode: this.screen === 'hub',
      attractPaused: this.attractPaused,
      garageMode: false,
      reducedMotion: this.reducedMotion,
    });
    this.updateHud();
    this.rafId = requestAnimationFrame(this.loop);
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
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
