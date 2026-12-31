import type { LineNote } from './models';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MIX, agreed, arrange, gestures, bassInFront, continuo, expressive, joined, mix, phrased, raised, textured, type Balance } from './mix';
import { MODELS, modelQuestion } from './models';
import { DEFAULT_PHRASES, makePhrase } from './phrases';

const { lines } = modelQuestion('fifths7', { pc: 0, minor: false });
const mean = (l: typeof lines, role: string) => { const x = l.filter((n) => n.role === role); return x.reduce((a, n) => a + (n.level ?? 1), 0) / x.length; };
const share = (bass: Balance, form: 'tutti' | 'solo') => { const l = mix(lines, { bass, dynamics: false }, form, [0, 4], () => 0.5); return mean(l, 'bass') / mean(l, 'top'); };

describe('texture', () => {
  const run = (role: 'bass' | 'alto' | 'top', from: number, count: number, move: number) => Array.from({ length: count }, (_, i) => ({ midi: 60 + (i % 4) * move, l: 0, start: from + (i * 4) / count, dur: 4 / count, role }));
  const level = (l: { role: string; start: number; level?: number }[], role: string) => l.find((n) => n.role === role)!.level!;
  it('what moves leads, repeated notes stay behind, and the bass never steps back', () => {
    const solo = textured([...run('top', 0, 32, 2), ...run('alto', 0, 16, 0), ...run('bass', 0, 4, 2)], [0]);
    expect(level(solo, 'top')).toBeGreaterThan(1);
    expect(level(solo, 'alto')).toBeLessThan(0.75);
    expect(level(solo, 'bass')).toBe(1);
    const running = textured([...run('top', 0, 8, 0), ...run('alto', 0, 8, 0), ...run('bass', 0, 32, 2)], [0]);
    expect(level(running, 'bass')).toBeGreaterThan(1);
    expect(level(running, 'top')).toBeLessThan(0.75);
    const unison = textured([...run('top', 0, 16, 2), ...run('alto', 0, 16, 2), ...run('bass', 0, 16, 2)], [0]);
    expect(new Set(unison.map((n) => n.level)).size).toBe(1);
  });
});

describe('playing together', () => {
  it('voices with the same rhythm agree on the length, and bound notes know the one before', () => {
    const n = (role: 'top' | 'alto', start: number, gate: number) => ({ midi: 60, l: 35, role, start, dur: 0.25, gate });
    expect(agreed([n('top', 0, 1), n('alto', 0, 0.5), n('top', 0.25, 1)]).map((x) => x.gate)).toEqual([0.75, 0.75, 1]);
    let bound = 0;
    for (let i = 1; i < 30; i++) {
      const r = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(i * 991);
      const top = arrange(makePhrase({ form: 'solo', models: ['fifths7', 'up56'], decoration: 'both', ordinary: true }, 'solo', false, r)!, DEFAULT_MIX, 'both', true, r).filter((x) => x.role === 'top' && !x.quick).sort((a, b) => a.start - b.start);
      top.forEach((x, k) => { if (!x.slur) return; bound++; expect(x.bound).toBe(top[k - 1].midi - x.midi); expect(Math.abs(x.bound!)).toBeLessThan(4); });
    }
    expect(bound).toBeGreaterThan(20);
  });
});

describe('mix', () => {
  it('a decorated passage has one chord of the keyboard for each harmony and keeps its written lengths', () => {
    for (const decoration of ['upper', 'both'] as const) for (let i = 0; i < 20; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration }, i % 2 ? 'solo' : 'tutti', false)!;
      const l = arrange(p, { ...DEFAULT_MIX, dynamics: true }, decoration, true), hands = l.filter((n) => n.hand!.notes.length);
      expect(new Set(hands.map((n) => n.start)).size).toBe(hands.length);
      expect(hands.length).toBeGreaterThan(p.harmonies.length * 0.9 - p.parts[0].to);
      for (const n of hands) { const h = p.harmonies.find((x) => Math.abs(x.at - n.start) < 1e-6)!; for (const m of n.hand!.notes) expect(h.voices.map((v) => v.m % 12)).toContain(m % 12); }
      expect(l.reduce((s, n) => s + n.dur, 0)).toBeCloseTo(p.lines.reduce((s, n) => s + n.dur, 0));
      for (const n of l) expect(n.gate).toBeGreaterThan(0.45);
    }
  });
  it('in a solo the middle voice is sometimes silent, in a tutti never', () => {
    const silent = (form: 'tutti' | 'solo') => Array.from({ length: 30 }, () => arrange(makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, form, false)!, DEFAULT_MIX, 'both', true)).filter((l) => l.some((n) => n.role === 'alto' && n.level! < 0.01)).length;
    expect(silent('tutti')).toBe(0);
    expect(silent('solo')).toBeGreaterThan(5);
  });
  it('a trill moves between two neighbours, fills its note and ends on it', () => {
    const n = { midi: 71, l: 41, start: 1, dur: 0.75, role: 'top' as const, trill: 72 }, l = phrased([n]);
    expect(l.length).toBeGreaterThan(5);
    expect([l[0].midi, l.at(-1)!.midi]).toEqual([72, 71]);
    expect(l.reduce((s, x) => s + x.dur, 0)).toBeCloseTo(0.75);
  });
  it('the melody is in front of the bass in the ensemble', () => {
    const ahead = (form: 'tutti' | 'solo') => Array.from({ length: 20 }, () => {
      const l = arrange(makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, form, false)!, DEFAULT_MIX, 'both', true);
      return mean(l, 'top') / mean(l, 'bass');
    }).reduce((a, x) => a + x, 0) / 20;
    expect(ahead('tutti')).toBeGreaterThan(1.3);
    // that it is further in front in solos: see the shares below; here chance is larger than the difference
    expect(ahead('solo')).toBeGreaterThan(1.3);
  });
  it('a bassoon sometimes joins the bass or plays the solo, above the continuo or with high strings, and can be left out', () => {
    let bass = 0, solo = 0, high = 0;
    for (let i = 0; i < 180; i++) {
      const form = i % 3 ? 'solo' : 'tutti', p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, form, false)!;
      const l = arrange(p, { ...DEFAULT_MIX, continuo: 'mixed' }, 'both', true), has = (role: string) => l.some((n) => n.role === role && n.player === 'bassoon');
      if (has('bass')) bass++;
      if (has('top')) {
        solo++;
        expect(form).toBe('solo');
        expect(has('bass')).toBe(false);
        const above = l.filter((x) => x.by === 'viola');
        if (above.length) { high++; expect(above.some((x) => x.role === 'alto' && x.level! > 0.1)).toBe(true); for (const x of above.filter((y) => y.role === 'bass')) expect(x.midi + x.shift!).toBeGreaterThanOrEqual(48); }
        for (const n of l.filter((x) => x.role === 'top')) for (const b of l.filter((x) => x.role === 'bass' && x.by !== 'viola' && x.start < n.start + n.dur - 1e-6 && x.start + x.dur > n.start + 1e-6))
          expect(n.midi + n.shift!).toBeGreaterThan(b.midi + (b.shift ?? 0));
      }
      expect(arrange(p, { ...DEFAULT_MIX, bassoon: false }, 'both', true).some((n) => n.player === 'bassoon')).toBe(false);
    }
    expect(bass).toBeGreaterThan(30);
    expect(solo).toBeGreaterThan(5);
    expect(high).toBeGreaterThan(1);
    expect(high).toBeLessThan(solo);
    expect(joined([{ ...lines[0], role: 'bass', by: 'viola' }], [0], () => 0)[0].player).toBeUndefined();
  });
  it('leaves a clear and even sound alone', () => {
    expect(mix(lines, { bass: 'clear', dynamics: false }, 'tutti', [0])).toBe(lines);
  });
  it('the bass gets weaker step by step, and weaker in solos', () => {
    expect(share('recording', 'tutti')).toBeLessThan(1);
    expect(share('recording', 'solo')).toBeLessThan(share('recording', 'tutti'));
    expect(share('hard', 'tutti')).toBeLessThan(share('recording', 'tutti'));
    expect(share('hard', 'solo')).toBeLessThan(share('hard', 'tutti'));
    expect(share('hard', 'solo')).toBeGreaterThan(0.1);
  });
  it('changes only levels, in audible limits', () => {
    for (let i = 0; i < 30; i++) {
      const l = mix(lines, { bass: 'mixed', dynamics: true }, i % 2 ? 'solo' : 'tutti', [0, 2, 5]);
      expect(l.map(({ level: _, force: __, ...n }) => n)).toEqual(lines);
      for (const n of l) { expect(n.level).toBeGreaterThan(0.02); expect(n.level).toBeLessThan(1.5); }
    }
  });
  it('shapes motifs: a sequence grows, a repetition is softer, a new motif begins firmly after a breath', () => {
    const bar = (i: number, by: number, long = false) => (long ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6, 7]).map((j): LineNote => ({ midi: 60 + 2 * (by + (j % 4)), l: 35 + by + (j % 4), start: 2 * i + j * (long ? 0.5 : 0.25), dur: long ? 0.5 : 0.25, role: 'top' }));
    const l = gestures([...bar(0, 0), ...bar(1, 0), ...bar(2, 1), ...bar(3, 3, true)], [0]), force = (t: number) => l.find((n) => n.start === t)!.force ?? 0;
    expect(force(2.25)).toBeLessThan(-2);
    expect(force(4.25)).toBeGreaterThan(force(2.25));
    expect(force(6)).toBeGreaterThan(1);
    expect(force(6.5)).toBe(0);
    expect(l.find((n) => n.start === 5.75)!.gate).toBeLessThan(0.8);
    expect(l.map(({ midi, start, dur }) => [midi, start, dur])).toEqual([...bar(0, 0), ...bar(1, 0), ...bar(2, 1), ...bar(3, 3, true)].map(({ midi, start, dur }) => [midi, start, dur]));
  });
  it('makes lines without touching notes or time: bound steps in solos, weight on dissonances', () => {
    let slurs = 0, leans = 0;
    for (let i = 0; i < 40; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, i % 2 ? 'solo' : 'tutti', false)!, l = expressive(p.lines, p.parts.map((x) => p.harmonies[x.from].at), p.form);
      expect(l.map(({ midi, start, dur }) => ({ midi, start, dur }))).toEqual(p.lines.map(({ midi, start, dur }) => ({ midi, start, dur })));
      for (const n of l) expect(Math.abs(n.force!)).toBeLessThan(4);
      if (p.form === 'tutti') expect(l.some((n) => n.slur)).toBe(false);
      slurs += l.filter((n) => n.slur).length;
      leans += l.filter((n) => n.force! < -0.3).length;
      expect(l.some((n) => n.ring)).toBe(true);
    }
    expect(slurs).toBeGreaterThan(20);
    expect(leans).toBeGreaterThan(5);
  });
  it('can bring the bass to the front', () => expect(mean(bassInFront(lines), 'bass')).toBeGreaterThan(3 * mean(bassInFront(lines), 'top')));
  it('with the viola the bass stays the lowest voice, in its range, and no pitch class changes', () => {
    let high = 0;
    for (const m of MODELS) for (let pc = 0; pc < 12; pc++) {
      const l = modelQuestion(m, { pc, minor: false }).lines, out = continuo(l, 'viola', [{ from: 0, inner: true }], false);
      expect(out.map((n) => n.midi)).toEqual(l.map((n) => n.midi));
      if (out[0].by !== 'viola') continue;
      high++;
      const heard = out.map((n) => ({ ...n, midi: n.midi + n.shift! }));
      for (const b of heard.filter((n) => n.role === 'bass')) {
        expect(b.midi).toBeGreaterThanOrEqual(45);
        for (const u of heard.filter((n) => n.role !== 'bass' && n.start < b.start + b.dur && n.start + n.dur > b.start)) expect(u.midi).toBeGreaterThan(b.midi);
      }
    }
    expect(high).toBeGreaterThan(50);
  });
  it('changes the continuo from part to part; the viola only inside a solo', () => {
    let violas = 0;
    for (let i = 0; i < 40; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, 'solo', false)!;
      const parts = p.parts.map((x, k) => ({ from: p.harmonies[x.from].at, inner: k === 1 }));
      const out = continuo(p.lines, 'mixed', parts, true), sum = (l: { dur: number }[]) => l.reduce((n, x) => n + x.dur, 0);
      expect(sum(out)).toBeCloseTo(sum(p.lines));
      const by = parts.map((x, k) => { const s = new Set(out.filter((n) => n.start >= x.from - 1e-6 && n.start < (parts[k + 1]?.from ?? 1e9) - 1e-6).map((n) => n.by)); expect(s.size).toBe(1); return [...s][0]; });
      by.forEach((b, k) => { if (b === 'viola') { violas++; expect(k).toBe(1); } });
    }
    expect(violas).toBeGreaterThan(3);
    expect(raised([])).toBeNull();
  });

  it('is never softer than can be heard on a phone', () => {
    for (let i = 0; i < 60; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, i % 2 ? 'solo' : 'tutti', false)!;
      for (const n of arrange(p, { ...DEFAULT_MIX, dynamics: true }, 'both', true)) expect(n.force ?? 0).toBeGreaterThanOrEqual(-9);
    }
  });
});
