"""Turn a bounced track into the room's background loop, and the rest into web audio.

The loop is Jackie's own PAT 200 beat. It arrives mastered — mixed to be listened
to, not to sit under a 3D room — so it gets pulled down to background level and
micro-faded at the edges. It is already an exact 32 bars, so the loop point lands on
a downbeat and nothing has to be crossfaded away.

Two encodings of the loop are written. MP3 carries encoder padding, which browsers
usually trim via the LAME header but not always; Ogg Vorbis is gapless by
construction. sources.ts picks whichever the browser admits to supporting.

    python tools/make_loop.py
"""

import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np

FF = imageio_ffmpeg.get_ffmpeg_exe()
IN = Path('/scratch/nmasoud_owned_root/nmasoud_owned1/ctlang/pw-cache/music-in')
SR = 44100

LOOP_SRC = IN / 'tianlang_chen_push_beat_making_11_21.wav'
LOOP_OUT = Path('static/audio/atmosphere/parlor-loop')

# Everything playable from the Music app. Left near its original level — these are
# played on purpose, behind a confirmation, not slipped under the room.
TRACKS = [
    (IN / 'PUSH beat making assignment Project/PUSH beat making assignment.wav',
     Path('static/audio/music/push-beat-making.mp3')),
    (IN / 'Tianlang Chen Composition1 PART2/Tianlang Chen Composition1 PART2.wav',
     Path('static/audio/music/composition-1-part-2.mp3')),
    (LOOP_SRC, Path('static/audio/music/push-beat-making-loop.mp3')),
]

# Background level. The room attenuates further by camera distance; this is the
# ceiling that sets. Matches the synthesised loop it replaces (-20.8 dBFS RMS).
TARGET_RMS_DB = -21.0
FADE_MS = 6  # just enough to kill the click at the splice, far too short to hear


def decode(path):
    raw = subprocess.run(
        [FF, '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2',
         '-ar', str(SR), 'pipe:1'],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).astype(np.float64)


def encode(audio, out, codec, bitrate):
    out.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(
        [FF, '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2',
         '-i', 'pipe:0', '-c:a', codec, '-b:a', bitrate, str(out)],
        input=pcm, check=True,
    )
    return out.stat().st_size


def db(x):
    return 20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-12)


# ---- the loop ----------------------------------------------------------------

x = decode(LOOP_SRC)
before = db(x)
x *= 10 ** ((TARGET_RMS_DB - before) / 20)

# Whatever headroom is left after levelling, do not clip into it.
peak = np.max(np.abs(x))
if peak > 0.98:
    x *= 0.98 / peak

n = int(SR * FADE_MS / 1000)
ramp = np.linspace(0, 1, n)[:, None]
x[:n] *= ramp
x[-n:] *= ramp[::-1]

seam = abs(float(x[0].mean()) - float(x[-1].mean()))
print(
    f'loop: {len(x)/SR:.2f}s  {before:.1f} -> {db(x):.1f} dBFS rms  '
    f'peak {20*np.log10(np.max(np.abs(x))):.1f} dBFS  seam step {seam:.4f}'
)
for codec, ext, br in (('libmp3lame', '.mp3', '128k'), ('libvorbis', '.ogg', '112k')):
    size = encode(x, LOOP_OUT.with_suffix(ext), codec, br)
    print(f'  wrote {LOOP_OUT.with_suffix(ext)}  {size/1e6:.2f} MB')

# ---- the Music app tracks ----------------------------------------------------

for src, out in TRACKS:
    y = decode(src)
    # These were bounced at wildly different levels (-18 vs -33 dBFS rms). Even them
    # out so nobody gets ambushed by the loud one after the quiet one.
    y *= 10 ** ((-16.0 - db(y)) / 20)
    p = np.max(np.abs(y))
    if p > 0.98:
        y *= 0.98 / p
    size = encode(y, out, 'libmp3lame', '160k')
    print(f'  wrote {out}  {len(y)/SR:.1f}s  {size/1e6:.2f} MB')
