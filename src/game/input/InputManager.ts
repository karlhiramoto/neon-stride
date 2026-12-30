import type { InputFrame, MobileControlMode } from '../core/types';
import { TiltController, type TiltEnableResult } from './TiltController';

interface PointerTrack {
  id: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  prevY: number;
  prevTimeMs: number;
  startTimeMs: number;
  swipedUp: boolean;
  swipedDown: boolean;
}

export interface InputCallbacks {
  onRestart?: () => void;
  onPause?: () => void;
  onFirstGesture?: () => void;
  isGameplayActive?: () => boolean;
}

/**
 * Unified mobile-first input manager supporting:
 * - Gesture Flow (single primary touch drag to carve, velocity+axis-dominant swipe up/down, tap double-push)
 * - Desktop keyboard (WASD/Arrows, Space, Shift, C, Q/E, F, R, P/Esc) respecting browser modifiers & focused controls
 * - Safe state reset on blur/visibilitychange/lostpointercapture/modal transitions
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private primaryPointer: PointerTrack | null = null;
  private controlMode: MobileControlMode = 'gesture';
  private readonly tilt = new TiltController();
  private surface: HTMLElement | null = null;
  private padsContainer: HTMLElement | null = null;
  private readonly activePadPointers = new Map<number, { pad: string; el: HTMLElement }>();
  private readonly padHeld = new Set<string>();
  private rhythmPadsContainer: HTMLElement | null = null;
  private readonly activeRhythmPointers = new Map<number, { lane: 0 | 1 | 2 | 3; el: HTMLElement }>();
  private readonly rhythmPadHeld: [number, number, number, number] = [0, 0, 0, 0];
  private readonly rhythmPending: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  private rhythmSpinToggle: 0 | 3 = 0;
  private callbacks: InputCallbacks;
  private pendingJump = false;
  private pendingPush = false;
  private gestureSteer = 0;
  private gestureDownHeld = false;
  private gestureSpinDir: -1 | 0 | 1 = 0;
  private gestureSwipeFired = { left: false, right: false };
  private hapticsEnabled = true;
  private anchorEl: HTMLElement | null = null;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  setControlMode(mode: MobileControlMode): void {
    this.controlMode = mode;
    if (mode !== 'tilt') {
      this.tilt.disable();
    }
    this.clearHeld();
  }

  async enableTilt(): Promise<TiltEnableResult> {
    const res = await this.tilt.enable();
    if (res.ok) {
      this.controlMode = 'tilt';
      this.clearHeld();
    }
    return res;
  }

  calibrateTiltNeutral(): number {
    return this.tilt.calibrateNeutral();
  }

  setTiltSensitivity(sens: number): void {
    this.tilt.setSensitivity(sens);
  }

  getTiltController(): TiltController {
    return this.tilt;
  }

  getControlMode(): MobileControlMode {
    return this.controlMode;
  }

  setHaptics(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }

  attach(surface: HTMLElement, anchorEl?: HTMLElement | null): void {
    this.detach();
    this.surface = surface;
    this.anchorEl = anchorEl ?? null;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleReset);
    document.addEventListener('visibilitychange', this.handleVisibility);

    surface.addEventListener('pointerdown', this.handlePointerDown);
    surface.addEventListener('pointermove', this.handlePointerMove);
    surface.addEventListener('pointerup', this.handlePointerUp);
    surface.addEventListener('pointercancel', this.handlePointerUp);
    surface.addEventListener('lostpointercapture', this.handleLostCapture);
  }

  attachPads(container: HTMLElement): void {
    this.detachPads();
    this.padsContainer = container;
    container.addEventListener('pointerdown', this.handlePadDown);
    container.addEventListener('pointerup', this.handlePadUp);
    container.addEventListener('pointercancel', this.handlePadUp);
    container.addEventListener('lostpointercapture', this.handlePadUp);
  }

  attachRhythmPads(container: HTMLElement): void {
    this.detachRhythmPads();
    this.rhythmPadsContainer = container;
    container.addEventListener('pointerdown', this.handleRhythmPadDown);
    container.addEventListener('pointerup', this.handleRhythmPadUp);
    container.addEventListener('pointercancel', this.handleRhythmPadUp);
    container.addEventListener('lostpointercapture', this.handleRhythmPadUp);
  }

  private detachRhythmPads(): void {
    if (!this.rhythmPadsContainer) return;
    this.rhythmPadsContainer.removeEventListener('pointerdown', this.handleRhythmPadDown);
    this.rhythmPadsContainer.removeEventListener('pointerup', this.handleRhythmPadUp);
    this.rhythmPadsContainer.removeEventListener('pointercancel', this.handleRhythmPadUp);
    this.rhythmPadsContainer.removeEventListener('lostpointercapture', this.handleRhythmPadUp);
    this.rhythmPadsContainer.querySelectorAll<HTMLElement>('[data-pressed]').forEach((el) => {
      delete el.dataset['pressed'];
    });
    this.rhythmPadsContainer = null;
    this.activeRhythmPointers.clear();
    this.rhythmPadHeld.fill(0);
    this.rhythmPending.fill(false);
    this.rhythmSpinToggle = 0;
  }

  private readonly handleRhythmPadDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-rhythm-lane]');
    const rawLane = target?.dataset['rhythmLane'];
    if (rawLane === undefined || !target) return;
    const parsed = Number(rawLane);
    if (parsed !== 0 && parsed !== 1 && parsed !== 2 && parsed !== 3) return;
    const lane = parsed as 0 | 1 | 2 | 3;
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onFirstGesture?.();
    if (this.activeRhythmPointers.has(e.pointerId)) {
      this.handleRhythmPadUp(e);
    }
    try {
      target.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    this.activeRhythmPointers.set(e.pointerId, { lane, el: target });
    this.rhythmPadHeld[lane] += 1;
    this.rhythmPending[lane] = true;
    target.dataset['pressed'] = 'true';
    this.vibrate(10);
  };

  private readonly handleRhythmPadUp = (e: PointerEvent): void => {
    const entry = this.activeRhythmPointers.get(e.pointerId);
    if (!entry) return;
    this.activeRhythmPointers.delete(e.pointerId);
    this.rhythmPadHeld[entry.lane] = Math.max(0, this.rhythmPadHeld[entry.lane] - 1);
    if (this.rhythmPadHeld[entry.lane] === 0) {
      delete entry.el.dataset['pressed'];
    }
  };

  private detachPads(): void {
    if (!this.padsContainer) return;
    this.padsContainer.removeEventListener('pointerdown', this.handlePadDown);
    this.padsContainer.removeEventListener('pointerup', this.handlePadUp);
    this.padsContainer.removeEventListener('pointercancel', this.handlePadUp);
    this.padsContainer.removeEventListener('lostpointercapture', this.handlePadUp);
    this.padsContainer.querySelectorAll<HTMLElement>('[data-pressed]').forEach((el) => {
      delete el.dataset['pressed'];
    });
    this.padsContainer = null;
    this.activePadPointers.clear();
    this.padHeld.clear();
  }

  private readonly handlePadDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-pad]');
    const pad = target?.dataset['pad'];
    if (!pad || !target) return;
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onFirstGesture?.();
    // Clean any stale entry if same pointerId re-enters
    if (this.activePadPointers.has(e.pointerId)) {
      this.handlePadUp(e);
    }
    try {
      target.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    this.activePadPointers.set(e.pointerId, { pad, el: target });
    this.padHeld.add(pad);
    target.dataset['pressed'] = 'true';
    if (pad === 'jump') {
      this.pendingJump = true;
      this.vibrate(14);
    } else if (pad === 'push') {
      this.pendingPush = true;
      this.vibrate(8);
    }
  };

  private readonly handlePadUp = (e: PointerEvent): void => {
    const entry = this.activePadPointers.get(e.pointerId);
    if (!entry) return;
    this.activePadPointers.delete(e.pointerId);
    const stillHeld = [...this.activePadPointers.values()].some((v) => v.pad === entry.pad);
    if (!stillHeld) {
      this.padHeld.delete(entry.pad);
      delete entry.el.dataset['pressed'];
    }
  };

  detach(): void {
    this.detachPads();
    this.detachRhythmPads();
    this.tilt.disable();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleReset);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    if (this.surface) {
      this.surface.removeEventListener('pointerdown', this.handlePointerDown);
      this.surface.removeEventListener('pointermove', this.handlePointerMove);
      this.surface.removeEventListener('pointerup', this.handlePointerUp);
      this.surface.removeEventListener('pointercancel', this.handlePointerUp);
      this.surface.removeEventListener('lostpointercapture', this.handleLostCapture);
    }
    this.clearHeld();
    this.surface = null;
  }

  clearHeld(): void {
    if (this.surface && this.primaryPointer) {
      try {
        this.surface.releasePointerCapture?.(this.primaryPointer.id);
      } catch {
        // Ignore if capture already released
      }
    }
    for (const [id, entry] of this.activePadPointers) {
      try {
        entry.el.releasePointerCapture?.(id);
      } catch {
        // Ignore if capture already released
      }
      delete entry.el.dataset['pressed'];
    }
    for (const [id, entry] of this.activeRhythmPointers) {
      try {
        entry.el.releasePointerCapture?.(id);
      } catch {
        // Ignore if capture already released
      }
      delete entry.el.dataset['pressed'];
    }
    this.keys.clear();
    this.primaryPointer = null;
    this.activePadPointers.clear();
    this.activeRhythmPointers.clear();
    this.padHeld.clear();
    this.rhythmPadHeld.fill(0);
    this.rhythmPending.fill(false);
    this.rhythmSpinToggle = 0;
    this.padsContainer?.querySelectorAll<HTMLElement>('[data-pressed]').forEach((el) => {
      delete el.dataset['pressed'];
    });
    this.rhythmPadsContainer?.querySelectorAll<HTMLElement>('[data-pressed]').forEach((el) => {
      delete el.dataset['pressed'];
    });
    this.gestureSteer = 0;
    this.gestureDownHeld = false;
    this.gestureSpinDir = 0;
    this.gestureSwipeFired = { left: false, right: false };
    this.pendingJump = false;
    this.pendingPush = false;
    this.hideAnchor();
  }

  sample(): InputFrame {
    const kLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.padHeld.has('left');
    const kRight = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.padHeld.has('right');
    const kSlide =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS') ||
      this.padHeld.has('slide');
    const kDuck = this.keys.has('KeyC') || this.padHeld.has('duck');
    const kSpinL = this.keys.has('KeyQ') || this.padHeld.has('spin-l');
    const kSpinR = this.keys.has('KeyE') || this.padHeld.has('spin-r');
    const kJumpHeld =
      this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.padHeld.has('jump');

    let steer = (kRight ? 1 : 0) - (kLeft ? 1 : 0);
    if (this.controlMode === 'tilt') {
      const tSteer = this.tilt.getSteer();
      if (Math.abs(tSteer) > Math.abs(steer)) steer = tSteer;
    } else if (Math.abs(this.gestureSteer) > Math.abs(steer)) {
      steer = this.gestureSteer;
    }

    let spinDir: -1 | 0 | 1 = 0;
    if (kSpinL && !kSpinR) spinDir = -1;
    else if (kSpinR && !kSpinL) spinDir = 1;
    else if (this.gestureSpinDir !== 0) spinDir = this.gestureSpinDir;

    const rHold0 =
      this.rhythmPadHeld[0] > 0 ||
      this.keys.has('ArrowLeft') ||
      this.keys.has('KeyA') ||
      this.keys.has('KeyJ') ||
      this.padHeld.has('left');
    const rHold1 =
      this.rhythmPadHeld[1] > 0 ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyK') ||
      this.keys.has('KeyC') ||
      this.gestureDownHeld ||
      this.padHeld.has('slide') ||
      this.padHeld.has('duck');
    const rHold2 =
      this.rhythmPadHeld[2] > 0 ||
      this.keys.has('ArrowUp') ||
      this.keys.has('KeyW') ||
      this.keys.has('Space') ||
      this.keys.has('KeyI') ||
      this.padHeld.has('jump');
    const rHold3 =
      this.rhythmPadHeld[3] > 0 ||
      this.keys.has('ArrowRight') ||
      this.keys.has('KeyD') ||
      this.keys.has('KeyL') ||
      this.padHeld.has('right');

    const frame: InputFrame = {
      steer: Math.max(-1, Math.min(1, steer)),
      pushTap: this.pendingPush,
      jumpPressed: this.pendingJump,
      jumpHeld: kJumpHeld,
      powerslideHeld: kSlide || this.gestureDownHeld,
      duckHeld: kDuck,
      spinDir,
      rhythm: {
        pressed: [
          this.rhythmPending[0],
          this.rhythmPending[1],
          this.rhythmPending[2],
          this.rhythmPending[3],
        ],
        held: [rHold0, rHold1, rHold2, rHold3],
      },
    };

    this.pendingJump = false;
    this.pendingPush = false;
    this.rhythmPending[0] = false;
    this.rhythmPending[1] = false;
    this.rhythmPending[2] = false;
    this.rhythmPending[3] = false;
    return frame;
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    // Never hijack browser/OS shortcuts (Cmd+R, Ctrl+R, Cmd+P, Alt+...)
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const target = e.target as HTMLElement | null;
    const isInteractive =
      target?.tagName === 'BUTTON' ||
      target?.tagName === 'INPUT' ||
      target?.tagName === 'SELECT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable;

    const active = this.callbacks.isGameplayActive?.() ?? true;

    this.callbacks.onFirstGesture?.();
    if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) {
      // Let native modal <dialog> handle Escape without double-toggling pause
      if (e.code === 'Escape' && document.querySelector('dialog:modal')) return;
      this.callbacks.onPause?.();
      return;
    }

    if (!active || isInteractive) return;

    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.pendingJump = true;
        this.rhythmPending[2] = true;
      }
      if (e.code === 'KeyI') {
        this.rhythmPending[2] = true;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyJ') {
        this.rhythmPending[0] = true;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'KeyK' || e.code === 'KeyC') {
        this.rhythmPending[1] = true;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'KeyL') {
        this.rhythmPending[3] = true;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyE') {
        this.rhythmPending[e.code === 'KeyQ' ? 0 : 3] = true;
      }
      if (e.code === 'KeyF' || e.code === 'Enter') {
        this.pendingPush = true;
        this.rhythmPending[this.rhythmSpinToggle] = true;
        this.rhythmSpinToggle = this.rhythmSpinToggle === 0 ? 3 : 0;
      }
      if (e.code === 'KeyR') {
        this.callbacks.onRestart?.();
      }
    }
    this.keys.add(e.code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleReset = (): void => {
    this.clearHeld();
  };

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.clearHeld();
  };

  private readonly handleLostCapture = (e: PointerEvent): void => {
    if (this.primaryPointer && e.pointerId === this.primaryPointer.id) {
      this.resetPointerState();
    }
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.callbacks.onFirstGesture?.();
    if (this.controlMode !== 'gesture' && this.controlMode !== 'tilt') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore secondary touches while a primary thumb is active
    if (this.primaryPointer !== null) return;

    const now = performance.now();
    try {
      this.surface?.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointer events
    }
    this.primaryPointer = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      prevY: e.clientY,
      prevTimeMs: now,
      startTimeMs: now,
      swipedUp: false,
      swipedDown: false,
    };
    this.showAnchor(e.clientX, e.clientY);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    const tr = this.primaryPointer;
    if (!tr || e.pointerId !== tr.id) return;

    const now = performance.now();
    const stepDy = e.clientY - tr.prevY;
    const stepDt = Math.max(8, now - tr.prevTimeMs);
    const velY = stepDy / stepDt; // px/ms

    tr.currentX = e.clientX;
    tr.currentY = e.clientY;
    const dx = tr.currentX - tr.startX;
    const dy = tr.currentY - tr.startY;
    const vertDominant = Math.abs(dy) > Math.abs(dx) * 1.15 || Math.abs(velY) > 0.55;

    // In Tilt mode, horizontal drag does not fight gyro steering, but still drives air/rink spin flicks
    if (!vertDominant || tr.swipedDown) {
      const norm = Math.max(-1, Math.min(1, dx / 72));
      if (this.controlMode === 'gesture') {
        this.gestureSteer = Math.sign(norm) * Math.pow(Math.abs(norm), 0.85);
      }
      this.gestureSpinDir = Math.abs(dx) > 36 ? (dx > 0 ? 1 : -1) : 0;
      if (dx < -34 && !this.gestureSwipeFired.left) {
        this.gestureSwipeFired.left = true;
        this.rhythmPending[0] = true;
        this.vibrate(8);
      } else if (dx > 34 && !this.gestureSwipeFired.right) {
        this.gestureSwipeFired.right = true;
        this.rhythmPending[3] = true;
        this.vibrate(8);
      }
    }

    // Rolling vertical flick allows jumping even mid-carve (> 260ms)
    if (!tr.swipedUp && ((velY < -0.58 && stepDy < -14) || (vertDominant && dy < -36 && now - tr.startTimeMs < 260))) {
      tr.swipedUp = true;
      this.pendingJump = true;
      this.rhythmPending[2] = true;
      this.vibrate(14);
    }

    if (vertDominant && dy > 32) {
      if (!tr.swipedDown) this.rhythmPending[1] = true;
      tr.swipedDown = true;
      this.gestureDownHeld = true;
    } else if (tr.swipedDown && dy < 12) {
      this.gestureDownHeld = false;
    }

    tr.prevY = e.clientY;
    tr.prevTimeMs = now;
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    const tr = this.primaryPointer;
    if (!tr || e.pointerId !== tr.id) return;
    const dx = tr.currentX - tr.startX;
    const dy = tr.currentY - tr.startY;
    const dtMs = performance.now() - tr.startTimeMs;
    if (dtMs < 180 && Math.hypot(dx, dy) < 16 && !tr.swipedUp && !tr.swipedDown) {
      this.pendingPush = true;
      this.rhythmPending[this.rhythmSpinToggle] = true;
      this.rhythmSpinToggle = this.rhythmSpinToggle === 0 ? 3 : 0;
      this.vibrate(8);
    }
    this.resetPointerState();
  };

  private resetPointerState(): void {
    this.primaryPointer = null;
    this.gestureSteer = 0;
    this.gestureDownHeld = false;
    this.gestureSpinDir = 0;
    this.gestureSwipeFired = { left: false, right: false };
    this.hideAnchor();
  }

  private showAnchor(x: number, y: number): void {
    if (!this.anchorEl) return;
    this.anchorEl.style.display = 'block';
    this.anchorEl.style.transform = `translate3d(${x - 24}px, ${y - 24}px, 0)`;
  }

  private hideAnchor(): void {
    if (!this.anchorEl) return;
    this.anchorEl.style.display = 'none';
  }
}
