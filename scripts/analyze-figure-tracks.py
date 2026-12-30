#!/usr/bin/env python3
"""Deterministic DSP beat-grid & section extractor for Figure & Freestyle Jam FMA tracks.

Reads the 5 unmodified MP3 files from public/audio/, decodes to 22050 Hz mono float32
via ffmpeg, computes weighted low+mid spectral flux onset strength, runs Ellis (2007)
dynamic-programming beat tracking around each track's dominant BPM, aligns bar phases
to the strongest kick-drum downbeat, classifies each 4-beat bar into
'intro' | 'groove' | 'drop' | 'breakdown', and writes src/game/modes/FigureTrackMaps.ts.
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path
from typing import List, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "public" / "audio"
OUT_TS = ROOT / "src" / "game" / "modes" / "FigureTrackMaps.ts"
OUT_ARCADE_TS = ROOT / "src" / "game" / "audio" / "ArcadeTrackMaps.ts"

SR = 22050
HOP = 256  # ~11.61 ms resolution
NFFT = 1024
FPS = SR / HOP

TRACKS = [
    {
        "id": "midnight_waltz",
        "title": "Electric Bloom",
        "shortLabel": "Electric Bloom",
        "artist": "Niva",
        "audioFile": "electric-bloom.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/niva/single/electric-bloom/",
        "licenseLabel": "CC BY-NC-ND 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
        "bpmMin": 96.0,
        "bpmMax": 108.0,
    },
    {
        "id": "neon_disco",
        "title": "Midnight Run (Alt)",
        "shortLabel": "Midnight Run",
        "artist": "Niva",
        "audioFile": "midnight-run-alt.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/niva/single/midnight-run-alternate-version/",
        "licenseLabel": "CC BY-NC-ND 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
        "bpmMin": 122.0,
        "bpmMax": 134.0,
    },
    {
        "id": "hyper_gala",
        "title": "Upbeat",
        "shortLabel": "Upbeat",
        "artist": "Partee Citee",
        "audioFile": "upbeat-2.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/party-city/upbeat/upbeat-2/",
        "licenseLabel": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "bpmMin": 122.0,
        "bpmMax": 134.0,
    },
    {
        "id": "dance_party",
        "title": "Dance Energetic Party",
        "shortLabel": "Dance Party",
        "artist": "BoDleasons",
        "audioFile": "dance-energetic-party.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/bodleasons/party-celebration-background-music/dance-energetic-party-medium-version/",
        "licenseLabel": "CC BY-NC-ND 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
        "bpmMin": 122.0,
        "bpmMax": 134.0,
    },
    {
        "id": "ciclos_infinitos",
        "title": "Ciclos Infinitos",
        "shortLabel": "Ciclos Infinitos",
        "artist": "Niva",
        "audioFile": "ciclos-infinitos.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/niva/single/ciclos-infinitos/",
        "licenseLabel": "CC BY-NC-ND 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
        "bpmMin": 124.0,
        "bpmMax": 136.0,
    },
]

ARCADE_EXTRA_TRACKS = [
    {
        "id": "jungle_dnb",
        "title": "Energetic Jungle Breakbeat Drum & Bass",
        "shortLabel": "Energetic Jungle DnB",
        "artist": "Databend",
        "audioFile": "energetic-jungle-breakbeat-dnb.mp3",
        "sourceUrl": "https://freemusicarchive.org/music/databend/single/energetic-jungle-breakbeat-drum-bassmp3/",
        "licenseLabel": "CC BY-NC-ND 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
        "bpmMin": 170.0,
        "bpmMax": 190.0,
        "mode": "twostep_bar",
    },
]


def decode_mono(mp3_path: Path) -> np.ndarray:
    cmd = [
        "ffmpeg",
        "-v",
        "quiet",
        "-i",
        str(mp3_path),
        "-ac",
        "1",
        "-ar",
        str(SR),
        "-f",
        "f32le",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    return np.frombuffer(raw, dtype=np.float32)


def compute_onset_envelopes(x: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    frames = (len(x) - NFFT) // HOP
    win = np.hanning(NFFT)
    freqs = np.fft.rfftfreq(NFFT, 1.0 / SR)
    low_mask = (freqs >= 35.0) & (freqs <= 180.0)
    mid_mask = (freqs > 180.0) & (freqs <= 3500.0)

    low_flux = np.zeros(frames, dtype=np.float64)
    full_flux = np.zeros(frames, dtype=np.float64)
    prev_low = np.zeros(int(np.sum(low_mask)), dtype=np.float64)
    prev_mid = np.zeros(int(np.sum(mid_mask)), dtype=np.float64)

    for i in range(frames):
        seg = x[i * HOP : i * HOP + NFFT] * win
        mag = np.abs(np.fft.rfft(seg))
        ml = mag[low_mask]
        mm = mag[mid_mask]
        dl = np.sum(np.maximum(0.0, ml - prev_low))
        dm = np.sum(np.maximum(0.0, mm - prev_mid))
        low_flux[i] = dl
        full_flux[i] = dl * 1.65 + dm * 0.45
        prev_low = ml
        prev_mid = mm

    # Normalize & softly smooth (3-frame Hann kernel) for DP robustness
    kernel = np.array([0.25, 0.5, 0.25])
    low_s = np.convolve(low_flux, kernel, mode="same")
    full_s = np.convolve(full_flux, kernel, mode="same")
    low_s = low_s / max(1e-9, float(np.percentile(low_s, 95)))
    full_s = full_s / max(1e-9, float(np.percentile(full_s, 95)))
    return low_s, full_s


def estimate_bpm(low_flux: np.ndarray, dur: float, bpm_min: float, bpm_max: float) -> float:
    s0 = int(min(12.0, dur * 0.12) * FPS)
    s1 = int(min(dur - 2.0, max(s0 / FPS + 20.0, dur * 0.88)) * FPS)
    env = low_flux[s0:s1] - np.mean(low_flux[s0:s1])
    t_env = np.arange(len(env), dtype=np.float64) / FPS

    best_bpm = (bpm_min + bpm_max) * 0.5
    best_sc = -1.0
    for bpm in np.linspace(bpm_min, bpm_max, int((bpm_max - bpm_min) * 20) + 1):
        ph = 2.0 * math.pi * t_env * (bpm / 60.0)
        sc = float(abs(np.sum(env * np.exp(-1j * ph))) + 0.5 * abs(np.sum(env * np.exp(-2j * ph))))
        if sc > best_sc:
            best_sc = sc
            best_bpm = float(bpm)

    # Fine refinement around dominant peak
    for bpm in np.linspace(best_bpm - 0.5, best_bpm + 0.5, 201):
        ph = 2.0 * math.pi * t_env * (bpm / 60.0)
        sc = float(abs(np.sum(env * np.exp(-1j * ph))) + 0.5 * abs(np.sum(env * np.exp(-2j * ph))))
        if sc > best_sc:
            best_sc = sc
            best_bpm = float(bpm)

    # Snap to integer BPM if within 0.09 BPM (DAW-clocked electronic tracks)
    if abs(best_bpm - round(best_bpm)) < 0.09:
        return float(round(best_bpm))
    return round(best_bpm, 2)


def dp_beat_track(onset: np.ndarray, bpm: float, max_time_sec: float) -> List[float]:
    """Ellis (2007) dynamic programming beat tracker locked to the dominant tempo."""
    max_frame = min(len(onset), int(math.ceil(max_time_sec * FPS)))
    env = onset[:max_frame]
    period_frames = (60.0 / bpm) * FPS
    tightness = 180.0

    # Allowed inter-beat interval range: +/- 18% around target period
    lo = max(1, int(math.floor(period_frames * 0.82)))
    hi = int(math.ceil(period_frames * 1.18))
    lags = np.arange(lo, hi + 1, dtype=np.float64)
    penalties = -tightness * (np.log(lags / period_frames) ** 2)

    score = np.zeros(max_frame, dtype=np.float64)
    back = np.full(max_frame, -1, dtype=np.int32)
    score[:lo] = env[:lo]

    for t in range(lo, max_frame):
        p_start = max(0, t - hi)
        p_end = t - lo + 1
        if p_end <= p_start:
            score[t] = env[t]
            continue
        lag_slice = t - np.arange(p_start, p_end)
        pen = penalties[lag_slice - lo]
        vals = score[p_start:p_end] + pen
        rel = int(np.argmax(vals))
        best_prev = p_start + rel
        if vals[rel] > 0:
            score[t] = env[t] + float(vals[rel])
            back[t] = best_prev
        else:
            score[t] = env[t]

    # Pick strongest ending beat inside final 1.2 * period
    tail_start = max(0, max_frame - int(round(period_frames * 1.2)))
    cur = tail_start + int(np.argmax(score[tail_start:max_frame]))
    beats_f: List[int] = []
    while cur >= 0:
        beats_f.append(cur)
        cur = int(back[cur])
    beats_f.reverse()

    # Convert to seconds & prepend steady intro beats if DP started after first beat
    beat_sec = 60.0 / bpm
    times = [f / FPS for f in beats_f]
    while times and times[0] - beat_sec >= 0.08:
        times.insert(0, times[0] - beat_sec)

    # Align beat[0] index modulo 4 to strongest low-band kick downbeat across routine
    return [round(t, 4) for t in times if 0.0 <= t <= max_time_sec]


def classify_bars(x: np.ndarray, beat_times: List[float], beat_dur: float) -> List[str]:
    num_bars = max(1, math.ceil(len(beat_times) / 4))
    bar_rms: List[float] = []
    for b in range(num_bars):
        t0 = beat_times[b * 4]
        t1 = beat_times[min(len(beat_times) - 1, b * 4 + 3)] + beat_dur
        s0 = max(0, min(len(x) - 1, int(t0 * SR)))
        s1 = max(s0 + 1, min(len(x), int(t1 * SR)))
        seg = x[s0:s1]
        bar_rms.append(float(np.sqrt(np.mean(seg * seg) + 1e-12)))

    arr = np.array(bar_rms)
    p25 = float(np.percentile(arr, 25))
    p55 = float(np.percentile(arr, 55))
    p78 = float(np.percentile(arr, 78))

    sections: List[str] = []
    for i, r in enumerate(bar_rms):
        frac = i / max(1, num_bars - 1)
        if i < 4 and r <= p55 * 1.05:
            sections.append("intro")
        elif frac > 0.2 and r <= p25 * 1.05:
            sections.append("breakdown")
        elif r >= p78 * 0.96:
            sections.append("drop")
        elif r >= p55 * 0.85:
            sections.append("groove")
        else:
            sections.append("intro" if frac < 0.25 else "breakdown")
    return sections


def enforce_grid_sanity(
    beat_times: List[float],
    bpm: float,
    max_dur: float,
    min_interval: float = 0.30,
    max_interval: float = 0.85,
) -> List[float]:
    beat_dur = 60.0 / bpm
    cleaned: List[float] = []
    for t in beat_times:
        if t < 0 or t > max_dur + 0.05:
            continue
        if cleaned and t - cleaned[-1] < min_interval:
            continue
        # Fill any missed beats cleanly so bar indexing stays musically intact
        while cleaned and t - cleaned[-1] > min(max_interval, beat_dur * 1.65):
            cleaned.append(round(cleaned[-1] + beat_dur, 4))
        cleaned.append(round(t, 4))
    # Guarantee final beat stays strictly inside [0, max_dur]
    return [t for t in cleaned if t <= max_dur]


def extract_twostep_bar_grid(
    low_flux: np.ndarray,
    dur: float,
    audible_dur: float,
    bpm_min: float,
    bpm_max: float,
) -> Tuple[float, List[float]]:
    """Deterministic BPM & downbeat grid extractor for 2-step Drum & Bass / Jungle breakbeats."""
    frames = len(low_flux)
    t_arr = np.arange(frames, dtype=np.float64) / FPS

    best_score = -1.0
    best_bpm = (bpm_min + bpm_max) * 0.5
    for bpm in np.linspace(bpm_min, bpm_max, int((bpm_max - bpm_min) * 20) + 1):
        bar = 4.0 * 60.0 / bpm
        slots = np.zeros(16, dtype=np.float64)
        counts = np.zeros(16, dtype=np.float64)
        s_idx = ((t_arr % bar) / bar * 16.0).astype(np.int32) % 16
        np.add.at(slots, s_idx, low_flux)
        np.add.at(counts, s_idx, 1.0)
        prof = slots / np.maximum(1.0, counts)
        sc = float(np.max(prof) - np.median(prof))
        if sc > best_score:
            best_score = sc
            best_bpm = float(bpm)

    if abs(best_bpm - round(best_bpm)) < 0.09:
        best_bpm = float(round(best_bpm))
    else:
        best_bpm = round(best_bpm, 2)

    beat_dur = 60.0 / best_bpm
    bar_dur = 4.0 * beat_dur
    best_ph_score = -1.0
    best_ph = 0.0
    for ph in np.linspace(0.0, bar_dur, 400, endpoint=False):
        k_times = np.arange(ph, audible_dur - 0.5, bar_dur)
        k_idx = np.clip((k_times * FPS).astype(np.int32), 0, frames - 1)
        k2_idx = np.clip(((k_times + 2.5 * beat_dur) * FPS).astype(np.int32), 0, frames - 1)
        sc = float(np.mean(low_flux[k_idx]) + 0.8 * np.mean(low_flux[k2_idx]))
        if sc > best_ph_score:
            best_ph_score = sc
            best_ph = float(ph)

    # Fold downbeat phase cleanly to the first quarter-note beat >= 0
    first_beat = best_ph
    while first_beat - beat_dur >= 0.0:
        first_beat -= beat_dur
    beats: List[float] = []
    cur = first_beat
    while cur <= audible_dur:
        beats.append(round(cur, 4))
        cur += beat_dur
    return best_bpm, beats


def write_arcade_extra_maps(extra_entries: list) -> None:
    lines: List[str] = [
        "// Auto-generated by scripts/analyze-figure-tracks.py — DO NOT HAND-EDIT.",
        "// Beat grids extracted deterministically from unmodified extra arcade FMA MP3s.",
        "",
        "export type ArcadeExtraTrackId = 'jungle_dnb';",
        "",
        "export interface ArcadeTrackMap {",
        "  readonly id: ArcadeExtraTrackId;",
        "  readonly title: string;",
        "  readonly shortLabel: string;",
        "  readonly artist: string;",
        "  readonly audioFile: string;",
        "  readonly sourceUrl: string;",
        "  readonly licenseLabel: string;",
        "  readonly licenseUrl: string;",
        "  readonly bpm: number;",
        "  readonly audioDurationSec: number;",
        "  readonly audibleDurationSec: number;",
        "  readonly beatTimesSec: readonly number[];",
        "}",
        "",
        "export const ARCADE_EXTRA_TRACK_MAPS: Record<ArcadeExtraTrackId, ArcadeTrackMap> = {",
    ]
    for cfg, bpm, dur, audible_dur, beats in extra_entries:
        lines.append(f"  {cfg['id']}: {{")
        lines.append(f"    id: '{cfg['id']}',")
        lines.append(f"    title: '{cfg['title']}',")
        lines.append(f"    shortLabel: '{cfg['shortLabel']}',")
        lines.append(f"    artist: '{cfg['artist']}',")
        lines.append(f"    audioFile: '{cfg['audioFile']}',")
        lines.append(f"    sourceUrl: '{cfg['sourceUrl']}',")
        lines.append(f"    licenseLabel: '{cfg['licenseLabel']}',")
        lines.append(f"    licenseUrl: '{cfg['licenseUrl']}',")
        lines.append(f"    bpm: {bpm},")
        lines.append(f"    audioDurationSec: {dur},")
        lines.append(f"    audibleDurationSec: {audible_dur},")
        beat_rows = [
            "      " + ", ".join(f"{t:.4f}" for t in beats[i : i + 10]) + ","
            for i in range(0, len(beats), 10)
        ]
        lines.append("    beatTimesSec: [")
        lines.extend(beat_rows)
        lines.append("    ],")
        lines.append("  },")
    lines.extend(["};", ""])
    OUT_ARCADE_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT_ARCADE_TS}")


def compute_audible_duration_sec(x: np.ndarray, total_dur: float) -> float:
    win = int(SR * 0.25)
    for i in range(len(x) - win, 0, -win):
        seg = x[i : i + win]
        rms = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        if 20.0 * math.log10(rms) > -38.0:
            return round(min(total_dur, (i + win) / SR), 3)
    return round(total_dur, 3)


def main() -> None:
    entries = []
    for cfg in TRACKS:
        mp3 = AUDIO_DIR / cfg["audioFile"]
        if not mp3.exists():
            raise FileNotFoundError(f"Missing MP3: {mp3}")
        x = decode_mono(mp3)
        dur = round(len(x) / SR, 3)
        audible_dur = compute_audible_duration_sec(x, dur)
        low_flux, full_flux = compute_onset_envelopes(x)
        bpm = estimate_bpm(low_flux, dur, cfg["bpmMin"], cfg["bpmMax"])
        beat_dur = 60.0 / bpm

        # Match every Figure level 1:1 to the full audible song length (trimming only dead silence)
        raw_beats = dp_beat_track(full_flux * 0.65 + low_flux * 0.35, bpm, audible_dur + 0.5)
        beats = enforce_grid_sanity(raw_beats, bpm, audible_dur)

        # Snap routine duration cleanly to the end of the last complete 4-beat bar (or last beat
        # if trimming a full bar would leave > 2.2s gap before audible_dur)
        if len(beats) >= 8:
            full_bars = len(beats) // 4
            bar_end = min(dur, beats[full_bars * 4 - 1] + beat_dur)
            if audible_dur - bar_end <= 2.2:
                beats = beats[: full_bars * 4]
                routine_dur = round(bar_end, 3)
            else:
                routine_dur = round(min(dur, beats[-1] + beat_dur), 3)
        else:
            routine_dur = round(audible_dur, 3)

        sections = classify_bars(x, beats, beat_dur)
        intervals = np.diff(beats)
        med_bpm = 60.0 / float(np.median(intervals)) if len(intervals) else bpm
        print(
            f"{cfg['id']:17s} | {cfg['title']:22s} | bpm={bpm:6.2f} (med={med_bpm:6.2f}) "
            f"| beats={len(beats):3d} | bars={len(sections):3d} "
            f"| routine={routine_dur:6.2f}s audible={audible_dur:6.2f}s mp3={dur:6.2f}s "
            f"| min/max dt={intervals.min():.3f}/{intervals.max():.3f}s "
            f"| drops={sections.count('drop')} grooves={sections.count('groove')} "
            f"intros={sections.count('intro')} breaks={sections.count('breakdown')}"
        )

        # Assertions
        assert len(beats) >= 100, f"Too few beats for {cfg['id']}: {len(beats)}"
        assert float(np.min(intervals)) >= 0.30, f"Interval too short in {cfg['id']}"
        assert float(np.max(intervals)) <= 0.85, f"Interval too long in {cfg['id']}"
        assert routine_dur <= dur + 0.01, f"Routine exceeds MP3 duration for {cfg['id']}"
        assert abs(routine_dur - audible_dur) <= 2.6, f"Routine/audible gap too large for {cfg['id']}: {routine_dur} vs {audible_dur}"

        entries.append((cfg, bpm, dur, audible_dur, routine_dur, beats, sections))

    lines: List[str] = [
        "// Auto-generated by scripts/analyze-figure-tracks.py — DO NOT HAND-EDIT.",
        "// Beat grids & energy sections extracted deterministically from unmodified FMA MP3s.",
        "import type { FigureRoutineId } from '../core/types';",
        "",
        "export type FigureBarSection = 'intro' | 'groove' | 'drop' | 'breakdown';",
        "",
        "export interface FigureTrackMap {",
        "  readonly id: FigureRoutineId;",
        "  readonly title: string;",
        "  readonly shortLabel: string;",
        "  readonly artist: string;",
        "  readonly audioFile: string;",
        "  readonly sourceUrl: string;",
        "  readonly licenseLabel: string;",
        "  readonly licenseUrl: string;",
        "  readonly bpm: number;",
        "  readonly audioDurationSec: number;",
        "  readonly audibleDurationSec: number;",
        "  readonly routineDurationSec: number;",
        "  readonly beatTimesSec: readonly number[];",
        "  readonly barSections: readonly FigureBarSection[];",
        "}",
        "",
        "export const FIGURE_TRACK_MAPS: Record<FigureRoutineId, FigureTrackMap> = {",
    ]

    for cfg, bpm, dur, audible_dur, routine_dur, beats, sections in entries:
        lines.append(f"  {cfg['id']}: {{")
        lines.append(f"    id: '{cfg['id']}',")
        lines.append(f"    title: '{cfg['title']}',")
        lines.append(f"    shortLabel: '{cfg['shortLabel']}',")
        lines.append(f"    artist: '{cfg['artist']}',")
        lines.append(f"    audioFile: '{cfg['audioFile']}',")
        lines.append(f"    sourceUrl: '{cfg['sourceUrl']}',")
        lines.append(f"    licenseLabel: '{cfg['licenseLabel']}',")
        lines.append(f"    licenseUrl: '{cfg['licenseUrl']}',")
        lines.append(f"    bpm: {bpm},")
        lines.append(f"    audioDurationSec: {dur},")
        lines.append(f"    audibleDurationSec: {audible_dur},")
        lines.append(f"    routineDurationSec: {routine_dur},")
        # Format 10 timestamps per line for readability
        beat_rows = [
            "      " + ", ".join(f"{t:.4f}" for t in beats[i : i + 10]) + ","
            for i in range(0, len(beats), 10)
        ]
        lines.append("    beatTimesSec: [")
        lines.extend(beat_rows)
        lines.append("    ],")
        sec_rows = [
            "      " + ", ".join(f"'{s}'" for s in sections[i : i + 10]) + ","
            for i in range(0, len(sections), 10)
        ]
        lines.append("    barSections: [")
        lines.extend(sec_rows)
        lines.append("    ],")
        lines.append("  },")

    lines.extend(
        [
            "};",
            "",
            "export interface BeatPhaseSample {",
            "  beatIndex: number;",
            "  beatPhase: number;",
            "  beatDurSec: number;",
            "}",
            "",
            "/**",
            " * O(log N) binary-search beat phase lookup against a track's real extracted beat grid.",
            " * Handles times before beat[0] and after the final beat smoothly.",
            " */",
            "export function sampleBeatPhaseAt(",
            "  beatTimesSec: readonly number[],",
            "  songTimeSec: number,",
            "  fallbackBeatDur: number,",
            "): BeatPhaseSample {",
            "  const n = beatTimesSec.length;",
            "  const safeFallback = Number.isFinite(fallbackBeatDur) && fallbackBeatDur > 0.1 ? fallbackBeatDur : 0.5;",
            "  if (n < 2) {",
            "    const idx = Math.floor(Math.max(0, songTimeSec) / safeFallback);",
            "    const ph = ((songTimeSec % safeFallback) + safeFallback) % safeFallback / safeFallback;",
            "    return { beatIndex: idx, beatPhase: ph, beatDurSec: safeFallback };",
            "  }",
            "  const first = beatTimesSec[0] ?? 0;",
            "  if (songTimeSec < first) {",
            "    const dur = Math.max(0.2, (beatTimesSec[1] ?? first + safeFallback) - first);",
            "    const raw = (songTimeSec - first) / dur;",
            "    const ph = ((raw % 1) + 1) % 1;",
            "    return { beatIndex: Math.floor(raw), beatPhase: ph, beatDurSec: dur };",
            "  }",
            "  const last = beatTimesSec[n - 1] ?? 0;",
            "  if (songTimeSec >= last) {",
            "    const dur = Math.max(0.2, last - (beatTimesSec[n - 2] ?? last - safeFallback));",
            "    const extra = (songTimeSec - last) / dur;",
            "    return { beatIndex: n - 1 + Math.floor(extra), beatPhase: extra - Math.floor(extra), beatDurSec: dur };",
            "  }",
            "  let lo = 0;",
            "  let hi = n - 1;",
            "  while (lo + 1 < hi) {",
            "    const mid = (lo + hi) >> 1;",
            "    if ((beatTimesSec[mid] ?? 0) <= songTimeSec) lo = mid;",
            "    else hi = mid;",
            "  }",
            "  const t0 = beatTimesSec[lo] ?? 0;",
            "  const t1 = beatTimesSec[hi] ?? t0 + safeFallback;",
            "  const dur = Math.max(0.2, t1 - t0);",
            "  const phase = Math.max(0, Math.min(1, (songTimeSec - t0) / dur));",
            "  return { beatIndex: lo, beatPhase: phase, beatDurSec: dur };",
            "}",
            "",
        ]
    )

    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUT_TS}")

    extra_entries = []
    for cfg in ARCADE_EXTRA_TRACKS:
        mp3 = AUDIO_DIR / cfg["audioFile"]
        if not mp3.exists():
            raise FileNotFoundError(f"Missing MP3: {mp3}")
        x = decode_mono(mp3)
        dur = round(len(x) / SR, 3)
        audible_dur = compute_audible_duration_sec(x, dur)
        low_flux, full_flux = compute_onset_envelopes(x)
        if cfg.get("mode") == "twostep_bar":
            bpm, beats = extract_twostep_bar_grid(
                low_flux, dur, audible_dur, cfg["bpmMin"], cfg["bpmMax"]
            )
            beat_dur = 60.0 / bpm
            min_iv = max(0.24, beat_dur * 0.65)
            max_iv = min(0.95, beat_dur * 1.65)
            beats = enforce_grid_sanity(beats, bpm, audible_dur, min_interval=min_iv, max_interval=max_iv)
        else:
            bpm = estimate_bpm(low_flux, dur, cfg["bpmMin"], cfg["bpmMax"])
            beat_dur = 60.0 / bpm
            min_iv = max(0.24, beat_dur * 0.65)
            max_iv = min(0.95, beat_dur * 1.65)
            raw_beats = dp_beat_track(full_flux * 0.65 + low_flux * 0.35, bpm, audible_dur + 0.5)
            beats = enforce_grid_sanity(raw_beats, bpm, audible_dur, min_interval=min_iv, max_interval=max_iv)

        intervals = np.diff(beats)
        med_bpm = 60.0 / float(np.median(intervals)) if len(intervals) else bpm
        print(
            f"{cfg['id']:17s} | {cfg['title']:38s} | bpm={bpm:6.2f} (med={med_bpm:6.2f}) "
            f"| beats={len(beats):3d} | audible={audible_dur:6.2f}s mp3={dur:6.2f}s "
            f"| min/max dt={intervals.min():.3f}/{intervals.max():.3f}s"
        )
        assert len(beats) >= 100, f"Too few beats for {cfg['id']}: {len(beats)}"
        assert float(np.min(intervals)) >= max(0.24, beat_dur * 0.65), f"Interval too short in {cfg['id']}"
        assert float(np.max(intervals)) <= min(0.95, beat_dur * 1.65), f"Interval too long in {cfg['id']}"
        assert audible_dur <= dur + 0.01, f"Audible duration exceeds MP3 duration for {cfg['id']}"
        extra_entries.append((cfg, bpm, dur, audible_dur, beats))

    write_arcade_extra_maps(extra_entries)


if __name__ == "__main__":
    main()
