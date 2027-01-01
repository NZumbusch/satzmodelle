import { describe, expect, it } from 'vitest';
import { METRES, beatIn, chooseMetre, metreOf, type Metre } from './metre';
import { arrange, DEFAULT_MIX } from './mix';
import { barLines, craft, makePhrase, type Phrase } from './phrases';
import { layout } from './score';
import { SEQUENCES } from './sequences';

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const every = 1e-6, whole = (x: number) => Math.abs(x - Math.round(x)) < every;

describe('metres', () => {
  it('come only where the harmonies fill their bars', () => {
    const can = (durs: number[]) => { const r = random(3), out = new Map<Metre, number>(); for (let i = 0; i < 3000; i++) { const x = chooseMetre(durs, r); out.set(x.metre, x.long); } return out; };
    expect([...can([1, 1, 2]).keys()].sort()).toEqual(['12/8', '3/4', '3/8', '4/4', '6/8', '9/8']);
    // two in a bar: crotchets two and one; in 3/8 each has its own bar
    expect(can([1, 0.5, 0.5, 2]).get('3/8')).toBe(1.5);
    expect(can([1, 0.5, 0.5, 2]).has('9/8')).toBe(false);
    expect(can([0.5, 1, 0.5, 2]).has('3/4')).toBe(false);
    expect([...can([0.25, 0.75, 1]).keys()]).toEqual(['4/4']);
  });
  it('passages kept from earlier versions still say theirs', () => {
    expect([metreOf({}), metreOf({ triple: true }), metreOf({ triple: false, metre: '6/8' })]).toEqual(['4/4', '3/4', '6/8']);
    expect([beatIn(undefined, 1), beatIn({ triple: true }, 1), beatIn({ metre: '12/8' }, 0.9)]).toEqual([1, 1, 0.6]);
  });
  it('about two thirds are in common time, the rest mostly in 3/4 and 3/8; each has whole bars, accents and a score', () => {
    const was = craft.versions, r = random(5), count = new Map<Metre, number>(), one = new Map<Metre, Phrase>();
    craft.versions = 1;
    for (let i = 0; i < 500; i++) {
      const p = makePhrase({ form: 'both', models: [...SEQUENCES], decoration: 'both', ordinary: true, whole: i % 4 === 0 } as Parameters<typeof makePhrase>[0], i % 2 ? 'tutti' : 'solo', i % 3 === 0, r)!, { bar, cell } = METRES[p.metre];
      count.set(p.metre, (count.get(p.metre) ?? 0) + 1);
      one.set(p.metre, p);
      const close = p.parts.find((x) => x.id === 'cadence')!;
      expect(whole(p.harmonies[close.to - 1].at / bar)).toBe(true);
      // the bass is on every harmony
      for (const h of p.harmonies) expect(p.lines.find((n) => n.role === 'bass' && n.start < h.at + every && n.start + n.dur > h.at + every)!.midi).toBe(h.voices[0].m);
      if (p.metre !== '3/4') for (const h of p.harmonies) if (p.metre !== '4/4') expect(whole((h.at * 8) / cell)).toBe(true);
    }
    craft.versions = was;
    const share = (m: Metre) => (100 * (count.get(m) ?? 0)) / 500;
    expect(share('4/4')).toBeGreaterThan(55);
    expect(share('4/4')).toBeLessThan(74);
    for (const m of ['3/4', '3/8'] as const) { expect(share(m)).toBeGreaterThan(8); expect(share(m)).toBeLessThan(24); }
    expect(one.has('12/8')).toBe(true);
    for (const [m, p] of one) {
      const l = arrange(p, DEFAULT_MIX, 'both', true, r), first = l.filter((n) => n.role === 'bass' && n.start < every)[0];
      expect(first.level).toBeGreaterThan(0);
      const [s] = layout(p.lines, p.harmonies.map((h) => h.at), p.key, 700, Infinity, true, 0, barLines(p, 0), m);
      expect(s.texts.filter((x) => x.time).map((x) => x.text)).toEqual([...m.split('/'), ...m.split('/')]);
    }
  }, 60000);
});
