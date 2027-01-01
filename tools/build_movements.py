#!/usr/bin/env python3
"""Make whole movements to listen to ("Ganze Stücke", docs/library-format.md) from annotated scores.

    python3 -I tools/build_movements.py SCORES_DIR OUT_DIR PIECE [PIECE ...]

SCORES_DIR is an unpacked corpus in the format of the DCML corpora (MS3/*.mscx, harmonies/*.tsv, measures/*.tsv,
metadata.tsv); it is only read. The chords, keys and cadences come from its annotations, the sound from the piano samples
of the app. Needs MuseScore 3 (mscore3), ffmpeg, numpy, scipy, soundfile, mido. Repeats are not played.

The result contains the music and its annotations, so it falls under the licence of the corpus. Never commit it.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from fractions import Fraction
from pathlib import Path

import mido
import numpy as np
import soundfile
from scipy.signal import fftconvolve, lfilter

SAMPLES = Path(__file__).resolve().parent.parent / 'app' / 'public' / 'samples'
RATE = 44100
NATURAL = [0, 2, 4, 5, 7, 9, 11]
MAJOR, MINOR = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]
ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii']
CADENCES = {'PAC': 'full', 'IAC': 'full', 'HC': 'half', 'DC': 'deceptive', 'EC': 'evaded'}
NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'H']


# ---- keys

def key_of(name: str) -> dict:
    """'Bb' or 'a' as letter, pitch class and mode"""
    l = 'CDEFGAB'.index(name[0].upper())
    return {'l': l, 'pc': (NATURAL[l] + name.count('#', 1) - name.count('b', 1)) % 12, 'minor': name[0].islower()}


def relative(home: dict, numerals: str) -> dict:
    """the key of 'bIII' or 'V/vi' (read from the right) in a key"""
    k = home
    for n in reversed(numerals.split('/')):
        m = re.fullmatch(r'([#b]*)([iv]+|[IV]+)', n)
        if not m:
            raise ValueError(f'numeral {n!r}')
        step = ROMAN.index(m[2].lower())
        k = {'l': (k['l'] + step) % 7, 'pc': (k['pc'] + (MINOR if k['minor'] else MAJOR)[step] + m[1].count('#') - m[1].count('b')) % 12, 'minor': m[2].islower()}
    return k


def title_of(k: dict) -> str:
    alter = (k['pc'] - NATURAL[k['l']] + 6) % 12 - 6
    n = NAMES[k['l']]
    n = n + 'is' * alter if alter >= 0 else 'B' if n == 'H' else n + ('s' if n in 'EA' else 'es')
    return f'{n.lower()}-Moll' if k['minor'] else f'{n}-Dur'


# ---- annotations

def rows(f: Path) -> list[dict]:
    with f.open(encoding='utf-8') as h:
        return list(csv.DictReader(h, delimiter='\t'))


def merged(spans: list[dict], gap: float) -> list[dict]:
    """neighbours of the same kind become one"""
    out: list[dict] = []
    for s in spans:
        same = {k: v for k, v in s.items() if k not in ('at', 'end', 'label')}
        last = out[-1] if out else None
        if last and s['at'] - last['end'] <= gap and {k: v for k, v in last.items() if k not in ('at', 'end', 'label')} == same:
            last['end'] = max(last['end'], s['end'])
        else:
            out.append(dict(s))
    return out


def analysis(chords: list[dict], measures: list[dict], seconds) -> dict:
    """everything in seconds of the recording; seconds(quarters from the start) says when"""
    end = max(Fraction(m['quarterbeats']) + Fraction(m['act_dur']) * 4 for m in measures)
    at = [Fraction(c['quarterbeats']) for c in chords]
    till = at[1:] + [end]
    home = key_of(chords[0]['globalkey'])
    keys, touched, special, cadences = [], [], [], []
    for c, a, b in zip(chords, at, till):
        a, b = seconds(a), seconds(b)
        local = relative(home, c['localkey'])
        if not keys or keys[-1]['key'] != local:
            keys.append({'at': a, 'key': local})
        if c.get('relativeroot'):
            touched.append({'at': a, 'end': b, 'key': relative(local, c['relativeroot'])})
        kind = ('augmented' if c.get('special') in ('Ger', 'It', 'Fr') else 'neapolitan' if c['numeral'] == 'bII'
                else 'diminished' if c.get('chord_type') == 'o7' else None)
        if kind:
            special.append({'at': a, 'end': b, 'kind': kind, 'label': c['chord']})
        if c.get('cadence'):
            cadences.append({'at': a, 'kind': CADENCES[c['cadence'].split('.')[0]]})
    bar = seconds(Fraction(measures[1]['quarterbeats']) + Fraction(measures[1]['act_dur']) * 4) - seconds(Fraction(measures[1]['quarterbeats']))
    r = lambda x: json.loads(json.dumps(x), parse_float=lambda v: round(float(v), 2))  # noqa: E731
    return r({'schema': 1, 'length': seconds(end), 'keys': keys, 'touched': merged(touched, bar), 'chords': merged(special, bar), 'cadences': cadences,
              # the score numbers its bars by mc, counted from 1
              'bars': [{'at': seconds(Fraction(m['quarterbeats'])), 'n': m['mn']} for m in measures]})


# ---- sound

class Piano:
    def __init__(self):
        self.files = sorted(int(f.stem) for f in (SAMPLES / 'piano').glob('*.mp3'))
        self.raw: dict[int, np.ndarray] = {}
        self.notes: dict[int, np.ndarray] = {}

    def note(self, midi: int) -> np.ndarray:
        if midi not in self.notes:
            near = min(self.files, key=lambda f: abs(f - midi))
            if near not in self.raw:
                x = subprocess.run(['ffmpeg', '-v', 'error', '-i', SAMPLES / 'piano' / f'{near}.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True, check=True).stdout
                self.raw[near] = np.frombuffer(x, np.float32).reshape(-1, 2)
            x, step = self.raw[near], 2 ** ((midi - near) / 12)
            t = np.arange(0, len(x) - 2, step)
            i = t.astype(int)
            f = (t - i)[:, None].astype(np.float32)
            self.notes[midi] = x[i] * (1 - f) + x[i + 1] * f
        return self.notes[midi]


def render(mid: mido.MidiFile, qps: float, piano: Piano) -> np.ndarray:
    """strict tempo; soft notes are darker, the right hand stands a little in front"""
    notes = []
    for hand, track in enumerate([t for t in mid.tracks if any(m.type == 'note_on' for m in t)]):
        now, on = 0, {}
        for m in track:
            now += m.time
            if m.type == 'note_on' and m.velocity:
                on[m.note] = (now, m.velocity)
            elif m.type in ('note_on', 'note_off') and m.note in on:
                a, v = on.pop(m.note)
                notes.append((a / mid.ticks_per_beat / qps, now / mid.ticks_per_beat / qps, m.note, v, hand))
    out = np.zeros((int((max(n[1] for n in notes) + 2.5) * RATE), 2), np.float32)
    middle = float(np.median([n[3] for n in notes]))
    rng = np.random.default_rng(1)
    for a, b, midi, v, hand in notes:
        x = piano.note(midi)
        n = min(len(x), int((b - a + 0.22) * RATE))
        level = 10 ** ((v - middle) * 0.28 / 20 + (0 if hand == 0 else -3) / 20 + rng.normal(0, 0.4) / 20)
        y = x[:n] * level
        # the string is darker when it is struck softly
        c = float(np.exp(-2 * np.pi * np.clip(900 * 2 ** ((v - 30) / 14), 1500, 16000) / RATE))
        y = lfilter([1 - c], [1, -c], y, axis=0)
        fade = min(n, int(0.2 * RATE))
        y[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
        i = int(max(0, a + rng.normal(0, 0.003)) * RATE)
        out[i:i + n] += y[:len(out) - i]
    hall, rate = soundfile.read(SAMPLES / 'hall' / 'chamber' / '0.flac', dtype='float32', always_2d=True)
    if rate != RATE:
        t = np.arange(0, len(hall) - 1, rate / RATE)
        hall = np.stack([np.interp(t, np.arange(len(hall)), hall[:, c]) for c in range(hall.shape[1])], 1)
    wet = np.stack([fftconvolve(out[:, c], hall[:, c % hall.shape[1]])[:len(out)] for c in range(2)], 1)
    wet *= np.sqrt(np.mean(out ** 2) / np.mean(wet ** 2)) * 0.28
    mix = out + wet
    return mix / np.abs(mix).max() * 0.89


# ---- one piece

def musescore(src: Path, out: Path):
    subprocess.run(['mscore3', '-o', out, src], check=True, capture_output=True, env={**os.environ, 'QT_QPA_PLATFORM': 'offscreen'}, timeout=120)


def build(scores: Path, out: Path, piece: str, meta: dict, piano: Piano) -> str:
    text = (scores / 'MS3' / f'{piece}.mscx').read_text(encoding='utf-8')
    text = re.sub(r'(<museScore version=)"3\.\d+"', r'\1"3.01"', text)
    # the annotations stand in the score as chord symbols
    text = re.sub(r'\s*<Harmony>.*?</Harmony>', '', text, flags=re.S)
    qps = float(re.search(r'<tempo>([^<]+)', text)[1])
    work, number = piece.rsplit('-', 1)
    k = key_of(rows(scores / 'harmonies' / f'{piece}.harmonies.tsv')[0]['globalkey'])
    d = out / piece
    d.mkdir(parents=True)
    with tempfile.TemporaryDirectory() as t:
        src = Path(t) / 'x.mscx'
        src.write_text(text, encoding='utf-8')
        musescore(src, Path(t) / 'x.musicxml')
        xml = (Path(t) / 'x.musicxml').read_text(encoding='utf-8')
        src.write_text(re.sub(r'\s*<(endRepeat|startRepeat)(/>|>[^<]*</\1>)', '', text), encoding='utf-8')
        musescore(src, Path(t) / 'x.mid')
        sound = render(mido.MidiFile(Path(t) / 'x.mid'), qps, piano)
        soundfile.write(Path(t) / 'x.wav', sound, RATE)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', Path(t) / 'x.wav', '-b:a', '96k', d / 'full.mp3'], check=True)
    # one layout for the excerpts; the breaks of the page are not wanted
    xml = re.sub(r' (default|relative)-[xy]="[^"]*"', '', xml)
    xml = re.sub(r'<print[^>]*?/>|<print.*?</print>', '', xml, flags=re.S)
    with zipfile.ZipFile(d / 'score.mxl', 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.musicxml"/></rootfiles></container>')
        z.writestr('score.musicxml', xml)
    measures = [m for m in rows(scores / 'measures' / f'{piece}.measures.tsv')]
    chords = [c for c in rows(scores / 'harmonies' / f'{piece}.harmonies.tsv') if c['chord'] and c['localkey']]
    a = analysis(chords, measures, lambda q: float(q) / qps)
    if abs(a['length'] - len(sound) / RATE) > 4:
        sys.exit(f'{piece}: sound and annotations differ in length')
    (d / 'analysis.json').write_text(json.dumps(a, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    catalogue = re.sub(r'^K(\d)', r'K. \1', work)
    (d / 'concert.json').write_text(json.dumps({
        'schema': 2, 'id': f'mozart-{piece}', 'title': f'{catalogue} {title_of(k)}, {number}. Satz', 'composer': meta['composer'].split()[-1],
        'full': 'full.mp3', 'parts': [], 'solution': [], 'analysis': 'analysis.json', 'score': 'score.mxl'}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return f"{piece}: {a['length'] / 60:.1f} min, {len(a['keys'])} keys, {len(a['chords'])} chords, {len(a['cadences'])} cadences"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('scores', type=Path)
    ap.add_argument('out', type=Path)
    ap.add_argument('pieces', nargs='+')
    a = ap.parse_args()
    meta = {m['piece']: m for m in rows(a.scores / 'metadata.tsv')}
    piano = Piano()
    for p in a.pieces:
        print(build(a.scores, a.out, p, meta[p], piano), flush=True)


if __name__ == '__main__':
    main()
