import { describe, expect, it } from 'vitest';
import { MODELS, modelQuestion, spelled } from './models';
import { DEFAULT_PHRASES, makePhrase } from './phrases';
import { alteration, dissonances, figures, layout, pieces, signature } from './score';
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
    for (const m of MODELS) for (let pc = 0; pc < 12; pc++) for (const minor of m === 'monte' ? [false] : [true, false])
      for (const n of modelQuestion(m, { pc, minor }).lines) expect(Math.abs(alteration({ l: n.l, m: n.midi })), `${m} ${pc} ${minor}`).toBeLessThanOrEqual(2);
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
});
