#!/usr/bin/env python3
"""Regenerate the break-time tracks in apps/tv/assets/break-music.

The melodies and sounds are original to LittlePlay, so the app ships no
third-party recording. Needs numpy and ffmpeg. Output is deterministic.
"""

import pathlib
import subprocess

import numpy as np

RATE = 44_100
OUT = pathlib.Path(__file__).resolve().parent.parent / "apps/tv/assets/break-music"

# Chords are MIDI notes, low to high. Each lasts one bar of four beats.
TRACKS = {
    "drifting-clouds": dict(
        seed=1, bpm=58, voice="piano",
        chords=[(48, 55, 64, 71), (45, 52, 60, 67), (41, 48, 57, 64), (43, 50, 59, 62)],
        scale=(72, 74, 76, 79, 81, 84),
    ),
    "little-lantern": dict(
        seed=2, bpm=66, voice="musicbox",
        chords=[(50, 57, 66, 69), (47, 54, 62, 69), (43, 50, 59, 66), (45, 52, 61, 64)],
        scale=(74, 76, 78, 81, 83, 86),
    ),
    "quiet-garden": dict(
        seed=3, bpm=54, voice="harp",
        chords=[(41, 48, 57, 64), (38, 45, 53, 60), (46, 53, 62, 69), (48, 55, 58, 64)],
        scale=(69, 72, 74, 77, 79, 81),
    ),
}

# (partial ratio, level, decay seconds), softest and shortest at the top.
VOICES = {
    "piano": [(1, 1, 2.6), (2.001, 0.32, 1.5), (3.003, 0.12, 0.9), (4.01, 0.05, 0.5)],
    "musicbox": [(1, 1, 2.2), (2.0, 0.12, 1.2), (3.93, 0.16, 0.45), (6.8, 0.03, 0.2)],
    "harp": [(1, 1, 1.9), (2.0, 0.42, 1.1), (3.0, 0.2, 0.7), (4.0, 0.08, 0.4)],
}


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def add(mix, start, sound, pan):
    first = int(start * RATE)
    sound = sound[: mix.shape[0] - first]
    angle = (pan + 1) * np.pi / 4
    mix[first : first + len(sound), 0] += sound * np.cos(angle)
    mix[first : first + len(sound), 1] += sound * np.sin(angle)


def pluck(note, voice, level):
    t = np.arange(int(5 * RATE)) / RATE
    # High notes ring for less time, as they do on a real instrument.
    ring = 2 ** ((60 - note) / 30)
    sound = sum(
        amp * np.exp(-t / (decay * ring)) * np.sin(2 * np.pi * hz(note) * ratio * t)
        for ratio, amp, decay in VOICES[voice]
    )
    return level * sound * np.minimum(1, t / 0.008) * np.minimum(1, (5 - t) / 0.3)


def pad(note, seconds, level):
    t = np.arange(int(seconds * RATE)) / RATE
    swell = np.sin(np.pi * t / seconds) ** 1.2
    tone = sum(np.sin(2 * np.pi * hz(note) * d * t) for d in (0.9985, 1, 1.0015))
    return level * swell * tone / 3


def reverb(mix, rng):
    n = int(2.8 * RATE)
    t = np.arange(n) / RATE
    size = 2 ** int(np.ceil(np.log2(len(mix) + n)))
    wet = np.zeros_like(mix)
    for side in range(2):
        noise = rng.standard_normal(n) * np.exp(-t / 0.6)
        # A running mean takes the hiss out of the tail.
        noise = np.convolve(noise, np.ones(14) / 14, "same")
        noise /= np.sqrt((noise**2).sum())
        spectrum = np.fft.rfft(mix[:, side], size) * np.fft.rfft(noise, size)
        wet[:, side] = np.fft.irfft(spectrum, size)[: len(mix)]
    return mix + 0.3 * wet


def compose(seed, bpm, voice, chords, scale, bars=24):
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    length = bars * 4 * beat + 6
    mix = np.zeros((int(length * RATE), 2))
    # Two four-bar phrases, repeated A A B A A B, so the tune is recognisable.
    phrases = []
    for _ in range(2):
        position, phrase = 2, []
        for step in range(16):
            if step % 4 == 0 or rng.random() < 0.38:
                position = int(np.clip(position + rng.integers(-2, 3), 0, len(scale) - 1))
                phrase.append((step, position))
        phrases.append(phrase)
    for bar in range(bars):
        chord = chords[bar % 4]
        start = 1 + bar * 4 * beat
        for i, note in enumerate(chord):
            add(mix, start - 0.8, pad(note, 4 * beat + 1.6, 0.05), (i - 1.5) / 3)
        for i, index in enumerate((0, 1, 2, 3, 2, 1, 2, 1)):
            late = rng.uniform(0, 0.02)
            level = 0.13 if i == 0 else rng.uniform(0.06, 0.085)
            add(mix, start + i * beat / 2 + late, pluck(chord[index], voice, level), -0.25)
    for bar in range(4, bars - 2, 4):
        if bar == 12:
            continue  # Let the middle breathe.
        for step, position in phrases[1 if bar % 12 == 8 else 0]:
            chord_tones = {n % 12 for n in chords[step // 4]}
            note = scale[position]
            if step % 4 == 0:  # Land on a chord tone at the start of a bar.
                note = min((n for n in range(68, 88) if n % 12 in chord_tones), key=lambda n: abs(n - note))
            start = 1 + (bar * 4 + step) * beat + rng.uniform(0, 0.025)
            add(mix, start, pluck(note, voice, rng.uniform(0.13, 0.17)), 0.25)
    mix = reverb(mix, rng)
    t = np.arange(len(mix)) / RATE
    mix *= (np.minimum(1, t / 3) * np.minimum(1, (t[-1] - t) / 5))[:, None]
    # Same loudness for every track, with headroom.
    mix *= 0.07 / np.sqrt((mix**2).mean())
    return np.clip(mix, -0.98, 0.98)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in TRACKS.items():
        pcm = (compose(**spec) * 32767).astype("<i2").tobytes()
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "2",
             "-i", "-", "-af", "lowpass=f=6000", "-c:a", "aac", "-b:a", "96k",
             "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
             "-movflags", "+faststart", str(OUT / f"{name}.m4a")],
            input=pcm, check=True,
        )


if __name__ == "__main__":
    main()
