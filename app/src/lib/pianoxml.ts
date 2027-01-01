// Piano music of classic.ts as MusicXML, to be drawn like a printed score (pure, tested).
import { METRES, type Piece, type Written } from './classic';
import { NATURAL, mod, type SpelledKey } from './sequences';

const DIV = 12; // a quarter; a sixteenth is 3, an eighth of a triplet 4
const TYPES: [number, string, boolean][] = [[48, 'whole', false], [36, 'half', true], [24, 'half', false], [18, 'quarter', true], [12, 'quarter', false], [9, 'eighth', true], [6, 'eighth', false], [3, '16th', false]];
/** three in the time of two */
const TRIPLET: typeof TYPES = [[8, 'quarter', false], [4, 'eighth', false], [2, '16th', false]];
const LETTERS = 'CDEFGAB';
/** Sharps of the key signature, flats negative. */
export const fifths = (k: SpelledKey) => { const major = k.minor ? k.l + 2 : k.l, alter = mod(k.pc + (k.minor ? 3 : 0) - NATURAL[mod(major, 7)] + 6, 12) - 6; return [0, 2, 4, -1, 1, 3, 5][mod(major, 7)] + 7 * alter; };

const words = (text: string, above: boolean) => `<direction placement="${above ? 'above' : 'below'}"><direction-type><words font-size="11" font-weight="bold">${text}</words></direction-type><staff>${above ? 1 : 2}</staff></direction>`;

/** `labels`: written above and below the staves at their time, in quarters. */
export function pianoXml(p: Piece, key: SpelledKey, labels: { at: number; top: string; bass: string }[] = []): string {
  const { bar, beats, unit } = METRES[p.metre], full = bar * DIV, beat = p.metre === '6/8' ? 18 : 12;
  /** one hand in one bar: groups of notes that begin together, rests between them, cut where no single note is long enough */
  const hand = (h: 0 | 1, from: number): string => {
    const own = p.notes.filter((n) => n.hand === h && n.at + n.dur > from / DIV + 1e-6 && n.at < (from + full) / DIV - 1e-6);
    const starts = [...new Set(own.map((n) => Math.max(from, Math.round(n.at * DIV))))].sort((a, b) => a - b);
    let out = '', t = from;
    /** quarters that are divided into triplets */
    const threes = new Set<number>();
    for (const n of own) for (const x of [n.at, n.at + n.dur]) { const at = Math.round(x * DIV); if (at % 3) threes.add(Math.floor(at / DIV)); }
    const write = (notes: Written[], length: number) => {
      let left = length, first = true;
      while (left > 0) {
        const now = Math.floor(t / DIV), three = threes.has(now), ahead = three ? now * DIV + DIV : Math.min(...[...threes].filter((x) => x > now).map((x) => x * DIV), Infinity);
        const [size, type, dot] = (three ? TRIPLET : TYPES).find(([d]) => d <= Math.min(left, ahead - t)) ?? [DIV, 'quarter', false], more = left > size, v = h + 1;
        const ratio = three && size < DIV ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '';
        const group = !ratio ? '' : t % DIV === 0 ? '<tuplet type="start" bracket="yes"/>' : (t + size) % DIV === 0 ? '<tuplet type="stop"/>' : '';
        const tail = `<voice>${v}</voice><type>${type}</type>${dot ? '<dot/>' : ''}${ratio}`;
        if (!notes.length) out += `<note><rest/><duration>${size}</duration>${tail}<staff>${v}</staff>${group ? `<notations>${group}</notations>` : ''}</note>`;
        notes.forEach((n, i) => {
          const before = !first || Math.round(n.at * DIV) < from, after = more || Math.round((n.at + n.dur) * DIV) > from + full;
          const l = mod(n.l, 7), natural = 12 * Math.floor(n.l / 7) + NATURAL[l], alter = n.m - natural;
          const marks = `${i ? '' : group}${before ? '<tied type="stop"/>' : ''}${after ? '<tied type="start"/>' : ''}${n.trill && !before ? '<ornaments><trill-mark/></ornaments>' : ''}`;
          out += `<note>${i ? '<chord/>' : ''}<pitch><step>${LETTERS[l]}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${Math.floor(n.l / 7) - 1}</octave></pitch><duration>${size}</duration>${before ? '<tie type="stop"/>' : ''}${after ? '<tie type="start"/>' : ''}${tail}<staff>${v}</staff>${beam(t, size, from, starts, i)}${marks ? `<notations>${marks}</notations>` : ''}</note>`;
        });
        t += size;
        left -= size;
        first = false;
      }
    };
    /** quavers and shorter notes of a beat are joined (in 4/4 two beats of equal quavers) */
    const beam = (at: number, size: number, bar0: number, all: number[], i: number) => {
      if (size > 9 || size === 8 || i) return '';
      const b = Math.floor((at - bar0) / beat), ends = bar0 + (b + 1) * beat, next = all.find((x) => x > at), prev = all.filter((x) => x < at).at(-1);
      const lengthOf = (x: number) => (all.find((y) => y > x) ?? bar0 + full) - x;
      const short = (x: number) => lengthOf(x) <= 9 && lengthOf(x) !== 8;
      const right = next !== undefined && next < ends && short(next) && next === at + size, left = prev !== undefined && prev >= bar0 + b * beat && short(prev);
      return right || left ? `<beam number="1">${right ? (left ? 'continue' : 'begin') : 'end'}</beam>${size < 4 ? sixteenth(left && lengthOf(prev!) < 4, right && lengthOf(next!) < 4, left) : ''}` : '';
    };
    const sixteenth = (left: boolean, right: boolean, any: boolean) => `<beam number="2">${right ? (left ? 'continue' : 'begin') : left ? 'end' : any ? 'backward hook' : 'forward hook'}</beam>`;
    const named = new Set<number>();
    const label = (at: number) => { if (!named.has(at)) for (const d of labels) if (Math.round(d.at * DIV) === at) out += words(h ? d.bass : d.top, !h); named.add(at); };
    /** silence until then, cut where a chord begins, so that its degree can be written */
    const rest = (to: number) => {
      for (const at of [...new Set(labels.map((d) => Math.round(d.at * DIV)))].filter((x) => x >= t && x < to).sort((x, y) => x - y)) { if (at > t) write([], at - t); label(at); }
      if (to > t) write([], to - t);
    };
    starts.forEach((s, i) => {
      label(t);
      rest(s);
      label(t);
      const here = own.filter((n) => Math.max(from, Math.round(n.at * DIV)) === s).sort((a, b) => a.m - b.m);
      write(here, Math.min(Math.round((here[0].at + here[0].dur) * DIV), starts[i + 1] ?? from + full, from + full) - s);
    });
    rest(from + full);
    return out;
  };
  const bars = Array.from({ length: Math.ceil(p.length / bar - 1e-6) }, (_, i) => `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>${DIV}</divisions><key><fifths>${fifths(key)}</fifths><mode>${key.minor ? 'minor' : 'major'}</mode></key><time><beats>${beats}</beats><beat-type>${unit * 1}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`}${hand(0, i * full)}<backup><duration>${full}</duration></backup>${hand(1, i * full)}</measure>`);
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-partwise>`;
}
