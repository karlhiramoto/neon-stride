import type { InputFrame, MobileControlMode } from '../core/types';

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

const AUDIT_OR_DEV = import.meta.env.DEV || import.meta.env.VITE_AUDIT_MODE === '1';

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
  private surface: HTMLElement | null = null;
  private callbacks: InputCallbacks;
  private pendingJump = false;
  private pendingPush = false;
  private gestureSteer = 0;
  private gestureDownHeld = false;
  private gestureSpinDir: -1 | 0 | 1 = 0;
  private syntheticInput: Partial<InputFrame> | null = null;
  private hapticsEnabled = true;
  private anchorEl: HTMLElement | null = null;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  setControlMode(mode: MobileControlMode): void {
    this.controlMode = mode;
    this.clearHeld();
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

  detach(): void {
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
    this.keys.clear();
    this.primaryPointer = null;
    this.gestureSteer = 0;
    this.gestureDownHeld = false;
    this.gestureSpinDir = 0;
    this.pendingJump = false;
    this.pendingPush = false;
    if (AUDIT_OR_DEV) {
      this.syntheticInput = null;
    }
    this.hideAnchor();
  }

  /** Used only by audit/E2E gesture verification; stripped in clean prod builds. */
  injectSynthetic(frame: Partial<InputFrame> | null): void {
    if (!AUDIT_OR_DEV) return;
    this.syntheticInput = frame;
    if (frame?.jumpPressed) this.pendingJump = true;
    if (frame?.pushTap) this.pendingPush = true;
  }

  sample(): InputFrame {
    const kLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const kRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const kSlide =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS');
    const kDuck = this.keys.has('KeyC');
    const kSpinL = this.keys.has('KeyQ');
    const kSpinR = this.keys.has('KeyE');
    const kJumpHeld =
      this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');

    let steer = (kRight ? 1 : 0) - (kLeft ? 1 : 0);
    if (Math.abs(this.gestureSteer) > Math.abs(steer)) {
      steer = this.gestureSteer;
    }

    let spinDir: -1 | 0 | 1 = 0;
    if (kSpinL && !kSpinR) spinDir = -1;
    else if (kSpinR && !kSpinL) spinDir = 1;
    else if (this.gestureSpinDir !== 0) spinDir = this.gestureSpinDir;

    const frame: InputFrame = {
      steer: Math.max(-1, Math.min(1, steer)),
      pushTap: this.pendingPush,
      jumpPressed: this.pendingJump,
      jumpHeld: kJumpHeld,
      powerslideHeld: kSlide || this.gestureDownHeld,
      duckHeld: kDuck,
      spinDir,
    };

    if (AUDIT_OR_DEV && this.syntheticInput) {
      if (this.syntheticInput.steer !== undefined) frame.steer = this.syntheticInput.steer;
      if (this.syntheticInput.powerslideHeld !== undefined) {
        frame.powerslideHeld = this.syntheticInput.powerslideHeld;
      }
      if (this.syntheticInput.duckHeld !== undefined) {
        frame.duckHeld = this.syntheticInput.duckHeld;
      }
      if (this.syntheticInput.spinDir !== undefined) {
        frame.spinDir = this.syntheticInput.spinDir;
      }
    }

    this.pendingJump = false;
    this.pendingPush = false;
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
      }
      if (e.code === 'KeyF' || e.code === 'Enter') {
        this.pendingPush = true;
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
    if (this.controlMode !== 'gesture' && this.controlMode !== 'pads') return;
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

    // Smooth responsive drag curve for analog carving
    if (!vertDominant || tr.swipedDown) {
      const norm = Math.max(-1, Math.min(1, dx / 72));
      this.gestureSteer = Math.sign(norm) * Math.pow(Math.abs(norm), 0.85);
      this.gestureSpinDir = Math.abs(dx) > 36 ? (dx > 0 ? 1 : -1) : 0;
    }

    // Rolling vertical flick allows jumping even mid-carve (> 260ms)
    if (!tr.swipedUp && ((velY < -0.58 && stepDy < -14) || (vertDominant && dy < -36 && now - tr.startTimeMs < 260))) {
      tr.swipedUp = true;
      this.pendingJump = true;
      this.vibrate(14);
    }

    if (vertDominant && dy > 32) {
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
      this.vibrate(8);
    }
    this.resetPointerState();
  };

  private resetPointerState(): void {
    this.primaryPointer = null;
    this.gestureSteer = 0;
    this.gestureDownHeld = false;
    this.gestureSpinDir = 0;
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
