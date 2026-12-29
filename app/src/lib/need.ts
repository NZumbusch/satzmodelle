// Asking weak spots more often: weights, and mistakes that come back in the same round (pure, tested).
export type Random = () => number;

/** How often something should be asked, 1 = secure. What is missing here counts as new. */
export type Need = Record<string, number>;
/** Share of errors assumed for something new, and how much errors weigh: always wrong = asked five times as often as secure. */
export const PRIOR = 0.25, STRENGTH = 4;
export const needOf = (need: Need | undefined, id: string | number) => (need ? need[id] ?? 1 + STRENGTH * PRIOR : 1);

export function shuffle<T>(list: T[], r: Random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickBy<T>(list: T[], weight: (x: T) => number, r: Random): T {
  let at = r() * list.reduce((a, x) => a + weight(x), 0);
  for (const x of list) if ((at -= weight(x)) < 0) return x;
  return list[list.length - 1];
}

/** `n` of the ids, each as often as its weight says, rounded up or down by chance. Not in random order. */
export function share<T extends string | number>(ids: T[], n: number, need: Need, r: Random): T[] {
  const all = ids.reduce((a, id) => a + needOf(need, id), 0), out: T[] = [];
  let sumUp = 0, next = r();
  for (const id of ids) {
    sumUp += (needOf(need, id) / all) * n;
    while (next < sumUp && out.length < n) { out.push(id); next++; }
  }
  while (out.length < n) out.push(ids[ids.length - 1]);
  return out;
}

/** After a mistake: which question, two to four later, asks the same again. Null near the end, or if it comes anyway. */
export function comeBack(ids: (string | number)[], at: number, taken: number[], r: Random = Math.random): number | null {
  const near = [at + 2, at + 3, at + 4].filter((i) => i < ids.length), free = near.filter((i) => !taken.includes(i));
  return !free.length || near.some((i) => ids[i] === ids[at]) ? null : free[Math.floor(r() * free.length)];
}
