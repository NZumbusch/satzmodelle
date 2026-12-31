// Render a parsed score to an AudioBuffer (offline). Transposition is exact (no time-stretching).
import { beatToSeconds, type Score } from './musicxml';
import { roles } from './ensemble';
import { loadInstrument, playInRole, type Voice } from './sampler';
import { dry, hasHall, output, stage } from './stage';

export async function renderScore(score: Score, semitones = 0, voice: Voice = 'piano', sampleRate = 44100): Promise<AudioBuffer> {
  const end = beatToSeconds(score, score.beats) + 1.2;
  const ctx = new OfflineAudioContext(2, Math.ceil(end * sampleRate), sampleRate);
  const inst = await loadInstrument(voice, ctx);
  const { input } = output(ctx);
  const parts = Math.max(1, score.parts.length);
  // instruments sit in their places on the stage; the parts of a keyboard are spread a little
  const together = hasHall(voice) ? stage(ctx, input, voice) : null;
  const pans = together ? [together] : Array.from({ length: parts }, (_, i) => {
    const p = ctx.createStereoPanner();
    p.pan.value = parts === 1 ? 0 : -0.35 + (0.7 * i) / (parts - 1);
    p.connect(input);
    return dry(p);
  });
  // rough loudness normalisation by the maximum polyphony
  let poly = 1;
  for (const n of score.notes) {
    const c = score.notes.filter((m) => m.start <= n.start && m.start + m.dur > n.start).length;
    if (c > poly) poly = c;
  }
  const level = Math.min(1, 2.6 / poly);
  const role = roles(score.notes);
  for (const [i, n] of score.notes.entries()) {
    const midi = n.midi + semitones;
    if (midi < 16 || midi > 119) continue;
    const t0 = beatToSeconds(score, n.start);
    playInRole(ctx, pans[n.part] ?? pans[0], inst, midi, role[i], t0, beatToSeconds(score, n.start + n.dur) - t0, level);
  }
  return ctx.startRendering();
}
