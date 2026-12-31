// The room a passage sounds in: the hall, how the players sit and where the listener is. The settings fix it or let it
// change from passage to passage; a passage keeps its room when it is heard again, slower or in part.
import type { LineNote } from './models';

export const HALLS = ['concert', 'chamber', 'church'] as const, SEATINGS = ['opposite', 'together'] as const, DISTANCES = ['near', 'far'] as const;
export type Hall = (typeof HALLS)[number];
export interface Room { hall: Hall; /** second violins opposite the first ones, or beside them */ seats: (typeof SEATINGS)[number]; /** where the listener sits */ from: (typeof DISTANCES)[number] }
/** What the user chooses; `changing`: another one for each passage. */
export type RoomChoice = { [K in keyof Room]: Room[K] | 'changing' };
export const DEFAULT_ROOM: RoomChoice = { hall: 'changing', seats: 'changing', from: 'changing' };
/** What the user changes in the sound of a hall: its reverberation in percent, the bass of the passages in dB. */
export interface Tune { wet: number; bass: number }
export type Tunes = Record<Hall, Tune>;
export const AS_BUILT: Tune = { wet: 100, bass: 0 }, DEFAULT_TUNES: Tunes = { concert: AS_BUILT, chamber: AS_BUILT, church: AS_BUILT };
export const TUNE_RANGE = { wet: [0, 150, 10], bass: [-6, 8, 1] } as const;
let tunes = DEFAULT_TUNES;
export const chooseTunes = (x: Tunes) => { tunes = Object.fromEntries(HALLS.map((h) => [h, { ...x[h] }])) as Tunes; };
export const tuneOf = (hall: Hall): Tune => tunes[hall];

/** How often each comes, where it changes: mostly the clearest hall, seldom the church. */
const OFTEN: { [K in keyof Room]: [Room[K], number][] } = {
  hall: [['concert', 0.5], ['chamber', 0.32], ['church', 0.18]],
  seats: [['opposite', 0.65], ['together', 0.35]],
  from: [['near', 0.7], ['far', 0.3]],
};

let choice = DEFAULT_ROOM, last: Room = { hall: 'concert', seats: 'opposite', from: 'near' };
export const chooseRoom = (c: RoomChoice) => { choice = { ...c }; };

const fixed = (other: Room): Room => Object.fromEntries((Object.keys(OFTEN) as (keyof Room)[]).map((k) => [k, choice[k] === 'changing' ? other[k] : choice[k]])) as unknown as Room;
/** A room for a new passage. */
export function nextRoom(r: () => number = Math.random): Room {
  const draw = <T>(l: [T, number][]): T => { let x = r(); return (l.find((y) => (x -= y[1]) < 0) ?? l[0])[0]; };
  return fixed({ hall: draw(OFTEN.hall), seats: draw(OFTEN.seats), from: draw(OFTEN.from) });
}
/** Where some music sounds: its own room, or for single chords and cadences the one heard last. `heard`: it is played now. */
export function roomOf(lines: LineNote[] = [], heard = false): Room {
  const room = lines.find((n) => n.room)?.room ?? fixed(last);
  if (heard) last = room;
  return room;
}
