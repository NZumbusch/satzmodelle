#!/usr/bin/env python3
"""Makes a small piano sound pack for the app from a sampled instrument (Decent Sampler, SFZ or SF2).

    python3 -I tools/make_sound_pack.py INSTRUMENT "Name" OUT.zip [--preset REGEX] [--group REGEX] [--velocity 80] [--louder 2]
                                                            [--attack 3] [--highs 3] [--release 0.2] [--vallotti] [--softer 30,60] [--list]

INSTRUMENT is a .sf2, .sfz or .dspreset file, a folder or a zip/.dslibrary that holds one. It is only read.
--list shows presets and groups. One recording is taken about every third note, tuned to equal temperament at a' = 440 Hz, made as
loud as the app's own piano, and stored as <midi>.mp3 next to sound.json (see docs/library-format.md, "Sound packs").
The pack is for the devices of whoever made it: whether it may be passed on depends on the licence of the instrument. Never commit one.
Needs numpy and ffmpeg.
"""
import argparse
import json
import re
import struct
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

import numpy as np

RATE, LENGTH, LOW, HIGH, STEP = 44100, 7.0, 27, 96, 3
NOTES = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}
OWN = Path(__file__).resolve().parent.parent / "app/public/samples/piano"


def midi(x):
    """60, or c4 = 60"""
    m = re.fullmatch(r"([a-g])([#b]?)(-?\d)", str(x).strip().lower())
    return NOTES[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]] + 12 * (int(m[3]) + 1) if m else int(float(x))


def read_audio(path):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"], capture_output=True)
    if p.returncode:
        raise SystemExit(f"{path.name}: {p.stderr.decode()[:200]}")
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2).astype(float)


# Every reader gives regions: dict(group, root, lo, hi, vlo, vhi, cents, load).

def decent(path):
    out = []
    for groups in ET.parse(path).getroot().iter("groups"):
        for i, g in enumerate(groups.iter("group")):
            for s in g.iter("sample"):
                a = {**groups.attrib, **g.attrib, **s.attrib}
                if a.get("trigger", "attack") not in ("attack", "first"):
                    continue
                root = midi(a["rootNote"])
                f = path.parent / a["path"].replace("\\", "/")
                out.append(dict(group=g.get("name") or g.get("tags") or f"group {i + 1}", root=root, lo=midi(a.get("loNote", root)), hi=midi(a.get("hiNote", root)),
                                vlo=float(a.get("loVel", 0)), vhi=float(a.get("hiVel", 127)), cents=100 * float(a.get("tuning", 0)), load=lambda f=f: read_audio(f)))
    return out


def sfz(path):
    out, scope = [], {"control": {}, "global": {}, "master": {}, "group": {}}
    text = re.sub(r"//.*", "", path.read_text(errors="replace"))
    for m in re.finditer(r"<(\w+)>([^<]*)", text):
        a = {k: v.strip() for k, v in re.findall(r"(\w+)=(.*?)(?=\s+\w+=|\s*$)", m[2], re.S | re.M)}
        if m[1] in scope:
            scope[m[1]] = a
            for inner in list(scope)[list(scope).index(m[1]) + 1:]:
                scope[inner] = {}
        if m[1] != "region":
            continue
        a = {**scope["control"], **scope["global"], **scope["master"], **scope["group"], **a}
        if "sample" not in a or a.get("trigger", "attack") not in ("attack", "first"):
            continue
        root = midi(a.get("pitch_keycenter", a.get("key", a.get("lokey", 60))))
        f = path.parent / (a.get("default_path", "") + a["sample"]).replace("\\", "/")
        out.append(dict(group=a.get("group_label", a.get("sw_label", "all")), root=root, lo=midi(a.get("lokey", a.get("key", 0))), hi=midi(a.get("hikey", a.get("key", 127))),
                        vlo=float(a.get("lovel", 0)), vhi=float(a.get("hivel", 127)), cents=float(a.get("tune", 0)), load=lambda f=f: read_audio(f)))
    return out


def sf2(path):
    data = np.memmap(path, np.uint8, "r")
    chunks = {}

    def walk(a, b):
        while a + 8 <= b:
            tag, size = bytes(data[a:a + 4]), struct.unpack("<I", bytes(data[a + 4:a + 8]))[0]
            if tag in (b"RIFF", b"LIST"):
                walk(a + 12, a + 8 + size)
            else:
                chunks[tag.decode("latin1")] = (a + 8, size)
            a += 8 + size + size % 2
    walk(0, len(data))

    def table(tag, fmt):
        a, n = chunks[tag]
        return list(struct.iter_unpack(fmt, bytes(data[a:a + n])))
    name = lambda b: b.split(b"\0")[0].decode("latin1")
    phdr, inst, shdr = table("phdr", "<20sHHHIII"), table("inst", "<20sH"), table("shdr", "<20sIIIIIBbHH")
    smpl = chunks["smpl"][0]

    def zones(bag, gen, first, last, end):
        """generators of each zone that ends in `end`, on top of the global zone"""
        bags, gens, common, out = table(bag, "<HH"), table(gen, "<HH"), {}, []
        for z in range(first, last):
            g = dict(gens[bags[z][0]:bags[z + 1][0]])
            if end in g:
                out.append({**common, **g})
            elif z == first:
                common = g
        return out

    span = lambda g, k: (g[k] & 255, g[k] >> 8) if k in g else (0, 127)
    signed = lambda g, k: struct.unpack("<h", struct.pack("<H", g.get(k, 0)))[0]
    out = []
    for p, after in zip(phdr, phdr[1:]):
        for pz in zones("pbag", "pgen", p[3], after[3], 41):
            one = inst[pz[41]]
            for z in zones("ibag", "igen", one[1], inst[pz[41] + 1][1], 53):
                s = shdr[z[53]]
                (lo, hi), (plo, phi), (vlo, vhi), (pvlo, pvhi) = span(z, 43), span(pz, 43), span(z, 44), span(pz, 44)
                lo, hi, vlo, vhi = max(lo, plo), min(hi, phi), max(vlo, pvlo), min(vhi, pvhi)
                if lo > hi or vlo > vhi:
                    continue
                root = z.get(58, 65535)
                root = s[6] if root > 127 else root

                def mono(h):
                    x = np.frombuffer(bytes(data[smpl + 2 * h[1]:smpl + 2 * h[2]]), "<i2") / 32768
                    return resample(x[:, None], h[5] / RATE)

                def load(s=s):
                    if s[9] not in (2, 4):  # 2 right, 4 left, each with its partner
                        return np.repeat(mono(s), 2, 1)
                    a, b = mono(s), mono(shdr[s[8]])
                    n = min(len(a), len(b))
                    return np.hstack([b[:n], a[:n]] if s[9] == 2 else [a[:n], b[:n]])
                if s[9] == 2 and shdr[s[8]][9] == 4 and any(r["group"] == name(p[0]) and r["pair"] == z[53] for r in out):
                    continue  # the left one is there
                out.append(dict(group=name(p[0]), pair=s[8], root=root, lo=lo, hi=hi, vlo=vlo, vhi=vhi, cents=signed(z, 52) + 100 * signed(z, 51) + s[7], load=load))
    return out


READ = {".dspreset": decent, ".sfz": sfz, ".sf2": sf2}


def resample(x, ratio):
    """Played `ratio` times as fast; enough for factors close to 1 and for usual sample rates."""
    if abs(ratio - 1) < 1e-6:
        return x
    at = np.arange(0, len(x) - 1, ratio)
    return np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1)


def cents_off(x, root):
    """How far the recording is from equal temperament: the middle of each of the four lowest partials (the strings of a note are never quite
    together), the strong ones counting more. None for a recording that is too short."""
    y = x[int(0.06 * RATE):int(1.5 * RATE)].mean(1)
    if len(y) < RATE // 2:
        return None
    n = 1 << 19
    power, f0, found = np.abs(np.fft.rfft(y * np.hanning(len(y)), n)) ** 2, 440 * 2 ** ((root - 69) / 12), []
    cents = lambda i, k: 1200 * np.log2(i * RATE / n / (k * f0))
    bins = lambda c, k: int(k * f0 * 2 ** (c / 1200) * n / RATE)
    for k in range(1, 5):
        if bins(100, k) >= len(power):
            break
        peak = cents(bins(-100, k) + int(np.argmax(power[bins(-100, k):bins(100, k)])), k)
        i = np.arange(bins(peak - 30, k), bins(peak + 30, k) + 1)
        found.append(((power[i] * cents(i, k)).sum() / power[i].sum(), np.sqrt(power[i].sum())))
    return sum(c * w for c, w in found) / sum(w for _, w in found)


def loudness(x):
    """Level of the first half second, about as long as notes of music are, weighted like ITU-R BS.1770 (curve K), in dB."""
    y = x[:RATE // 2].mean(1)
    spec, f = np.abs(np.fft.rfft(y)) ** 2, np.fft.rfftfreq(len(y), 1 / RATE)
    low, high = f**4 / (f**4 + 38.0**4), (1 + 1.585**2 * (f / 1500) ** 4) / (1 + (f / 1500) ** 4)
    return 10 * np.log10((spec * low * high).sum() / len(y) ** 2 + 1e-12)


def trimmed(x, length):
    level = np.abs(x).max(1)
    start = max(0, int(np.argmax(level > level.max() * 0.01)) - int(0.003 * RATE))
    x = x[start:start + int(length * RATE)].copy()
    heard = np.flatnonzero(np.abs(x).max(1) > np.abs(x).max() * 0.002)
    x = x[:heard[-1] + 1]
    fade = min(len(x), RATE)
    x[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    return x


def gentler(x, attack, highs):
    """The first 40 ms softer by `attack` dB, back to normal within 0.1 s, and everything above about 2.5 kHz by `highs` dB."""
    spec, f = np.fft.rfft(x, axis=0), np.fft.rfftfreq(len(x), 1 / RATE)[:, None]
    k = (f / 2500) ** 2
    x = np.fft.irfft(spec * (1 + 10 ** (-highs / 20) * k) / (1 + k), len(x), axis=0)
    t = np.arange(len(x)) / RATE
    return x * 10 ** (-attack / 20 * np.clip((0.14 - t) / 0.1, 0, 1))[:, None]


def choose(regions, velocity):
    """One region about every third note, of the layer that answers to this velocity."""
    near = {}
    for r in regions:
        away = max(0, r["vlo"] - velocity, velocity - r["vhi"])
        if LOW - 2 <= r["root"] <= HIGH + 2 and (r["root"] not in near or away < near[r["root"]][0]):
            near[r["root"]] = (away, r)
    out = []
    for root in sorted(near):
        if not out or root - out[-1]["root"] >= STEP:
            out.append(near[root][1])
    return out


def find(source, work):
    if source.is_file() and source.suffix.lower() in READ:
        return [source]
    if source.is_file():
        with zipfile.ZipFile(source) as z:
            z.extractall(work)  # leaves out absolute paths and ..
        source = work
        for inner in list(work.rglob("*.dslibrary")) + list(work.rglob("*.zip")):
            with zipfile.ZipFile(inner) as z:
                z.extractall(inner.with_suffix(""))
    return sorted(p for p in source.rglob("*") if p.suffix.lower() in READ and not p.name.startswith("._") and "__MACOSX" not in p.parts)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("source", type=Path)
    a.add_argument("name")
    a.add_argument("out", type=Path)
    a.add_argument("--preset", default="")
    a.add_argument("--group", default="")
    a.add_argument("--velocity", type=float, default=80)
    a.add_argument("--louder", type=float, default=0, help="dB, if music still sounds softer than on the piano of the app")
    a.add_argument("--attack", type=float, default=0, help="dB by which the beginning of each note is softened")
    a.add_argument("--highs", type=float, default=0, help="dB by which the high overtones are softened")
    a.add_argument("--release", type=float, default=0, help="seconds in which notes die away in the app (0.09 if not given)")
    a.add_argument("--vallotti", action="store_true", help="the app plays it in the old unequal tuning, with purer thirds in the common keys")
    a.add_argument("--softer", default="", help="one or two velocities, such as 30,60: recordings for softly played notes")
    a.add_argument("--list", action="store_true")
    a = a.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        presets = [p for p in find(a.source, Path(tmp)) if re.search(a.preset, p.name, re.I)]
        if not presets:
            sys.exit("no instrument found")
        regions = READ[presets[0].suffix.lower()](presets[0])
        if a.list:
            print("presets:", *(p.name for p in presets), sep="\n  ")
            for g in dict.fromkeys(r["group"] for r in regions):
                own = [r for r in regions if r["group"] == g]
                print(f"{g}: {len(own)} recordings, notes {sorted({r['root'] for r in own})}, velocities {sorted({(r['vlo'], r['vhi']) for r in own})}")
            return
        regions = [r for r in regions if re.search(a.group, r["group"], re.I)]
        use = choose(regions, a.velocity)
        if not use:
            sys.exit("no recordings in this range")
        def prepared(use, length):
            out = []
            for r in use:
                x = trimmed(r["load"](), length)
                off = cents_off(x, r["root"])
                out.append([r["root"], resample(gentler(x, a.attack, a.highs), 2 ** (-(r["cents"] if off is None else off) / 1200)), off])
            return out
        notes = prepared(use, LENGTH if not a.softer else 6)
        # single notes that stand out come half way back to the line through all
        level = np.array([loudness(x) for _, x, _ in notes])
        keys = np.array([n for n, _, _ in notes])
        line = np.polyval(np.polyfit(keys, level, min(2, len(keys) - 1)), keys)
        target = np.median([loudness(read_audio(p)) for p in OWN.glob("*.mp3") if 40 <= int(p.stem) <= 80])
        middle = np.median(line[(keys >= 40) & (keys <= 80)]) if ((keys >= 40) & (keys <= 80)).any() else np.median(line)
        gain = 10 ** ((target - middle + a.louder + (line - level) / 2) / 20)
        gain *= min(1, 0.98 / max(np.abs(x).max() * g for (_, x, _), g in zip(notes, gain)))
        files = [(f"{n}.mp3", x * g, off) for (n, x, off), g in zip(notes, gain)]
        # softer strokes: as loud as the others, only their tone differs; the app makes them soft. They are for shorter notes.
        have = level + 20 * np.log10(gain)
        softer = sorted(float(v) for v in a.softer.split(",")) if a.softer else []
        for i, v in enumerate(softer):
            for n, x, off in prepared(choose(regions, v), 3.5 + i):
                g = 10 ** ((np.interp(n, keys, have) - loudness(x)) / 20)
                files.append((f"{n}-{i + 1}.mp3", x * min(g, 0.98 / np.abs(x).max()), off))
        about = {"format": 1, "id": re.sub(r"\W+", "-", a.name.lower()).strip("-"), "name": a.name}
        if a.release:
            about["release"] = a.release
        if a.vallotti:
            about["tuning"] = "vallotti"
        if softer:
            about["touch"] = [0.5, 0.85][-len(softer):]
        with zipfile.ZipFile(a.out, "w") as z:
            z.writestr("sound.json", json.dumps(about, ensure_ascii=False))
            for name, x, off in files:
                mp3 = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-i", "-", "-b:a", "128k", "-map_metadata", "-1", "-f", "mp3", "-"],
                                     input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
                z.writestr(name, mp3)
                print(name, "unclear pitch" if off is None else f"{off:+.0f} cents", f"{loudness(x):.1f} dB")
        seconds = sum(len(x) for _, x, _ in files) / RATE
    print(f"{a.out}: {len(files)} recordings, {a.out.stat().st_size / 1e6:.1f} MB, {seconds * RATE * 8 / 1e6:.0f} MB in memory")


if __name__ == "__main__":
    main()
