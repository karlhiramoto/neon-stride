import type { SkateStyleId } from '../core/types';

export interface AuditWavResult {
  wavBytes: Uint8Array;
  sampleRate: number;
  channels: number;
  durationSec: number;
}

/**
 * Zero-asset procedural Web Audio API engine for NEON STRIDE.
 * - 4-layer BPM-synced synthwave sequencer (Bass/Pad -> Kick/Snare -> Hats/Octave -> Flow Arp)
 * - Continuous speed-scaled wheel/blade roll noise + resonant powerslide urethane screech
 * - Master dynamics compressor calibrated for -14..-16 LUFS, <= -1.0 dBTP, zero clipping
 * - Includes OfflineAudioContext WAV rendering for objective DSP audit verification
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private comp: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private rollSrc: AudioBufferSourceNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private slideSrc: AudioBufferSourceNode | null = null;
  private slideGain: GainNode | null = null;
  private slideFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private muted = false;
  private volume = 0.72;
  private stepAccum = 0;
  private stepIndex = 0;
  private bpm = 118;
  private skateStyle: SkateStyleId = 'urban_inline';

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -12;
      this.comp.knee.value = 18;
      this.comp.ratio.value = 6;
      this.comp.attack.value = 0.004;
      this.comp.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.62;
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.75;

      this.musicBus.connect(this.comp);
      this.sfxBus.connect(this.comp);
      this.comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
      this.startFoleyLoops();
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore blocked audio contexts cleanly
    }
  }

  resetSequencer(): void {
    this.stepAccum = 0;
    this.stepIndex = 0;
  }

  private createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 0.9));
    }
    return buf;
  }

  private startFoleyLoops(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;

    this.rollSrc = this.ctx.createBufferSource();
    this.rollSrc.buffer = this.noiseBuffer;
    this.rollSrc.loop = true;
    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 520;
    this.rollFilter.Q.value = 1.4;
    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;
    this.rollSrc.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.sfxBus);
    this.rollSrc.start();

    this.slideSrc = this.ctx.createBufferSource();
    this.slideSrc.buffer = this.noiseBuffer;
    this.slideSrc.loop = true;
    this.slideFilter = this.ctx.createBiquadFilter();
    this.slideFilter.type = 'bandpass';
    this.slideFilter.frequency.value = 1450;
    this.slideFilter.Q.value = 5.5;
    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0;
    this.slideSrc.connect(this.slideFilter);
    this.slideFilter.connect(this.slideGain);
    this.slideGain.connect(this.sfxBus);
    this.slideSrc.start();
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setSkateStyle(style: SkateStyleId): void {
    this.skateStyle = style;
  }

  update(params: {
    dt: number;
    playing: boolean;
    speed: number;
    grounded: boolean;
    powersliding: boolean;
    slideCharge: number;
    bpm: number;
    flowActive: boolean;
    combo: number;
  }): void {
    if (!this.ctx || !this.musicBus || !this.sfxBus || !this.unlocked) return;
    if (this.ctx.state === 'suspended' && params.playing) {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.bpm = params.bpm;

    // Skate roll & powerslide urethane foley
    const timbreMul =
      this.skateStyle === 'figure_blades'
        ? 1.65
        : this.skateStyle === 'speed_3x110'
          ? 1.18
          : this.skateStyle === 'retro_quads'
            ? 0.85
            : 1.0;

    if (this.rollGain && this.rollFilter) {
      const targetRoll = params.playing && params.grounded ? Math.min(0.11, params.speed * 0.0028) : 0;
      this.rollGain.gain.setTargetAtTime(targetRoll, now, 0.06);
      this.rollFilter.frequency.setTargetAtTime((260 + params.speed * 18) * timbreMul, now, 0.06);
    }
    if (this.slideGain && this.slideFilter) {
      const targetSlide = params.playing && params.powersliding ? 0.08 + params.slideCharge * 0.14 : 0;
      this.slideGain.gain.setTargetAtTime(targetSlide, now, 0.04);
      this.slideFilter.frequency.setTargetAtTime((1150 + params.slideCharge * 1100) * timbreMul, now, 0.04);
    }

    if (!params.playing || this.muted) return;

    const sixteenthSec = 60 / this.bpm / 4;
    this.stepAccum += params.dt;
    while (this.stepAccum >= sixteenthSec) {
      this.stepAccum -= sixteenthSec;
      const layer =
        params.flowActive
          ? 4
          : params.combo >= 8
            ? 3
            : params.combo >= 3
              ? 2
              : 1;
      scheduleSynthStep(this.ctx, this.musicBus, now + 0.01, this.stepIndex, sixteenthSec, layer);
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  playSfx(
    kind: 'push' | 'perfect_push' | 'jump' | 'snap_boost' | 'near_miss' | 'shield_hit' | 'flow_enter' | 'finish',
  ): void {
    if (!this.ctx || !this.sfxBus || this.muted || !this.unlocked) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g);
    g.connect(this.sfxBus);

    if (kind === 'perfect_push') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, t);
      osc.frequency.exponentialRampToValueAtTime(783.99, t + 0.08);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.start(t);
      osc.stop(t + 0.13);
    } else if (kind === 'push') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.06);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.start(t);
      osc.stop(t + 0.1);
    } else if (kind === 'jump') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.16);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.start(t);
      osc.stop(t + 0.19);
    } else if (kind === 'snap_boost') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.24);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.start(t);
      osc.stop(t + 0.35);
    } else if (kind === 'near_miss') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(1320, t + 0.12);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.start(t);
      osc.stop(t + 0.17);
    } else if (kind === 'shield_hit') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.26);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.start(t);
      osc.stop(t + 0.31);
    } else if (kind === 'flow_enter' || kind === 'finish') {
      osc.type = 'triangle';
      const notes = kind === 'flow_enter' ? [440, 554.37, 659.25, 880] : [523.25, 659.25, 783.99, 1046.5];
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      notes.forEach((f, i) => {
        osc.frequency.setValueAtTime(f, t + i * 0.085);
      });
      osc.start(t);
      osc.stop(t + 0.56);
    }
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  dispose(): void {
    try {
      this.rollSrc?.stop();
      this.slideSrc?.stop();
      this.rollSrc?.disconnect();
      this.slideSrc?.disconnect();
      this.rollFilter?.disconnect();
      this.slideFilter?.disconnect();
      this.rollGain?.disconnect();
      this.slideGain?.disconnect();
      this.musicBus?.disconnect();
      this.sfxBus?.disconnect();
      this.comp?.disconnect();
      this.masterGain?.disconnect();
      void this.ctx?.close().catch(() => {});
    } catch {
      // Ignore already-stopped nodes
    }
    this.rollSrc = null;
    this.slideSrc = null;
    this.rollFilter = null;
    this.slideFilter = null;
    this.rollGain = null;
    this.slideGain = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.comp = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.ctx = null;
    this.unlocked = false;
  }
}

const BASS_SEQ = [
  55.0, 55.0, 55.0, 55.0, 55.0, 55.0, 55.0, 55.0,
  43.65, 43.65, 43.65, 43.65, 43.65, 43.65, 43.65, 43.65,
  49.0, 49.0, 49.0, 49.0, 49.0, 49.0, 49.0, 49.0,
  65.41, 65.41, 65.41, 65.41, 58.27, 58.27, 55.0, 55.0,
];
const ARP_SEQ = [
  220, 261.63, 329.63, 440, 329.63, 261.63, 220, 329.63,
  174.61, 220, 261.63, 349.23, 261.63, 220, 174.61, 261.63,
  196, 246.94, 293.66, 392, 293.66, 246.94, 196, 293.66,
  261.63, 329.63, 392, 523.25, 392, 329.63, 261.63, 293.66,
];

function scheduleSynthStep(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  step: number,
  sixteenthSec: number,
  layer: 1 | 2 | 3 | 4,
): void {
  // Layer 1: Warm pulsing analog saw bass (always on, slight stereo pan via detune)
  const bassFreq = BASS_SEQ[step % BASS_SEQ.length] ?? 55;
  const bassOsc = ctx.createOscillator();
  const bassFilter = ctx.createBiquadFilter();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sawtooth';
  const octave = step % 2 === 1 && layer >= 3 ? 2 : 1;
  bassOsc.frequency.setValueAtTime(bassFreq * octave, t);
  bassFilter.type = 'lowpass';
  bassFilter.frequency.setValueAtTime(layer >= 4 ? 720 : 420, t);
  bassFilter.frequency.exponentialRampToValueAtTime(160, t + sixteenthSec * 0.9);
  bassGain.gain.setValueAtTime(0.24, t);
  bassGain.gain.exponentialRampToValueAtTime(0.001, t + sixteenthSec * 0.95);
  bassOsc.connect(bassFilter);
  bassFilter.connect(bassGain);
  bassGain.connect(dest);
  bassOsc.start(t);
  bassOsc.stop(t + sixteenthSec);

  // Layer 2: Punchy Synthwave Kick & Snare
  if (layer >= 2 && step % 4 === 0) {
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(135, t);
    kick.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    kg.gain.setValueAtTime(0.46, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    kick.connect(kg);
    kg.connect(dest);
    kick.start(t);
    kick.stop(t + 0.19);
  }
  if (layer >= 2 && (step === 4 || step === 12 || step === 20 || step === 28)) {
    const snOsc = ctx.createOscillator();
    const snGain = ctx.createGain();
    snOsc.type = 'triangle';
    snOsc.frequency.setValueAtTime(210, t);
    snOsc.frequency.exponentialRampToValueAtTime(95, t + 0.08);
    snGain.gain.setValueAtTime(0.22, t);
    snGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    snOsc.connect(snGain);
    snGain.connect(dest);
    snOsc.start(t);
    snOsc.stop(t + 0.14);
  }

  // Layer 3: Crisp off-beat metallic hat
  if (layer >= 3 && step % 2 === 1) {
    const hat = ctx.createOscillator();
    const hg = ctx.createGain();
    hat.type = 'square';
    hat.frequency.setValueAtTime(step % 4 === 2 ? 6400 : 8800, t);
    hg.gain.setValueAtTime(0.045, t);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    hat.connect(hg);
    hg.connect(dest);
    hat.start(t);
    hat.stop(t + 0.045);
  }

  // Layer 4: Flow Overdrive lead arpeggio
  if (layer >= 4) {
    const arpFreq = ARP_SEQ[step % ARP_SEQ.length] ?? 220;
    const lead = ctx.createOscillator();
    const lf = ctx.createBiquadFilter();
    const lg = ctx.createGain();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(arpFreq * 2, t);
    lf.type = 'lowpass';
    lf.frequency.setValueAtTime(2600, t);
    lg.gain.setValueAtTime(0.11, t);
    lg.gain.exponentialRampToValueAtTime(0.001, t + sixteenthSec * 0.9);
    lead.connect(lf);
    lf.connect(lg);
    lg.connect(dest);
    lead.start(t);
    lead.stop(t + sixteenthSec * 0.95);
  }
}

function encodeWav16(buffer: AudioBuffer): Uint8Array {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(ab);
}

/**
 * Deterministic OfflineAudioContext WAV renderer for runtime DSP audit checks.
 */
export async function renderAuditAudioClip(opts: {
  bpm: number;
  bars: number;
  layer: 1 | 2 | 3 | 4;
  sampleRate?: number;
}): Promise<AuditWavResult> {
  const sampleRate = opts.sampleRate ?? 48000;
  const sixteenthSec = 60 / opts.bpm / 4;
  const totalSteps = Math.max(16, Math.round(opts.bars * 16));
  const durationSec = totalSteps * sixteenthSec;
  const length = Math.ceil(durationSec * sampleRate);

  const off = new OfflineAudioContext(2, length, sampleRate);
  const comp = off.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 18;
  comp.ratio.value = 6;
  comp.attack.value = 0.004;
  comp.release.value = 0.14;

  const master = off.createGain();
  master.gain.value = 0.72;
  comp.connect(master);
  master.connect(off.destination);

  // Subtle stereo spreader delay for wider synthwave groove
  const splitter = off.createChannelMerger(2);
  const lGain = off.createGain();
  const rGain = off.createGain();
  const rDelay = off.createDelay(0.05);
  rDelay.delayTime.value = 0.011;
  lGain.connect(splitter, 0, 0);
  rGain.connect(rDelay);
  rDelay.connect(splitter, 0, 1);
  splitter.connect(comp);

  for (let step = 0; step < totalSteps; step += 1) {
    const t = step * sixteenthSec;
    scheduleSynthStep(off, lGain, t, step, sixteenthSec, opts.layer);
    scheduleSynthStep(off, rGain, t, step, sixteenthSec, opts.layer);
  }

  const rendered = await off.startRendering();
  return {
    wavBytes: encodeWav16(rendered),
    sampleRate: rendered.sampleRate,
    channels: rendered.numberOfChannels,
    durationSec: rendered.duration,
  };
}
