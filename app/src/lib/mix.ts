// The balance of the voices and the dynamics. Measured in recordings of baroque concertos, the lowest register is
// about 3 dB weaker in solos than in tuttis, in the hardest ones more than 10 dB, and the loudness moves by about
// 13 dB within a movement; plain synthesis is much more even than that. Pure.
import type { LineNote } from './models';

export const BALANCES = ['clear', 'recording', 'hard', 'mixed'] as const;
export type Balance = (typeof BALANCES)[number];
export interface MixSettings { bass: Balance; /** loud and soft parts, swells inside them */ dynamics: boolean }
export const DEFAULT_MIX: MixSettings = { bass: 'clear', dynamics: false };

/** Change of the voices in dB: bass, middle voices, top. */
const VOICES: Record<'recording' | 'hard', Record<'tutti' | 'solo', [number, number, number]>> = {
  recording: { tutti: [-0.5, 0, 0], solo: [-2.5, -3, 0.5] },
  hard: { tutti: [-7, 0, 1], solo: [-13, -7, 2] },
};
const factor = (db: number) => 10 ** (db / 20);

/** Gives each note its level. `parts` are the times where a new part begins; the levels stay the same when it is heard again. */
export function mix(lines: LineNote[], s: MixSettings, form: 'tutti' | 'solo', parts: number[], r: () => number = Math.random): LineNote[] {
  const kind = s.bass === 'mixed' ? (['clear', 'recording', 'hard'] as const)[Math.floor(r() * 3)] : s.bass;
  if (kind === 'clear' && !s.dynamics) return lines;
  const [bass, middle, top] = kind === 'clear' ? [0, 0, 0] : VOICES[kind][form];
  const end = Math.max(...lines.map((n) => n.start + n.dur));
  const shapes = parts.map((from, i) => ({
    from, to: parts[i + 1] ?? end,
    // begins and ends loud; in between a part may be an echo, and it swells or fades
    base: !s.dynamics || i === 0 || i === parts.length - 1 ? 0 : [0, -5, -10][Math.floor(r() * 3)],
    swell: s.dynamics ? [-6, 0, 6][Math.floor(r() * 3)] : 0,
    // the bass also comes and goes from part to part
    bass: kind === 'clear' ? 0 : -3 * r(),
  }));
  return lines.map((n) => {
    const p = shapes.findLast((x) => x.from <= n.start + 1e-6) ?? shapes[0];
    const way = (n.start - p.from) / (p.to - p.from);
    const loud = p.base + (p.swell > 0 ? p.swell * (way - 1) : p.swell * way);
    const voice = n.role === 'bass' ? bass + p.bass : n.role === 'top' ? top : middle;
    return { ...n, level: factor(loud + voice) };
  });
}

/** For comparing: the bass in front, everything else behind it. */
export const bassInFront = (lines: LineNote[]): LineNote[] => lines.map((n) => ({ ...n, level: n.role === 'bass' ? 1.4 : 0.35 }));
