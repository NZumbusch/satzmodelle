import { describe, expect, it } from 'vitest';
import { DEFAULT_DEGREES, check, earliest, makeRound, noteDegree, type Answer, type DegreeSettings, type Question } from './degrees';
import { DRILL, PLAIN, drillModels, drillRound, drillSetup, kindOf } from './drills';
import { DEFAULT_LEVELS, setupFor, type Drill, type HearingSetup } from './levels';
import { CAUSES, judgeProgression, judgeWhere, whyOf } from './mistakes';
import { DEFAULT_MIX } from './mix';
import { DEFAULT_MODELS } from './models';
import { DEFAULT_PHRASES, relatedKey } from './phrases';
import { better, mainCause, plan, standings } from './plan';
import { tally, type HearingRound } from './rounds';
import { partner, tunedNeed, tunedRound, tunesOf } from './tune';
import { whereRound } from './where';

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const own: HearingSetup = { degrees: DEFAULT_DEGREES, models: DEFAULT_MODELS, phrases: { ...DEFAULT_PHRASES, tempo: 'medium' }, mix: DEFAULT_MIX };
const hard: DegreeSettings = { ...setupFor('progression', 'hard', own).degrees };
const asked = makeRound(hard, random(3), 20), away = asked.filter((q) => q.target && !q.also), home = asked.filter((q) => !q.target && !q.also);
const right = (q: Question): Answer => ({ degrees: q.accepted.map(([d]) => d), target: q.target });
const bass = (q: Question, i: number) => q.phrase!.harmonies[i].voices[0];
const failed = (q: Question, a: Answer) => judgeProgression(q, a, true, true).why.filter((x) => !x.ok).map((x) => x.id);

describe('why an answer was wrong', () => {
  it('finds nothing in a right answer', () => {
    for (const q of asked) expect(failed(q, right(q))).toEqual([]);
  });
  it('right notes counted on in the old key are one mistake, not several', () => {
    expect(away.length).toBeGreaterThan(5);
    for (const q of away) for (const target of [0, q.target]) {
      const a = { degrees: q.accepted.map(([d], i) => (i >= q.newFrom! ? noteDegree(q.phrase!.key, bass(q, i)) : d)), target }, j = judgeProgression(q, a, true, true);
      expect(check(q, a, true).all).toBe(false);
      expect(failed(q, a)).toEqual(['oldkey']);
      expect(j.counts).toEqual(q.accepted.map((_, i) => i < q.newFrom!));
      expect(j.said).toMatchObject({ id: 'oldkey', at: q.newFrom, to: q.accepted.slice(q.newFrom).map(([d]) => d) });
      // the note that tells it does not belong to the old key
      if (j.said!.sign) expect(j.said!.sign.at).toBeGreaterThanOrEqual(q.newFrom!);
    }
  });
  it('tells a missed modulation, a wrong goal and one that is not there', () => {
    for (const q of away) {
      expect(failed(q, { ...right(q), target: 0 })).toEqual(['missed']);
      const other = q.target === 5 ? 4 : 5, minor = (t: number) => relatedKey(q.phrase!.key, t - 1).minor;
      expect(failed(q, { ...right(q), target: other })).toEqual([minor(other) === minor(q.target) ? 'wronggoal' : 'quality']);
    }
    for (const q of home) expect(failed(q, { ...right(q), target: 5 })).toContain('staying');
  });
  it('sees a line that is right but shifted, and a lost accidental', () => {
    const up = (d: number) => (d % 10) % 7 + 1;
    const q = makeRound({ ...hard, modulation: false, leaps: false, length: 5 }, random(8), 1)[0], a = { degrees: q.accepted.map(([d]) => up(d)), target: null };
    const j = judgeProgression(q, a, false, false);
    expect(j.why.filter((x) => !x.ok).map((x) => x.id)).toEqual(['shifted']);
    expect(j.said).toMatchObject({ at: 0, by: 1 });
    const x = home.find((y) => y.accepted.some(([d]) => d > 10))!, i = x.accepted.findIndex(([d]) => d > 10), b = right(x);
    b.degrees[i] = x.accepted[i][0] % 10;
    expect(failed(x, b)).toEqual(['sign']);
  });
  it('sees another note of the chord in the place of the bass', () => {
    const q = makeRound({ ...hard, modulation: false, leaps: false, sevenths: false }, random(5), 20).find((x) => x.chordDegrees!.some((c) => c.shape === 'sixth'))!, i = q.chordDegrees!.findIndex((c) => c.shape === 'sixth');
    const a = right(q);
    a.degrees[i] = q.chordDegrees![i].degrees[0];
    expect(judgeProgression(q, a, false, false).why.filter((x) => !x.ok)).toEqual([{ id: 'chordtone', ok: false, given: `${q.accepted[i][0]}>${a.degrees[i]}` }]);
  });
  it('does the same where a passage stops', () => {
    const list = whereRound({ ...DEFAULT_PHRASES, form: 'solo' }, 'both', random(4), 12), gone = list.filter((q) => q.away && !q.also);
    expect(gone.length).toBeGreaterThan(2);
    for (const q of gone) {
      const d = noteDegree(q.phrase.key, q.phrase.harmonies[q.stop].voices[0]);
      const j = judgeWhere(q, { degree: d % 10, target: 0 }, true, false);
      expect(j.why.filter((x) => !x.ok).map((x) => x.id)).toEqual(['oldkey']);
      expect(j.counts).toEqual([false]);
      expect(judgeWhere(q, { degree: q.degree, target: q.target }, true, false).why.every((x) => x.ok)).toBe(true);
    }
  });
});

let n = 0;
const round = (kind: HearingRound['kind'], day: number, over: Partial<HearingRound> = {}): HearingRound => {
  const at = `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
  return { id: `r${n++}`, kind, level: 'medium', startedAt: at, endedAt: at, updatedAt: at, of: 10, n: 10, ok: 5, items: [], ...over };
};
const times = <T>(k: number, x: T): T[] => Array(k).fill(x);

describe('what to practise next', () => {
  it('reads causes from rounds that were stored before', () => {
    const goal = round('goal', 1, { items: tally([...times(3, { id: 'major-2', ok: false, given: 'home' }), { id: 'major-2', ok: false, given: 'major-6' }, { id: 'major-5', ok: false, given: 'major-6' }, ...times(2, { id: 'home', ok: true })]) });
    expect(Object.fromEntries(whyOf(goal).map((x) => [x.id, [x.ok, x.n]]))).toEqual({ missed: [2, 5], wronggoal: [1, 2], quality: [1, 2], staying: [2, 2] });
    const model = round('model', 1, { items: tally([...times(2, { id: 'monte', ok: false, given: 'up56' }), { id: 'monte', ok: false, given: 'fifths7' }, { id: 'thirds6', ok: false, given: 'fifths7' }, { id: 'up56', ok: true }]) });
    expect(Object.fromEntries(whyOf(model).map((x) => [x.id, [x.ok, x.n]]))).toEqual({ way: [4, 5], name: [3, 4], variant: [1, 3] });
  });
  it('puts what goes wrong most first, once, and knows what was confused', () => {
    const list = [round('progression', 2, { why: tally([...times(3, { id: 'oldkey', ok: false, given: 'major-2>home' }), { id: 'oldkey', ok: true }, ...times(9, { id: 'chordtone', ok: true })]) }),
      round('bass', 1, { items: tally([...times(4, { id: 4, ok: false, given: 6 }), ...times(4, { id: 4, ok: true })]) })];
    const p = plan(list);
    expect(p.map((x) => x.drill.id)).toEqual(['oldkey', '4']);
    expect(p[0]).toMatchObject({ wrong: 3, n: 4, drill: { kind: 'progression', pairs: [['major-2', 'home']] } });
    expect(p[1].drill.pairs).toEqual([['4', '6']]);
    expect(mainCause(list[0])!.drill.id).toBe('oldkey');
    expect(mainCause(round('bass', 1))).toBe(null);
  });
  it('sees what has become better, and leaves rounds on one mistake out of the standing', () => {
    const why = (ok: number, bad: number) => tally([...times(ok, { id: 'missed', ok: true }), ...times(bad, { id: 'missed', ok: false })]);
    const list = [round('progression', 1, { why: why(1, 4) }), round('progression', 2, { why: why(5, 0), ok: 9 }), round('progression', 3, { why: why(1, 0), ok: 1, drill: 'missed' })];
    expect(better(list)).toMatchObject([{ id: 'missed' }]);
    expect(standings(list)).toMatchObject([{ kind: 'progression', share: 0.7, state: 'shaky', trend: null }]);
  });
});

describe('rounds on one mistake', () => {
  const build = (d: Drill) => drillSetup(d, DEFAULT_LEVELS, own);
  const D = (id: string, kind: Drill['kind'], pairs: Drill['pairs'] = [], level: Drill['level'] = 'hard'): Drill => ({ id, kind, level, pairs });
  it('counting in the new key: first told, then heard, with others that stay', () => {
    const { kind, setup } = build(D('oldkey', 'progression', [['major-2', 'home']])), list = drillRound(setup.drill!, setup.degrees, random(2));
    expect(kind).toBe('progression');
    expect(list.map((q) => !!q.told)).toEqual([...times(PLAIN, true), ...times(PLAIN, false)]);
    expect(list.slice(0, PLAIN).every((q) => q.target > 0)).toBe(true);
    expect(list.slice(PLAIN).filter((q) => !q.target).length).toBe(1);
    expect(list.every((q) => !q.key.minor)).toBe(true);
    expect(list.filter((q) => q.target === 2).length).toBeGreaterThan(2);
  });
  it('a missed modulation: half stay, half leave; confused goals only among themselves', () => {
    const a = build(D('missed', 'where')), one = drillRound(a.setup.drill!, a.setup.degrees, random(1));
    expect(a.kind).toBe('goal');
    expect(one.filter((q) => q.target).length).toBe(DRILL / 2);
    const b = build(D('wronggoal', 'goal', [['major-2', 'major-6']])), two = drillRound(b.setup.drill!, b.setup.degrees, random(1));
    expect(new Set(two.map((q) => q.target))).toEqual(new Set([0, 2, 6]));
  });
  it('contains what went wrong', () => {
    for (let s = 0; s < 4; s++) {
      const sign = build(D('sign', 'progression', [['14', '4']])), tone = build(D('chordtone', 'progression', [], 'easy')), deg = build(D('4', 'progression', [['4', '6']]));
      expect(drillRound(sign.setup.drill!, sign.setup.degrees, random(s)).filter((q) => q.accepted.some(([d]) => d > 10)).length).toBeGreaterThanOrEqual(6);
      expect(drillRound(tone.setup.drill!, tone.setup.degrees, random(s)).filter((q) => q.chordDegrees!.some((c) => c.shape !== 'root')).length).toBeGreaterThanOrEqual(7);
      expect(drillRound(deg.setup.drill!, deg.setup.degrees, random(s)).filter((q) => q.accepted.some(([d]) => d === 4)).length).toBeGreaterThanOrEqual(6);
    }
    const chord = build(D('related', 'chord', [['4', '2']])), list = drillRound(chord.setup.drill!, chord.setup.degrees, random(1));
    expect(new Set(list.map((q) => q.accepted[0][0]))).toEqual(new Set([2, 4]));
  });
  it('Satzmodelle: only those that are confused', () => {
    const ids = (d: Drill) => new Set(drillModels(build(d).setup, random(3)).map((x) => x.model));
    expect(ids(D('name', 'speed', [['fifths7', 'thirds6']]))).toEqual(new Set(['fifths7', 'thirds6']));
    expect([...ids(D('variant', 'model', [['monte', 'up56']]))].every((m) => ['up56', 'monte'].includes(m))).toBe(true);
    expect(build(D('way', 'model', [['down', 'falling']])).setup.models).toMatchObject({ family: true });
  });
  it('has an exercise and a level for every cause', () => {
    for (const id of CAUSES) for (const level of ['easy', 'expert', 'own'] as const) {
      const d = D(id, 'progression', [], level), { kind, setup } = build(d);
      expect(kind).toBe(kindOf(d));
      if (['bass', 'chord', 'progression', 'goal'].includes(kind)) expect(drillRound(d, setup.degrees, random(1)).length).toBe(DRILL);
      else if (kind === 'model') expect(drillModels(setup, random(1)).length).toBe(DRILL);
    }
  });
});

describe('ordinary rounds lean towards the mistakes', () => {
  const why = (id: string, ok: number, bad: number, given?: string) => tally([...times(ok, { id, ok: true }), ...times(bad, { id, ok: false, given })]);
  const missed = [round('goal', 1, { items: tally([...times(4, { id: 'major-2', ok: false, given: 'home' }), { id: 'major-2', ok: true }]) })];
  it('what one exercise shows counts in the others', () => {
    for (const kind of ['progression', 'where', 'goal'] as const) { const need = tunedNeed(missed, kind); expect(need.away).toBeGreaterThan(3); expect(need['major-2']).toBeGreaterThan(3); }
    const model = [round('model', 1, { items: tally([...times(4, { id: 'monte', ok: false, given: 'fifths7' }), { id: 'monte', ok: true }]) })];
    expect(tunedNeed(model, 'speed', true)).toMatchObject({ up: expect.any(Number), falling: expect.any(Number) });
    expect(tunedNeed([], 'where')).toEqual({});
  });
  it('a partner begins in the same key and differs in what was missed', () => {
    for (const q of asked.slice(0, 8)) {
      const p = partner(q, { id: 'missed', share: 0.5, pairs: [['major-2', 'home']] }, hard, random(1));
      expect(p.phrase!.key).toEqual(q.phrase!.key);
      expect(!!p.target).toBe(!q.target);
    }
    const two = progressionTo(2), p = partner(two, { id: 'wronggoal', share: 0.5, pairs: [['major-2', 'major-6']] }, hard, random(1));
    expect(p.target).not.toBe(2);
    expect(p.target).toBeGreaterThan(0);
  });
  it('is easier while it goes wrong often, harder when it hardly does', () => {
    const s = setupFor('progression', 'expert', own).degrees, q = home[0], at = (share: number) => partner(q, { id: 'chordtone', share, pairs: [] }, { ...s, length: 5 }, random(2));
    expect(at(0.3).accepted.length).toBe(6);
    expect(at(0.8).accepted.length).toBe(5);
  });
  it('changes some questions only, and nothing the level does not have', () => {
    const list = [round('progression', 1, { why: [...why('oldkey', 1, 4, 'major-2>home'), ...why('sign', 1, 4), ...why('chordtone', 1, 4)] })];
    expect(tunesOf(list, hard).length).toBe(2);
    const easy = setupFor('progression', 'easy', own).degrees;
    expect(tunesOf(list, easy)).toEqual([]);
    expect(tunedRound(easy, list, random(1)).every((q) => !q.target && q.accepted.length === easy.length)).toBe(true);
    for (let i = 0; i < 4; i++) {
      const l = tunedRound(hard, list, random(i)), gone = l.filter((q) => q.target).length;
      expect(l.length).toBe(10);
      expect(gone).toBeGreaterThanOrEqual(3);
      expect(gone).toBeLessThanOrEqual(9);
    }
  });
});
function progressionTo(target: number) { return makeRound({ ...hard, mode: 'major' }, random(6), 40).find((q) => q.target === target)!; }

describe('the place of the new key', () => {
  it('names a chord counted in the old key too long, and one counted in the new key too early', () => {
    let late = 0, early = 0;
    for (const q of makeRound({ ...hard, leaps: false, length: 6 }, random(12), 60).filter((y) => y.newFrom !== undefined)) {
      const at = q.newFrom!, bass = q.phrase!.harmonies.map((h) => h.voices[0]), degrees = q.accepted.map(([d]) => d);
      const old = noteDegree(q.phrase!.key, bass[at]);
      if (old < 10 && old !== degrees[at]) {
        const j = judgeProgression(q, { degrees: degrees.map((d, i) => (i === at ? old : d)), target: q.target, from: at + 1 }, true, false);
        expect(j.said).toMatchObject({ id: 'oldkey', from: [old], to: [degrees[at]] });
        expect(j.counts[at]).toBe(false);
        late++;
      }
      const first = earliest(q), to = relatedKey(q.phrase!.key, q.target - 1);
      if (first > 1) {
        const j = judgeProgression(q, { degrees: degrees.map((d, i) => (i >= first - 1 ? noteDegree(to, bass[i]) % 10 : d)), target: q.target, from: first - 1 }, true, false);
        expect(j.said?.id).toBe('early');
        early++;
      }
    }
    expect(Math.min(late, early)).toBeGreaterThan(3);
  });
});

describe('three keys', () => {
  it('each change is judged by itself, the second one only where the first was found', () => {
    const list = makeRound({ ...hard, length: 8 }, random(21), 80).filter((q) => q.second);
    expect(list.length).toBeGreaterThan(10);
    for (const q of list) {
      const a: Answer = { degrees: q.accepted.map(([d]) => d), target: q.target, from: q.newFrom, second: { target: q.second!.target, from: q.second!.newFrom } }, judge = (x: Answer) => judgeProgression(q, x, true, true);
      expect(judge(a).why.every((x) => x.ok)).toBe(true);
      expect(judge(a).said).toBeUndefined();
      const one = relatedKey(q.phrase!.key, q.target - 1), two = relatedKey(q.phrase!.key, q.second!.target - 1);
      expect(judge({ ...a, second: null }).said).toMatchObject({ id: 'missed', keys: [one, two] });
      expect(judge({ ...a, target: 0, from: null, second: null }).said).toMatchObject({ id: 'missed', at: q.newFrom });
      const bass = q.phrase!.harmonies.map((h) => h.voices[0]), old = a.degrees.map((d, i) => (i >= q.second!.newFrom ? noteDegree(one, bass[i]) : d));
      if (old.slice(q.second!.newFrom).every((d, i) => d !== a.degrees[q.second!.newFrom + i])) expect(judge({ ...a, degrees: old, second: null }).said).toMatchObject({ id: 'oldkey', at: q.second!.newFrom, keys: [one, two] });
    }
    const single = makeRound({ ...hard, length: 8 }, random(21), 80).find((q) => q.target && !q.second && q.newFrom! < 7 && !q.also)!;
    const j = judgeProgression(single, { degrees: single.accepted.map(([d]) => d), target: single.target, from: single.newFrom, second: { target: 1, from: 7 } }, true, true);
    expect(j.said?.id).toBe('one');
  });
});
