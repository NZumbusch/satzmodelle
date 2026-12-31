// The metres of the passages. Harmonies are written with 1 for half a bar of common time; here is how long that is in
// each metre, in which cells the figures come, and how fast it goes. Pure.

export type Metre = '4/4' | '3/4' | '3/8' | '6/8' | '9/8' | '12/8';
/** Metres that share their figures; those of 6/8, 9/8 and 12/8 are written for one dotted crotchet, those of 3/8 for a bar. */
export type Family = 'common' | 'three' | 'eight' | 'compound';
export interface Measure {
  family: Family;
  /** minims in a harmony of length 1 */ long: number;
  /** minims in a bar */ bar: number;
  /** semiquavers of a figure */ cell: number;
  /** semiquavers from one accent to the next; a beam goes as far */ beat: number;
  /** the written notes last so many times as long as in common time, by the median tempo of fast movements in baroquemusic.it's scores */ pace: number;
}
export const METRES: Record<Metre, Measure> = {
  '4/4': { family: 'common', long: 1, bar: 2, cell: 8, beat: 4, pace: 1 },
  '3/4': { family: 'three', long: 1.5, bar: 1.5, cell: 12, beat: 4, pace: 1 },
  '3/8': { family: 'eight', long: 0.75, bar: 0.75, cell: 6, beat: 6, pace: 1.2 },
  '6/8': { family: 'compound', long: 1.5, bar: 1.5, cell: 6, beat: 6, pace: 2 / 3 },
  '9/8': { family: 'compound', long: 2.25, bar: 2.25, cell: 6, beat: 6, pace: 2 / 3 },
  '12/8': { family: 'compound', long: 1.5, bar: 3, cell: 6, beat: 6, pace: 2 / 3 },
};
/** The metre of a passage; one kept from an earlier version only says whether it is in 3/4. */
export const metreOf = (p: { metre?: Metre; triple?: boolean }): Metre => p.metre ?? (p.triple ? '3/4' : '4/4');
export const measureOf = (p: { metre?: Metre; triple?: boolean }): Measure => METRES[metreOf(p)];
/** Seconds of a minim in this passage, from those in common time. */
export const beatIn = (p: { metre?: Metre; triple?: boolean } | undefined | null, beat: number) => (p ? beat * measureOf(p).pace : beat);

/**
 * How often each is chosen where it is possible. Not every row of harmonies can be written in every metre, so these are
 * set until the passages come out as in Vivaldi: 65 % in common time or 2/4, 17 in 3/4, 14 in 3/8, 2.5 in 12/8, 1 in 9/8
 * and 0.5 in 6/8, counted in 206 fast movements of opp. 6 and 8 and some 100 further concertos.
 */
const WEIGHT: Record<Metre, number> = { '4/4': 50, '3/4': 20.5, '3/8': 50, '12/8': 1.9, '9/8': 3.5, '6/8': 0.5 };
/** Harmonies of half a length become a bar of 3/8 of their own, and whole ones two, unless that takes too long. */
const LONGEST = 14;
/** A metre for a row of harmonies with these lengths, and how many minims a length of 1 has in it. `slow`: harmonies of a whole bar follow each other, too long for the metres where that takes two. */
export function chooseMetre(durs: number[], r: () => number, slow = false): { metre: Metre; long: number } {
  const whole = durs.every((d) => d % 1 === 0), halves = durs.every((d) => d % 0.5 === 0);
  // two harmonies in a bar of 3/4 take two crotchets and one
  let at = 0, paired = halves;
  durs.forEach((d, i) => { if (d === 0.5 ? at % 1 === 0 && durs[i + 1] !== 0.5 : at % 1 || d % 1) paired = false; at += d; });
  const can: Partial<Record<Metre, number>> = {
    '4/4': 1, ...(paired ? { '3/4': METRES['3/4'].long } : {}), ...(halves ? { '12/8': METRES['12/8'].long, '6/8': METRES['6/8'].long } : {}), ...(whole ? { '9/8': METRES['9/8'].long } : {}),
    ...(whole ? { '3/8': METRES['3/8'].long } : halves && at <= LONGEST ? { '3/8': 2 * METRES['3/8'].long } : {}),
  };
  const list = (Object.entries(can) as [Metre, number][]).filter(([m]) => !slow || METRES[m].long < METRES[m].bar);
  let x = r() * list.reduce((n, [m]) => n + WEIGHT[m], 0);
  const [metre, long] = list.find(([m]) => (x -= WEIGHT[m]) < 0) ?? list[0];
  return { metre, long };
}
