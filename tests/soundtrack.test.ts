import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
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
