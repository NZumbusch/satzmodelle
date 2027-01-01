// Why an answer was wrong, not only that it was: a modulation that was missed although every note was right is another
// problem than a wrong note. Every exercise says what it can tell from the solution; the causes are the same everywhere (pure, tested).
import { RAISED, check, earliest, marksOf, measured, partsOf, noteDegree, type Answer, type Question } from './degrees';
import type { HearingKind } from './levels';
import { FAMILY_IDS, familyOf, groupOf, type ModelId } from './models';
import { goalId, noteName, relatedKey, type Harmony } from './phrases';
import { tally, type HearingRound, type RoundItem } from './rounds';
import { NATURAL, pitch, type SpelledKey } from './sequences';
import { readingOf, type WhereQuestion } from './where';

export const CAUSES = ['oldkey', 'missed', 'wronggoal', 'quality', 'staying', 'shifted', 'chordtone', 'sign', 'related', 'way', 'name', 'variant', 'passmodels', 'passbass'] as const;
export type Cause = (typeof CAUSES)[number];
export const isCause = (x: string): x is Cause => (CAUSES as readonly string[]).includes(x);

/** An occasion for a mistake, and whether it was avoided. `given`: "right>given", to practise just these two. */
export interface Chance { id: Cause; ok: boolean; given?: string }
/** What can be said about one wrong answer. */
export interface Said { id: Cause | 'early' | 'late' | 'one'; /** the two keys it is about, where they are not the first ones */ keys?: [SpelledKey, SpelledKey]; /** first chord it is about, from 0 */ at: number; /** a note that tells the modulation */ sign?: { note: string; at: number }; /** the numbers in the old key and in the new one */ from?: number[]; to?: number[]; /** by how many steps everything is shifted, up or down */ by?: number }
export interface Judged { why: Chance[]; /** notes whose number says something about the ear for degrees; false: counted in another key */ counts: boolean[]; said?: Said }

const mod = (n: number, m: number) => ((n % m) + m) % m;
const step = (d: number) => d % 10;
const pcOf = (k: SpelledKey) => (i: number) => mod(pitch(k, i).m, 12);

/** The first note that does not belong to the old key, from chord `from` on. In minor the leading note belongs to it. */
export function telltale(home: SpelledKey, harmonies: Harmony[], from: number): Said['sign'] {
  const own = new Set([0, 1, 2, 3, 4, 5, 6].map(pcOf(home)));
  if (home.minor) own.add(mod(home.pc + 11, 12));
  for (let at = from; at < harmonies.length; at++) {
    const h = harmonies[at], x = [...h.voices, ...(h.viola ? [h.viola] : [])].find((v) => !own.has(mod(v.m, 12)));
    if (x) { const l = mod(x.l, 7), natural = NATURAL[l]; return { note: noteName(l, mod(x.m - natural + 6, 12) - 6), at }; }
  }
}

/** Whether and where it went to another key: the same causes in all exercises that ask for it. */
function goalCauses(home: SpelledKey, target: number, given: number | null, oldkey: boolean | null): Chance[] {
  const id = (g: number) => goalId(home.minor, g);
  if (!target) return [{ id: 'staying', ok: !given, ...(given ? { given: `home>${id(given)}` } : {}) }];
  const mix = `${id(target)}>${given ? id(given) : 'home'}`;
  if (oldkey) return [{ id: 'oldkey', ok: false, given: mix }];
  const out: Chance[] = [...(oldkey === null ? [] : [{ id: 'oldkey' as const, ok: true }]), { id: 'missed', ok: !!given, given: mix }];
  if (!given) return out;
  const other = relatedKey(home, target).minor !== relatedKey(home, given).minor;
  return [...out, { id: 'quality', ok: given === target || !other, given: mix }, { id: 'wronggoal', ok: given === target || other, given: mix }];
}

export function judgeProgression(asked: Question, a: Answer, modulation: boolean, leaps: boolean): Judged {
  if (asked.second || a.second) {
    const parts = partsOf(asked, a), [first, second] = parts.map((p) => judgeProgression(p.q, p.a, modulation, leaps)), at = parts[1]?.at;
    if (!second) {
      // one new key too many
      const extra = !!asked.target && marksOf(a).some((m) => m.target === asked.target), to = asked.target ? relatedKey(asked.phrase!.key, asked.target - 1) : asked.phrase!.key;
      return !extra || first.said ? first : { ...first, why: [...first.why, { id: 'staying', ok: false }], said: { id: 'one', at: 0, keys: [asked.phrase!.key, to] } };
    }
    const q = parts[1].q, known = check(parts[0].q, parts[0].a, modulation).target, s = second.said;
    return {
      // the third key only counts where the second one was found
      why: [...first.why, ...(known ? second.why : [])],
      counts: asked.accepted.map((_, i) => (i < at ? first.counts[i] : (i >= first.counts.length || first.counts[i]) && second.counts[i - at])),
      said: first.said ?? (known && s ? { ...s, at: s.at + at, keys: [q.phrase!.key, relatedKey(q.phrase!.key, q.target - 1)], ...(s.sign ? { sign: { ...s.sign, at: s.sign.at + at } } : {}) } : undefined),
    };
  }
  const q = measured(asked, a), r = check(asked, a, modulation), counts = q.accepted.map(() => true);
  if (!q.phrase) return { why: [], counts };
  const { key: home, harmonies } = q.phrase, bass = harmonies.map((h) => h.voices[0]), n = q.accepted.length;
  // without accidentals only the number is asked; ♯7 in major is the leading note
  const same = (given: number | null, d: number, minor: boolean) => given !== null && (leaps ? given === d || (!minor && given === RAISED + 7 && d === 7) : step(given) === step(d));
  const target = q.target ? q.target - 1 : 0, given = a.target ? a.target - 1 : 0, from = q.newFrom ?? n;
  const inKey = (k: SpelledKey) => (i: number) => same(a.degrees[i], noteDegree(k, bass[i]), k.minor);
  const after = q.accepted.map((_, i) => i).slice(from);
  // the new key was found, but a chord or more too late: these are still counted in the old one
  const late = modulation && r.target && !r.place && a.from! > from ? after.filter((i) => i < a.from!) : [];
  const missed = late.length ? late : after;
  const oldkey = modulation && !!target && missed.every((i) => !r.degrees[i] && inKey(home)(i));
  // the notes are right, only counted from another 1
  if (oldkey) missed.forEach((i) => (counts[i] = r.degrees[i]));
  else if (modulation && !r.target && given && after.every(inKey(relatedKey(home, given)))) after.forEach((i) => (counts[i] = r.degrees[i]));

  // counted in the new key too early: the note is right in that key
  if (!r.place && a.from! < from) for (let i = a.from!; i < from; i++) if (inKey(relatedKey(home, target))(i)) counts[i] = r.degrees[i];

  const wrong = q.accepted.map((_, i) => !r.degrees[i] && counts[i]);
  // three or more notes with the right movement at the wrong place
  const off = (i: number) => (wrong[i] ? mod(step(a.degrees[i]!) - step(q.accepted[i][0]), 7) : 0);
  let shifted = -1;
  for (let i = 0; i + 2 < n && shifted < 0; i++) if (off(i) && off(i) === off(i + 1) && off(i) === off(i + 2)) shifted = i;
  const own = (i: number) => !(shifted >= 0 && i >= shifted && off(i) === off(shifted));
  const sharp = (d: number) => leaps && d > 10;
  const sign = wrong.findIndex((x, i) => x && own(i) && q.accepted[i].some((d) => step(d) === step(a.degrees[i]!)));
  // another note of the chord that sounds, read in the key that counts there
  const tone = wrong.findIndex((x, i) => {
    if (!x || !own(i) || i === sign) return false;
    const k = i >= from ? relatedKey(home, target) : home, m = pitch(k, step(a.degrees[i]!) - 1), h = harmonies[i];
    return [...h.voices, ...(h.viola ? [h.viola] : [])].some((v) => mod(v.l, 7) === mod(m.l, 7) && v.l % 7 !== bass[i].l % 7);
  });
  const why: Chance[] = [
    ...(modulation ? goalCauses(home, target, a.target === null ? null : given, target ? oldkey : null) : []),
    ...(n > 2 ? [{ id: 'shifted' as const, ok: shifted < 0 }] : []),
    { id: 'chordtone', ok: tone < 0, ...(tone >= 0 ? { given: `${q.accepted[tone][0]}>${a.degrees[tone]}` } : {}) },
    ...(q.accepted.some(([d]) => sharp(d)) || sign >= 0 ? [{ id: 'sign' as const, ok: sign < 0, ...(sign >= 0 ? { given: `${q.accepted[sign][0]}>${a.degrees[sign]}` } : {}) }] : []),
  ];
  // where the key was told, only the counting is asked
  if (q.told) why.splice(0, why.length, ...why.filter((x) => !['missed', 'quality', 'wronggoal'].includes(x.id)));
  const tell = target ? telltale(home, harmonies, from) : undefined;
  const failed = why.find((x) => !x.ok)?.id;
  const said: Said | undefined = !failed ? (r.place ? undefined : { id: a.from! < from ? 'early' : 'late', at: a.from! < from ? earliest(q) : from, sign: a.from! < from ? undefined : tell })
    : failed === 'oldkey' ? { id: failed, at: from, sign: tell, from: missed.map((i) => a.degrees[i]!), to: missed.map((i) => q.accepted[i][0]) }
    : failed === 'missed' || failed === 'wronggoal' || failed === 'quality' ? { id: failed, at: from, sign: tell }
    : failed === 'staying' ? { id: failed, at: n - 1 }
    : failed === 'shifted' ? { id: failed, at: shifted, by: off(shifted) > 3 ? off(shifted) - 7 : off(shifted) }
    : { id: failed, at: failed === 'sign' ? sign : tone };
  return { why, counts, said };
}

export function judgeWhere(q: WhereQuestion, a: { degree: number | null; target: number | null }, modulating: boolean, signs: boolean): Judged {
  const r = readingOf(q, a.target), home = q.phrase.key, h = q.phrase.harmonies[q.stop], bass = h.voices[0], right = a.degree === r.degree;
  const same = (d: number) => a.degree !== null && (signs ? a.degree === d : step(a.degree) === step(d));
  const oldkey = modulating && r.away && !right && same(noteDegree(home, bass));
  const elsewhere = !right && modulating && a.target !== r.target && same(noteDegree(a.target ? relatedKey(home, a.target) : home, bass));
  const counted = !oldkey && !elsewhere;
  const sign = !right && counted && a.degree !== null && step(a.degree) === step(r.degree);
  const m = a.degree === null ? null : pitch(r.key, step(a.degree) - 1);
  const tone = !right && counted && !sign && !!m && [...h.voices, ...(h.viola ? [h.viola] : [])].some((v) => mod(v.l, 7) === mod(m.l, 7));
  const pair = `${r.degree}>${a.degree}`;
  const why: Chance[] = [
    ...(modulating ? goalCauses(home, r.away ? r.target : 0, a.target, r.away ? oldkey : null) : []),
    { id: 'chordtone', ok: !tone, ...(tone ? { given: pair } : {}) },
    ...(signs && (r.degree > 10 || sign) ? [{ id: 'sign' as const, ok: !sign, ...(sign ? { given: pair } : {}) }] : []),
  ];
  const failed = why.find((x) => !x.ok)?.id, changed = q.phrase.harmonies.findIndex((x) => x.key.pc !== home.pc || x.key.minor !== home.minor);
  const tell = r.away && changed >= 0 ? telltale(home, q.phrase.harmonies.slice(0, q.stop + 1), changed) : undefined;
  return { why, counts: [counted], ...(failed ? { said: { id: failed, at: q.stop, sign: tell, ...(oldkey ? { from: [a.degree!], to: [r.degree] } : {}) } } : {}) };
}

/* ---------------------------------------------------------------- from what every round has stored, also the older ones */

const GOAL = /^(major|minor)-([1-7])$/;
/** Do the relative keys on two degrees of a home key differ in major and minor? */
const otherMode = (a: string, b: string) => {
  const minor = (x: string) => { const [, mode, d] = x.match(GOAL)!; return relatedKey({ l: 0, pc: 0, minor: mode === 'minor' }, Number(d) - 1).minor; };
  return minor(a) !== minor(b);
};

/** The causes of a round: noted with the answers, or read from its items. */
export function whyOf(r: Pick<HearingRound, 'kind' | 'items' | 'n' | 'bass' | 'why'>): RoundItem[] {
  if (r.why) return r.why;
  const list: Chance[] = [];
  const add = (id: Cause, ok: boolean, n: number, given?: string) => { for (let i = 0; i < n; i++) list.push({ id, ok, given }); };
  for (const x of r.items) {
    const mixed = Object.entries(x.mixed);
    if (r.kind === 'goal' || r.kind === 'where') {
      if (x.id === 'home') { add('staying', true, x.ok); add('staying', false, x.n - x.ok); }
      if (r.kind === 'where' && x.id === 'away') { add('missed', true, x.ok); add('missed', false, x.n - x.ok); }
      if (!GOAL.test(x.id)) continue;
      const missed = x.mixed.home ?? 0;
      if (r.kind === 'goal') { add('missed', true, x.n - missed); add('missed', false, missed, `${x.id}>home`); }
      const heard = mixed.filter(([id]) => GOAL.test(id));
      let [mode, other] = [0, 0];
      for (const [id, n] of heard) if (otherMode(x.id, id)) { mode += n; add('quality', false, n, `${x.id}>${id}`); } else { other += n; add('wronggoal', false, n, `${x.id}>${id}`); }
      add('quality', true, x.ok + other);
      add('wronggoal', true, x.ok + mode);
    } else if (r.kind === 'model' || r.kind === 'speed') {
      // a round that only asks what the bass does counts families
      const family = (FAMILY_IDS as string[]).includes(x.id), wrong = { way: 0, name: 0, variant: 0 };
      for (const [id, n] of mixed) {
        const id2 = id as ModelId, own = x.id as ModelId;
        const cause = family || familyOf(own) !== familyOf(id2) ? 'way' : groupOf(own) !== groupOf(id2) ? 'name' : 'variant';
        wrong[cause] += n;
        add(cause, false, n, `${x.id}>${id}`);
      }
      add('way', true, x.ok + wrong.name + wrong.variant);
      if (!family) { add('name', true, x.ok + wrong.variant); add('variant', true, x.ok); }
    } else if (r.kind === 'chord') {
      const near = mixed.filter(([id]) => [2, 5].includes(mod(Number(id) - Number(x.id), 7))).reduce((s, [id, n]) => { add('related', false, n, `${x.id}>${id}`); return s + n; }, 0);
      add('related', true, x.n - near);
    } else if (r.kind === 'phrase') {
      add('passmodels', true, x.ok);
      add('passmodels', false, x.n - x.ok, `${x.id}>`);
    }
  }
  if (r.kind === 'phrase' && r.bass !== undefined) { add('passbass', true, r.bass); add('passbass', false, r.n - r.bass); }
  return tally(list);
}

