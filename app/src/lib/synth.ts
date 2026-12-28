// Render a parsed score to an AudioBuffer (offline). Transposition is exact (no time-stretching).
import { beatToSeconds, type Score } from './musicxml';
import { playedInRole, roles } from './ensemble';
import { loadInstrument, output, playEnsemble, playNote, type Voice } from './sampler';

export async function renderScore(score: Score, semitones = 0, voice: Voice = 'piano', sampleRate = 44100): Promise<AudioBuffer> {
  const end = beatToSeconds(score, score.beats) + 1.2;
  const ctx = new OfflineAudioContext(2, Math.ceil(end * sampleRate), sampleRate);
  const inst = await loadInstrument(voice, ctx);
  const { input } = output(ctx);
  const parts = Math.max(1, score.parts.length);
  const pans = Array.from({ length: parts }, (_, i) => {
    const p = ctx.createStereoPanner();
    p.pan.value = parts === 1 ? 0 : -0.35 + (0.7 * i) / (parts - 1);
    p.connect(input);
    return p;
  });
  // rough loudness normalisation by the maximum polyphony
  let poly = 1;
  for (const n of score.notes) {
    const c = score.notes.filter((m) => m.start <= n.start && m.start + m.dur > n.start).length;
    if (c > poly) poly = c;
  }
  const level = Math.min(1, 2.6 / poly);
  const several = voice === 'ensemble' || voice === 'strings' ? voice : null;
  const role = several ? roles(score.notes) : [];
  for (const [i, n] of score.notes.entries()) {
    const midi = n.midi + semitones;
    if (midi < 16 || midi > 119) continue;
    const t0 = beatToSeconds(score, n.start);
    const out = pans[n.part] ?? pans[0], seconds = beatToSeconds(score, n.start + n.dur) - t0;
    if (several) playEnsemble(ctx, out, inst, playedInRole(midi, role[i], several), t0, seconds, level);
    else playNote(ctx, out, inst, midi, t0, seconds, level);
  }
  return ctx.startRendering();
}
