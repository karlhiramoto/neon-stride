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


def biquad_lowpass(samples: list[float], sr: int, cutoff_hz: float) -> list[float]:
    if sr <= 0 or cutoff_hz <= 0 or cutoff_hz >= sr * 0.5:
        raise ValueError(f"Invalid lowpass parameters: sr={sr}, cutoff_hz={cutoff_hz}")
    w0 = 2.0 * math.pi * cutoff_hz / sr
    cos_w = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * 0.7071)
    a0 = 1.0 + alpha
    b0 = ((1.0 - cos_w) * 0.5) / a0
    b1 = (1.0 - cos_w) / a0
    b2 = b0
    a1 = (-2.0 * cos_w) / a0
    a2 = (1.0 - alpha) / a0
    x1 = x2 = y1 = y2 = 0.0
    out = [0.0] * len(samples)
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def analyze(path: Path) -> dict:
    sr, ch, left, right = read_wav(path)
    n = len(left)
    if n == 0:
        return {"file": path.name, "error": "empty wav"}

    peak = 0.0
    clips = 0
    sum_sq = 0.0
    sum_mono_sq = 0.0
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
        m = 0.5 * (l + r)
        sum_mono_sq += m * m
        dot_lr += l * r
        sum_l2 += l * l
        sum_r2 += r * r

    rms = math.sqrt(sum_sq / n)
    mono_rms = math.sqrt(sum_mono_sq / n)
    rms_db = 20.0 * math.log10(max(1e-9, rms))
    lufs_est = rms_db - 0.691
    true_peak_db = 20.0 * math.log10(max(1e-9, peak))
    crest_factor_db = true_peak_db - rms_db
    mono_loss_db = 20.0 * math.log10(max(1e-9, mono_rms) / max(1e-9, rms))

    denom = math.sqrt(max(1e-12, sum_l2 * sum_r2))
    stereo_corr = dot_lr / denom

    # Low-band (<150 Hz) phase correlation check (kick + bass mono discipline)
    low_l = biquad_lowpass(left, sr, 150.0)
    low_r = biquad_lowpass(right, sr, 150.0)
    low_dot = sum(low_l[i] * low_r[i] for i in range(n))
    low_l2 = sum(x * x for x in low_l)
    low_r2 = sum(x * x for x in low_r)
    low_corr = low_dot / math.sqrt(max(1e-12, low_l2 * low_r2))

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

    # Honest dual-channel (worst of L/R) loop-seam diagnostics
    seam_delta_l = abs(left[0] - left[-1])
    seam_delta_r = abs(right[0] - right[-1])
    seam_delta = max(seam_delta_l, seam_delta_r)
    if n >= 2:
        diffs_l = sorted(abs(left[i + 1] - left[i]) for i in range(min(n - 1, 20000)))
        diffs_r = sorted(abs(right[i + 1] - right[i]) for i in range(min(n - 1, 20000)))
        med_l = max(1e-6, diffs_l[len(diffs_l) // 2])
        med_r = max(1e-6, diffs_r[len(diffs_r) // 2])
        slope_ratio = max(seam_delta_l / med_l, seam_delta_r / med_r)
    else:
        slope_ratio = 0.0
    tail_win = max(1, min(n, int(sr * 0.02)))
    head_rms_l = math.sqrt(sum(x * x for x in left[:tail_win]) / tail_win)
    tail_rms_l = math.sqrt(sum(x * x for x in left[-tail_win:]) / tail_win)
    head_rms_r = math.sqrt(sum(x * x for x in right[:tail_win]) / tail_win)
    tail_rms_r = math.sqrt(sum(x * x for x in right[-tail_win:]) / tail_win)
    dip_l = 20.0 * math.log10(max(1e-6, tail_rms_l) / max(1e-6, head_rms_l))
    dip_r = 20.0 * math.log10(max(1e-6, tail_rms_r) / max(1e-6, head_rms_r))
    boundary_dip_db = min(dip_l, dip_r)

    return {
        "file": path.name,
        "sampleRate": sr,
        "channels": ch,
        "durationSec": round(n / sr, 3),
        "integratedLufsEst": round(lufs_est, 2),
        "truePeakDb": round(true_peak_db, 2),
        "crestFactorDb": round(crest_factor_db, 2),
        "monoLossDb": round(mono_loss_db, 2),
        "clippingSamples": clips,
        "silenceGaps": silence_gaps,
        "stereoCorrelation": round(stereo_corr, 3),
        "lowBandStereoCorrelation": round(low_corr, 3),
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
