import { describe, expect, it } from 'vitest';
import type { Key } from './keys';
import { MODELS, checkModel, modelQuestion, modelRound, nextModel, overBass, type ModelQuestion } from './models';

const KEYS = Array.from({ length: 24 }, (_, i): Key => ({ pc: i % 12, minor: i > 11 }));
const C = KEYS[0], c = KEYS[12];
const end = (q: ModelQuestion) => Math.max(...q.lines.map((n) => n.start + n.dur));
/** the notes sounding at every change, bass first */
function slices(q: ModelQuestion) {
  const times = [...new Set(q.lines.map((n) => n.start))].sort((a, b) => a - b);
  return times.map((t) => (['bass', 'tenor', 'alto', 'top'] as const)
    .map((r) => q.lines.find((n) => n.role === r && n.start <= t && n.start + n.dur > t)?.midi)
    .filter((m) => m !== undefined));
}

describe('models', () => {
  it('have the bass lines they are known by', () => {
    const bass = Object.fromEntries(MODELS.map((m) => [m, modelQuestion(m, C).bass.join(' ')]));
    expect(bass).toEqual({
      fifths7: '1 4 7 3 6 2 5 1', fifths65: '1 6 7 5 6 4 5 1', fifths2: '1 7 6 5 4 3 4 5 1',
      fauxbourdon: '1 7 6 5 4 3 4 5 1', down76: '1 7 6 5 4 3 4 5 1', up56: '1 2 3 4 5 6 4 5 1',
      monte: '1 3 4 4.5 5 1 4 5 1', parallel: '1 5 6 3 4 1 4 5 1', parallelSus: '1 5 6 3 4 1 4 5 1',
    });
  });
  it('have the intervals over the bass that name them', () => {
    const over = (m: typeof MODELS[number]) => slices(modelQuestion(m, C)).map(([b, ...u]) => u.map((x) => (x - b) % 12));
    for (const u of over('fauxbourdon').slice(1, 6)) expect(u.some((x) => x === 8 || x === 9)).toBe(true);
    for (const u of over('fifths7').slice(1, 7)) expect(u.some((x) => x === 10 || x === 11)).toBe(true);
    // 7-6: from the second bass note on, sevenths and sixths in turn
    over('down76').slice(2, 12).forEach((u, i) => expect(u.some((x) => (i % 2 ? [8, 9] : [10, 11]).includes(x))).toBe(true));
    // 2-chords: a second over the bass, then a sixth
    over('fifths2').slice(1, 11).forEach((u, i) => expect(u.some((x) => (i % 2 ? [8, 9] : [1, 2]).includes(x))).toBe(true));
  });
  it('voices do not cross, move in parallel fifths or octaves, or leave their range', () => {
    for (const m of MODELS) for (const k of m === 'monte' ? KEYS.slice(0, 12) : KEYS) {
      const s = slices(modelQuestion(m, k));
      s.forEach((v, i) => {
        expect([...v].sort((a, b) => a - b), `${m} ${i}`).toEqual(v);
        expect(v[0]).toBeGreaterThanOrEqual(36);
        expect(v.at(-1)).toBeLessThanOrEqual(84);
        if (!i) return;
        const p = s[i - 1];
        for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) if (v[a] !== p[a] && v[b] !== p[b]) {
          const now = (v[b] - v[a]) % 12;
          if (now === 0 || now === 7) expect((p[b] - p[a]) % 12, `${m} ${i} voices ${a} ${b}`).not.toBe(now);
        }
      });
    }
  });
  it('end with a leading note and the tonic, in minor too', () => {
    for (const m of MODELS) for (const k of [C, ...(m === 'monte' ? [] : [c])]) {
      const s = slices(modelQuestion(m, k));
      expect(s.at(-2)!.map((x) => x % 12)).toContain(11);
      expect(s.at(-1)![0] % 12).toBe(0);
    }
  });
  it('gives what sounds over one bass note', () => {
    const q = modelQuestion('down76', C);
    const x = overBass(q, 1);
    expect(Math.min(...x.map((n) => n.start))).toBe(0);
    expect(Math.max(...x.map((n) => n.start + n.dur))).toBe(1);
    expect(x.filter((n) => n.role === 'top').length).toBe(2);
    expect(end({ ...q, lines: overBass(q, 0) })).toBe(1);
  });
});

describe('a round of models', () => {
  it('asks every chosen model and keeps the Monte in major', () => {
    const r = modelRound({ models: ['monte', 'up56'], bass: true, tempo: 'medium' }, 'minor', true);
    expect(r.filter((q) => q.model === 'monte').length).toBe(5);
    for (const q of r) expect(q.key.minor).toBe(q.model !== 'monte');
  });
  it('checks name and bass', () => {
    const q = modelQuestion('parallel', C);
    expect(checkModel(q, { model: 'parallel', bass: q.bass }, true).all).toBe(true);
    const wrong = { model: 'parallel' as const, bass: q.bass.map((d, i) => (i === 3 ? 7 : d)) };
    expect(checkModel(q, wrong, true).all).toBe(false);
    expect(checkModel(q, wrong, false).all).toBe(true);
    expect(checkModel(q, wrong, true).bass.filter((x) => !x).length).toBe(1);
  });
  it('suggests the next model', () => {
    expect(nextModel(['fifths7', 'parallel', 'fauxbourdon'])).toBe('up56');
    expect(nextModel([...MODELS])).toBeUndefined();
  });
});
