/**
 * Modern Web Guidance accessible horizontal scroll-snap carousel
 * with Prev/Next buttons, markers (aria-current), rAF-throttled sync,
 * and scrollend (with debounced scroll fallback).
 */
export function initModeCarousel(root: HTMLElement): void {
  const track = root.querySelector<HTMLElement>('.carousel-track');
  const prevBtn = root.querySelector<HTMLButtonElement>('[data-direction="previous"]');
  const nextBtn = root.querySelector<HTMLButtonElement>('[data-direction="next"]');
  const markersNav = root.querySelector<HTMLElement>('.carousel-markers');
  const statusEl = root.querySelector<HTMLElement>('.carousel-status');
  if (!track || !markersNav) return;

  const slides = Array.from(track.querySelectorAll<HTMLElement>('[role="group"][aria-roledescription="slide"]'));
  if (slides.length === 0) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const markers: HTMLButtonElement[] = slides.map((slide, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'carousel-marker';
    btn.setAttribute('aria-label', slide.dataset['markerName'] ?? `Go to mode ${idx + 1}`);
    if (idx === 0) btn.setAttribute('aria-current', 'true');
    btn.addEventListener('click', () => scrollToSlide(idx));
    markersNav.appendChild(btn);
    return btn;
  });

  let activeIdx = 0;
  let lastAnnounced = 0;
  let rafPending = false;
  let settleTimer: number | null = null;

  const nearestIndex = (): number => {
    const center = track.scrollLeft + track.clientWidth * 0.5;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < slides.length; i += 1) {
      const s = slides[i];
      if (!s) continue;
      const sc = s.offsetLeft + s.offsetWidth * 0.5;
      const d = Math.abs(sc - center);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  };

  const syncMarkers = (idx: number) => {
    markers.forEach((m, i) => {
      if (i === idx) m.setAttribute('aria-current', 'true');
      else m.removeAttribute('aria-current');
    });
  };

  const scrollToSlide = (idx: number) => {
    const targetIdx = (idx + slides.length) % slides.length;
    const s = slides[targetIdx];
    if (!s) return;
    activeIdx = targetIdx;
    syncMarkers(targetIdx);
    const left = s.offsetLeft - (track.clientWidth - s.offsetWidth) * 0.5;
    track.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' });
  };

  const onSettled = () => {
    const idx = nearestIndex();
    activeIdx = idx;
    syncMarkers(idx);
    if (idx !== lastAnnounced && statusEl) {
      lastAnnounced = idx;
      statusEl.textContent = `Slide ${idx + 1} of ${slides.length}`;
    }
  };

  const hasScrollEnd = 'onscrollend' in window;
  track.addEventListener('scroll', () => {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        syncMarkers(nearestIndex());
      });
    }
    if (!hasScrollEnd) {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(onSettled, 130);
    }
  });
  if (hasScrollEnd) {
    track.addEventListener('scrollend', onSettled);
  }

  prevBtn?.addEventListener('click', () => scrollToSlide(activeIdx - 1));
  nextBtn?.addEventListener('click', () => scrollToSlide(activeIdx + 1));
}
