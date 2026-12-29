/**
 * Modern Web Guidance compliant `[popover="manual"]` toast notifications.
 * - Conditionally loads @oddbird/popover-polyfill only when native support is missing
 * - Suppresses toasts while any modal <dialog> is open (queues until dismissal)
 * - Uses ariaNotify() when available with pre-mounted ARIA live fallback
 * - Explicit close button, pauses auto-dismiss while focused
 */

let polyfillAttempted = false;

async function ensurePopoverSupport(): Promise<void> {
  if (polyfillAttempted || typeof HTMLElement === 'undefined') return;
  polyfillAttempted = true;
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    await import('@oddbird/popover-polyfill');
  }
}

export class ToastManager {
  private readonly container: HTMLElement;
  private readonly liveFallback: HTMLElement;
  private readonly queue: string[] = [];
  private activeToast: HTMLElement | null = null;
  private hideTimer: number | null = null;

  constructor(container: HTMLElement, liveFallback: HTMLElement) {
    this.container = container;
    this.liveFallback = liveFallback;
    void ensurePopoverSupport();
  }

  show(message: string, durationMs = 3400): void {
    // Suppress background toasts while a modal dialog is open
    if (document.querySelector('dialog:modal')) {
      this.queue.push(message);
      return;
    }
    this.announce(message);

    if (this.activeToast) {
      this.dismissActive();
    }

    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.setAttribute('popover', 'manual');
    const id = `toast-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    toast.id = id;

    const text = document.createElement('span');
    text.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.setAttribute('popovertarget', id);
    closeBtn.setAttribute('popovertargetaction', 'hide');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.dismissActive());

    toast.append(text, closeBtn);
    this.container.appendChild(toast);
    this.activeToast = toast;

    try {
      (toast as HTMLElement & { showPopover?: () => void }).showPopover?.();
    } catch {
      toast.setAttribute('open', '');
    }

    const scheduleDismiss = () => {
      if (this.hideTimer !== null) window.clearTimeout(this.hideTimer);
      this.hideTimer = window.setTimeout(() => {
        if (toast.contains(document.activeElement)) {
          scheduleDismiss();
          return;
        }
        this.dismissActive();
      }, durationMs);
    };
    scheduleDismiss();
  }

  flushQueue(): void {
    if (document.querySelector('dialog:modal')) return;
    const next = this.queue.shift();
    if (next) this.show(next);
  }

  private dismissActive(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    const toast = this.activeToast;
    this.activeToast = null;
    if (!toast) return;
    try {
      (toast as HTMLElement & { hidePopover?: () => void }).hidePopover?.();
    } catch {
      // Ignore
    }
    toast.remove();
    this.flushQueue();
  }

  private announce(message: string): void {
    const doc = document as Document & { ariaNotify?: (text: string) => void };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(message);
      return;
    }
    // Clear then re-apply so repeated identical notifications re-announce
    this.liveFallback.textContent = '';
    requestAnimationFrame(() => {
      this.liveFallback.textContent = message;
    });
  }
}
