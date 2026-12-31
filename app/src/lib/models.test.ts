import { describe, expect, it } from 'vitest';
import type { Key } from './keys';
import { FAMILY_IDS, MODELS, checkModel, familyOf, groupsOf, keyFor, mayBeChromatic, modelQuestion, modelRound, nextModel, overBass, type ModelId, type ModelQuestion } from './models';

const KEYS = Array.from({ length: 24 }, (_, i): Key => ({ pc: i % 12, minor: i > 11 }));
const C = KEYS[0];
/** every model in every key it has, plain and chromatic */
const all = () => MODELS.flatMap((m) => [false, true].filter((x) => !x || mayBeChromatic(m)).flatMap((x) => KEYS.filter((k) => keyFor(m, k, x).minor === k.minor).map((k) => [m, k, x] as const)));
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
      monte: '1 3 4 14 5 1 4 5 1', parallel: '1 5 6 3 4 1 4 5 1', parallelSus: '1 5 6 3 4 1 4 5 1',
      fifthsUp: '1 5 2 6 3 4 5 1', risingFifths: '1 4 2 5 3 6 4 5 1', carousel: '1 3 14 15 6 1 2 3 4 5 1', octaveUp: '1 2 3 4 5 6 7 1 4 5 1', octaveDown: '1 7 6 5 4 3 2 1 4 5 1',
      lament: '1 17 7 16 6 5 1', thirds6: '1 4 2 3 1 2 7 1 4 5 1', thirds9: '1 6 7 5 6 4 5 3 4 5 1', fourths6: '1 5 2 4 1 3 7 2 5 1', scale: '1 2 3 5 6 7 1 4 5 1',
    });
    const chromatic = Object.fromEntries(MODELS.filter(mayBeChromatic).map((m) => [m, modelQuestion(m, C, [], true).bass.join(' ')]));
    expect(chromatic).toEqual({ fifths65: '1 14 5 3 4 12 3 11 2 5 1', fifths2: '1 7 27 6 4 5 1', fifthsUp: '1 5 2 6 3 4 5 1' });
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
    for (const [m, k, x] of all()) {
      const s = slices(modelQuestion(m, k, [], x));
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
    for (const [m, k, x] of all().filter(([, k]) => !k.pc)) {
      const s = slices(modelQuestion(m, k, [], x));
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
    expect(checkModel(q, { model: 'parallel', bass: q.bass }, { bass: true }).all).toBe(true);
    const wrong = { model: 'parallel' as const, bass: q.bass.map((d, i) => (i === 3 ? 7 : d)) };
    expect(checkModel(q, wrong, { bass: true }).all).toBe(false);
    expect(checkModel(q, wrong, { bass: false }).all).toBe(true);
    expect(checkModel(q, wrong, { bass: true }).bass.filter((x) => !x).length).toBe(1);
  });
  it('asks what the bass does, every way about equally often', () => {
    const r = modelRound({ models: [...MODELS], family: true, bass: false, tempo: 'slow' }, 'both', true, Math.random, 40);
    for (const f of FAMILY_IDS) expect(r.filter((q) => familyOf(q.model) === f).length).toBe(10);
    expect(new Set(MODELS.map(familyOf)).size).toBe(4);
    const q = modelQuestion('parallel', C), s = { bass: false, family: true };
    expect(checkModel(q, { model: null, family: 'falling', bass: [] }, s).all).toBe(true);
    expect(checkModel(q, { model: null, family: 'down', bass: [] }, s).all).toBe(false);
    // the right way of the bass, another model
    expect(checkModel(q, { model: 'fifths7', family: 'falling', bass: [] }, { bass: false })).toMatchObject({ family: true, model: false, all: false });
  });
  it('asks whether a model is chromatic', () => {
    const r = modelRound({ models: ['fifths65', 'fauxbourdon'], chromatic: true, bass: false, tempo: 'slow' }, 'minor', true, Math.random, 200), x = r.filter((q) => q.chromatic);
    expect(x.length).toBeGreaterThan(25);
    expect(x.every((q) => q.model === 'fifths65' && !q.key.minor)).toBe(true);
    expect(checkModel(x[0], { model: 'fifths65', bass: [] }, { bass: false }).all).toBe(false);
    expect(checkModel(x[0], { model: 'fifths65', chromatic: true, bass: [] }, { bass: false }).all).toBe(true);
  });
  it('suggests the next model', () => {
    expect(nextModel(['fifths7', 'parallel', 'fauxbourdon'])).toBe('up56');
    expect(nextModel([...MODELS])).toBeUndefined();
  });
  it('every model has one family and one name, and both are judged apart from the variant', () => {
    expect(FAMILY_IDS.flatMap((f) => groupsOf(f).flatMap(([, m]) => m)).sort()).toEqual([...MODELS].sort());
    const q = modelQuestion('parallel', { pc: 0, minor: false }), given = (model: ModelId) => checkModel(q, { model, bass: [] }, { bass: false });
    expect(given('parallelSus')).toMatchObject({ family: true, group: true, model: false, all: false });
    expect(given('thirds6')).toMatchObject({ family: true, group: false });
    expect(given('fauxbourdon')).toMatchObject({ family: false, group: false });
    expect(given('parallel').all).toBe(true);
  });
});
