import type { RhythmLane } from '../game/core/types';
import type { FigureRhythmHudState } from '../game/modes/MiniGameMode';

const LANE_COLORS: readonly string[] = ['#00e5ff', '#ffb800', '#ff2bd6', '#b28cff'];
const LANE_GLOW: readonly string[] = [
  'rgba(0, 229, 255, 0.35)',
  'rgba(255, 184, 0, 0.35)',
  'rgba(255, 43, 214, 0.35)',
  'rgba(178, 140, 255, 0.35)',
];
const LANE_GLYPHS: readonly string[] = ['◀', '▼', '▲', '▶'];

interface HitRipple {
  lane: RhythmLane;
  color: string;
  age: number;
  duration: number;
}

/**
 * HiDPI 2D canvas renderer for Figure & Freestyle Jam's 4-lane rhythm-dance highway.
 * Renders scrolling beat lines, color-coded directional cues, sustained Spiral/Hydroblade
 * hold tails, Spotlight Spin Burst banner, Golden Finale chord bar, and timing feedback.
 */
export class RhythmTrackRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 260;
  private height = 420;
  private dpr = 1;
  private resizeObserver: ResizeObserver | null = null;
  private lastJudgmentSeq = 0;
  private judgmentAge = 10;
  private cachedBg: CanvasGradient | null = null;
  private cachedBgHeight = 0;
  private readonly ripples: HitRipple[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.syncSize());
      this.resizeObserver.observe(canvas);
    }
  }

  reset(): void {
    this.lastJudgmentSeq = 0;
    this.judgmentAge = 10;
    this.ripples.length = 0;
  }

  syncSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(120, Math.round(rect.width || this.width));
    const cssH = Math.max(110, Math.round(rect.height || this.height));
    const nextDpr = Math.min(2, window.devicePixelRatio || 1);
    if (cssW === this.width && cssH === this.height && nextDpr === this.dpr && this.canvas.width > 0) {
      return;
    }
    this.width = cssW;
    this.height = cssH;
    this.dpr = nextDpr;
    this.canvas.width = Math.round(cssW * nextDpr);
    this.canvas.height = Math.round(cssH * nextDpr);
  }

  render(state: FigureRhythmHudState, dt: number, reducedMotion: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.syncSize();

    const w = this.width;
    const h = this.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Track judgment pop age & spawn hit ripple on new judgment
    if (state.lastJudgment && state.lastJudgment.seq !== this.lastJudgmentSeq) {
      this.lastJudgmentSeq = state.lastJudgment.seq;
      this.judgmentAge = 0;
      const col =
        state.lastJudgment.label === 'perfect'
          ? '#ffb800'
          : state.lastJudgment.label === 'great'
            ? '#00e5ff'
            : state.lastJudgment.label === 'good'
              ? '#b28cff'
              : '#ff3b5c';
      if (!reducedMotion) {
        this.ripples.push({
          lane: state.lastJudgment.lane,
          color: col,
          age: 0,
          duration: 0.34,
        });
        if (this.ripples.length > 10) this.ripples.shift();
      }
    } else {
      this.judgmentAge += dt;
    }

    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i];
      if (!r) continue;
      r.age += dt;
      if (r.age >= r.duration) this.ripples.splice(i, 1);
    }

    // Highway background panel (cached per height; richer opacity blocks background spark bleed)
    if (!this.cachedBg || this.cachedBgHeight !== h) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, 'rgba(9, 5, 26, 0.84)');
      bg.addColorStop(1, 'rgba(15, 9, 38, 0.94)');
      this.cachedBg = bg;
      this.cachedBgHeight = h;
    }
    ctx.fillStyle = this.cachedBg;
    ctx.fillRect(0, 0, w, h);

    const compact = h < 220;
    const hitY = h - (compact ? 22 : 34);
    // Dedicated slim top slot holds judgment/spin-burst feedback cleanly outside the note corridor
    const headerH = compact ? 22 : 32;
    const topY = headerH + 2;
    const travelPx = Math.max(40, hitY - topY);
    const lookahead = Math.max(0.6, state.lookaheadSec);
    const laneW = w / 4;

    const timeToY = (timeSec: number): number => {
      const delta = timeSec - state.songTimeSec;
      return hitY - (delta / lookahead) * travelPx;
    };

    // Clip scrolling lanes, beat bars, hold tails & notes cleanly below header band
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, topY, w, h - topY);
    ctx.clip();

    // Vertical lane rails & held lane highlight
    for (let l = 0; l < 4; l += 1) {
      const lx = l * laneW;
      if (state.laneHeld[l]) {
        ctx.fillStyle = LANE_GLOW[l] ?? 'rgba(0,229,255,0.22)';
        ctx.globalAlpha = 0.28;
        ctx.fillRect(lx, topY, laneW, hitY - topY + 12);
        ctx.globalAlpha = 1;
      }
      if (l > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, h);
        ctx.stroke();
      }
    }

    // Beat & bar measure grid lines locked to the track's real extracted beat timestamps
    const beatDur = Math.max(0.2, state.beatDurationSec);
    const beatTimes = state.beatTimesSec;
    if (beatTimes && beatTimes.length >= 2) {
      const winStart = state.songTimeSec - 0.12;
      const winEnd = state.songTimeSec + lookahead + 0.12;
      // Binary search first visible beat index
      let lo = 0;
      let hi = beatTimes.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((beatTimes[mid] ?? 0) < winStart) lo = mid + 1;
        else hi = mid;
      }
      for (let i = lo; i < beatTimes.length; i += 1) {
        const bt = beatTimes[i] ?? 0;
        if (bt > winEnd) break;
        const by = timeToY(bt);
        if (by < topY - 4 || by > hitY + 6) continue;
        const isBar = i % 4 === 0;
        ctx.strokeStyle = isBar ? 'rgba(0, 229, 255, 0.38)' : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = isBar ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(0, by);
        ctx.lineTo(w, by);
        ctx.stroke();
      }
    } else {
      const firstBeat = Math.floor(state.songTimeSec / beatDur);
      const lastBeat = Math.ceil((state.songTimeSec + lookahead) / beatDur);
      for (let b = firstBeat; b <= lastBeat; b += 1) {
        const bt = b * beatDur;
        const by = timeToY(bt);
        if (by < topY - 4 || by > hitY + 6) continue;
        const isBar = b % 4 === 0;
        ctx.strokeStyle = isBar ? 'rgba(0, 229, 255, 0.34)' : 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = isBar ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(0, by);
        ctx.lineTo(w, by);
        ctx.stroke();
      }
    }

    // Hit line & beat-pulsed receptor rings
    const beatPhase = state.beatPhase ?? (((state.songTimeSec % beatDur) + beatDur) % beatDur) / beatDur;
    const hitPulse = beatPhase < 0.22 ? Math.pow(1 - beatPhase / 0.22, 1.5) : 0;
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.68 + hitPulse * 0.26).toFixed(2)})`;
    ctx.lineWidth = 2 + hitPulse * 0.8;
    ctx.beginPath();
    ctx.moveTo(4, hitY);
    ctx.lineTo(w - 4, hitY);
    ctx.stroke();

    const glyphRadius = Math.max(10, Math.min(compact ? 13 : 18, laneW * 0.31));
    for (let l = 0; l < 4; l += 1) {
      const cx = (l + 0.5) * laneW;
      const held = Boolean(state.laneHeld[l]);
      const col = LANE_COLORS[l] ?? '#00e5ff';
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, hitY, glyphRadius + (held ? 2 : 0) + hitPulse * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = held ? (LANE_GLOW[l] ?? 'rgba(0,229,255,0.35)') : 'rgba(8, 5, 24, 0.75)';
      ctx.fill();
      ctx.lineWidth = held ? 2.5 : 1.5 + hitPulse * 0.8;
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.fillStyle = held ? '#ffffff' : col;
      ctx.font = `700 ${Math.round(glyphRadius * 0.95)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LANE_GLYPHS[l] ?? '•', cx, hitY + 0.5);
      ctx.restore();
    }

    // Hit ripples
    for (const r of this.ripples) {
      const t = r.age / r.duration;
      const cx = (r.lane + 0.5) * laneW;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, hitY, glyphRadius + t * (compact ? 18 : 26), 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, 1 - t) * 0.85;
      ctx.lineWidth = 3 * (1 - t * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // Approaching notes (holds first so note heads render cleanly on top)
    for (const n of state.visibleNotes) {
      if (n.state === 'hit' || n.state === 'missed') continue;
      if (n.kind === 'spin_burst') {
        const yStart = timeToY(n.timeSec);
        const yEnd = timeToY(n.timeSec + n.durationSec);
        const top = Math.max(topY, Math.min(yStart, yEnd));
        const bot = Math.min(hitY + 12, Math.max(yStart, yEnd));
        if (bot <= topY || top >= hitY + 14) continue;
        ctx.save();
        const grad = ctx.createLinearGradient(0, top, 0, bot);
        grad.addColorStop(0, 'rgba(255, 43, 214, 0.24)');
        grad.addColorStop(1, 'rgba(255, 184, 0, 0.42)');
        ctx.fillStyle = grad;
        ctx.fillRect(6, top, w - 12, Math.max(10, bot - top));
        ctx.strokeStyle = '#ff2bd6';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(6, top, w - 12, Math.max(10, bot - top));
        ctx.fillStyle = '#fff3b0';
        ctx.font = `800 ${compact ? 10 : 12}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `↺↻ SPIN ${n.tapsDone ?? 0}/${n.targetTaps ?? 5}`,
          w * 0.5,
          Math.max(top + 10, Math.min(bot - 10, (top + bot) * 0.5)),
        );
        ctx.restore();
        continue;
      }

      if (n.kind === 'finale') {
        const ny = timeToY(n.timeSec);
        if (ny < topY - 12 || ny > hitY + 24) continue;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 216, 77, 0.9)';
        ctx.fillRect(6, ny - (compact ? 6 : 8), w - 12, compact ? 12 : 16);
        ctx.fillStyle = '#070414';
        ctx.font = `900 ${compact ? 9 : 11}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★ FINALE POSE ★', w * 0.5, ny + 0.5);
        ctx.restore();
        continue;
      }

      const cx = (n.lane + 0.5) * laneW;
      const col = LANE_COLORS[n.lane] ?? '#00e5ff';

      // Sustained Hold Tail Ribbon
      if (n.kind === 'hold' && n.durationSec > 0) {
        const yHead = n.state === 'holding' ? hitY : timeToY(n.timeSec);
        const yTail = timeToY(n.timeSec + n.durationSec);
        const ribbonTop = Math.max(topY, yTail);
        const ribbonBot = Math.min(hitY, yHead);
        if (ribbonBot > ribbonTop) {
          const rw = Math.max(10, glyphRadius * 0.95);
          ctx.save();
          ctx.fillStyle = n.state === 'holding' ? '#ffe066' : 'rgba(255, 184, 0, 0.55)';
          ctx.fillRect(cx - rw * 0.5, ribbonTop, rw, ribbonBot - ribbonTop);
          ctx.strokeStyle = '#fff1a8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - rw * 0.5, ribbonTop, rw, ribbonBot - ribbonTop);
          ctx.restore();
        }
      }

      // Note head glyph
      const ny = n.state === 'holding' ? hitY : timeToY(n.timeSec);
      if (ny < topY - 12 || ny > hitY + 26) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, ny, glyphRadius * (n.kind === 'jump' ? 1.1 : 1.0), 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = n.kind === 'jump' ? '#fff' : '#070414';
      ctx.stroke();

      ctx.fillStyle = '#070414';
      ctx.font = `900 ${Math.round(glyphRadius * 0.92)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LANE_GLYPHS[n.lane] ?? '•', cx, ny + 0.5);

      if (n.kind === 'jump' && n.spinDeg && !compact) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`${n.spinDeg}°`, cx, ny - glyphRadius - 7);
      }
      ctx.restore();
    }

    // Soft top-edge gradient vignette so incoming notes enter smoothly beneath header slot
    const fadeH = compact ? 16 : 22;
    const topFade = ctx.createLinearGradient(0, topY, 0, topY + fadeH);
    topFade.addColorStop(0, 'rgba(9, 5, 26, 0.88)');
    topFade.addColorStop(1, 'rgba(9, 5, 26, 0.0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, topY, w, fadeH);

    // End scrolling lane clip before drawing outer border, banner & judgment pill
    ctx.restore();

    // Subtle separator under top judgment/burst slot
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, headerH);
    ctx.lineTo(w - 4, headerH);
    ctx.stroke();

    // Outer glowing highway border (drawn unclipped so top edge is crisp)
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    // Active Spotlight Spin Burst banner (dedicated top slot — zero note occlusion!)
    if (state.activeSpinBurst) {
      const b = state.activeSpinBurst;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 43, 214, 0.92)';
      ctx.fillRect(4, 3, w - 8, headerH - 5);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${compact ? 10 : 11}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`TAP ANY! ${b.tapsDone}/${b.targetTaps}`, w * 0.5, headerH * 0.5);
      ctx.restore();
    } else if (state.lastJudgment && this.judgmentAge < 0.72) {
      // Dedicated top-slot judgment pill: NEVER overlaps incoming 360° notes or active hold tails!
      const fade = Math.max(0, 1 - this.judgmentAge / 0.72);
      const j = state.lastJudgment;
      const col =
        j.label === 'perfect'
          ? '#ffd84d'
          : j.label === 'great'
            ? '#00e5ff'
            : j.label === 'good'
              ? '#b28cff'
              : '#ff5270';
      const showSub = j.label !== 'miss' && Math.abs(j.timingOffsetMs) >= 18;
      const text = showSub
        ? `${j.label.toUpperCase()}  ${j.timingOffsetMs < 0 ? `${j.timingOffsetMs}ms` : `+${j.timingOffsetMs}ms`}`
        : j.label.toUpperCase();
      const pw = Math.min(w - 14, showSub ? (compact ? 128 : 148) : 92);
      const ph = headerH - 6;
      const jy = headerH * 0.5;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(7, 4, 20, 0.9)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - pw * 0.5, jy - ph * 0.5, pw, ph, 8);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${compact ? 10 : 12}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = col;
      ctx.fillText(text, w * 0.5, jy + 0.5);
      ctx.restore();
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.ripples.length = 0;
  }
}
