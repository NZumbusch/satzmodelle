// In-app replacement for confirm() and prompt(); drawn by components/Dialog.svelte.
import type { I18nKey } from './i18n';

export interface Question {
  text: string;
  /** labels of the buttons */
  ok: I18nKey;
  cancel?: I18nKey;
  /** the action deletes something or cannot be undone */
  danger?: boolean;
  /** ask for a text; initial value */
  input?: string;
}

export const dialog = $state<{ question: Question | null; value: string }>({ question: null, value: '' });
let resolve: ((ok: boolean) => void) | null = null;

export function ask(q: Question): Promise<boolean> {
  answer(false);
  dialog.question = q;
  dialog.value = q.input ?? '';
  return new Promise((r) => (resolve = r));
}

/** The text entered, or null if cancelled. */
export async function askText(q: Question & { input: string }): Promise<string | null> {
  return (await ask(q)) ? dialog.value : null;
}

/** Returns whether a dialog was open. */
export function answer(ok: boolean): boolean {
  if (!resolve) return false;
  const r = resolve;
  resolve = null;
  dialog.question = null;
  r(ok);
  return true;
}
