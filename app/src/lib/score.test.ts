import { describe, expect, it } from 'vitest';
import { MODELS, keyFor, modelQuestion, spelled } from './models';
import { DEFAULT_PHRASES, barLines, excerpt, makePhrase } from './phrases';
import { alteration, dissonances, figures, layout, pieces, rests, signature, written } from './score';
import { DEFAULT_MIX, arrange } from './mix';
import { SEQUENCES } from './sequences';

const starts = (q: ReturnType<typeof modelQuestion>) => [...new Set(q.lines.map((n) => n.start))].sort((a, b) => a - b);
const C = { pc: 0, minor: false };

describe('score', () => {
  it('signatures in their usual order', () => {
    const names = (pc: number, minor: boolean) => signature(spelled({ pc, minor })).map((x) => 'cdefgah'[x.letter] + x.alter).join(' ');
    expect(names(9, false)).toBe('f1 c1 g1');
    expect(names(0, true)).toBe('h-1 e-1 a-1');
    expect(names(0, false)).toBe('');
    for (let pc = 0; pc < 12; pc++) for (const minor of [true, false]) expect(signature(spelled({ pc, minor })).length).toBeLessThanOrEqual(6);
  });
  it('letters and midi numbers of the models agree', () => {
    for (const m of MODELS) for (let pc = 0; pc < 12; pc++) for (const minor of [true, false]) for (const x of [true, false]) if (keyFor(m, { pc, minor }, x).minor === minor)
      for (const n of modelQuestion(m, { pc, minor }, [], x).lines) expect(Math.abs(alteration({ l: n.l, m: n.midi })), `${m} ${pc} ${minor}`).toBeLessThanOrEqual(2);
  });
  it('figures of the models', () => {
    const f = (m: (typeof MODELS)[number], key = C) => { const q = modelQuestion(m, key); return figures(q.lines, starts(q), spelled(key)).map((x) => x.join('/')); };
    expect(f('fifths7').slice(0, 4)).toEqual(['', '7', '7', '7']);
    expect(f('down76').slice(2, 6)).toEqual(['7', '6', '7', '6']);
    expect(f('up56').slice(0, 4)).toEqual(['', '6', '', '6'].map((x, i) => (i ? x : '')));
    expect(f('fifths65').slice(1, 4)).toEqual(['6/5', '', '6/5']);
    expect(f('fifths2')[1]).toMatch(/2$/);
    expect(f('fifths7', { pc: 0, minor: true }).at(-2)).toBe('7/♮');
  });
  it('spells the applied dominants of the Monte: a lowered seventh above, a leading note in the bass', () => {
    const q = modelQuestion('monte', { pc: 5, minor: false }), alters = (role: string) => q.lines.filter((n) => n.role === role).map((n) => 'cdefgah'[n.l % 7] + alteration({ l: n.l, m: n.midi }));
    expect(alters('alto')).toContain('e-1');
    expect(alters('bass')).toContain('h0');
    expect(q.lines.map((n) => 'cdefgah'[n.l % 7] + alteration({ l: n.l, m: n.midi }))).not.toContain('d1');
  });
  it('says once where all play in unison', () => {
    const tones = [48, 55, 48].flatMap((m, t) => (['bass', 'alto', 'top'] as const).map((role, i) => ({ midi: m + 12 * i, l: (t % 2 ? 32 : 28) + 7 * i, start: t, dur: 1, role })));
    expect(figures(tones, [0, 1, 2], spelled(C))).toEqual([['unis.'], [], []]);
  });
  it('writes silences as crotchets on the beat and quavers off it', () => {
    const note = (start: number, dur: number) => ({ midi: 48, l: 28, start, dur, role: 'bass' as const });
    expect(rests([note(0, 0.25), note(1.5, 0.5), note(2.25, 1)], 3.25).map((x) => [x.start, x.dur])).toEqual([[0.25, 0.25], [0.5, 0.5], [1, 0.5], [2, 0.25]]);
  });
  it('accidentals do not touch the notes beside them', () => {
    const l = (role: 'bass' | 'tenor' | 'alto' | 'top', midi: number, letter: number) => ({ midi, l: letter, start: 0, dur: 1, role });
    const [s] = layout([l('bass', 45, 26), l('tenor', 60, 35), l('alto', 63, 36), l('top', 65, 38)], [0], spelled({ pc: 5, minor: false }), 400);
    const heads = s.signs.filter((g) => g.glyph === 'half').map((g) => g.x), sharp = s.signs.find((g) => g.glyph === 'sharp')!;
    expect(sharp.x + 8).toBeLessThanOrEqual(Math.min(...heads));
  });
  it('writes triplets as three evenly spaced notes under one beam', () => {
    const at = (role: 'bass' | 'top', midi: number, letter: number, start: number, dur: number) => ({ role, midi, l: letter, start, dur });
    const [s] = layout([at('bass', 48, 28, 0, 0.25), at('bass', 48, 28, 0.25, 0.25), ...[0, 1, 2].map((i) => at('top', 72, 42, i / 6, 1 / 6))], [0], spelled({ pc: 0, minor: false }), 400);
    expect(s.texts.map((t) => t.text)).toEqual(['3']);
    const x = s.signs.filter((g) => g.glyph === 'black' && g.y < s.height / 2).map((g) => g.x);
    expect(x).toHaveLength(3);
    expect(Math.abs(x[2] - 2 * x[1] + x[0])).toBeLessThan(3);
  });
  it('gives demisemiquavers a third beam', () => {
    const top = [0.375, 0.0625, 0.0625].map((dur, i) => ({ role: 'top' as const, midi: 72, l: 42, start: [0, 0.375, 0.4375][i], dur }));
    const [s] = layout([{ role: 'bass', midi: 48, l: 28, start: 0, dur: 0.5 }, ...top], [0], spelled({ pc: 0, minor: false }), 400);
    expect(s.lines.filter((x) => x.w === 4)).toHaveLength(3);
  });
  it('marks prepared sevenths and the bass of a 4/2 chord', () => {
    const at = (m: (typeof MODELS)[number], t: number) => {
      const now = modelQuestion(m, C).lines.filter((n) => n.start <= t && n.start + n.dur > t);
      return dissonances(now.find((n) => n.role === 'bass')!, now.filter((n) => n.role !== 'bass')).map((n) => n.role);
    };
    expect(at('fifths7', 0)).toEqual([]);
    expect(at('fifths7', 1).length).toBe(1);
    expect(at('fauxbourdon', 1)).toEqual([]);
    expect(at('fifths2', 0.5)).toEqual(['bass']);
  });
  it('cuts and ties notes without losing length, and draws every phrase', () => {
    for (const [i, id] of SEQUENCES.entries()) for (const decoration of ['none', 'both'] as const) {
      const p = makePhrase({ ...DEFAULT_PHRASES, models: [id], decoration }, 'tutti', id === 'lament' || i % 2 === 0, Math.random, id);
      if (!p) continue;
      const times = p.harmonies.map((h) => h.at), all = pieces(p.lines, times), sum = (l: { dur: number }[]) => l.reduce((n, x) => n + x.dur, 0);
      expect(sum(all)).toBeCloseTo(sum(p.lines));
      for (const room of [300, 580]) {
        const systems = layout(p.lines, times, p.key, room);
        expect(systems.flatMap((s) => s.spots.map((x) => x.i))).toEqual(times.map((_, k) => k));
        expect(systems.flatMap((s) => s.signs.filter((g) => ['whole', 'half', 'black'].includes(g.glyph))).length).toBe(all.length);
        for (const s of systems) { expect(s.width).toBeLessThanOrEqual(room + 1); expect(JSON.stringify(s)).not.toMatch(/null|NaN/); }
      }
    }
  });
  it('writes a trill as one note with a sign, however it is played', () => {
    let trills = 0;
    for (let i = 0; i < 80; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, i % 2 ? 'solo' : 'tutti', i % 3 === 0)!, tops = (l: typeof p.lines) => l.filter((n) => n.role === 'top').sort((a, b) => a.start - b.start).map((n) => [n.midi, n.l, +n.start.toFixed(4), +n.dur.toFixed(4), n.trill]);
      const played = arrange(p, DEFAULT_MIX, 'both', false), copy = JSON.stringify(played), own = p.lines.filter((n) => n.trill !== undefined).length;
      expect(tops(written(played))).toEqual(tops(p.lines));
      layout(played, p.harmonies.map((h) => h.at), p.key, 600);
      expect(JSON.stringify(played)).toBe(copy);
      const signs = layout(played, p.harmonies.map((h) => h.at), p.key, 600).flatMap((x) => x.texts).filter((x) => x.trill).length;
      expect(signs).toBe(own);
      trills += own;
    }
    expect(trills).toBeGreaterThan(5);
  });
  it('has bar lines clear of the notes, and room for two heads side by side', () => {
    let lines = 0;
    for (let i = 0; i < 40; i++) {
      const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both' }, i % 2 ? 'solo' : 'tutti', false)!, n = 4;
      const h = p.harmonies.slice(0, n), notes = excerpt(p, 0, n, true);
      for (const s of layout(notes, h.map((x) => x.at), p.key, 340, undefined, true, 0, barLines(p, 0))) {
        const heads = s.signs.filter((g) => ['black', 'half', 'whole'].includes(g.glyph));
        for (const l of s.lines.filter((x) => x.w === 1 && x.x1 === x.x2 && x.y2 - x.y1 > 90 && x.x1 > 1 && s.lines.some((y) => y.y1 === x.y1 && y.y2 === y.y1 && y.x1 === 1) && x.x1 < s.width - 1)) {
          if (!s.lines.some((y) => y.x1 === 1 && y.x2 === 1 && y.y1 === l.y1 && y.y2 === l.y2)) continue;
          lines++;
          for (const g of heads) expect(g.x > l.x1 + 4 || g.x + 9.4 < l.x1 + 1).toBe(true);
        }
      }
    }
    expect(lines).toBeGreaterThan(20);
  });
});
