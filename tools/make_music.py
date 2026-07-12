"""Synthesise the parlour's background loop.

The upstream scene loops `office.mp3` — a room-tone bed of fan hum and HVAC, i.e.
noise on purpose. This writes a piece of quiet music instead: slow pentatonic pads
with sparse plucked notes, seamless at the loop point.

Synthesised rather than sourced so the licence is unambiguous (see 铁律 0), and so
tempo, key and voicing stay editable. Deterministic — no RNG seed drift between runs.

    python tools/make_music.py            # -> static/audio/atmosphere/parlor.mp3
"""

import subprocess

import imageio_ffmpeg
import numpy as np

OUT = 'static/audio/atmosphere/parlor.mp3'
SR = 44100
BPM = 56
BEAT = 60.0 / BPM
BARS = 16
BEATS = BARS * 4
LENGTH = BEATS * BEAT
TAIL = 6.0  # decays past the end get folded back to the start, so the loop is seamless

# C major pentatonic — no semitone clashes, so any two notes sound consonant together.
def note(semitone, octave=0):
    return 261.63 * 2 ** (semitone / 12 + octave)


PENTATONIC = [note(0), note(2), note(4), note(7), note(9), note(12), note(14)]

# One chord per two bars. All diatonic, no leading tones: nothing here pulls anywhere.
CHORDS = [
    [note(0, -1), note(4, -1), note(7, -1), note(14, -1)],   # Cadd9
    [note(9, -2), note(4, -1), note(7, -1), note(12, -1)],   # Am7
    [note(5, -2), note(0, -1), note(4, -1), note(12, -1)],   # Fmaj7
    [note(7, -2), note(2, -1), note(7, -1), note(11, -1)],   # G
    [note(0, -1), note(4, -1), note(7, -1), note(14, -1)],
    [note(9, -2), note(4, -1), note(7, -1), note(12, -1)],
    [note(5, -2), note(0, -1), note(4, -1), note(9, -1)],     # Fmaj6
    [note(0, -1), note(7, -1), note(12, -1), note(16, -1)],   # C, open
]

n_total = int((LENGTH + TAIL) * SR)
t = np.arange(n_total) / SR
left = np.zeros(n_total)
right = np.zeros(n_total)


def add(buf, start_s, samples, gain, pan):
    """Mix `samples` in at `start_s`, panned; anything past the end wraps to the front."""
    i = int(start_s * SR)
    end = min(i + len(samples), n_total)
    chunk = samples[: end - i] * gain
    lg, rg = np.sqrt(1 - pan), np.sqrt(pan)
    buf[0][i:end] += chunk * lg
    buf[1][i:end] += chunk * rg


def pad(freqs, dur):
    """A slow swell. Detuned pairs give it movement without vibrato."""
    n = int(dur * SR)
    x = np.arange(n) / SR
    out = np.zeros(n)
    for f in freqs:
        for cents in (-4, 4):
            f2 = f * 2 ** (cents / 1200)
            out += np.sin(2 * np.pi * f2 * x)
            out += 0.18 * np.sin(2 * np.pi * f2 * 2 * x)  # one soft octave partial
    out /= len(freqs) * 2
    swell = np.sin(np.pi * np.clip(x / dur, 0, 1)) ** 1.3  # in and out, no click
    return out * swell


def pluck(freq, dur=3.2):
    """Struck string: hard attack, exponential decay, harmonics dying faster than the root."""
    n = int(dur * SR)
    x = np.arange(n) / SR
    out = np.zeros(n)
    for k, amp in ((1, 1.0), (2, 0.35), (3, 0.16), (4, 0.07)):
        out += amp * np.sin(2 * np.pi * freq * k * x) * np.exp(-x * (1.6 + k * 0.9))
    attack = np.clip(x / 0.004, 0, 1)
    return out * attack / 1.6


# Pads: one per two bars, overlapping so chords bleed into each other.
for i, chord in enumerate(CHORDS):
    add((left, right), i * 2 * 4 * BEAT, pad(chord, 2 * 4 * BEAT * 1.35), 0.30, 0.5)

# Plucks: a slow line that never lands on a downbeat twice in a row.
LINE = [0, 2, 4, 2, 3, 4, 5, 4, 2, 0, 2, 3, 4, 3, 2, 0]
for i, degree in enumerate(LINE):
    when = i * 4 * BEAT  # one note per bar
    add((left, right), when, pluck(PENTATONIC[degree]), 0.17, 0.35 + 0.3 * (i % 2))
    if i % 4 == 2:  # an answering note, quieter and higher, off the beat
        add(
            (left, right),
            when + 2.5 * BEAT,
            pluck(PENTATONIC[(degree + 2) % len(PENTATONIC)] * 2, 2.0),
            0.07,
            0.7,
        )


def reverb(sig, decay=2.4, mix=0.32):
    """Convolve with a decaying-noise impulse. A room, not a cathedral."""
    n = int(decay * SR)
    rng = np.random.default_rng(7)  # fixed: the same room every build
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * decay / 5))
    ir[0] = 1.0
    wet = np.fft.irfft(
        np.fft.rfft(sig, len(sig) + n) * np.fft.rfft(ir, len(sig) + n)
    )[: len(sig)]
    wet /= np.max(np.abs(wet)) + 1e-9
    return (1 - mix) * sig + mix * wet * np.max(np.abs(sig))


left, right = reverb(left), reverb(right)

# Fold the tail back over the head: notes still ringing at the loop point continue
# into the top of the next pass, so there is no seam.
loop_n = int(LENGTH * SR)
for buf in (left, right):
    buf[: n_total - loop_n] += buf[loop_n:]
left, right = left[:loop_n], right[:loop_n]

stereo = np.stack([left, right], axis=1)
stereo /= np.max(np.abs(stereo))
stereo *= 0.5  # leave headroom; the scene attenuates it further

pcm = (stereo * 32767).astype('<i2').tobytes()
peak = 20 * np.log10(np.max(np.abs(stereo)))
rms = 20 * np.log10(np.sqrt(np.mean(stereo**2)))
print(f'{LENGTH:.1f}s loop, peak {peak:.1f} dBFS, rms {rms:.1f} dBFS')

subprocess.run(
    [
        imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error',
        '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0',
        '-c:a', 'libmp3lame', '-b:a', '112k', OUT,
    ],
    input=pcm,
    check=True,
)
print(f'wrote {OUT}')
