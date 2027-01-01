<script lang="ts">
  // A whole movement: tap as soon as the key changes or something special comes, put it right between the plays, compare.
  import { onDestroy } from 'svelte';
  import BarsView from './BarsView.svelte';
  import Choice from './Choice.svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import Timeline from './Timeline.svelte';
  import Toggle from './Toggle.svelte';
  import { currentDictation, mayPlay, playsOf, type Dictation, type StoredConcert } from '../lib/concerts';
  import { abortDictation, addPlay, discardDictation, saveTaps, startTapping } from '../lib/concerts.svelte';
  import { getFile } from '../lib/db';
  import { ask } from '../lib/dialog.svelte';
  import { joinPath } from '../lib/library';
  import { fileUrl } from '../lib/media';
  import { CADENCES, CHORDS, LATE, LEVELS, TOPICS, addMark, barsBetween, compare, keyAt, keyBoard, parseAnalysis, sameKey, scoreOf, surplus, timeInKey, wanted, type Analysis, type Finding, type Mark, type TapLevel } from '../lib/movement';
  import { spelledKeyName } from '../lib/phrases';
  import { newPlayerId, paused, playing as nowPlaying, released } from '../lib/playback';
  import type { SpelledKey } from '../lib/sequences';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  let { concert }: { concert: StoredConcert } = $props();
  const LEVEL_IDS = Object.keys(LEVELS) as TapLevel[];
  let setup = $state(false);
  const d = $derived(setup ? undefined : currentDictation(lib.dictations, concert.id));
  const past = $derived(lib.dictations.filter((x) => x.concertId === concert.id && x.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
  const focus = $derived(d?.tapping?.focus ?? settings.tapping.focus), level = $derived(d?.tapping?.level ?? settings.tapping.level);
  const marks = $derived(d?.tapping?.marks ?? []);
  const done = $derived(!!d?.endedAt), free = $derived(done || !LEVELS[level].plays), edit = $derived(!done && LEVELS[level].edit);

  let analysis = $state.raw<Analysis | null>(null), error = $state('');
  // svelte-ignore state_referenced_locally
  const path = joinPath(concert.dir, concert.analysis!);
  getFile(path).then(async (b) => { if (!b) throw new Error('missing'); analysis = parseAnalysis(JSON.parse(await b.text())); }).catch(() => (error = t('mv.error')));
  const home = $derived(analysis?.keys[0].key), length = $derived(analysis?.length ?? 1);
  const count = $derived(analysis && wanted(analysis));

  /* ---- the recording, streamed by an audio element */
  const audio = new Audio(), playerId = newPlayerId();
  let open = $state(false), running = $state(false), pos = $state(0), frame = 0, until = Infinity, busy = false;
  const follow = () => { pos = audio.currentTime; if (pos >= until) audio.pause(); if (!audio.paused) frame = requestAnimationFrame(follow); };
  audio.onplay = () => { running = true; cancelAnimationFrame(frame); follow(); };
  audio.ontimeupdate = () => (pos = audio.currentTime);
  audio.onpause = () => { running = false; paused(playerId, concert.title); };
  audio.onended = stop;
  onDestroy(() => { stop(); released(playerId); });

  function stop() {
    cancelAnimationFrame(frame);
    open = running = false;
    until = Infinity;
    audio.pause();
    audio.removeAttribute('src');
    pos = 0;
  }
  function toggle() {
    // a limited play runs through
    if (!open) return play();
    if (!free) return;
    until = Infinity;
    if (audio.paused) resume(); else audio.pause();
  }
  async function resume() {
    nowPlaying({ id: playerId, toggle, stop }, concert.title);
    // pausing or stopping before the first sound is no error
    await audio.play().catch((e) => { if (e.name !== 'AbortError') throw e; });
  }
  async function play(from = 0, to = Infinity) {
    if (busy || !d || (!open && !mayPlay(d, concert, concert.full))) return;
    busy = true;
    error = '';
    try {
      const fresh = !open;
      if (fresh) {
        const url = await fileUrl(joinPath(concert.dir, concert.full));
        if (!url) throw new Error('missing');
        audio.src = url;
        open = true;
      }
      until = to;
      if (from || !fresh) audio.currentTime = from;
      selected = null;
      await resume();
      if (fresh && !d.endedAt) await addPlay(d, concert.full);
    } catch {
      stop();
      error = t('con.error');
    } finally {
      busy = false;
    }
  }

  /* ---- tapping and putting right */
  let selected = $state<string | null>(null), cursor = $state<number | null>(null), all = $state(false);
  const chosen = $derived(marks.find((m) => m.id === selected));
  /** where a tap belongs: to what sounds, or to the place chosen on the time line */
  const place = $derived(running ? pos : edit ? cursor ?? (open ? pos : null) : null);
  const mayTap = $derived(!done && (place !== null || !!chosen));
  const now = $derived(home && keyAt(home, marks, running ? pos : chosen?.at ?? place ?? 0));
  const set = (m: Mark[]) => d && saveTaps(d, m);
  type Tap = Parameters<typeof addMark>[1];
  function tap(m: Tap) {
    if (!home) return;
    const own = $state.snapshot(marks) as Mark[], id = crypto.randomUUID().slice(0, 8);
    // while nothing sounds the chosen mark is changed
    if (!running && chosen) { set(addMark(own.filter((x) => x.id !== chosen.id), m, chosen.at, home, chosen.id)); return; }
    if (place === null) return;
    set(addMark(own, m, place, home, id));
    if (!running) selected = id;
    last = id;
  }
  let last = $state<string | null>(null);
  const remove = (id: string) => { set(($state.snapshot(marks) as Mark[]).filter((m) => m.id !== id)); if (selected === id) selected = null; last = null; };
  const move = (id: string, at: number) => set(($state.snapshot(marks) as Mark[]).map((m) => (m.id === id ? { ...m, at: Math.min(length - 0.5, Math.max(0.1, at)) } : m)).sort((a, b) => a.at - b.at));
  function point(at: number) {
    selected = null;
    if (free && open) audio.currentTime = pos = at;
    else if (free && done) play(at);
    cursor = at;
  }

  /* ---- solution */
  const found = $derived(done && analysis && !d?.aborted ? compare(analysis, $state.snapshot(marks) as Mark[], focus) : []);
  const score = $derived(scoreOf(found, focus));
  const wrong = $derived(found.filter((f) => f.state !== 'right' && f.state !== 'again')), right = $derived(found.filter((f) => f.state === 'right'));
  let shown = $state.raw<Finding | null>(null);
  const range = $derived(analysis && shown ? barsBetween(analysis, shown.at - 2, Math.max(shown.at + 4, Math.min(shown.end, shown.at + 6))) : null);
  function show(f: Finding) {
    if (!analysis) return;
    shown = f;
    const from = Math.max(0, f.at - 5);
    play(from, Math.min(f.end, f.at + 8) + 2);
  }
  const nameOf = (x: Finding['good']) => (typeof x === 'object' ? spelledKeyName(x) : x ? t(`mv.${x}`) : '');
  function say(f: Finding) {
    if (f.state === 'right') return f.late !== undefined && f.late > LATE ? t('mv.late', { s: Math.round(f.late) }) : t('mv.right');
    if (f.state === 'mixed') return t('mv.mixed', { given: nameOf(f.given) });
    if (f.state === 'missed') return f.stayed ? t('mv.stayed', { key: nameOf(f.good) }) : t('mv.missed');
    if (f.state === 'touched') return t('mv.touched', { key: nameOf(f.good) });
    return f.topic === 'key' ? t('mv.extra.key', { key: nameOf(f.good) }) : t('mv.extra');
  }

  async function begin() {
    saveSettings();
    await startTapping(concert, settings.tapping.level, $state.snapshot(settings.tapping.focus));
    setup = false;
    selected = cursor = null;
  }
  async function end() {
    if (!d || !analysis || !(await ask({ text: t('mv.finish.confirm'), ok: 'con.finish', cancel: 'mv.finish.no' }))) return;
    stop();
    selected = cursor = null;
    const own = $state.snapshot(marks) as Mark[];
    await saveTaps(d, own, scoreOf(compare(analysis, own, $state.snapshot(focus)), focus));
    scrollTo(0, 0);
  }
  async function giveUp() {
    if (!d || !(await ask({ text: t('con.abort.confirm'), ok: 'con.abort', cancel: 'mv.finish.no', danger: true }))) return;
    stop();
    await abortDictation(d);
    setup = true;
  }
  async function discard(x: Dictation) {
    if (!(await ask({ text: t('con.delete.confirm', { date: date(x) }), ok: 'common.delete', danger: true }))) return;
    if (d?.id === x.id) { stop(); setup = true; }
    await discardDictation(x.id);
  }
  const date = (x: Dictation) => new Date(x.startedAt).toLocaleString(settings.lang, { dateStyle: 'medium', timeStyle: 'short' });
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const points = (x: Dictation) => TOPICS.flatMap((k) => { const s = x.tapping?.score?.[k]; return s ? [`${t(`mv.topic.${k}`)} ${s[0]}/${s[1]}`] : []; }).join(' · ');
  const short = (k: SpelledKey) => spelledKeyName(k).split('-')[0];
  const max = $derived(LEVELS[level].plays), n = $derived(d ? playsOf(d, concert.full) : 0);
</script>

{#snippet entry(f: Finding)}
  <li><button class="finding {f.state}" class:on={shown === f} onclick={() => show(f)}>
    <span class="at">{clock(f.at)}</span>
    <span class="what"><strong>{nameOf(f.state === 'extra' || f.state === 'touched' ? f.given : f.good)}</strong><span class="muted small">{say(f)}</span></span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
  </button>
    {#if shown === f && analysis && range && concert.score}
      <div class="notes">
        <p class="muted small">{t(range[0] === range[1] ? 'mv.bar' : 'mv.bars', { a: analysis.bars[range[0]].n, b: analysis.bars[range[1]].n })}{#if f.label}{` · ${f.label}`}{/if}</p>
        <BarsView path={joinPath(concert.dir, concert.score)} from={range[0]} to={range[1]} />
      </div>
    {/if}</li>
{/snippet}

<h2 class="title">{concert.composer ? `${concert.composer}: ` : ''}{concert.title}</h2>
{#if error}<p class="bad" role="alert">{error}</p>{/if}
{#if !d}
  <section class="card setup">
    <Info about={t('mv.setup')} text={t('mv.setup.desc')} first="movement"><h3>{t('mv.setup')}</h3></Info>
    {#each TOPICS as k}<Toggle label={t(`mv.topic.${k}`)} info={t(`mv.topic.${k}.desc`)} checked={settings.tapping.focus[k]} onchange={(e) => { settings.tapping.focus[k] = e.currentTarget.checked; saveSettings(); }} />{/each}
    <div>
      <Choice label={t('lvl.title')} value={settings.tapping.level} options={LEVEL_IDS.map((x) => ({ id: x, text: t(`lvl.${x}`) }))} onpick={(x) => { settings.tapping.level = x; saveSettings(); }} />
      <p class="muted small">{t(`mv.level.${settings.tapping.level}`)}</p>
    </div>
    <button class="btn primary big" disabled={!analysis || !TOPICS.some((k) => settings.tapping.focus[k])} onclick={begin}>{t('mv.start')}</button>
  </section>
{:else if analysis && home}
  {#if done}
    <section class="card">
      <h3>{t('mv.result')}</h3>
      <div class="score">
        {#each TOPICS.filter((k) => score[k]) as k (k)}<div class="points"><b>{score[k]![0]}<small>/{score[k]![1]}</small></b><span class="muted small">{t(`mv.topic.${k}`)}{#if surplus(found, k)}<br />{t('mv.surplus', { n: surplus(found, k) })}{/if}</span></div>{/each}
        {#if focus.key}<div class="points"><b>{Math.round(timeInKey(analysis, marks) * 100)}<small> %</small></b><span class="muted small">{t('mv.time')}</span></div>{/if}
      </div>
    </section>
  {/if}
  <section class="card player">
    <div class="row">
      <button class="icon big" disabled={!open && !mayPlay(d, concert, concert.full)} onclick={() => (open && !free ? stop() : toggle())} aria-label={open ? (free ? t(running ? 'con.pause' : 'con.resume') : t('con.stop')) : t('con.play', { name: concert.title })}>
        <svg viewBox="0 0 24 24"><path d={!open || (free && !running) ? 'M8 5v14l11-7z' : free ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M6 6h12v12H6z'} /></svg>
      </button>
      <div class="state">
        <strong class="time">{clock(pos)} <span class="muted">/ {clock(length)}</span></strong>
        <span class="muted small">{done ? t('mv.free') : max ? (n < max ? t('con.left', { n: max - n, max }) : t('con.none')) : t('con.count', { n })}</span>
      </div>
    </div>
    <Timeline {home} {length} {marks} {pos} {running} {selected} cursor={running ? null : cursor} solution={done ? analysis : undefined} {focus} {edit} {free}
      onpoint={edit || done ? point : undefined} onselect={edit ? (id) => { selected = id; cursor = null; } : undefined} onmove={edit ? move : undefined} />
    {#if !done && level === 'easy' && count}
      <p class="muted small">{t('mv.wanted', { list: TOPICS.filter((k) => focus[k]).map((k) => `${t(`mv.topic.${k}`)} ${count[k]}`).join(' · ') })}</p>
    {/if}
    {#if !done}
      {#if chosen && !running}
        <div class="edit">
          <strong>{chosen.topic === 'key' ? spelledKeyName(chosen.key) : t(`mv.${chosen.kind}`)}</strong>
          <span class="nudge"><button class="chip" aria-label={t('mv.earlier')} onclick={() => move(chosen.id, chosen.at - 1)}>−</button><span class="time">{clock(chosen.at)}</span><button class="chip" aria-label={t('mv.later')} onclick={() => move(chosen.id, chosen.at + 1)}>+</button></span>
          <button class="chip" onclick={() => remove(chosen.id)}>{t('common.delete')}</button>
        </div>
      {:else if running && last && marks.some((m) => m.id === last)}
        <div class="edit"><span class="muted small" role="status">{t('mv.noted', { n: marks.length })}</span><button class="chip" onclick={() => remove(last!)}>{t('mv.undo')}</button></div>
      {:else}<p class="muted small hint">{t(running ? 'mv.hint.play' : edit && n ? 'mv.hint.edit' : n ? 'mv.hint.done' : 'mv.hint.start')}</p>{/if}
      {#if focus.key}
        <div class="keys" role="group" aria-label={t('mv.topic.key')}>
          {#each keyBoard(home, all) as row}<div class="keyrow" class:all>{#each row as k (k.pc)}
            <button class="key" class:on={now && sameKey(now, k)} class:home={sameKey(home, k)} aria-pressed={!!now && sameKey(now, k)} aria-label={spelledKeyName(k)} disabled={!mayTap} onclick={() => tap({ topic: 'key', key: $state.snapshot(k) as SpelledKey })}>{short(k)}</button>
          {/each}</div>{/each}
          <button class="link" aria-expanded={all} onclick={() => (all = !all)}>{t(all ? 'mv.keys.near' : 'mv.keys.all')}</button>
        </div>
      {/if}
      {#if focus.chord}<div class="spots" role="group" aria-label={t('mv.topic.chord')}>{#each CHORDS as kind}<button class="spot" disabled={!mayTap} onclick={() => tap({ topic: 'chord', kind })}>{t(`mv.${kind}`)}</button>{/each}</div>{/if}
      {#if focus.cadence}<div class="spots" role="group" aria-label={t('mv.topic.cadence')}>{#each CADENCES as kind}<button class="spot" disabled={!mayTap} onclick={() => tap({ topic: 'cadence', kind })}>{t(`mv.${kind}`)}</button>{/each}</div>{/if}
    {/if}
  </section>
  {#if done}
    <section class="card">
      <h3>{t(wrong.length ? 'mv.look' : 'mv.clean')}</h3>
      <ul>{#each wrong as f (f)}{@render entry(f)}{/each}</ul>
      {#if right.length}<Fold title={t('mv.right.all', { n: right.length })}><ul>{#each right as f (f)}{@render entry(f)}{/each}</ul></Fold>{/if}
    </section>
  {/if}
{/if}
{#if past.length && (!d || done)}
  <section class="card">
    <h3>{t('con.history')}</h3>
    <ul class="past">
      {#each past as x (x.id)}
        <li><span>{date(x)}{#if x.aborted}{' '}<span class="badge">{t('con.aborted')}</span>{/if}
            <span class="muted small counts">{#if x.tapping}{t(`lvl.${x.tapping.level}`)}{points(x) ? ` · ${points(x)}` : ''}{/if}</span></span>
          <button class="btn" aria-label={t('con.delete.of', { date: date(x) })} onclick={() => discard(x)}>{t('common.delete')}</button></li>
      {/each}
    </ul>
  </section>
{/if}
{#if d}
  <section class="card nextbar">
    {#if done}<div class="btns"><button class="btn primary go" onclick={() => { stop(); shown = null; setup = true; }}>{t('con.again')}</button></div>
    {:else}<div class="btns row">
      {#if !n}<button class="btn" onclick={() => { stop(); discardDictation(d.id); setup = true; }}>{t('mv.change')}</button>
      {:else}<button class="btn" onclick={giveUp}>{t('con.abort')}</button>{/if}
      <button class="btn primary go" disabled={!n} onclick={end}>{t('con.finish')}</button>
    </div>{/if}
  </section>
{/if}

<style>
  .title { font-size: 20px; margin: 0 0 12px; }
  h3 { font-size: 17px; margin: 0 0 8px; }
  section { margin-bottom: 14px; max-width: 860px; }
  .setup { max-width: 640px; display: flex; flex-direction: column; gap: 10px; }
  .setup h3, .setup p { margin: 6px 0 0; }
  .player { display: flex; flex-direction: column; gap: 12px; }
  .player p { margin: 0; }
  .row { display: flex; align-items: center; gap: 14px; }
  .state { display: flex; flex-direction: column; }
  .time { font-variant-numeric: tabular-nums; }
  .hint, .edit { min-height: 42px; display: flex; align-items: center; gap: 10px; }
  .edit { justify-content: space-between; }
  .nudge { display: flex; align-items: center; gap: 8px; }
  .keys { display: flex; flex-direction: column; gap: 6px; }
  .keyrow { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
  .key, .spot { font: inherit; font-weight: 600; min-height: 48px; padding: 0 4px; border: 2px solid transparent; border-radius: 10px; background: var(--surface-2); color: var(--text); cursor: pointer; touch-action: manipulation; }
  .key { font-size: 17px; }
  .key.home { border-color: var(--line); }
  .key.on { background: var(--accent); color: var(--on-accent); }
  .spots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .spot { font-size: 13.5px; padding: 0 2px; font-weight: 500; line-height: 1.2; }
  .spot:active, .key:active { border-color: var(--accent); }
  .key:disabled, .spot:disabled { opacity: 0.55; cursor: default; }
  .link { align-self: flex-end; min-height: 36px; padding: 0 4px; border: 0; background: none; color: var(--muted); font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer; }
  .score { display: flex; flex-wrap: wrap; gap: 10px 28px; }
  .row { flex-wrap: nowrap; }
  .row .btn { flex: 1 1 auto; min-width: 0; }
  .points { display: flex; flex-direction: column; flex: 0 1 auto; min-width: 0; max-width: 30%; }
  .points b { font-size: 26px; line-height: 1.2; font-variant-numeric: tabular-nums; }
  .points small { font-size: 16px; font-weight: 500; color: var(--muted); }
  ul { list-style: none; margin: 0 0 10px; padding: 0; }
  li + li { border-top: 1px solid var(--line); }
  .finding { width: 100%; display: grid; grid-template-columns: 3em minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 54px; padding: 6px 4px; border: 0; border-radius: 8px; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
  .finding.on { background: var(--surface-2); }
  .finding svg { width: 22px; height: 22px; fill: var(--muted); }
  .at { color: var(--muted); font-variant-numeric: tabular-nums; font-size: 14px; }
  .what { display: flex; flex-direction: column; line-height: 1.35; }
  .notes { padding: 4px 0 12px; }
  .notes p { margin: 0 0 6px; }
  .right strong { color: var(--good); }
  .mixed strong, .missed strong, .extra strong { color: var(--bad); }
  .touched strong { color: var(--mid); }
  .past li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 4px; }
  .counts { display: block; margin-top: 2px; }
  .bad { color: var(--bad); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
