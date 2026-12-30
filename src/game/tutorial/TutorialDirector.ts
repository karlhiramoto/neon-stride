import type { GameModeId, SkaterState, TrickEvent } from '../core/types';

export interface TutorialStepDef {
  id: string;
  title: string;
  desktopHint: string;
  touchHint: string;
}

export interface TutorialSnapshot {
  active: boolean;
  mode: GameModeId;
  stepIndex: number;
  stepCount: number;
  title: string;
  desktopHint: string;
  touchHint: string;
  progress01: number;
  justCompletedStep: boolean;
  celebrating: boolean;
  finished: boolean;
  skipped: boolean;
}

export interface TutorialUpdateInput {
  dt: number;
  skater: SkaterState;
  events: ReadonlyArray<TrickEvent>;
  releasedSnapBoost: boolean;
  slalomHit?: boolean;
  lateralDelta?: number;
}

const CARDIO_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'carve',
    title: 'Carve Left & Right',
    desktopHint: 'Hold A / D (or ◄ / ►) to carve across the track',
    touchHint: 'Drag left & right to carve across the track',
  },
  {
    id: 'jump',
    title: 'Jump a Barrier',
    desktopHint: 'Press Space, W, or ↑ to leap over low bars',
    touchHint: 'Swipe up to leap over low bars',
  },
  {
    id: 'duck_or_push',
    title: 'Duck or Beat Push',
    desktopHint: 'Hold C to duck lasers, or tap F on the beat',
    touchHint: 'Swipe down to duck, or tap on the beat',
  },
  {
    id: 'snap_boost',
    title: 'Powerslide → Snap Boost',
    desktopHint: 'Hold Shift to charge yellow slide bar, then release!',
    touchHint: 'Hold swipe down to charge slide, then release!',
  },
];

const FIGURE_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'edges',
    title: 'Tap Left & Right Edges (◀ / ▶)',
    desktopHint: 'Press A / ◄ or D / ► when notes reach the bottom ring',
    touchHint: 'Tap ◀ or ▶ pads when notes reach the bottom ring',
  },
  {
    id: 'hold',
    title: 'Hold a Spiral (▼)',
    desktopHint: 'Hold S / ↓ while the gold bar passes through ▼',
    touchHint: 'Hold the ▼ pad while the gold bar passes through',
  },
  {
    id: 'axel',
    title: 'Launch an Axel Jump (▲)',
    desktopHint: 'Press W, ↑, or Space when the pink ▲ note hits the line',
    touchHint: 'Tap the ▲ pad when the pink note hits the line',
  },
  {
    id: 'spin_burst',
    title: 'Spotlight Spin Burst',
    desktopHint: 'Tap any move keys fast during the pink spin banner!',
    touchHint: 'Tap any dance pads fast during the pink spin banner!',
  },
];

const DOWNHILL_STEPS: readonly TutorialStepDef[] = [
  {
    id: 'carve_canyon',
    title: 'Carve the Canyon',
    desktopHint: 'Steer with A / D (or ◄ / ►) down the banked slope',
    touchHint: 'Drag left & right down the banked slope',
  },
  {
    id: 'snap_turn',
    title: 'Powerslide & Snap Boost',
    desktopHint: 'Hold Shift to carve tight turns, release for a boost!',
    touchHint: 'Hold swipe down to carve tight, release for a boost!',
  },
  {
    id: 'jump_or_gate',
    title: 'Jump or Hit a Slalom Gate',
    desktopHint: 'Press Space to jump or pass through an amber slalom gate',
    touchHint: 'Swipe up to jump or carve through an amber gate',
  },
];

function stepsForMode(mode: GameModeId): readonly TutorialStepDef[] {
  if (mode === 'figure') return FIGURE_STEPS;
  if (mode === 'downhill') return DOWNHILL_STEPS;
  return CARDIO_STEPS;
}

const CELEBRATION_SEC = 0.85;
const STEP_FLASH_SEC = 0.45;

/**
 * Pure, DOM-free interactive practice drill director for Speed Cardio, Figure Jam, and Downhill Bomb.
 * Runs live no-fail guided prompts before a player's first real run, or whenever replayed.
 */
export class TutorialDirector {
  private mode: GameModeId = 'cardio';
  private active = false;
  private stepIndex = 0;
  private finished = false;
  private skipped = false;
  private celebrating = false;
  private celebrationTimer = 0;
  private stepFlashTimer = 0;

  // Per-step accumulators
  private carveLeftM = 0;
  private carveRightM = 0;
  private carveTotalM = 0;
  private duckHoldSec = 0;
  private edgeHits = 0;
  private slideHintTimer = 0;

  start(mode: GameModeId): void {
    this.mode = mode;
    this.active = true;
    this.stepIndex = 0;
    this.finished = false;
    this.skipped = false;
    this.celebrating = false;
    this.celebrationTimer = 0;
    this.stepFlashTimer = 0;
    this.resetStepCounters();
  }

  private resetStepCounters(): void {
    this.carveLeftM = 0;
    this.carveRightM = 0;
    this.carveTotalM = 0;
    this.duckHoldSec = 0;
    this.edgeHits = 0;
    this.slideHintTimer = 0;
  }

  isActive(): boolean {
    return this.active;
  }

  skip(): void {
    if (!this.active) return;
    this.active = false;
    this.finished = true;
    this.skipped = true;
    this.celebrating = false;
  }

  private advanceStep(): void {
    const steps = stepsForMode(this.mode);
    this.stepFlashTimer = STEP_FLASH_SEC;
    this.resetStepCounters();
    if (this.stepIndex + 1 >= steps.length) {
      this.stepIndex = steps.length - 1;
      this.celebrating = true;
      this.celebrationTimer = CELEBRATION_SEC;
    } else {
      this.stepIndex += 1;
    }
  }

  update(input: TutorialUpdateInput): void {
    if (!this.active || this.finished) return;
    const dt = Math.max(0, input.dt);

    if (this.stepFlashTimer > 0) {
      this.stepFlashTimer = Math.max(0, this.stepFlashTimer - dt);
    }

    if (this.celebrating) {
      this.celebrationTimer -= dt;
      if (this.celebrationTimer <= 0) {
        this.active = false;
        this.celebrating = false;
        this.finished = true;
      }
      return;
    }

    const steps = stepsForMode(this.mode);
    const step = steps[this.stepIndex];
    if (!step) return;

    const latDelta = input.lateralDelta ?? 0;
    if (latDelta < 0) this.carveLeftM += -latDelta;
    else if (latDelta > 0) this.carveRightM += latDelta;
    this.carveTotalM += Math.abs(latDelta);

    if (this.mode === 'cardio') {
      if (step.id === 'carve') {
        if ((this.carveLeftM >= 1.2 && this.carveRightM >= 1.2) || this.carveTotalM >= 2.6) {
          this.advanceStep();
        }
      } else if (step.id === 'jump') {
        if (input.events.some((e) => e.type === 'jump' || e.type === 'ramp_launch') || input.skater.y > 0.35) {
          this.advanceStep();
        }
      } else if (step.id === 'duck_or_push') {
        if (input.skater.ducking) this.duckHoldSec += dt;
        const pushed = input.events.some((e) => e.type === 'good_push' || e.type === 'perfect_push');
        if (this.duckHoldSec >= 0.25 || pushed) {
          this.advanceStep();
        }
      } else if (step.id === 'snap_boost') {
        this.slideHintTimer += dt;
        if (input.releasedSnapBoost || input.events.some((e) => e.type === 'snap_boost')) {
          this.advanceStep();
        }
      }
    } else if (this.mode === 'figure') {
      const hitTypes = input.events.map((e) => e.type);
      if (step.id === 'edges') {
        for (const e of input.events) {
          if (
            (e.type === 'rhythm_perfect' || e.type === 'rhythm_great' || e.type === 'rhythm_good') &&
            (e.label.includes('EDGE') || e.label.includes('LEFT') || e.label.includes('RIGHT'))
          ) {
            this.edgeHits += 1;
          }
        }
        if (this.edgeHits >= 2) this.advanceStep();
      } else if (step.id === 'hold') {
        if (
          hitTypes.includes('rhythm_hold_complete') ||
          input.events.some((e) => e.label.includes('HOLD RELEASE'))
        ) {
          this.advanceStep();
        }
      } else if (step.id === 'axel') {
        if (
          input.events.some(
            (e) =>
              (e.type === 'rhythm_perfect' || e.type === 'rhythm_great' || e.type === 'rhythm_good') &&
              (e.label.includes('AXEL') || e.label.includes('SALCHOW')),
          )
        ) {
          this.advanceStep();
        }
      } else if (step.id === 'spin_burst') {
        if (
          hitTypes.includes('rhythm_spin_complete') ||
          input.events.some((e) => e.label.includes('SPIN COMPLETE'))
        ) {
          this.advanceStep();
        }
      }
    } else if (this.mode === 'downhill') {
      if (step.id === 'carve_canyon') {
        if ((this.carveLeftM >= 1.2 && this.carveRightM >= 1.2) || this.carveTotalM >= 2.8) {
          this.advanceStep();
        }
      } else if (step.id === 'snap_turn') {
        this.slideHintTimer += dt;
        if (input.releasedSnapBoost || input.events.some((e) => e.type === 'snap_boost')) {
          this.advanceStep();
        }
      } else if (step.id === 'jump_or_gate') {
        const jumped =
          input.events.some((e) => e.type === 'jump' || e.type === 'ramp_launch') || input.skater.y > 0.35;
        const hitGate = Boolean(input.slalomHit) || input.events.some((e) => e.type === 'slalom_gate');
        if (jumped || hitGate) this.advanceStep();
      }
    }
  }

  getCurrentStepId(): string | null {
    if (!this.active) return null;
    return stepsForMode(this.mode)[this.stepIndex]?.id ?? null;
  }

  getSnapshot(): TutorialSnapshot {
    const steps = stepsForMode(this.mode);
    const step = steps[Math.min(this.stepIndex, steps.length - 1)] ?? steps[0];
    if (!step) {
      return {
        active: false,
        mode: this.mode,
        stepIndex: 0,
        stepCount: 0,
        title: '',
        desktopHint: '',
        touchHint: '',
        progress01: 0,
        justCompletedStep: false,
        celebrating: false,
        finished: this.finished,
        skipped: this.skipped,
      };
    }

    let progress01 = 0;
    if (this.celebrating || this.finished) {
      progress01 = 1;
    } else if (step.id === 'carve') {
      progress01 = Math.min(1, this.carveTotalM / 2.6);
    } else if (step.id === 'carve_canyon') {
      progress01 = Math.min(1, this.carveTotalM / 2.8);
    } else if (step.id === 'duck_or_push') {
      progress01 = Math.min(1, this.duckHoldSec / 0.25);
    } else if (step.id === 'edges') {
      progress01 = Math.min(1, this.edgeHits / 2);
    }

    const readyText =
      this.mode === 'figure'
        ? 'READY FOR STAGE!'
        : this.mode === 'downhill'
          ? 'DROP IN!'
          : 'DRILL COMPLETE — LET’S GO!';

    const slowSlideDesktop =
      (step.id === 'snap_boost' || step.id === 'snap_turn') && this.slideHintTimer > 8
        ? 'Tip: Keep holding Shift until the yellow bar passes halfway, then let go!'
        : step.desktopHint;
    const slowSlideTouch =
      (step.id === 'snap_boost' || step.id === 'snap_turn') && this.slideHintTimer > 8
        ? 'Tip: Hold swipe down until the yellow bar passes halfway, then release!'
        : step.touchHint;

    return {
      active: this.active,
      mode: this.mode,
      stepIndex: this.stepIndex,
      stepCount: steps.length,
      title: this.celebrating ? readyText : step.title,
      desktopHint: this.celebrating ? 'Warmup complete — choose your next step!' : slowSlideDesktop,
      touchHint: this.celebrating ? 'Warmup complete — choose your next step!' : slowSlideTouch,
      progress01,
      justCompletedStep: this.stepFlashTimer > 0,
      celebrating: this.celebrating,
      finished: this.finished,
      skipped: this.skipped,
    };
  }
}
