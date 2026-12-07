"""Синтезирует звуки и фоновую музыку Cubiq (только стандартная библиотека Python).

Запуск из корня проекта:  python scripts/generate-sounds.py
Файлы пишутся в assets/sounds/.
"""

import math
import random
import struct
import wave
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'sounds'
TAU = 2 * math.pi


def note(name: str) -> float:
    """'C5' → частота в Гц."""
    names = {'C': -9, 'D': -7, 'E': -5, 'F': -4, 'G': -2, 'A': 0, 'B': 2}
    semis = names[name[0]]
    rest = name[1:]
    if rest.startswith('#'):
        semis += 1
        rest = rest[1:]
    elif rest.startswith('b'):
        semis -= 1
        rest = rest[1:]
    octave = int(rest)
    return 440.0 * 2 ** ((semis + (octave - 4) * 12) / 12)


def write(name: str, samples: list[float], rate: int) -> None:
    peak = max(1e-9, max(abs(s) for s in samples))
    gain = 0.85 / peak
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / name), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(rate)
        f.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s * gain)) * 32767)) for s in samples))


def buffer(seconds: float, rate: int) -> list[float]:
    return [0.0] * int(seconds * rate)


def add_tone(buf, rate, start, dur, freq, amp=1.0, attack=0.005, decay=None, partials=((1, 1.0),),
             glide=0.0, wrap=False):
    """Тон с огибающей: быстрая атака, экспоненциальное затухание."""
    n0 = int(start * rate)
    n = int(dur * rate)
    decay = decay or dur / 4
    phase = [0.0] * len(partials)
    for i in range(n):
        t = i / rate
        f = freq * (1 + glide * t / dur)
        env = min(1.0, t / attack) * math.exp(-t / decay)
        env *= min(1.0, (dur - t) / 0.01)  # без щелчка в конце
        v = 0.0
        for k, (mult, a) in enumerate(partials):
            phase[k] += TAU * f * mult / rate
            v += a * math.sin(phase[k])
        idx = n0 + i
        if wrap:
            idx %= len(buf)
        elif idx >= len(buf):
            break
        buf[idx] += amp * env * v


BELL = ((1, 1.0), (2, 0.45), (3, 0.18), (4.2, 0.08))
SOFT = ((1, 1.0), (2, 0.2), (3, 0.05))


def sfx(rate=44100):
    # Взяли фигуру — короткий мягкий щелчок.
    b = buffer(0.06, rate)
    add_tone(b, rate, 0, 0.06, 1500, decay=0.012, partials=SOFT)
    write('pick.wav', b, rate)

    # Поставили фигуру — глухой «тук».
    b = buffer(0.16, rate)
    add_tone(b, rate, 0, 0.16, 210, decay=0.04, partials=((1, 1.0), (2, 0.3)), glide=-0.35)
    add_tone(b, rate, 0, 0.03, 2400, amp=0.12, decay=0.004)
    write('place.wav', b, rate)

    # Очистили линию — звонкое арпеджио.
    b = buffer(0.6, rate)
    for i, n in enumerate(['C6', 'E6', 'G6']):
        add_tone(b, rate, i * 0.055, 0.45, note(n), amp=0.8, decay=0.14, partials=BELL)
    write('clear.wav', b, rate)

    # Серия — выше и длиннее.
    b = buffer(0.85, rate)
    for i, n in enumerate(['E6', 'G6', 'B6', 'E7']):
        add_tone(b, rate, i * 0.05, 0.6, note(n), amp=0.7, decay=0.16, partials=BELL)
    rnd = random.Random(7)
    for i in range(6):
        add_tone(b, rate, 0.2 + i * 0.07, 0.15, rnd.uniform(3000, 5000), amp=0.12, decay=0.03)
    write('combo.wav', b, rate)

    # Конец игры — нисходящая фраза.
    b = buffer(1.3, rate)
    for i, n in enumerate(['G4', 'E4', 'C4']):
        add_tone(b, rate, i * 0.22, 0.7 if i < 2 else 1.0, note(n), amp=0.8, attack=0.02,
                 decay=0.25 if i < 2 else 0.4, partials=SOFT)
    write('gameover.wav', b, rate)

    # Нажатие кнопки.
    b = buffer(0.05, rate)
    add_tone(b, rate, 0, 0.05, 900, decay=0.01, partials=SOFT)
    write('tap.wav', b, rate)

    # Достижение — короткие фанфары.
    b = buffer(1.2, rate)
    for i, n in enumerate(['C5', 'E5', 'G5']):
        add_tone(b, rate, i * 0.09, 0.25, note(n), amp=0.6, decay=0.08, partials=BELL)
    for n in ['C6', 'E6', 'G6', 'C5']:
        add_tone(b, rate, 0.3, 0.85, note(n), amp=0.45, attack=0.01, decay=0.3, partials=BELL)
    write('achievement.wav', b, rate)


def music(rate=22050):
    """Спокойная зацикленная мелодия: пэды + переборы. Хвосты нот переносятся в начало — петля без шва."""
    bpm = 84
    beat = 60 / bpm
    bar = beat * 4
    chords = [
        ['C3', 'G3', 'E4', 'B4'],
        ['A2', 'E3', 'C4', 'G4'],
        ['F2', 'C3', 'A3', 'E4'],
        ['G2', 'D3', 'B3', 'E4'],
    ] * 2
    buf = buffer(bar * len(chords), rate)
    rnd = random.Random(42)
    pad = ((1, 1.0), (2, 0.12), (0.5, 0.25))
    for i, chord in enumerate(chords):
        start = i * bar
        for n in chord:
            add_tone(buf, rate, start, bar * 1.25, note(n), amp=0.16, attack=0.6, decay=bar * 0.9,
                     partials=pad, wrap=True)
        # Перебор восьмыми по нотам аккорда, октавой выше.
        arp = [note(n) * 2 for n in chord[1:]]
        for step in range(8):
            if rnd.random() < 0.25:
                continue
            f = arp[(step + i) % len(arp)] if step % 3 else arp[0]
            add_tone(buf, rate, start + step * beat / 2, beat * 1.6, f, amp=0.22, decay=beat * 0.45,
                     partials=BELL, wrap=True)
    write('music.wav', buf, rate)


if __name__ == '__main__':
    sfx()
    music()
    for p in sorted(OUT.iterdir()):
        print(f'{p.name:16} {p.stat().st_size // 1024} KB')
