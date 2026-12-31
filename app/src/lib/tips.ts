// Explanations that open by themselves the first time only; later they wait behind the question mark.
const KEY = 'satzmodelle.tips';
let known: string[] | undefined;

function read(): string[] {
  if (known) return known;
  try { known = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { known = []; }
  return Array.isArray(known) ? known : (known = []);
}
export const isNew = (tip: string) => !read().includes(tip);
export function seen(tip: string) {
  if (!isNew(tip)) return;
  known = [...read(), tip];
  try { localStorage.setItem(KEY, JSON.stringify(known)); } catch { /* it opens once more */ }
}
