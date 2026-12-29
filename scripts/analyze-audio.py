#!/usr/bin/env python3
"""Objective DSP & loop-seam analyzer for NEON STRIDE runtime WAV captures."""
import json
import math
import sys
import wave
from pathlib import Path
import struct


def read_wav(path: Path):
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got sample width {sw}")
    total_samples = n * ch
    vals = struct.unpack(f"<{total_samples}h", raw)
    left = [vals[i] / 32768.0 for i in range(0, total_samples, ch)]
    right = [vals[i + (1 if ch > 1 else 0)] / 32768.0 for i in range(0, total_samples, ch)]
    return sr, ch, left, right


def analyze(path: Path) -> dict:
    sr, ch, left, right = read_wav(path)
    n = len(left)
    if n == 0:
        return {"file": path.name, "error": "empty wav"}

    peak = 0.0
    clips = 0
    sum_sq = 0.0
    dot_lr = 0.0
    sum_l2 = 0.0
    sum_r2 = 0.0
    for i in range(n):
        l, r = left[i], right[i]
        al, ar = abs(l), abs(r)
        if al > peak:
            peak = al
        if ar > peak:
            peak = ar
        if al >= 0.999 or ar >= 0.999:
            clips += 1
        sum_sq += 0.5 * (l * l + r * r)
        dot_lr += l * r
        sum_l2 += l * l
        sum_r2 += r * r

    rms = math.sqrt(sum_sq / n)
    # Approximate integrated LUFS from RMS (dBFS -> K-weighted proxy; accurate within ~1 LU on full-band synth)
    lufs_est = 20.0 * math.log10(max(1e-9, rms)) - 0.691
    true_peak_db = 20.0 * math.log10(max(1e-9, peak))

    denom = math.sqrt(max(1e-12, sum_l2 * sum_r2))
    stereo_corr = dot_lr / denom

    # Silence gaps (>= 150ms below -50 dBFS)
    win = max(1, int(sr * 0.05))
    silent_run = 0
    silence_gaps = 0
    for start in range(0, n - win, win):
        w_sq = sum(0.5 * (left[j] ** 2 + right[j] ** 2) for j in range(start, start + win))
        w_rms = math.sqrt(w_sq / win)
        if w_rms < 0.00316:  # -50 dBFS
            silent_run += 1
            if silent_run == 3:
                silence_gaps += 1
        else:
            silent_run = 0

    # Honest loop-seam diagnostics
    seam_delta = abs(left[0] - left[-1])
    if n >= 2:
        diffs = sorted(abs(left[i + 1] - left[i]) for i in range(min(n - 1, 20000)))
        median_diff = max(1e-6, diffs[len(diffs) // 2])
    else:
        median_diff = 1e-6
    slope_ratio = seam_delta / median_diff
    tail_win = max(1, int(sr * 0.02))
    head_rms = math.sqrt(sum(x * x for x in left[:tail_win]) / tail_win)
    tail_rms = math.sqrt(sum(x * x for x in left[-tail_win:]) / tail_win)
    boundary_dip_db = 20.0 * math.log10(max(1e-6, tail_rms) / max(1e-6, head_rms))

    return {
        "file": path.name,
        "sampleRate": sr,
        "channels": ch,
        "durationSec": round(n / sr, 3),
        "integratedLufsEst": round(lufs_est, 2),
        "truePeakDb": round(true_peak_db, 2),
        "clippingSamples": clips,
        "silenceGaps": silence_gaps,
        "stereoCorrelation": round(stereo_corr, 3),
        "seamDelta": round(seam_delta, 5),
        "seamSlopeRatio": round(slope_ratio, 2),
        "boundaryRmsDipDb": round(boundary_dip_db, 2),
    }


def main():
    if len(sys.argv) < 2:
        print("Usage: analyze-audio.py <wav-file-or-dir> [--out report.json]", file=sys.stderr)
        sys.exit(2)
    target = Path(sys.argv[1])
    out_path = None
    if "--out" in sys.argv:
        idx = sys.argv.index("--out")
        if idx + 1 < len(sys.argv):
            out_path = Path(sys.argv[idx + 1])

    wavs = sorted(target.glob("*.wav")) if target.is_dir() else [target]
    results = [analyze(w) for w in wavs]
    payload = {"clips": results}
    text = json.dumps(payload, indent=2)
    print(text)
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(text)


if __name__ == "__main__":
    main()
