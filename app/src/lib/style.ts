// The style that is practised: every exercise and every piece belongs to one, some to all of them (pure, tested).
import type { HearingKind } from './levels';

export const STYLES = ['baroque', 'classic'] as const;
export type Style = (typeof STYLES)[number];

/** The listening exercises of a style, as the menu groups them. Against the clock is a switch of the Satzmodelle. */
export const MENU: Record<Style, { id: 'basics' | 'context'; kinds: HearingKind[] }[]> = {
  baroque: [{ id: 'basics', kinds: ['bass', 'chord', 'progression', 'model'] }, { id: 'context', kinds: ['phrase', 'where', 'goal'] }],
  classic: [{ id: 'basics', kinds: ['bass', 'chord', 'progression', 'galant', 'special'] }],
};
/** The exercise itself if the style has it, else what comes nearest. */
export const kindIn = (style: Style, kind: HearingKind): HearingKind => (MENU[style].some((g) => g.kinds.includes(kind === 'speed' ? 'model' : kind)) ? kind : style === 'classic' ? 'galant' : 'model');
/** Real pieces: what they say of themselves, else dictations are baroque and movements to tap along classical. */
export const styleOf = (c: { style?: string; analysis?: string }): Style => ((STYLES as readonly string[]).includes(c.style ?? '') ? (c.style as Style) : c.analysis ? 'classic' : 'baroque');
