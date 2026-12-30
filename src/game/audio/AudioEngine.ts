import type { FigureRoutineId, SkateStyleId, SoundtrackTrackId } from '../core/types';

export type MusicThemeId = 'default' | FigureRoutineId;

export interface AuditWavResult {
  wavBytes: Uint8Array;
  sampleRate: number;
  channels: number;
  durationSec: number;
}

interface MasterGraph {
  musicBus: GainNode;
  sfxBus: GainNode;
  masterGain: GainNode;
  highpass: BiquadFilterNode;
  glueComp: DynamicsCompressorNode;
  makeupGain: GainNode;
  limiter: DynamicsCompressorNode;
  ceilingGain: GainNode;
  padBus: GainNode;
  padDuck: GainNode;
  dispose: () => void;
}

const LOOKAHEAD_SEC = 0.1;

// Harmonic Synthwave Progression (Am -> F -> G -> C -> G turnaround; zero tritone clash!)
const BASS_SEQ = [
  55.0, 55.0, 55.0, 55.0, 55.0, 55.0, 55.0, 55.0, // A1 (Am)
  43.65, 43.65, 43.65, 43.65, 43.65, 43.65, 43.65, 43.65, // F1 (F)
  49.0, 49.0, 49.0, 49.0, 49.0, 49.0, 49.0, 49.0, // G1 (G)
  65.41, 65.41, 65.41, 65.41, 49.0, 49.0, 49.0, 49.0, // C2 (C) -> G1 (G turnaround)
];

const ARP_SEQ = [
  220.0, 261.63, 329.63, 440.0, 329.63, 261.63, 220.0, 329.63, // Am
  174.61, 220.0, 261.63, 349.23, 261.63, 220.0, 174.61, 261.63, // F
  196.0, 246.94, 293.66, 392.0, 293.66, 246.94, 196.0, 293.66, // G
  261.63, 329.63, 392.0, 523.25, 392.0, 293.66, 246.94, 392.0, // C -> G
];

// Stereo warm synthwave pad chords (kept above 340 Hz by padBus highpass so low end stays mono!)
const PAD_CHORDS: Array<{ startStep: number; freqs: number[] }> = [
  { startStep: 0, freqs: [220.0, 261.63, 329.63] }, // Am
  { startStep: 8, freqs: [174.61, 220.0, 261.63] }, // F
  { startStep: 16, freqs: [196.0, 246.94, 293.66] }, // G
  { startStep: 24, freqs: [261.63, 329.63, 392.0] }, // C
  { startStep: 28, freqs: [196.0, 246.94, 293.66] }, // G
];

interface ThemeSequenceData {
  bass: readonly number[];
  arp: readonly number[];
  pads: ReadonlyArray<{ startStep: number; freqs: number[] }>;
}

const THEME_SEQUENCES: Record<MusicThemeId, ThemeSequenceData> = {
  default: {
    bass: BASS_SEQ,
    arp: ARP_SEQ,
    pads: PAD_CHORDS,
  },
  // Warehouse Pulse (96 BPM): Slow, dark F Phrygian industrial techno (F1 -> Gb1 -> F1 -> Eb1)
  midnight_waltz: {
    bass: [
      43.65, 43.65, 43.65, 43.65, 43.65, 43.65, 46.25, 43.65, // F1 -> Gb1 Phrygian tension
      43.65, 43.65, 43.65, 43.65, 46.25, 43.65, 43.65, 43.65, // F1 hypnotic pulse
      38.89, 38.89, 38.89, 38.89, 43.65, 38.89, 38.89, 38.89, // Eb1 heavy floor drop
      46.25, 46.25, 46.25, 43.65, 43.65, 43.65, 38.89, 43.65, // Gb1 -> F1 industrial turnaround
    ],
    arp: [
      174.61, 185.0, 174.61, 261.63, 174.61, 185.0, 207.65, 174.61, // F Phrygian acid riff
      174.61, 261.63, 185.0, 174.61, 207.65, 185.0, 174.61, 155.56,
      155.56, 174.61, 155.56, 233.08, 174.61, 185.0, 174.61, 155.56,
      185.0, 174.61, 261.63, 185.0, 207.65, 185.0, 174.61, 155.56,
    ],
    pads: [
      { startStep: 0, freqs: [174.61, 261.63, 369.99] }, // Dark F Phrygian drone (F3, C4, Gb4)
      { startStep: 16, freqs: [155.56, 233.08, 349.23] }, // Eb power drone (Eb3, Bb3, F4)
    ],
  },
  // Berlin Strobe (112 BPM): Hypnotic D Phrygian club techno (D1 -> Eb1 -> A1 -> D1)
  neon_disco: {
    bass: [
      36.71, 36.71, 73.42, 36.71, 36.71, 36.71, 73.42, 36.71, // D1 rolling warehouse bass
      38.89, 38.89, 77.78, 38.89, 36.71, 36.71, 73.42, 36.71, // Eb1 dark stab
      55.0, 55.0, 55.0, 55.0, 48.99, 48.99, 55.0, 55.0, // A1 -> G1 tension
      38.89, 38.89, 36.71, 36.71, 73.42, 36.71, 38.89, 36.71, // Eb1 -> D1 lock
    ],
    arp: [
      146.83, 155.56, 220.0, 146.83, 293.66, 220.0, 155.56, 146.83,
      155.56, 233.08, 155.56, 293.66, 220.0, 155.56, 146.83, 220.0,
      220.0, 233.08, 293.66, 220.0, 196.0, 220.0, 233.08, 196.0,
      155.56, 146.83, 220.0, 293.66, 311.13, 293.66, 220.0, 155.56,
    ],
    pads: [
      { startStep: 0, freqs: [146.83, 220.0, 311.13] }, // D Phrygian strobe drone
      { startStep: 16, freqs: [196.0, 220.0, 293.66] }, // Suspended tension
    ],
  },
  // Reactor Core (126 BPM): Relentless C Phrygian industrial rave (C1 -> Db1 -> G1 -> C1)
  hyper_gala: {
    bass: [
      32.7, 65.41, 32.7, 65.41, 32.7, 32.7, 65.41, 34.65, // C1/C2 brutalist gallop
      34.65, 69.3, 34.65, 32.7, 32.7, 65.41, 32.7, 65.41, // Db1 industrial grind
      49.0, 49.0, 65.41, 49.0, 38.89, 38.89, 49.0, 38.89, // G1 -> Eb1 drop
      34.65, 32.7, 65.41, 32.7, 34.65, 69.3, 32.7, 65.41, // Db1 -> C1 turbine
    ],
    arp: [
      130.81, 138.59, 196.0, 261.63, 196.0, 138.59, 130.81, 261.63,
      138.59, 207.65, 277.18, 207.65, 196.0, 138.59, 130.81, 196.0,
      196.0, 207.65, 261.63, 196.0, 155.56, 196.0, 261.63, 277.18,
      261.63, 207.65, 196.0, 138.59, 130.81, 261.63, 277.18, 261.63,
    ],
    pads: [
      { startStep: 0, freqs: [130.81, 196.0, 277.18] }, // C Phrygian industrial drone
      { startStep: 16, freqs: [155.56, 196.0, 261.63] }, // C minor tension swell
    ],
  },
  // Dance Party procedural fallback (when offline/headless before MP3 loads)
  dance_party: {
    bass: [
      55.0, 55.0, 110.0, 55.0, 55.0, 55.0, 110.0, 55.0,
      43.65, 43.65, 87.31, 43.65, 49.0, 49.0, 98.0, 49.0,
      65.41, 65.41, 130.81, 65.41, 49.0, 49.0, 98.0, 49.0,
      43.65, 43.65, 87.31, 43.65, 49.0, 49.0, 98.0, 49.0,
    ],
    arp: ARP_SEQ,
    pads: PAD_CHORDS,
  },
  // Ciclos Infinitos procedural fallback (when offline/headless before MP3 loads)
  ciclos_infinitos: {
    bass: [
      36.71, 36.71, 73.42, 36.71, 36.71, 36.71, 73.42, 36.71,
      38.89, 38.89, 77.78, 38.89, 36.71, 36.71, 73.42, 36.71,
      55.0, 55.0, 55.0, 55.0, 48.99, 48.99, 55.0, 55.0,
      38.89, 38.89, 36.71, 36.71, 73.42, 36.71, 38.89, 36.71,
    ],
    arp: ARP_SEQ,
    pads: [
      { startStep: 0, freqs: [146.83, 220.0, 311.13] },
      { startStep: 16, freqs: [196.0, 220.0, 293.66] },
    ],
  },
};

function isIndustrialTheme(theme: MusicThemeId): boolean {
  return theme !== 'default';
}

const SAT_CURVE_CACHE = new WeakMap<BaseAudioContext, Float32Array<ArrayBuffer>>();

function getSaturationCurve(ctx: BaseAudioContext): Float32Array<ArrayBuffer> {
  const existing = SAT_CURVE_CACHE.get(ctx);
  if (existing) return existing;
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * 2.6) / Math.tanh(2.6);
  }
  SAT_CURVE_CACHE.set(ctx, curve);
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Deterministic PRNG for clean, repeatable noise texture across live & offline audits
  let seed = 0x51a7f00d;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.35) * 0.85));
  }
  return buf;
}

/**
 * Shared mastering signal chain used identically by live playback and offline WAV export:
 * - Centered mono low end (<150 Hz) with zero full-band Haas delay
 * - 28 Hz rumble highpass -> glue compressor -> makeup gain -> 3-band EQ
 *   (280 Hz -3.6 dB mud cut / 3.1 kHz +2.6 dB presence / 5.0 kHz +7.0 dB air shelf)
 *   -> brickwall limiter -> 24 Hz DC-block -> ceiling trim
 * - Dedicated sidechained stereo padBus (high-passed at 340 Hz for clean stereo width)
 */
function buildMasterGraph(ctx: BaseAudioContext, dest: AudioNode, initialGain: number): MasterGraph {
  const musicBus = ctx.createGain();
  musicBus.gain.value = 0.92;

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.82;

  const padDuck = ctx.createGain();
  padDuck.gain.value = 1.0;

  const padHp = ctx.createBiquadFilter();
  padHp.type = 'highpass';
  padHp.frequency.value = 340;
  padHp.Q.value = 0.7;

  const padBus = ctx.createGain();
  padBus.gain.value = 0.86;

  padBus.connect(padHp);
  padHp.connect(padDuck);
  padDuck.connect(musicBus);

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 28;
  highpass.Q.value = 0.707;

  const glueComp = ctx.createDynamicsCompressor();
  glueComp.threshold.value = -20;
  glueComp.knee.value = 12;
  glueComp.ratio.value = 4.5;
  glueComp.attack.value = 0.005;
  glueComp.release.value = 0.12;

  const makeupGain = ctx.createGain();
  makeupGain.gain.value = 2.05;

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3.8;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.045;

  const mudCut = ctx.createBiquadFilter();
  mudCut.type = 'peaking';
  mudCut.frequency.value = 280;
  mudCut.Q.value = 1.1;
  mudCut.gain.value = -3.6;

  const presenceBoost = ctx.createBiquadFilter();
  presenceBoost.type = 'peaking';
  presenceBoost.frequency.value = 3100;
  presenceBoost.Q.value = 0.85;
  presenceBoost.gain.value = 2.6;

  const highShelf = ctx.createBiquadFilter();
  highShelf.type = 'highshelf';
  highShelf.frequency.value = 5000;
  highShelf.gain.value = 7.0;

  const dcBlock = ctx.createBiquadFilter();
  dcBlock.type = 'highpass';
  dcBlock.frequency.value = 24;
  dcBlock.Q.value = 0.707;

  const ceilingGain = ctx.createGain();
  ceilingGain.gain.value = 0.55;

  const masterGain = ctx.createGain();
  masterGain.gain.value = initialGain;

  musicBus.connect(highpass);
  sfxBus.connect(highpass);
  highpass.connect(glueComp);
  glueComp.connect(makeupGain);
  makeupGain.connect(mudCut);
  mudCut.connect(presenceBoost);
  presenceBoost.connect(highShelf);
  highShelf.connect(limiter);
  limiter.connect(dcBlock);
  dcBlock.connect(ceilingGain);
  ceilingGain.connect(masterGain);
  masterGain.connect(dest);

  return {
    musicBus,
    sfxBus,
    masterGain,
    highpass,
    glueComp,
    makeupGain,
    limiter,
    ceilingGain,
    padBus,
    padDuck,
    dispose: () => {
      padBus.disconnect();
      padHp.disconnect();
      padDuck.disconnect();
      musicBus.disconnect();
      sfxBus.disconnect();
      highpass.disconnect();
      glueComp.disconnect();
      makeupGain.disconnect();
      mudCut.disconnect();
      presenceBoost.disconnect();
      highShelf.disconnect();
      limiter.disconnect();
      dcBlock.disconnect();
      ceilingGain.disconnect();
      masterGain.disconnect();
    },
  };
}

/**
 * Zero-asset procedural Web Audio API engine for NEON STRIDE.
 * - 4-layer BPM-synced synthwave sequencer (Bass/Stereo Pad -> Kick/Noise Snare -> Metallic FM Hats/Octave -> Flow Arp)
 * - Continuous speed-scaled wheel/blade roll noise + resonant powerslide urethane screech
 * - Unified live & offline mastering chain (-14..-16 LUFS, <= -1.0 dBTP, mono <150 Hz, stereo >250 Hz)
 * - Lookahead ctx.currentTime clock for jitter-free step scheduling
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private graph: MasterGraph | null = null;
  private rollSrc: AudioBufferSourceNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private slideSrc: AudioBufferSourceNode | null = null;
  private slideGain: GainNode | null = null;
  private slideFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private muted = false;
  private volume = 0.78;
  private nextStepTime = 0;
  private stepIndex = 0;
  private bpm = 118;
  private skateStyle: SkateStyleId = 'urban_inline';
  private musicTheme: MusicThemeId = 'default';

  // Real-music MP3 buffer player shared by Figure, Speed Cardio Rush & Downhill Bomb
  private readonly trackRawBytes = new Map<SoundtrackTrackId, ArrayBuffer>();
  private readonly trackFetching = new Map<SoundtrackTrackId, Promise<ArrayBuffer | null>>();
  private readonly trackBuffers = new Map<SoundtrackTrackId, AudioBuffer>();
  private readonly trackLoading = new Map<SoundtrackTrackId, Promise<AudioBuffer | null>>();
  private trackSrc: AudioBufferSourceNode | null = null;
  private trackGain: GainNode | null = null;
  private activeTrackId: SoundtrackTrackId | null = null;
  private activeTrackUrl: string | null = null;
  private trackStartCtxTime = 0;
  private trackStartOffsetSec = 0;
  private trackPausedOffsetSec = 0;
  private trackPending = false;
  private trackPaused = false;
  private trackEnded = false;
  private trackLoop = false;
  private trackLoopEndSec = 0;
  private trackStopAtSec = 0;
  private trackFadeOutStartSec = 0;
  private trackFadeOutDurSec = 0;
  private trackToken = 0;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.graph = buildMasterGraph(this.ctx, this.ctx.destination, this.muted ? 0 : this.volume);
      this.noiseBuffer = createNoiseBuffer(this.ctx, 2.0);
      this.startFoleyLoops();
      this.nextStepTime = this.ctx.currentTime + 0.04;
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore blocked audio contexts cleanly
    }
  }

  resetSequencer(): void {
    this.stepIndex = 0;
    if (this.ctx && this.graph) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
      this.graph.padDuck.gain.cancelScheduledValues(this.ctx.currentTime);
      this.graph.padDuck.gain.setValueAtTime(1.0, this.ctx.currentTime);
    } else {
      this.nextStepTime = 0;
    }
  }

  private startFoleyLoops(): void {
    if (!this.ctx || !this.graph || !this.noiseBuffer) return;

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
    this.rollGain.connect(this.graph.sfxBus);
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
    this.slideGain.connect(this.graph.sfxBus);
    this.slideSrc.start();
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.graph && this.ctx && !this.muted) {
      this.graph.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.graph && this.ctx) {
      this.graph.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setSkateStyle(style: SkateStyleId): void {
    this.skateStyle = style;
  }

  setMusicTheme(theme: MusicThemeId): void {
    if (this.musicTheme === theme) return;
    this.musicTheme = theme;
    this.resetSequencer();
  }

  private teardownTrackSource(fadeSec = 0.05): void {
    const src = this.trackSrc;
    const gain = this.trackGain;
    this.trackSrc = null;
    this.trackGain = null;
    if (!src) {
      try {
        gain?.disconnect();
      } catch {
        // Ignore already-disconnected gain node
      }
      return;
    }
    try {
      if (gain && this.ctx && fadeSec > 0) {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fadeSec);
        src.stop(now + fadeSec + 0.01);
      } else {
        src.stop();
      }
    } catch {
      // Ignore already-stopped source
    }
    src.onended = () => {
      try {
        src.disconnect();
        gain?.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };
  }

  private spawnTrackSource(buffer: AudioBuffer, offsetSec: number): void {
    if (!this.ctx || !this.graph) return;
    this.teardownTrackSource(0.03);
    const maxStart = Math.max(0, buffer.duration - 0.05);
    const effectiveLoopEnd =
      this.trackLoopEndSec > 0.5 ? Math.min(buffer.duration, this.trackLoopEndSec) : buffer.duration;
    const safeOffset = this.trackLoop
      ? ((offsetSec % effectiveLoopEnd) + effectiveLoopEnd) % effectiveLoopEnd
      : Math.max(0, Math.min(maxStart, offsetSec));

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    if (this.trackLoop) {
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = effectiveLoopEnd;
    }

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    // Slight trim so commercial mastered MP3s blend cleanly with procedural SFX chimes
    const targetGain = 0.78;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(targetGain, now + 0.06);

    if (!this.trackLoop && this.trackFadeOutDurSec > 0.05 && this.trackFadeOutStartSec > safeOffset) {
      const fadeStartCtx = now + (this.trackFadeOutStartSec - safeOffset);
      const fadeEndCtx = fadeStartCtx + this.trackFadeOutDurSec;
      gain.gain.setValueAtTime(targetGain, fadeStartCtx);
      gain.gain.linearRampToValueAtTime(0.0001, fadeEndCtx);
    }

    src.connect(gain);
    gain.connect(this.graph.musicBus);
    src.onended = () => {
      if (this.trackSrc === src) {
        const naturalEnd = !this.trackPaused && !this.trackLoop;
        this.trackSrc = null;
        this.trackGain = null;
        if (naturalEnd) this.trackEnded = true;
      }
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };
    src.start(now, safeOffset);
    if (!this.trackLoop && this.trackStopAtSec > safeOffset + 0.05 && this.trackStopAtSec < buffer.duration) {
      try {
        src.stop(now + (this.trackStopAtSec - safeOffset));
      } catch {
        // Ignore invalid stop scheduling
      }
    }
    this.trackSrc = src;
    this.trackGain = gain;
    this.trackStartCtxTime = now;
    this.trackStartOffsetSec = safeOffset;
    this.trackPaused = false;
    this.trackEnded = false;
  }

  private fetchTrackBytes(id: SoundtrackTrackId, url: string): Promise<ArrayBuffer | null> {
    const cached = this.trackRawBytes.get(id);
    if (cached) return Promise.resolve(cached);
    const inflight = this.trackFetching.get(id);
    if (inflight) return inflight;
    if (typeof fetch === 'undefined') return Promise.resolve(null);

    const p = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
        return res.arrayBuffer();
      })
      .then((ab) => {
        this.trackRawBytes.set(id, ab);
        this.trackFetching.delete(id);
        return ab;
      })
      .catch(() => {
        this.trackFetching.delete(id);
        return null;
      });
    this.trackFetching.set(id, p);
    return p;
  }

  private loadTrackBuffer(id: SoundtrackTrackId, url: string): Promise<AudioBuffer | null> {
    const cached = this.trackBuffers.get(id);
    if (cached) return Promise.resolve(cached);
    const inflight = this.trackLoading.get(id);
    if (inflight) return inflight;
    if (!this.ctx) return Promise.resolve(null);

    const ctxRef = this.ctx;
    const p = this.fetchTrackBytes(id, url)
      .then((ab) => {
        if (!ab) return null;
        // Slice so cached raw bytes are never detached by decodeAudioData
        return ctxRef.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        if (buf) {
          this.trackBuffers.set(id, buf);
          this.trackRawBytes.delete(id);
        }
        this.trackLoading.delete(id);
        return buf;
      })
      .catch(() => {
        this.trackLoading.delete(id);
        return null;
      });
    this.trackLoading.set(id, p);
    return p;
  }

  async preloadTrack(id: SoundtrackTrackId, url: string): Promise<boolean> {
    if (this.ctx) {
      const buf = await this.loadTrackBuffer(id, url);
      return buf !== null;
    }
    const ab = await this.fetchTrackBytes(id, url);
    return ab !== null;
  }

  startTrack(
    id: SoundtrackTrackId,
    url: string,
    opts?: {
      offsetSec?: number;
      loop?: boolean;
      loopEndSec?: number;
      stopAtSec?: number;
      fadeOutStartSec?: number;
      fadeOutDurSec?: number;
      getOffsetSec?: () => number;
      startPaused?: boolean;
    },
  ): void {
    const token = ++this.trackToken;
    this.activeTrackId = id;
    this.activeTrackUrl = url;
    this.trackLoop = Boolean(opts?.loop);
    this.trackLoopEndSec = opts?.loopEndSec ?? 0;
    this.trackStopAtSec = opts?.stopAtSec ?? 0;
    this.trackFadeOutStartSec = opts?.fadeOutStartSec ?? 0;
    this.trackFadeOutDurSec = opts?.fadeOutDurSec ?? 0;
    this.trackPending = false;
    this.trackPaused = Boolean(opts?.startPaused);
    this.trackEnded = false;
    this.trackPausedOffsetSec = opts?.offsetSec ?? 0;

    if (!this.ctx || !this.graph) return;
    if (this.trackPaused) {
      this.teardownTrackSource(0.03);
      void this.loadTrackBuffer(id, url);
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const cached = this.trackBuffers.get(id);
    if (cached) {
      this.spawnTrackSource(cached, opts?.offsetSec ?? 0);
      return;
    }

    this.trackPending = true;
    this.teardownTrackSource(0.03);
    void this.loadTrackBuffer(id, url).then((buf) => {
      if (token !== this.trackToken) return;
      this.trackPending = false;
      if (!buf || this.trackPaused || this.activeTrackId !== id) return;
      const liveOffset = opts?.getOffsetSec ? opts.getOffsetSec() : (opts?.offsetSec ?? 0);
      this.spawnTrackSource(buf, liveOffset);
    });
  }

  pauseTrack(): void {
    if (!this.activeTrackId || this.trackPaused) return;
    const t = this.getTrackTimeSec();
    if (t !== null) this.trackPausedOffsetSec = t;
    this.trackPending = false;
    this.trackPaused = true;
    this.teardownTrackSource(0.04);
  }

  resumeTrack(): void {
    if (!this.activeTrackId || !this.activeTrackUrl || !this.trackPaused) return;
    this.trackPaused = false;
    this.trackEnded = false;
    const buf = this.trackBuffers.get(this.activeTrackId);
    if (buf) {
      this.trackPending = false;
      this.spawnTrackSource(buf, this.trackPausedOffsetSec);
    } else {
      const id = this.activeTrackId;
      const url = this.activeTrackUrl;
      const token = ++this.trackToken;
      this.trackPending = true;
      void this.loadTrackBuffer(id, url).then((loaded) => {
        if (token !== this.trackToken) return;
        this.trackPending = false;
        if (!loaded || this.trackPaused) return;
        this.spawnTrackSource(loaded, this.trackPausedOffsetSec);
      });
    }
  }

  stopTrack(): void {
    this.trackToken += 1;
    this.activeTrackId = null;
    this.activeTrackUrl = null;
    this.trackPending = false;
    this.trackPaused = false;
    this.trackEnded = false;
    this.trackPausedOffsetSec = 0;
    this.trackLoop = false;
    this.trackLoopEndSec = 0;
    this.trackStopAtSec = 0;
    this.trackFadeOutStartSec = 0;
    this.trackFadeOutDurSec = 0;
    this.teardownTrackSource(0.05);
  }

  getActiveTrackId(): SoundtrackTrackId | null {
    return this.activeTrackId;
  }

  isTrackPending(): boolean {
    return this.trackPending;
  }

  isTrackPlaying(): boolean {
    return this.trackSrc !== null && !this.trackPaused;
  }

  hasTrackEnded(): boolean {
    return this.trackEnded;
  }

  getTrackTimeSec(): number | null {
    if (!this.ctx || !this.trackSrc || this.trackPaused) return null;
    const raw = Math.max(0, this.ctx.currentTime - this.trackStartCtxTime + this.trackStartOffsetSec);
    if (this.trackLoop && this.trackSrc.buffer) {
      const loopLen =
        this.trackLoopEndSec > 0.5
          ? Math.min(this.trackSrc.buffer.duration, this.trackLoopEndSec)
          : this.trackSrc.buffer.duration;
      if (loopLen > 0.2) return raw % loopLen;
    }
    return raw;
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
    if (!this.ctx || !this.graph || !this.noiseBuffer || !this.unlocked) return;
    if (this.ctx.state === 'suspended' && params.playing) {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.bpm = Number.isFinite(params.bpm) ? Math.max(40, Math.min(300, params.bpm)) : 118;

    // Skate roll & powerslide urethane foley modulated by equipped skate style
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

    if (!params.playing || this.muted) {
      this.graph.musicBus.gain.setTargetAtTime(0.0, now, 0.04);
      this.nextStepTime = now + 0.04;
      return;
    }
    this.graph.musicBus.gain.setTargetAtTime(0.92, now, 0.03);

    // When a real FMA MP3 is playing, loading, or just finished naturally before transition,
    // skip the procedural synth sequencer so default synth never bleeds in before the MP3 loads.
    if (this.isTrackPlaying() || this.trackPending || this.trackEnded) {
      this.nextStepTime = now + 0.04;
      return;
    }

    const sixteenthSec = 60 / this.bpm / 4;
    if (this.nextStepTime < now - 0.015 || this.nextStepTime > now + 0.4) {
      this.nextStepTime = now + 0.02;
    }
    const layer =
      params.flowActive
        ? 4
        : params.combo >= 8
          ? 3
          : params.combo >= 3
            ? 2
            : 1;

    while (this.nextStepTime < now + LOOKAHEAD_SEC) {
      scheduleSynthStep(
        this.ctx,
        this.graph,
        this.noiseBuffer,
        this.nextStepTime,
        this.stepIndex,
        sixteenthSec,
        layer,
        this.musicTheme,
      );
      this.nextStepTime += sixteenthSec;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  playSfx(
    kind:
      | 'push'
      | 'perfect_push'
      | 'jump'
      | 'snap_boost'
      | 'near_miss'
      | 'shield_hit'
      | 'flow_enter'
      | 'finish'
      | 'rhythm_perfect'
      | 'rhythm_great'
      | 'rhythm_good'
      | 'rhythm_miss'
      | 'rhythm_spin'
      | 'rhythm_finale',
  ): void {
    if (!this.ctx || !this.graph || this.muted || !this.unlocked) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g);
    g.connect(this.graph.sfxBus);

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
    } else if (kind === 'rhythm_perfect') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(659.25, t);
      osc.frequency.exponentialRampToValueAtTime(987.77, t + 0.08);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.start(t);
      osc.stop(t + 0.15);
    } else if (kind === 'rhythm_great') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, t);
      osc.frequency.exponentialRampToValueAtTime(659.25, t + 0.07);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.start(t);
      osc.stop(t + 0.12);
    } else if (kind === 'rhythm_good') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392.0, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.start(t);
      osc.stop(t + 0.1);
    } else if (kind === 'rhythm_miss') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.13);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.16);
    } else if (kind === 'rhythm_spin') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, t);
      osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.18);
      g.gain.setValueAtTime(0.17, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.start(t);
      osc.stop(t + 0.23);
    } else if (kind === 'rhythm_finale' || kind === 'flow_enter' || kind === 'finish') {
      osc.type = 'triangle';
      const notes =
        kind === 'rhythm_finale'
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
          : kind === 'flow_enter'
            ? [440, 554.37, 659.25, 880]
            : [523.25, 659.25, 783.99, 1046.5];
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'rhythm_finale' ? 0.68 : 0.55));
      notes.forEach((f, i) => {
        osc.frequency.setValueAtTime(f, t + i * 0.085);
      });
      osc.start(t);
      osc.stop(t + (kind === 'rhythm_finale' ? 0.7 : 0.56));
    }
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  dispose(): void {
    this.stopTrack();
    this.trackRawBytes.clear();
    this.trackFetching.clear();
    this.trackBuffers.clear();
    this.trackLoading.clear();
    try {
      this.rollSrc?.stop();
      this.slideSrc?.stop();
      this.rollSrc?.disconnect();
      this.slideSrc?.disconnect();
      this.rollFilter?.disconnect();
      this.slideFilter?.disconnect();
      this.rollGain?.disconnect();
      this.slideGain?.disconnect();
      this.graph?.dispose();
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
    this.graph = null;
    this.noiseBuffer = null;
    this.ctx = null;
    this.unlocked = false;
  }
}

function schedulePadChord(
  ctx: BaseAudioContext,
  padDest: AudioNode,
  t: number,
  durSec: number,
  freqs: number[],
): void {
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.001, t);
  voiceGain.gain.linearRampToValueAtTime(0.32 / freqs.length, t + 0.05);
  voiceGain.gain.setValueAtTime(0.32 / freqs.length, Math.max(t + 0.05, t + durSec - 0.05));
  voiceGain.gain.exponentialRampToValueAtTime(0.001, t + durSec + 0.09);
  voiceGain.connect(padDest);

  // Lush stereo chorus pair (strictly >340 Hz via padBus highpass) using
  // complementary chord voicing / detune + gentle 8.5 ms R offset for wide +0.55..+0.72 correlation
  const cleanupNodes: AudioNode[] = [voiceGain];
  let lastOsc: OscillatorNode | null = null;
  for (let i = 0; i < freqs.length; i += 1) {
    const f = freqs[i] ?? 220;
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    const filtL = ctx.createBiquadFilter();
    const filtR = ctx.createBiquadFilter();
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    const rSpread = ctx.createDelay(0.02);

    oscL.type = 'sawtooth';
    oscR.type = 'sawtooth';
    oscL.frequency.setValueAtTime(f, t);
    oscR.frequency.setValueAtTime(i === 2 ? f * 2 : f, t);
    oscL.detune.setValueAtTime(-16 + (i % 2) * 5, t);
    oscR.detune.setValueAtTime(16 - (i % 2) * 5, t);

    filtL.type = 'lowpass';
    filtR.type = 'lowpass';
    filtL.frequency.setValueAtTime(1650, t);
    filtR.frequency.setValueAtTime(2150, t);

    rSpread.delayTime.setValueAtTime(0.0085, t);
    panL.pan.setValueAtTime(-0.92, t);
    panR.pan.setValueAtTime(0.92, t);

    oscL.connect(filtL);
    filtL.connect(panL);
    panL.connect(voiceGain);

    oscR.connect(filtR);
    filtR.connect(rSpread);
    rSpread.connect(panR);
    panR.connect(voiceGain);

    oscL.start(t);
    oscR.start(t);
    oscL.stop(t + durSec + 0.12);
    oscR.stop(t + durSec + 0.12);
    cleanupNodes.push(oscL, oscR, filtL, filtR, panL, panR, rSpread);
    lastOsc = oscR;
  }
  if (lastOsc) {
    lastOsc.onended = () => {
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore already-disconnected nodes
        }
      }
    };
  }
}

function scheduleIndustrialStep(
  ctx: BaseAudioContext,
  graph: MasterGraph,
  noiseBuffer: AudioBuffer,
  t: number,
  step: number,
  sixteenthSec: number,
  layer: 1 | 2 | 3 | 4,
  theme: MusicThemeId,
): void {
  const s32 = step % 32;
  const seq = THEME_SEQUENCES[theme] ?? THEME_SEQUENCES.midnight_waltz;
  const overdriveBoost = layer >= 4 ? 1.18 : 1.0;
  const intensity = theme === 'hyper_gala' ? 1.0 : theme === 'neon_disco' ? 0.96 : 0.94;

  // Brooding warehouse drone pad (>340 Hz stereo, deeply ducked on every kick)
  const chord = seq.pads.find((c) => c.startStep === s32);
  if (chord) {
    schedulePadChord(ctx, graph.padBus, t, 16 * sixteenthSec, chord.freqs);
  }

  // Mono saturated 909-style industrial punch kick (4-on-the-floor)
  if (s32 % 4 === 0) {
    const kick = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const kg = ctx.createGain();
    shaper.curve = getSaturationCurve(ctx);
    kick.type = 'sine';
    kick.frequency.setValueAtTime(168, t);
    kick.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    kg.gain.setValueAtTime(0.46 * overdriveBoost * intensity, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.26, sixteenthSec * 2.1));
    kick.connect(shaper);
    shaper.connect(kg);
    kg.connect(graph.musicBus);
    kick.start(t);
    kick.stop(t + Math.min(0.27, sixteenthSec * 2.2));
    kick.onended = () => {
      kick.disconnect();
      shaper.disconnect();
      kg.disconnect();
    };

    // Deep Berlin sidechain pump on drone pad
    graph.padDuck.gain.cancelScheduledValues(t);
    graph.padDuck.gain.setTargetAtTime(0.24, t, 0.0012);
    graph.padDuck.gain.setTargetAtTime(1.0, t + 0.012, 0.11);
  }

  // Strictly mono offbeat industrial sub rumble (fills space between kicks cleanly)
  if (s32 % 4 === 2) {
    const rumble = ctx.createBufferSource();
    rumble.buffer = noiseBuffer;
    const rLp = ctx.createBiquadFilter();
    rLp.type = 'lowpass';
    rLp.frequency.setValueAtTime(118, t);
    rLp.Q.setValueAtTime(1.8, t);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, t);
    rg.gain.linearRampToValueAtTime(0.32 * intensity, t + sixteenthSec * 0.45);
    rg.gain.exponentialRampToValueAtTime(0.001, t + sixteenthSec * 1.85);
    rumble.connect(rLp);
    rLp.connect(rg);
    rg.connect(graph.musicBus);
    rumble.start(t, (s32 % 6) * 0.19, sixteenthSec * 1.9);
    rumble.onended = () => {
      rumble.disconnect();
      rLp.disconnect();
      rg.disconnect();
    };
  }

  // Dark resonant Phrygian acid saw bass (strictly mono centered)
  const bassFreq = seq.bass[s32] ?? 43.65;
  const bassOsc = ctx.createOscillator();
  const bassFilter = ctx.createBiquadFilter();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sawtooth';
  const accentStep = s32 % 4 === 2 || s32 % 8 === 6;
  bassOsc.frequency.setValueAtTime(bassFreq * (accentStep && layer >= 3 ? 2 : 1), t);
  bassFilter.type = 'lowpass';
  bassFilter.Q.setValueAtTime(accentStep ? 5.6 : 4.2, t);
  bassFilter.frequency.setValueAtTime(accentStep ? (layer >= 4 ? 1280 : 940) : 520, t);
  bassFilter.frequency.exponentialRampToValueAtTime(165, t + sixteenthSec * 0.9);
  const bassAmp = (accentStep ? 0.25 : 0.17) * overdriveBoost * intensity;
  bassGain.gain.setValueAtTime(bassAmp, t);
  bassGain.gain.exponentialRampToValueAtTime(0.001, t + sixteenthSec * 0.97);
  bassOsc.connect(bassFilter);
  bassFilter.connect(bassGain);
  bassGain.connect(graph.musicBus);
  bassOsc.start(t);
  bassOsc.stop(t + sixteenthSec);
  bassOsc.onended = () => {
    bassOsc.disconnect();
    bassFilter.disconnect();
    bassGain.disconnect();
  };

  // Inharmonic metallic warehouse anvil/clang on beats 2 & 4 + syncopation
  const isClang = s32 === 4 || s32 === 12 || s32 === 20 || s32 === 28 || (layer >= 3 && (s32 === 14 || s32 === 30));
  if (layer >= 2 && isClang) {
    const isMain = s32 % 8 === 4;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const cg = ctx.createGain();
    const pan = ctx.createStereoPanner();
    carrier.type = 'square';
    mod.type = 'triangle';
    carrier.frequency.setValueAtTime(isMain ? 318 : 492, t);
    mod.frequency.setValueAtTime(isMain ? 789 : 1143, t);
    modG.gain.setValueAtTime(isMain ? 620 : 480, t);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isMain ? 1650 : 2850, t);
    bp.Q.setValueAtTime(3.2, t);
    cg.gain.setValueAtTime((isMain ? 0.26 : 0.14) * intensity, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + (isMain ? 0.19 : 0.11));
    pan.pan.setValueAtTime(s32 % 16 < 8 ? -0.34 : 0.34, t);
    mod.connect(modG);
    modG.connect(carrier.frequency);
    carrier.connect(bp);
    bp.connect(cg);
    cg.connect(pan);
    pan.connect(graph.musicBus);
    mod.start(t);
    carrier.start(t);
    const stopDur = isMain ? 0.21 : 0.12;
    mod.stop(t + stopDur);
    carrier.stop(t + stopDur);
    carrier.onended = () => {
      carrier.disconnect();
      mod.disconnect();
      modG.disconnect();
      bp.disconnect();
      cg.disconnect();
      pan.disconnect();
    };

    // Tight gated noise crack for backbeat snap
    if (isMain) {
      const snNoise = ctx.createBufferSource();
      snNoise.buffer = noiseBuffer;
      const snHp = ctx.createBiquadFilter();
      snHp.type = 'highpass';
      snHp.frequency.setValueAtTime(2200, t);
      const snG = ctx.createGain();
      snG.gain.setValueAtTime(0.32 * intensity, t);
      snG.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      snNoise.connect(snHp);
      snHp.connect(snG);
      snG.connect(graph.musicBus);
      snNoise.start(t, (s32 % 5) * 0.11, 0.15);
      snNoise.onended = () => {
        snNoise.disconnect();
        snHp.disconnect();
        snG.disconnect();
      };
    }
  }

  // Crisp offbeat industrial open hat & driving 16th shaker
  if (layer >= 2) {
    const isOffbeatOpen = s32 % 4 === 2;
    const hatNoise = ctx.createBufferSource();
    hatNoise.buffer = noiseBuffer;
    const hHp = ctx.createBiquadFilter();
    hHp.type = 'highpass';
    hHp.frequency.setValueAtTime(isOffbeatOpen ? 6800 : 9400, t);
    const hPan = ctx.createStereoPanner();
    hPan.pan.setValueAtTime(s32 % 2 === 0 ? -0.44 : 0.44, t);
    const hG = ctx.createGain();
    const hAmp = (isOffbeatOpen ? 0.34 : 0.18) * (layer >= 4 ? 1.18 : 1.0);
    hG.gain.setValueAtTime(hAmp, t);
    hG.gain.exponentialRampToValueAtTime(0.001, t + (isOffbeatOpen ? 0.11 : 0.036));
    hatNoise.connect(hHp);
    hHp.connect(hG);
    hG.connect(hPan);
    hPan.connect(graph.musicBus);
    hatNoise.start(t, (s32 % 7) * 0.09, isOffbeatOpen ? 0.12 : 0.045);
    hatNoise.onended = () => {
      hatNoise.disconnect();
      hHp.disconnect();
      hG.disconnect();
      hPan.disconnect();
    };
  }

  // Layer 3+: Sharp metallic FM tick pattern
  if (layer >= 3 && s32 % 2 === 1) {
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    const fg = ctx.createGain();
    const pan = ctx.createStereoPanner();
    carrier.type = 'square';
    mod.type = 'square';
    carrier.frequency.setValueAtTime(s32 % 4 === 3 ? 6120 : 8470, t);
    mod.frequency.setValueAtTime(s32 % 4 === 3 ? 3890 : 5110, t);
    modG.gain.setValueAtTime(1120, t);
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1500, t);
    fg.gain.setValueAtTime(s32 % 4 === 3 ? 0.07 : 0.046, t);
    fg.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    pan.pan.setValueAtTime(s32 % 4 === 3 ? 0.42 : -0.42, t);
    mod.connect(modG);
    modG.connect(carrier.frequency);
    carrier.connect(hp);
    hp.connect(fg);
    fg.connect(pan);
    pan.connect(graph.musicBus);
    mod.start(t);
    carrier.start(t);
    mod.stop(t + 0.042);
    carrier.stop(t + 0.042);
    carrier.onended = () => {
      carrier.disconnect();
      mod.disconnect();
      modG.disconnect();
      hp.disconnect();
      fg.disconnect();
      pan.disconnect();
    };
  }

  // Layer 4: Dark industrial resonant acid lead sequence
  if (layer >= 4) {
    const arpFreq = seq.arp[s32] ?? 174.61;
    const lead = ctx.createOscillator();
    const lf = ctx.createBiquadFilter();
    const lg = ctx.createGain();
    const pan = ctx.createStereoPanner();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(arpFreq * 2, t);
    lf.type = 'lowpass';
    lf.Q.setValueAtTime(6.0, t);
    lf.frequency.setValueAtTime(3800, t);
    lf.frequency.exponentialRampToValueAtTime(760, t + sixteenthSec * 0.88);
    lg.gain.setValueAtTime(0.24 * intensity, t);
    lg.gain.exponentialRampToValueAtTime(0.002, t + sixteenthSec * 0.9);
    pan.pan.setValueAtTime(s32 % 2 === 0 ? -0.55 : 0.55, t);
    lead.connect(lf);
    lf.connect(lg);
    lg.connect(pan);
    pan.connect(graph.musicBus);
    lead.start(t);
    lead.stop(t + sixteenthSec * 0.94);
    lead.onended = () => {
      lead.disconnect();
      lf.disconnect();
      lg.disconnect();
      pan.disconnect();
    };
  }
}

function scheduleSynthStep(
  ctx: BaseAudioContext,
  graph: MasterGraph,
  noiseBuffer: AudioBuffer,
  t: number,
  step: number,
  sixteenthSec: number,
  layer: 1 | 2 | 3 | 4,
  theme: MusicThemeId = 'default',
): void {
  if (isIndustrialTheme(theme)) {
    scheduleIndustrialStep(ctx, graph, noiseBuffer, t, step, sixteenthSec, layer, theme);
    return;
  }
  const s32 = step % 32;
  const seq = THEME_SEQUENCES[theme] ?? THEME_SEQUENCES.default;

  // Continuous warm stereo synthwave pad (fills loop seams smoothly, ducked by kick)
  const chord = seq.pads.find((c) => c.startStep === s32);
  if (chord) {
    const stepsLen = theme === 'default' && (s32 === 24 || s32 === 28) ? 4 : 8;
    schedulePadChord(ctx, graph.padBus, t, stepsLen * sixteenthSec, chord.freqs);
  }

  // Layer 1: Centered mono pulsing analog saw bass (<150 Hz strictly mono!)
  const themeTrim = theme === 'hyper_gala' ? 0.92 : 1.0;
  const overdriveBoost = (layer >= 4 ? 1.2 : 1.0) * themeTrim;
  const bassFreq = seq.bass[s32] ?? 55;
  const bassOsc = ctx.createOscillator();
  const bassFilter = ctx.createBiquadFilter();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sawtooth';
  const octave = s32 % 2 === 1 && layer >= 3 ? 2 : 1;
  bassOsc.frequency.setValueAtTime(bassFreq * octave, t);
  bassFilter.type = 'lowpass';
  bassFilter.frequency.setValueAtTime(layer >= 4 ? 1080 : 780, t);
  bassFilter.frequency.exponentialRampToValueAtTime(240, t + sixteenthSec * 0.92);
  bassGain.gain.setValueAtTime(0.28 * overdriveBoost, t);
  bassGain.gain.exponentialRampToValueAtTime(0.055 * overdriveBoost, t + sixteenthSec * 0.94);
  bassGain.gain.exponentialRampToValueAtTime(0.001, t + sixteenthSec * 0.996);
  bassOsc.connect(bassFilter);
  bassFilter.connect(bassGain);
  bassGain.connect(graph.musicBus);
  bassOsc.start(t);
  bassOsc.stop(t + sixteenthSec);

  // Layer 2: Punchy mono Synthwave Kick (with smooth pad sidechain) & Noise Snare
  if (layer >= 2 && s32 % 4 === 0) {
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(145, t);
    kick.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    kg.gain.setValueAtTime(0.42 * overdriveBoost, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    kick.connect(kg);
    kg.connect(graph.musicBus);
    kick.start(t);
    kick.stop(t + 0.19);

    // Deeper musical sidechain duck on stereo pad so mix breathes with every kick!
    graph.padDuck.gain.cancelScheduledValues(t);
    graph.padDuck.gain.setTargetAtTime(0.36, t, 0.0014);
    graph.padDuck.gain.setTargetAtTime(1.0, t + 0.008, 0.085);
  }

  if (layer >= 2 && (s32 === 4 || s32 === 12 || s32 === 20 || s32 === 28)) {
    // Punchy snare body
    const snOsc = ctx.createOscillator();
    const snBodyGain = ctx.createGain();
    snOsc.type = 'triangle';
    snOsc.frequency.setValueAtTime(192, t);
    snOsc.frequency.exponentialRampToValueAtTime(102, t + 0.075);
    snBodyGain.gain.setValueAtTime(0.24, t);
    snBodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    snOsc.connect(snBodyGain);
    snBodyGain.connect(graph.musicBus);
    snOsc.start(t);
    snOsc.stop(t + 0.13);

    // Filtered noise crack + bright 4.8 kHz air layer for authentic 80s gated snare snap
    const snNoise = ctx.createBufferSource();
    snNoise.buffer = noiseBuffer;
    const snBp = ctx.createBiquadFilter();
    snBp.type = 'bandpass';
    snBp.frequency.setValueAtTime(2400, t);
    snBp.Q.setValueAtTime(0.9, t);
    const snNg = ctx.createGain();
    snNg.gain.setValueAtTime(0.32, t);
    snNg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    snNoise.connect(snBp);
    snBp.connect(snNg);
    snNg.connect(graph.musicBus);
    snNoise.start(t, (s32 % 8) * 0.13, 0.17);

    const snAir = ctx.createBufferSource();
    snAir.buffer = noiseBuffer;
    const snHp = ctx.createBiquadFilter();
    snHp.type = 'highpass';
    snHp.frequency.setValueAtTime(4800, t);
    const snAirG = ctx.createGain();
    snAirG.gain.setValueAtTime(0.52, t);
    snAirG.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    snAir.connect(snHp);
    snHp.connect(snAirG);
    snAirG.connect(graph.musicBus);
    snAir.start(t, ((s32 + 3) % 7) * 0.17, 0.14);
  }

  // Subtle crisp 16th-note air shaker even in layer >= 2 so groove has real >4 kHz sparkle
  if (layer >= 2) {
    const shNoise = ctx.createBufferSource();
    shNoise.buffer = noiseBuffer;
    const shHp = ctx.createBiquadFilter();
    shHp.type = 'highpass';
    shHp.frequency.setValueAtTime(s32 % 2 === 1 ? 7600 : 9800, t);
    const shPan = ctx.createStereoPanner();
    shPan.pan.setValueAtTime(s32 % 2 === 0 ? -0.45 : 0.45, t);
    const shG = ctx.createGain();
    const shAmp = layer >= 4 ? (s32 % 2 === 1 ? 0.36 : 0.25) : s32 % 2 === 1 ? 0.28 : 0.17;
    shG.gain.setValueAtTime(shAmp, t);
    shG.gain.exponentialRampToValueAtTime(0.001, t + (s32 % 4 === 3 ? 0.068 : 0.032));
    shNoise.connect(shHp);
    shHp.connect(shG);
    shG.connect(shPan);
    shPan.connect(graph.musicBus);
    shNoise.start(t, (s32 % 9) * 0.07, 0.075);
  }

  // Layer 3+: Accent metallic FM hi-hats
  if (layer >= 3 && s32 % 2 === 1) {
    const isAccent = s32 % 4 === 3;
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(isAccent ? 0.38 : -0.38, t);
    pan.connect(graph.musicBus);

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const fmGain = ctx.createGain();
    carrier.type = 'square';
    mod.type = 'square';
    carrier.frequency.setValueAtTime(isAccent ? 6220 : 8160, t);
    mod.frequency.setValueAtTime(isAccent ? 4190 : 5410, t);
    modGain.gain.setValueAtTime(980, t);
    fmGain.gain.setValueAtTime(isAccent ? 0.078 : 0.052, t);
    fmGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(fmGain);
    fmGain.connect(pan);
    mod.start(t);
    carrier.start(t);
    mod.stop(t + 0.045);
    carrier.stop(t + 0.045);
  }

  // Layer 4: Hotter Flow Overdrive diatonic lead arpeggio (+1.5..2.0 LU above groove!)
  if (layer >= 4) {
    const arpFreq = seq.arp[s32] ?? 220;
    const lead = ctx.createOscillator();
    const lf = ctx.createBiquadFilter();
    const lg = ctx.createGain();
    const pan = ctx.createStereoPanner();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(arpFreq * 2, t);
    lf.type = 'lowpass';
    lf.frequency.setValueAtTime(4200, t);
    lf.frequency.exponentialRampToValueAtTime(1400, t + sixteenthSec * 0.9);
    lg.gain.setValueAtTime(0.28, t);
    lg.gain.exponentialRampToValueAtTime(0.002, t + sixteenthSec * 0.92);
    pan.pan.setValueAtTime(s32 % 2 === 0 ? -0.58 : 0.58, t);
    lead.connect(lf);
    lf.connect(lg);
    lg.connect(pan);
    pan.connect(graph.musicBus);
    lead.start(t);
    lead.stop(t + sixteenthSec * 0.95);
  }
}

function encodeWav16(buffer: AudioBuffer, startFrame = 0, frameCount = buffer.length - startFrame): Uint8Array {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const safeStart = Math.max(0, Math.min(buffer.length, Math.trunc(startFrame)));
  const numFrames = Math.max(0, Math.min(Math.trunc(frameCount), buffer.length - safeStart));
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

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    const idx = safeStart + i;
    for (let c = 0; c < numChannels; c += 1) {
      const raw = channels[c]?.[idx] ?? 0;
      const sample = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
      view.setInt16(offset, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true);
      offset += 2;
    }
  }
  return new Uint8Array(ab);
}

/**
 * Deterministic OfflineAudioContext WAV renderer using the EXACT same buildMasterGraph()
 * as live playback, plus a 2-bar pre-roll slice so pad & tails cross loop seams cleanly.
 */
export async function renderAuditAudioClip(opts: {
  bpm: number;
  bars: number;
  layer: 1 | 2 | 3 | 4;
  sampleRate?: number;
  theme?: MusicThemeId;
}): Promise<AuditWavResult> {
  const bpm = Number.isFinite(opts.bpm) ? Math.max(40, Math.min(300, opts.bpm)) : 118;
  const sampleRate = Number.isFinite(opts.sampleRate) ? Math.max(8000, Math.min(96000, Math.round(opts.sampleRate ?? 48000))) : 48000;
  const sixteenthSec = 60 / bpm / 4;
  const loopSteps = Math.max(16, Math.round(opts.bars * 16));
  const preRollSteps = 32; // Full 2-bar pre-roll warms up pad, compressor & progression seamlessly!
  const tailSteps = 4; // Clean render tail for smooth circular loop crossfade
  const totalSteps = preRollSteps + loopSteps + tailSteps;
  const totalDurationSec = totalSteps * sixteenthSec;
  const totalLength = Math.ceil(totalDurationSec * sampleRate);

  const off = new OfflineAudioContext(2, totalLength, sampleRate);
  const graph = buildMasterGraph(off, off.destination, 1.0);
  const noiseBuffer = createNoiseBuffer(off, 2.0);

  for (let step = 0; step < totalSteps; step += 1) {
    const t = step * sixteenthSec;
    scheduleSynthStep(off, graph, noiseBuffer, t, step, sixteenthSec, opts.layer, opts.theme ?? 'default');
  }

  let rendered: AudioBuffer;
  try {
    rendered = await off.startRendering();
  } finally {
    graph.dispose();
  }
  const startFrame = Math.round(preRollSteps * sixteenthSec * sampleRate);
  const loopFrames = Math.round(loopSteps * sixteenthSec * sampleRate);
  const xfadeFrames = Math.min(
    Math.round(0.004 * sampleRate),
    loopFrames,
    Math.max(0, rendered.length - (startFrame + loopFrames)),
  );
  // Honest 4.0ms linear circular wrap micro-crossfade: eliminates harsh seam clicks
  // without smearing beat-1 kick transients or artificially clamping loop endpoints.
  for (let c = 0; c < rendered.numberOfChannels; c += 1) {
    const ch = rendered.getChannelData(c);
    for (let i = 0; i < xfadeFrames; i += 1) {
      const p = i / Math.max(1, xfadeFrames - 1);
      const head = ch[startFrame + i] ?? 0;
      const tail = ch[startFrame + loopFrames + i] ?? 0;
      ch[startFrame + i] = head * p + tail * (1 - p);
    }
  }
  return {
    wavBytes: encodeWav16(rendered, startFrame, loopFrames),
    sampleRate: rendered.sampleRate,
    channels: rendered.numberOfChannels,
    durationSec: loopFrames / sampleRate,
  };
}
