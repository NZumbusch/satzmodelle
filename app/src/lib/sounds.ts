// Piano sounds of one's own: a zip with sound.json ({ "format": 1, "id", "name", "release"?, "tuning"?, "touch"? }) and <midi>.mp3, made by
// tools/make_sound_pack.py. They stay on this device and are in no backup and no synchronisation.
import { putSound, type PianoSound } from './db';
import { unzipStream, zipEntryNames } from './importer';

const ABOUT = 'sound.json';

export async function isSoundZip(file: Blob): Promise<boolean> {
  try {
    return (await zipEntryNames(file)).includes(ABOUT);
  } catch {
    return false;
  }
}

export class SoundError extends Error {}

export async function importSound(file: Blob): Promise<PianoSound> {
  let about: { format?: unknown; id?: unknown; name?: unknown; release?: unknown; tuning?: unknown; touch?: unknown } = {};
  const notes: PianoSound['notes'] = [];
  for await (const { path, data } of unzipStream(file)) {
    const note = path.match(/^(\d{1,3})(?:-([12]))?\.mp3$/);
    if (path === ABOUT) about = JSON.parse(await data.text());
    else if (note && Number(note[1]) < 128) notes.push({ midi: Number(note[1]), blob: data, ...(note[2] ? { soft: Number(note[2]) } : {}) });
  }
  if (about.format !== 1 || typeof about.id !== 'string' || !about.id || typeof about.name !== 'string' || !about.name || !notes.some((n) => !n.soft)) throw new SoundError('sound');
  const touch = Array.isArray(about.touch) && about.touch.length && about.touch.every((x, i) => typeof x === 'number' && notes.some((n) => n.soft === i + 1)) ? about.touch as number[] : undefined;
  const release = typeof about.release === 'number' ? Math.min(0.4, Math.max(0.03, about.release)) : undefined;
  const sound: PianoSound = { id: about.id, name: about.name, ...(release ? { release } : {}), ...(about.tuning === 'vallotti' ? { tuning: about.tuning } : {}), ...(touch ? { touch } : {}), notes: notes.sort((a, b) => a.midi - b.midi), bytes: notes.reduce((n, x) => n + x.blob.size, 0), importedAt: new Date().toISOString() };
  await putSound(sound);
  return sound;
}
