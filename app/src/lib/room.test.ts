import { afterEach, describe, expect, it } from 'vitest';
import type { LineNote } from './models';
import { DEFAULT_ROOM, DEFAULT_TUNES, chooseRoom, chooseTunes, nextRoom, roomOf, tuneOf } from './room';

const note = (room?: LineNote['room']): LineNote => ({ midi: 60, l: 35, start: 0, dur: 1, role: 'top', ...(room ? { room } : {}) });
afterEach(() => chooseRoom(DEFAULT_ROOM));
describe('rooms', () => {
  it('change from passage to passage, mostly the concert hall', () => {
    const halls = Array.from({ length: 600 }, () => nextRoom().hall), share = (h: string) => halls.filter((x) => x === h).length / halls.length;
    expect(share('concert')).toBeGreaterThan(share('chamber'));
    expect(share('chamber')).toBeGreaterThan(share('church'));
    expect(share('church')).toBeGreaterThan(0.08);
  });
  it('stay as chosen', () => {
    chooseRoom({ hall: 'church', seats: 'together', from: 'changing' });
    for (let i = 0; i < 20; i++) expect(nextRoom()).toMatchObject({ hall: 'church', seats: 'together' });
    expect(roomOf()).toMatchObject({ hall: 'church', seats: 'together' });
  });
  it('a passage keeps its room, and single chords sound in the one heard last', () => {
    const room = { hall: 'chamber', seats: 'opposite', from: 'far' } as const;
    expect(roomOf([note(room)])).toEqual(room);
    expect(roomOf([note(room)], true)).toEqual(room);
    expect(roomOf([])).toEqual(room);
  });
  it('each hall has its own reverberation and bass', () => {
    chooseTunes({ ...DEFAULT_TUNES, church: { wet: 40, bass: 4 } });
    expect(tuneOf('church')).toEqual({ wet: 40, bass: 4 });
    expect(tuneOf('concert')).toEqual({ wet: 100, bass: 0 });
    chooseTunes(DEFAULT_TUNES);
  });
});
