#!/usr/bin/env python3
"""Objective DSP & loop-seam analyzer for NEON STRIDE runtime WAV captures.

Implements true ITU-R BS.1770-4 K-weighted integrated loudness (400 ms blocks,
75% overlap, -70 LKFS absolute and -10 LU relative gating) and 4x oversampled
FFT true peak using numpy, plus honest dual-channel (worst of L/R) seam metrics.
"""
import json
import math
import sys
import wave
from pathlib import Path

import numpy as np


def read_wav(path: Path) -> tuple[int, int, np.ndarray, np.ndarray]:
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got sample width {sw}")
    vals = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    if ch > 1:
        frames = vals.reshape(-1, ch)
        left = frames[:, 0]
        right = frames[:, 1]
    else:
        left = vals
        right = vals.copy()
    return sr, ch, left, right


def biquad_filter(x: np.ndarray, b: tuple[float, float, float], a: tuple[float, float]) -> np.ndarray:
    b0, b1, b2 = b
    a1, a2 = a
    out = np.empty_like(x, dtype=np.float64)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(x.shape[0]):
        x0 = float(x[i])
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_lowpass(samples: np.ndarray, sr: int, cutoff_hz: float) -> np.ndarray:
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
    return biquad_filter(samples, (b0, b1, b2), (a1, a2))


def k_weight(samples: np.ndarray, sr: int) -> np.ndarray:
    """ITU-R BS.1770-4 K-weighting (Stage 1 pre-filter shelf + Stage 2 RLB high-pass)."""
    if sr <= 3364:
        raise ValueError(f"Sample rate too low for BS.1770-4 K-weighting: {sr} Hz")
    # Stage 1: pre-filter high shelf (exact bilinear transform for arbitrary sample rate)
    f0_s = 1681.974450955533
    g_s = 3.999843853973347
    q_s = 0.7071752369554196
    k = math.tan(math.pi * f0_s / sr)
    vh = math.pow(10.0, g_s / 20.0)
    vb = math.pow(vh, 0.4996667741545416)
    a0 = 1.0 + k / q_s + k * k
    b_s = ((vh + vb * k / q_s + k * k) / a0, (2.0 * (k * k - vh)) / a0, (vh - vb * k / q_s + k * k) / a0)
    a_s = ((2.0 * (k * k - 1.0)) / a0, (1.0 - k / q_s + k * k) / a0)
    y = biquad_filter(samples, b_s, a_s)

    # Stage 2: RLB high-pass weighting curve (exact BS.1770-4 Annex 1 Table 2 numerator)
    f0_h = 38.13547087602444
    q_h = 0.5003270373238773
    k = math.tan(math.pi * f0_h / sr)
    a0 = 1.0 + k / q_h + k * k
    b_h = (1.0, -2.0, 1.0)
    a_h = ((2.0 * (k * k - 1.0)) / a0, (1.0 - k / q_h + k * k) / a0)
    return biquad_filter(y, b_h, a_h)


def compute_bs1770_lufs(left: np.ndarray, right: np.ndarray, sr: int) -> float:
    kw_l = k_weight(left, sr)
    kw_r = k_weight(right, sr)
    energy = kw_l * kw_l + kw_r * kw_r
    block_len = max(1, int(round(0.400 * sr)))
    hop = max(1, int(round(0.100 * sr)))
    if energy.shape[0] < block_len:
        mean_e = float(np.mean(energy))
        return max(-70.0, -0.691 + 10.0 * math.log10(max(1e-12, mean_e)))
    blocks = []
    for start in range(0, energy.shape[0] - block_len + 1, hop):
        z = float(np.mean(energy[start : start + block_len]))
        blocks.append(z)
    arr = np.asarray(blocks, dtype=np.float64)
    l_blocks = -0.691 + 10.0 * np.log10(np.maximum(1e-12, arr))
    # Absolute gate (-70 LKFS)
    abs_mask = l_blocks > -70.0
    if not np.any(abs_mask):
        return -70.0
    z_abs = float(np.mean(arr[abs_mask]))
    rel_thresh = -0.691 + 10.0 * math.log10(max(1e-12, z_abs)) - 10.0
    # Relative gate (-10 LU, combined with absolute gate per BS.1770-4 Eq. 4)
    rel_mask = abs_mask & (l_blocks > rel_thresh)
    if not np.any(rel_mask):
        return -0.691 + 10.0 * math.log10(max(1e-12, z_abs))
    return -0.691 + 10.0 * math.log10(max(1e-12, float(np.mean(arr[rel_mask]))))


def oversampled_true_peak(x: np.ndarray, factor: int = 4) -> float:
    """Compute bandlimited 4x oversampled true peak via FFT zero-padding."""
    n = x.shape[0]
    if n == 0:
        return 0.0
    spec = np.fft.rfft(x)
    pad_len = n * factor
    padded = np.zeros(pad_len // 2 + 1, dtype=np.complex128)
    padded[: spec.shape[0]] = spec
    if n % 2 == 0:
        padded[n // 2] *= 0.5
    up = np.fft.irfft(padded, n=pad_len) * factor
    return float(np.max(np.abs(up)))


def analyze(path: Path) -> dict:
    sr, ch, left, right = read_wav(path)
    n = int(left.shape[0])
    if n == 0:
        return {"file": path.name, "error": "empty wav"}

    abs_l = np.abs(left)
    abs_r = np.abs(right)
    sample_peak = float(max(np.max(abs_l), np.max(abs_r)))
    clips = int(np.sum((abs_l >= 0.999) | (abs_r >= 0.999)))

    tp_lin = max(sample_peak, oversampled_true_peak(left, 4), oversampled_true_peak(right, 4))
    true_peak_db = 20.0 * math.log10(max(1e-9, tp_lin))
    sample_peak_db = 20.0 * math.log10(max(1e-9, sample_peak))

    sum_sq = 0.5 * (left * left + right * right)
    rms = float(np.sqrt(np.mean(sum_sq)))
    mono = 0.5 * (left + right)
    mono_rms = float(np.sqrt(np.mean(mono * mono)))
    rms_db = 20.0 * math.log10(max(1e-9, rms))
    lufs = compute_bs1770_lufs(left, right, sr)
    crest_factor_db = sample_peak_db - rms_db
    mono_loss_db = 20.0 * math.log10(max(1e-9, mono_rms) / max(1e-9, rms))

    dot_lr = float(np.dot(left, right))
    sum_l2 = float(np.dot(left, left))
    sum_r2 = float(np.dot(right, right))
    stereo_corr = dot_lr / math.sqrt(max(1e-12, sum_l2 * sum_r2))

    # Low-band (<150 Hz) phase correlation check (kick + bass mono discipline)
    low_l = biquad_lowpass(left, sr, 150.0)
    low_r = biquad_lowpass(right, sr, 150.0)
    low_corr = float(np.dot(low_l, low_r)) / math.sqrt(max(1e-12, float(np.dot(low_l, low_l)) * float(np.dot(low_r, low_r))))

    # Silence gaps (>= 150ms below -50 dBFS)
    win = max(1, int(sr * 0.05))
    silent_run = 0
    silence_gaps = 0
    for start in range(0, n - win, win):
        w_rms = float(np.sqrt(np.mean(sum_sq[start : start + win])))
        if w_rms < 0.00316:  # -50 dBFS
            silent_run += 1
            if silent_run == 3:
                silence_gaps += 1
        else:
            silent_run = 0

    # Honest dual-channel (worst of L/R) loop-seam diagnostics
    seam_delta_l = abs(float(left[0] - left[-1]))
    seam_delta_r = abs(float(right[0] - right[-1]))
    seam_delta = max(seam_delta_l, seam_delta_r)
    if n >= 2:
        lim = min(n - 1, 20000)
        med_l = max(1e-6, float(np.median(np.abs(np.diff(left[: lim + 1])))))
        med_r = max(1e-6, float(np.median(np.abs(np.diff(right[: lim + 1])))))
        slope_ratio = max(seam_delta_l / med_l, seam_delta_r / med_r)
    else:
        slope_ratio = 0.0
    tail_win = max(1, min(n, int(sr * 0.02)))
    head_rms_l = float(np.sqrt(np.mean(left[:tail_win] ** 2)))
    tail_rms_l = float(np.sqrt(np.mean(left[-tail_win:] ** 2)))
    head_rms_r = float(np.sqrt(np.mean(right[:tail_win] ** 2)))
    tail_rms_r = float(np.sqrt(np.mean(right[-tail_win:] ** 2)))
    dip_l = 20.0 * math.log10(max(1e-6, tail_rms_l) / max(1e-6, head_rms_l))
    dip_r = 20.0 * math.log10(max(1e-6, tail_rms_r) / max(1e-6, head_rms_r))
    boundary_dip_db = min(dip_l, dip_r)

    return {
        "file": path.name,
        "sampleRate": sr,
        "channels": ch,
        "durationSec": round(n / sr, 3),
        "integratedLufs": round(lufs, 2),
        "rmsDb": round(rms_db, 2),
        "samplePeakDb": round(sample_peak_db, 2),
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
