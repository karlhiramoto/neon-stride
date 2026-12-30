import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../src/game/audio/AudioEngine';
import {
  ARCADE_SOUNDTRACK_TRACKS,
  getNextPlaylistTrack,
  getSoundtrackTrackDef,
  isValidArcadeTrackSelection,
  isValidSoundtrackTrackId,
} from '../src/game/audio/SoundtrackCatalog';
import { DEFAULT_TUNING } from '../src/game/core/TuningConfig';
import { EMPTY_INPUT, FIXED_DT } from '../src/game/core/types';
import { DownhillBombMode } from '../src/game/modes/DownhillBombMode';
import { FIGURE_ROUTINES } from '../src/game/modes/FigureChart';
import { SpeedCardioMode } from '../src/game/modes/SpeedCardioMode';

describe('SoundtrackCatalog', () => {
  it('contains all 5 Figure tracks plus Energetic Jungle DnB with valid MP3 assets & monotonic beat grids', () => {
    expect(ARCADE_SOUNDTRACK_TRACKS.length).toBe(6);
    const ids = ARCADE_SOUNDTRACK_TRACKS.map((t) => t.id);
    expect(new Set(ids).size).toBe(6);
    expect(ids[0]).toBe('jungle_dnb');
    for (const fig of FIGURE_ROUTINES) {
      expect(ids).toContain(fig.id);
    }

    const audioDir = path.resolve(process.cwd(), 'public/audio');
    for (const track of ARCADE_SOUNDTRACK_TRACKS) {
      const mp3Path = path.join(audioDir, track.audioFile);
      expect(fs.existsSync(mp3Path), `Missing MP3 asset: ${mp3Path}`).toBe(true);
      expect(fs.statSync(mp3Path).size).toBeGreaterThan(100_000);
      expect(track.audibleDurationSec).toBeGreaterThan(30);
      expect(track.audibleDurationSec).toBeLessThanOrEqual(track.audioDurationSec + 0.05);
      expect(track.beatTimesSec.length).toBeGreaterThanOrEqual(100);
      for (let i = 1; i < track.beatTimesSec.length; i += 1) {
        const dt = (track.beatTimesSec[i] ?? 0) - (track.beatTimesSec[i - 1] ?? 0);
        expect(dt).toBeGreaterThan(0.24);
        expect(dt).toBeLessThan(0.95);
      }
      expect(getSoundtrackTrackDef(track.id).id).toBe(track.id);
      expect(isValidSoundtrackTrackId(track.id)).toBe(true);
      expect(isValidArcadeTrackSelection(track.id)).toBe(true);
    }
    expect(isValidArcadeTrackSelection('playlist')).toBe(true);
    expect(isValidArcadeTrackSelection('bogus_track')).toBe(false);
    expect(isValidSoundtrackTrackId('playlist')).toBe(false);
  });

  it('cycles cleanly through all 6 playlist tracks without repeating or skipping', () => {
    const visited: string[] = [];
    let cur = getNextPlaylistTrack(null);
    expect(cur).toBe('jungle_dnb');
    for (let i = 0; i < ARCADE_SOUNDTRACK_TRACKS.length; i += 1) {
      visited.push(cur);
      cur = getNextPlaylistTrack(cur);
    }
    expect(new Set(visited).size).toBe(6);
    expect(cur).toBe('jungle_dnb');
    // Unknown id falls back to first track
    expect(getNextPlaylistTrack('unknown' as never)).toBe('jungle_dnb');
  });
});

describe('Cardio & Downhill live audio beat-sync', () => {
  it('stays deterministic headless and locks beatPhase & bpm when live soundtrack time is synced', () => {
    const jungle = getSoundtrackTrackDef('jungle_dnb');

    const cardioA = new SpeedCardioMode();
    const cardioB = new SpeedCardioMode();
    cardioA.init(42, DEFAULT_TUNING);
    cardioB.init(42, DEFAULT_TUNING);
    for (let i = 0; i < 60; i += 1) {
      cardioA.step(FIXED_DT, EMPTY_INPUT);
      cardioB.step(FIXED_DT, EMPTY_INPUT);
    }
    expect(cardioA.getRenderSnapshot().beatPhase).toBeCloseTo(
      cardioB.getRenderSnapshot().beatPhase,
      8,
    );
    expect(cardioA.getHudState().bpm).toBe(118);

    cardioA.setSoundtrack(jungle);
    const beat10 = jungle.beatTimesSec[10] ?? 0;
    cardioA.syncAudioTime(beat10);
    expect(cardioA.getRenderSnapshot().beatPhase).toBeCloseTo(0, 3);
    expect(cardioA.getObservation().beatDeltaSec).toBeCloseTo(0, 3);
    // Cardio HUD keeps its 118/132/146 wave BPM for heart-rate zone progression
    expect(cardioA.getHudState().bpm).toBe(118);

    const downhill = new DownhillBombMode();
    downhill.init(42, DEFAULT_TUNING);
    expect(downhill.getHudState().bpm).toBe(138);
    downhill.setSoundtrack(jungle);
    downhill.syncAudioTime(beat10);
    expect(downhill.getRenderSnapshot().beatPhase).toBeCloseTo(0, 3);
    expect(downhill.getObservation().beatDeltaSec).toBeCloseTo(0, 3);
    expect(downhill.getObservation().bpm).toBe(180);
    expect(downhill.getHudState().bpm).toBe(180);
  });
});

describe('AudioEngine pending MP3 load guard', () => {
  function installMockWebAudio() {
    let oscillatorCount = 0;
    const makeParam = (value = 0) => ({
      value,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
    });
    const makeNode = () => ({
      connect() {},
      disconnect() {},
    });
    class FakeAudioContext {
      currentTime = 0;
      sampleRate = 44100;
      state: AudioContextState = 'running';
      destination = makeNode();
      resume = async () => {};
      close = async () => {};
      createGain = () => ({ ...makeNode(), gain: makeParam(1) });
      createBiquadFilter = () => ({
        ...makeNode(),
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(0.7),
        gain: makeParam(0),
      });
      createDynamicsCompressor = () => ({
        ...makeNode(),
        threshold: makeParam(-20),
        knee: makeParam(12),
        ratio: makeParam(4),
        attack: makeParam(0.005),
        release: makeParam(0.12),
      });
      createStereoPanner = () => ({ ...makeNode(), pan: makeParam(0) });
      createDelay = () => ({ ...makeNode(), delayTime: makeParam(0) });
      createWaveShaper = () => ({ ...makeNode(), curve: null, oversample: 'none' });
      createBuffer = (_ch: number, len: number) => ({
        duration: len / 44100,
        getChannelData: () => new Float32Array(len),
      });
      createBufferSource = () => ({
        ...makeNode(),
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null as (() => void) | null,
        start() {},
        stop() {},
      });
      createOscillator = () => {
        oscillatorCount += 1;
        return {
          ...makeNode(),
          type: 'sine',
          frequency: makeParam(440),
          detune: makeParam(0),
          onended: null as (() => void) | null,
          start() {},
          stop() {},
        };
      };
      decodeAudioData = async () => ({
        duration: 120,
        length: 120 * 44100,
        numberOfChannels: 2,
        sampleRate: 44100,
        getChannelData: () => new Float32Array(1),
      });
    }
    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevFetch = globalThis.fetch;
    (globalThis as { window?: unknown }).window = { AudioContext: FakeAudioContext };
    return {
      getOscillatorCount: () => oscillatorCount,
      resetOscillatorCount: () => {
        oscillatorCount = 0;
      },
      restore: () => {
        if (prevWindow === undefined) {
          delete (globalThis as { window?: unknown }).window;
        } else {
          (globalThis as { window?: unknown }).window = prevWindow;
        }
        globalThis.fetch = prevFetch;
      },
    };
  }

  const flushMicrotasks = async () => {
    for (let i = 0; i < 20; i += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  it('suppresses default procedural synth while MP3 is loading and falls back only on load failure', async () => {
    const mock = installMockWebAudio();
    const audio = new AudioEngine();
    const updateParams = {
      dt: FIXED_DT,
      playing: true,
      speed: 24,
      grounded: true,
      powersliding: false,
      slideCharge: 0,
      bpm: 118,
      flowActive: false,
      combo: 4,
    };

    try {
      let resolveFetch!: (res: Response) => void;
      globalThis.fetch = () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        });

      audio.unlock();
      audio.startTrack('jungle_dnb', '/audio/energetic-jungle-breakbeat-dnb.mp3');
      expect(audio.isTrackPending()).toBe(true);
      expect(audio.isTrackPlaying()).toBe(false);

      // While MP3 is still fetching/decoding, zero procedural oscillators may be scheduled
      audio.update(updateParams);
      expect(mock.getOscillatorCount()).toBe(0);

      // Once MP3 resolves and starts playing, default synth remains suppressed
      resolveFetch(new Response(new ArrayBuffer(16), { status: 200 }));
      await flushMicrotasks();
      expect(audio.isTrackPending()).toBe(false);
      expect(audio.isTrackPlaying()).toBe(true);
      audio.update(updateParams);
      expect(mock.getOscillatorCount()).toBe(0);

      // On fetch failure (e.g. offline/404), pending clears and procedural synth fallback activates
      globalThis.fetch = async () => new Response(null, { status: 404 });
      audio.startTrack('neon_disco', '/audio/midnight-run-alt.mp3');
      expect(audio.isTrackPending()).toBe(true);
      audio.update(updateParams);
      expect(mock.getOscillatorCount()).toBe(0);

      await flushMicrotasks();
      expect(audio.isTrackPending()).toBe(false);
      expect(audio.isTrackPlaying()).toBe(false);
      audio.update(updateParams);
      expect(mock.getOscillatorCount()).toBeGreaterThan(0);
    } finally {
      audio.dispose();
      mock.restore();
    }
  });
});
