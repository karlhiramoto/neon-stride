/**
 * Modern Web Guidance compliant native <dialog> helpers:
 * - Safari light-dismiss fallback (when `closedby="any"` is unsupported)
 * - Firefox/Safari top-layer exit animation fallback (`data-closing` + getAnimations())
 * - Safe returnValue reset on close
 */

let supportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

export async function closeDialogAnimated(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 450)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

export function enhanceDialog(
  dialog: HTMLDialogElement,
  onClose?: (returnValue: string) => void,
): void {
  dialog.addEventListener('close', () => {
    const val = dialog.returnValue;
    dialog.returnValue = '';
    onClose?.(val);
  });

  dialog.addEventListener('cancel', (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      void closeDialogAnimated(dialog);
    }
  });

  // Safari fallback for closedby="any" light dismiss
  if (
    dialog.getAttribute('closedby') === 'any' &&
    !('closedBy' in HTMLDialogElement.prototype)
  ) {
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) {
        void closeDialogAnimated(dialog);
      }
      pressedOutside = false;
    });
  }
}
