// What can be heard side by side after submitting.
import { ratedOnly } from './attempt';
import { getRecording } from './db';
import { playableTracks, scoreTracks, tracksFor } from './labels';
import { sortAudio, solutionFor, taskPlayables } from './library';
import { lib, settings, t } from './state.svelte';
import type { Track } from './sources';
import type { Attempt, StoredModel } from './types';

const EARLIER = 3;

async function recordingTrack(id: string, label: string): Promise<Track | null> {
  const r = await getRecording(id);
  return r ? { label, source: { kind: 'blob', blob: r.blob } } : null;
}

/** missing: the submitted recording is not on this device (recordings are not synced, or it was deleted) */
export async function compareTracks(m: StoredModel, a: Attempt): Promise<{ tracks: Track[]; missing: boolean }> {
  const own = (await Promise.all(a.recordingIds.map((id, i) =>
    recordingTrack(id, a.recordingIds.length > 1 ? `${t('compare.mine')} ${i + 1}` : t('compare.mine'))))).filter((x) => !!x);
  const named = (label: string, list: Track[]) => list.map((x) => ({ ...x, label: list.length > 1 ? `${label} · ${x.label}` : label }));
  const skeleton = [
    ...tracksFor(m, sortAudio(m.audio.filter((x) => x.role === 'skeleton'))),
    ...scoreTracks(m, (m.scores ?? []).filter((x) => x.role === 'skeleton')),
  ];
  const before = ratedOnly(lib.attempts.get(m.id)).filter((x) => x.id !== a.id && x.endedAt < a.startedAt && x.recordingIds.length).slice(-EARLIER).reverse();
  const earlier = (await Promise.all(before.map((x) => recordingTrack(x.recordingIds[0], t('compare.earlier', {
    d: new Date(x.startedAt).toLocaleDateString(settings.lang, { day: 'numeric', month: 'numeric', year: '2-digit' }),
  }))))).filter((x) => !!x);
  return {
    tracks: [
      ...own,
      ...named(t('compare.task'), playableTracks(m, taskPlayables(m, settings.audioSource))),
      ...tracksFor(m, solutionFor(m).audio, { showRole: true }),
      ...named(t('hint.skeleton'), skeleton),
      ...earlier,
    ],
    missing: a.recordingIds.length > 0 && !own.length,
  };
}
