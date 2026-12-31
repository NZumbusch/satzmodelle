// How much sound a device can calculate. The notes, the balance and the tempo are always the same; a fast device gives
// every player an own place in the hall and every group several desks, a slow one shares a place, the slowest also has a shorter hall. What was
// measured while calculating decides, for the next passage and never within one.
export type Quality = 'light' | 'medium' | 'full';
/** what the user chooses */
export const QUALITIES = ['auto', 'full', 'light'] as const;
export type QualityChoice = (typeof QUALITIES)[number];

/** Computing time of the levels, compared with the full one. */
const WORK: Record<Quality, number> = { full: 1, medium: 0.5, light: 0.45 };
/** Seconds of computing for a second of music that a level may take, so that the next passages are ready in time and the phone stays cool. */
const MOST = 0.3;
const KEY = 'satzmodelle.speed.v1';

/** The level for a device that needs `cost` seconds for a second of music at full quality; null: not measured yet. */
export function levelFor(choice: QualityChoice, cost: number | null): Quality {
  if (choice !== 'auto') return choice;
  if (cost === null) return 'medium';
  return (['full', 'medium'] as const).find((q) => cost * WORK[q] <= MOST) ?? 'light';
}

/** Mixes a new measurement into the old one; a device that suddenly gets slow (hot, saving battery) counts at once. */
export const learned = (old: number | null, cost: number, at: Quality) => {
  const full = cost / WORK[at];
  return old === null || full > old * 2 ? full : old * 0.7 + full * 0.3;
};

let choice: QualityChoice = 'auto', cost: number | null = read(), battery: { level: number; charging: boolean } | null = null;
function read() {
  try {
    const x = Number(localStorage.getItem(KEY));
    return x > 0 ? x : null;
  } catch { return null; }
}

export const chooseQuality = (c: QualityChoice) => { choice = c; };
export const quality = (): Quality => levelFor(choice, cost);
/** Tells how long some music took. */
export function measured(perSecond: number, at: Quality) {
  cost = learned(cost, perSecond, at);
  try { localStorage.setItem(KEY, cost.toPrecision(3)); } catch { /* only for this time */ }
}

const nav = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { deviceMemory?: number; getBattery?: () => Promise<{ level: number; charging: boolean }> });
void nav?.getBattery?.().then((b) => (battery = b)).catch(() => {});
const roomy = () => (nav?.deviceMemory ?? 4) >= 4;
/** How many of the next exercises are calculated ahead. */
export const ahead = () => (quality() === 'light' || (battery && !battery.charging && battery.level < 0.2) ? 1 : 2);
/** How many finished passages are kept; half a minute takes about 12 MB. */
export const kept = () => (roomy() ? 5 : 3);
/** Bytes of recordings that may stay in memory although nobody plays them now. */
export const roomForSamples = () => (roomy() ? 180e6 : 90e6);
