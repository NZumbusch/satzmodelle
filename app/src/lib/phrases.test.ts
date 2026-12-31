import { alteration } from './score';
import { describe, expect, it } from 'vitest';
import { DECORATIONS } from './diminution';
import { BAR, DEFAULT_PHRASES, craft, excerpt, homeKey, makePhrase, noteName, phraseRound, spelledKeyName, type Phrase, type PhraseSettings } from './phrases';
import { SEQUENCES, mod, startsOf, type Pitch, type SequenceId } from './sequences';

/** repeatable random numbers */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const set = (s: Partial<PhraseSettings>): PhraseSettings => ({ ...DEFAULT_PHRASES, ...s });
const all: { id: SequenceId; minor: boolean; form: 'tutti' | 'solo'; p: Phrase }[] = [];
for (const id of SEQUENCES) for (const minor of [false, true]) for (const form of ['tutti', 'solo'] as const) for (let i = 0; i < 12; i++) {
  if (!startsOf(id, minor).length || (id === 'lament' && form === 'solo')) continue;
  const p = makePhrase(set({ models: [id], decoration: DECORATIONS[i % 4] }), form, minor, random(i * 7919 + 11), id);
  if (!p) throw new Error(`no phrase: ${id} ${minor} ${form}`);
  all.push({ id, minor, form, p });
}
const perfect = (a: number, b: number) => (mod(b - a, 12) === 0 ? 12 : mod(b - a, 12) === 7 ? 7 : 0);
const where = (x: (typeof all)[number], i: number) => `${x.id} ${x.form} ${spelledKeyName(x.p.key)} ${i}`;

/** Where a unison at the beginning ends, else 0. */
const unison = (p: Phrase) => {
  const same = p.harmonies.findIndex((h) => { const l = p.lines.filter((n) => Math.abs(n.start - h.at) < 1e-6); return l.length < 3 || l.some((n) => mod(n.midi - l[0].midi, 12)); });
  return p.harmonies[same].at;
};

describe('phrases', () => {
  it('no parallel fifths or octaves, voices in order and in range', () => {
    for (const x of all) x.p.harmonies.forEach((h, i) => {
      const v = h.voices.map((p) => p.m);
      expect(v[0] < v[1] && v[1] < v[2], where(x, i)).toBe(true);
      expect(v[0]).toBeGreaterThanOrEqual(35);
      expect(v[0]).toBeLessThanOrEqual(64);
      expect(v[2]).toBeLessThanOrEqual(88);
      if (!i) return;
      const b = x.p.harmonies[i - 1].voices.map((p) => p.m);
      for (const [a, c] of [[0, 1], [0, 2], [1, 2]]) if (v[a] !== b[a] && v[c] !== b[c] && perfect(v[a], v[c])) expect(perfect(b[a], b[c]), where(x, i)).not.toBe(perfect(v[a], v[c]));
    });
  });
  it('sevenths and seconds over the bass fall by step or stay', () => {
    for (const x of all) x.p.harmonies.forEach((h, i) => {
      const next = x.p.harmonies[i + 1];
      if (!next || h.pedal || h.bassDissonant) return;
      for (const v of [1, 2]) if ([1, 6].includes(mod(h.voices[v].l - h.voices[0].l, 7))) {
        const step = next.voices[v].l - h.voices[v].l;
        expect([0, -1], where(x, i)).toContain(step);
      }
    });
  });
  it('dissonances that are not dominants are prepared', () => {
    for (const x of all) x.p.harmonies.forEach((h, i) => {
      if (!i || h.dominant || h.pedal || h.bassDissonant) return;
      for (const v of [1, 2]) if ([1, 6].includes(mod(h.voices[v].l - h.voices[0].l, 7))) {
        // after an applied dominant the note is lowered on its way
        const before = x.p.harmonies[i - 1], p = before.voices[v];
        expect(p.l, where(x, i)).toBe(h.voices[v].l);
        expect(p.m - h.voices[v].m, where(x, i)).toBeLessThanOrEqual(before.dominant ? 1 : 0);
      }
    });
  });
  it('whole ritornellos differ in their build, and repeats end where they began', () => {
    let twice = 0, halves = 0, echoes = 0;
    for (let i = 0; i < 60; i++) {
      const p = makePhrase(set({ models: [...SEQUENCES], decoration: 'both', whole: true }), 'tutti', i % 2 === 0, random(i * 7919 + 1))!, long = p.long, bar = BAR * long;
      halves += Number(p.parts.some((x) => x.id === 'half'));
      echoes += Number(p.parts.some((x) => x.id === 'confirm'));
      expect(p.beats / bar).toBeGreaterThanOrEqual(6);
      expect(p.beats / bar).toBeLessThan(26);
      expect(p.parts.every((x, j) => x.from === (p.parts[j - 1]?.to ?? 0)) && p.parts.at(-1)!.to === p.harmonies.length).toBe(true);
      p.harmonies.forEach((h, j) => expect(h.at).toBeCloseTo(j ? p.harmonies[j - 1].at + p.harmonies[j - 1].dur : 0));
      for (const x of p.parts.filter((y) => ['half', 'cadence'].includes(y.id))) expect(mod(p.harmonies[x.to - 1].at, bar)).toBeCloseTo(0);
      expect(Math.max(...p.lines.map((n) => n.start + n.dur))).toBeCloseTo(p.beats);
      p.parts.forEach((x, j) => {
        if (!x.again) return;
        twice++;
        const notes = (y: typeof x) => excerpt(p, y.from, y.to, true).map((n) => `${n.role} ${n.start.toFixed(3)} ${n.dur.toFixed(3)} ${n.midi}`).sort();
        expect(notes(x)).toEqual(notes(p.parts[j - 1]));
      });
    }
    expect(twice).toBeGreaterThan(15);
    for (const n of [halves, echoes]) { expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(57); }
    expect(halves).toBeLessThan(30);
  });
  it('fifths come with applied dominants too, and a bass in a solo lies higher', () => {
    const run = (form: 'tutti' | 'solo') => Array.from({ length: 60 }, (_, i) => makePhrase(set({ models: ['fifths7', 'risingFifths'] }), form, false, random(i))!);
    const sharp = run('tutti').filter((p) => p.parts.some((x) => ['fifths7', 'risingFifths'].includes(x.id) && p.harmonies.slice(x.from, x.to).some((h) => h.dominant && h.root !== 4)));
    expect(sharp.length).toBeGreaterThan(8);
    expect(sharp.length).toBeLessThan(45);
    const low = (l: Phrase[]) => { const b = l.flatMap((p) => p.harmonies.map((h) => h.voices[0].m)); return b.reduce((x, y) => x + y) / b.length; };
    expect(low(run('solo'))).toBeGreaterThan(low(run('tutti')) + 1);
  });
  it('end with the dominant and the tonic of the last key', () => {
    for (const x of all) {
      const [d, t] = x.p.harmonies.slice(-2), tonic = x.p.end.pc;
      expect(mod(t.voices[0].m, 12), where(x, 0)).toBe(tonic);
      // an epilogue may hold the tonic in the bass
      expect(mod(d.voices[0].m, 12)).toBe(d.pedal && x.form === 'tutti' ? tonic : mod(tonic + 7, 12));
      expect(d.voices.map((p) => mod(p.m, 12))).toContain(mod(tonic + 11, 12));
      if (x.form === 'solo') expect(x.p.end).not.toEqual(x.p.key);
    }
  });
  it('every cadence arrives on the first beat of a bar, the dominant at most a bar long', () => {
    for (const x of all) for (const id of ['cadence', 'confirm']) {
      const part = x.p.parts.find((y) => y.id === id);
      if (!part) continue;
      const chords = x.p.harmonies.slice(part.from, part.to), tonic = chords.pop()!;
      const long = x.p.long;
      expect(mod(tonic.at, BAR * long), where(x, tonic.at)).toBe(0);
      let dominant = 0;
      while (chords.at(-1)?.root === 4) dominant += chords.pop()!.dur;
      // a hurried close has harmonies on the quavers
      // a hemiola in 3/4 gives it two of its three beats, and two harmonies share such a bar unevenly
      expect([long / 4, long / 2, long, 2 * long, ...(x.p.metre === '3/4' ? [0.5, 1, 2] : [])], where(x, tonic.at)).toContain(dominant);
    }
  });
  it('diminutions keep the harmony on its beat and make no parallels between neighbouring notes', () => {
    for (const x of all) {
      const of = Object.fromEntries(['bass', 'alto', 'top'].map((role) => [role, x.p.lines.filter((n) => n.role === role)]));
      const at = (role: string, t: number) => of[role].find((n) => n.start <= t + 1e-6 && n.start + n.dur > t + 1e-6)?.midi;
      const from = unison(x.p);
      for (const h of x.p.harmonies.filter((y) => y.at >= from)) (['bass', 'alto', 'top'] as const).forEach((role, v) => {
        // the upper voices may come after the beat, but then the note was not held over
        const m = at(role, h.at);
        if (role === 'bass' || m) expect(m, where(x, h.at)).toBe(h.voices[v].m);
        else if (role === 'top') expect(h.voices[v].m, where(x, h.at)).not.toBe(x.p.harmonies[x.p.harmonies.indexOf(h) - 1]?.voices[v].m);
      });
      // sixths of a semiquaver, for triplets and demisemiquavers
      for (let t = from + 1 / 48; t < x.p.beats; t += 1 / 48) for (const [a, b] of [['bass', 'alto'], ['bass', 'top'], ['alto', 'top']]) {
        const [a0, a1, b0, b1] = [at(a, t - 1 / 48)!, at(a, t)!, at(b, t - 1 / 48)!, at(b, t)!];
        // an octave leap is no motion
        if (mod(a0 - a1, 12) && mod(b0 - b1, 12) && perfect(a1, b1)) expect(perfect(a0, b0), `${where(x, t)} ${a} ${b}`).not.toBe(perfect(a1, b1));
      }
      expect(Math.max(...x.p.lines.map((n) => n.start + n.dur))).toBeCloseTo(x.p.beats);
    }
  });
  it('some tuttis begin in unison, with the bass on its harmony; nothing else does', () => {
    let count = 0;
    for (const x of all) {
      const from = unison(x.p), decorated = x.p.lines !== x.p.plain;
      if (!from) continue;
      count++;
      expect(x.form === 'tutti' && decorated).toBe(true);
      for (const h of x.p.harmonies.filter((y) => y.at < from)) expect(x.p.lines.find((n) => n.role === 'bass' && n.start === h.at)?.midi).toBe(h.voices[0].m);
    }
    expect(count).toBeGreaterThan(3);
  });
  it('a part keeps its motif, and upper voices take part in it', () => {
    let same = 0, count = 0, moving = 0, parts = 0;
    for (const x of all.filter((_, i) => i % 4 === 3)) for (const part of x.p.parts.filter((y) => y.id === x.id)) {
      const chords = x.p.harmonies.slice(part.from, part.to);
      const rhythm = (role: string, h: (typeof chords)[number]) => x.p.lines.filter((n) => n.role === role && n.start >= h.at - 1e-6 && n.start < h.at + h.dur - 1e-6 && n.start > h.at + 1e-6).map((n) => (n.start - h.at).toFixed(3)).join();
      parts++;
      if (chords.some((h) => rhythm('alto', h))) moving++;
      chords.forEach((h, i) => { if (chords[i + 2]?.dur !== h.dur) return; count++; if (rhythm('top', h) === rhythm('top', chords[i + 2])) same++; });
    }
    expect(same / count).toBeGreaterThan(0.8);
    expect(moving / parts).toBeGreaterThan(0.6);
  });
  it('a lament goes down from the tonic', () => {
    for (let i = 0; i < 30; i++) {
      const p = makePhrase(set({ models: ['lament'] }), 'tutti', true, random(i), 'lament')!;
      const part = p.parts.find((x) => x.id === 'lament')!;
      const bass = p.harmonies.slice(part.from, part.to).map((h) => h.voices[0]);
      expect(bass[0].m - bass.at(-1)!.m).toBe(5);
      expect(bass.every((b, k) => !k || b.m < bass[k - 1].m)).toBe(true);
    }
  });
  it('no natural seventh runs into the tonic after a dominant in minor', () => {
    for (let i = 0; i < 200; i++) {
      const p = makePhrase(set({ decoration: 'both' }), 'tutti', true, random(i));
      if (!p) continue;
      p.harmonies.forEach((h, k) => {
        const next = p.harmonies[k + 1];
        if (k < p.parts.at(-1)!.from || !h.dominant || next?.root !== 0) return;
        const natural = (p.key.pc + 10) % 12;
        expect(p.lines.filter((n) => n.start >= h.at && n.start < next.at && n.midi % 12 === natural), `${i} ${k}`).toEqual([]);
      });
    }
  });
  it('a run never sounds against another form of the same note in its chord', () => {
    for (let i = 0; i < 200; i++) {
      const p = makePhrase(set({ decoration: 'upper', models: ['fifths7', 'lament', 'octaveRule'] }), 'tutti', true, random(i));
      p?.harmonies.forEach((h) => {
        for (const n of p.lines.filter((x) => x.start >= h.at && x.start < h.at + h.dur)) for (const v of h.voices)
          if ((n.l - v.l) % 7 === 0) expect(Math.abs((n.midi - v.m) % 12), `${i} ${h.at}`).toBe(0);
      });
    }
  });
  it('decorates only what was asked for', () => {
    const count = (p: Phrase, role: string) => p.lines.filter((n) => n.role === role).length;
    for (const x of all.filter((_, i) => i % 4 === 1)) expect(count(x.p, 'top')).toBeGreaterThan(x.p.plain.filter((n) => n.role === 'top').length);
    for (const x of all.filter((_, i) => i % 4 === 1)) expect(count(x.p, 'bass')).toBe(x.p.plain.filter((n) => n.role === 'bass').length);
    for (const x of all.filter((_, i) => i % 4 === 0)) expect(x.p.lines).toEqual(x.p.plain);
  });
  it('ordinary chords without a sequence, and rounds', () => {
    for (let i = 1; i < 40; i++) {
      const p = makePhrase(set({}), 'tutti', i % 2 === 0, random(i), null)!;
      expect(p.parts.map((x) => x.id).slice(1, 3)).toEqual(['chords', 'cadence']);
      const round = phraseRound(set({ form: 'both', decoration: 'both' }), 'both', random(i));
      expect(round.length).toBe(5);
      expect(round.map((x) => x.form)).toEqual(['tutti', 'solo', 'tutti', 'solo', 'tutti']);
    }
  });
  it('some cadences in 3/4 are hemiolas: three harmonies of two crotchets, then the close on the beat', () => {
    let found = 0;
    const was = craft.versions;
    craft.versions = 1;
    for (let i = 0; i < 400; i++) {
      const p = makePhrase(set({ decoration: 'both', models: [...SEQUENCES] }), 'tutti', i % 2 === 0, random(i))!, part = p.parts.find((x) => x.id === 'cadence')!;
      const last = p.harmonies.slice(part.to - 4, part.to);
      if (p.metre !== '3/4' || !last.slice(0, 3).every((h) => Math.abs(h.dur - 1) < 1e-6)) continue;
      found++;
      expect(mod(last[3].at + 1e-6, 3)).toBeCloseTo(0, 4);
      expect(last[1].voices[0].m % 12).toBe(last[2].voices[0].m % 12);
    }
    craft.versions = was;
    expect(found).toBeGreaterThan(2);
  });
  it('cuts out chords', () => {
    const { p } = all[0];
    const e = excerpt(p, 1, 2, false);
    expect(Math.min(...e.map((n) => n.start))).toBe(0);
    expect(e.length).toBe(3);
  });
});

describe('names', () => {
  const p = (l: number, m: number): Pitch => ({ l, m });
  it('are German', () => {
    expect(noteName(6, -1)).toBe('b');
    expect(noteName(6, 0)).toBe('h');
    expect(noteName(2, -1)).toBe('es');
    expect(noteName(5, -1)).toBe('as');
    expect(noteName(3, 1)).toBe('fis');
    expect(alteration(p(24, 42))).toBe(1);
    expect(spelledKeyName({ l: 6, pc: 10, minor: false })).toBe('B-Dur');
    expect(spelledKeyName({ l: 3, pc: 6, minor: true })).toBe('fis-Moll');
    for (let i = 0; i < 20; i++) expect(spelledKeyName(homeKey(i % 2 === 0, random(i)))).toMatch(/-(Dur|Moll)$/);
  });
});
