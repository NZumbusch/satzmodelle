<script lang="ts">
  // One concert: set the plays, listen and write on paper, finish, compare with the solution.
  import { onDestroy } from 'svelte';
  import Notation from './Notation.svelte';
  import { MISTAKES, currentDictation, limitFor, mayPlay, playsOf, totalPlays, type Dictation, type DictationLimits } from '../lib/concerts';
  import { abortDictation, addPlay, countMistake, discardDictation, finishDictation, startDictation } from '../lib/concerts.svelte';
  import { ask } from '../lib/dialog.svelte';
  import { joinPath } from '../lib/library';
  import { fileUrl } from '../lib/media';
  import { newPlayerId, paused, playing as nowPlaying, released } from '../lib/playback';
  import { SEQUENCES } from '../lib/sequences';
  import { go, lib, saveSettings, settings, t } from '../lib/state.svelte';

  let { id }: { id: string } = $props();
  const concert = $derived(lib.concerts.find((c) => c.id === id));
  let setup = $state(false);
  const d = $derived(setup ? undefined : currentDictation(lib.dictations, id));
  const past = $derived(lib.dictations.filter((x) => x.concertId === id && x.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)));

  const KINDS: [keyof DictationLimits, 'con.full' | 'con.each'][] = [['full', 'con.full'], ['part', 'con.each']];

  /* ---- one recording at a time, streamed by an audio element */
  const audio = new Audio();
  const playerId = newPlayerId();
  let file = $state<string | null>(null); // recording in the player
  let running = $state(false);
  let pos = $state(0);
  let length = $state(0);
  let error = $state('');
  let busy = false;

  audio.ontimeupdate = () => (pos = audio.currentTime);
  audio.ondurationchange = () => (length = Number.isFinite(audio.duration) ? audio.duration : 0);
  audio.onplay = () => (running = true);
  audio.onpause = () => { running = false; paused(playerId, title()); };
  audio.onended = stop;
  onDestroy(() => { stop(); released(playerId); });

  const title = () => concert?.title ?? '';
  /** free = no limit: pause and seek are possible */
  const free = (f: string) => !!d && !!concert && (!!d.endedAt || !limitFor(d, concert, f));

  function stop() {
    file = null;
    audio.pause();
    audio.removeAttribute('src');
    pos = length = 0;
  }

  function toggle() {
    // a limited play runs through, also from the notification
    if (!file || !free(file)) return;
    if (audio.paused) resume();
    else audio.pause();
  }

  async function resume() {
    nowPlaying({ id: playerId, toggle, stop }, title());
    // pausing or stopping before the first sound is no error
    await audio.play().catch((e) => { if (e.name !== 'AbortError') throw e; });
  }

  async function play(f: string) {
    if (busy || file || !concert || !d || !mayPlay(d, concert, f)) return;
    busy = true;
    error = '';
    try {
      const url = await fileUrl(joinPath(concert.dir, f));
      if (!url) throw new Error('missing');
      audio.src = url;
      file = f;
      await resume();
      if (file === f) await addPlay(d, f);
    } catch {
      stop();
      error = t('con.error');
    } finally {
      busy = false;
    }
  }

  async function begin() {
    if (!concert) return;
    await startDictation(concert);
    setup = false;
  }

  async function end() {
    if (!d || !(await ask({ text: t('con.finish.confirm'), ok: 'con.finish', cancel: 'con.finish.no' }))) return;
    stop();
    await finishDictation(d);
    scrollTo(0, 0);
  }

  async function giveUp() {
    if (!d || !(await ask({ text: t('con.abort.confirm'), ok: 'con.abort', cancel: 'con.finish.no', danger: true }))) return;
    stop();
    await abortDictation(d);
    setup = true;
    scrollTo(0, 0);
  }

  async function remove(x: Dictation) {
    if (!(await ask({ text: t('con.delete.confirm', { date: date(x) }), ok: 'common.delete', danger: true }))) return;
    if (d?.id === x.id) { stop(); setup = true; }
    await discardDictation(x.id);
  }

  const date = (x: Dictation) => new Date(x.startedAt).toLocaleString(settings.lang, { dateStyle: 'medium', timeStyle: 'short' });
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
</script>

{#snippet row(f: string, label: string)}
  {#if d && concert}
    {@const max = d.endedAt ? 0 : limitFor(d, concert, f)}
    {@const n = playsOf(d, f)}
    {@const on = file === f}
    <li class:on data-part={label}>
      <button class="icon play" disabled={!on && (!!file || !mayPlay(d, concert, f))} onclick={() => (on ? (free(f) ? toggle() : stop()) : play(f))}
        aria-label={on ? (free(f) ? t(running ? 'con.pause' : 'con.resume') : t('con.stop')) : t('con.play', { name: label })}>
        {#if !on || (free(f) && !running)}<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
        {:else if free(f)}<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
        {:else}<svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z" /></svg>{/if}
      </button>
      <span class="name">{label}</span>
      <span class="plays">
        {#if max}
          <span class="pips" aria-hidden="true">{#each { length: max } as _, i}<i class:used={i < n}></i>{/each}</span>
          <span class="muted small">{n < max ? t('con.left', { n: max - n, max }) : t('con.none')}</span>
        {:else}<span class="muted small">{t('con.count', { n })}</span>{/if}
      </span>
      {#if on}
        <div class="progress">
          {#if free(f)}
            <input type="range" min="0" max={length || 1} step="0.1" value={pos} aria-label={t('con.position')} oninput={(e) => (audio.currentTime = Number(e.currentTarget.value))} />
            <button class="chip" onclick={stop}>{t('con.stop')}</button>
          {:else}<progress max={length || 1} value={pos}></progress>{/if}
          <span class="muted small time">{clock(pos)} / {clock(length)}</span>
        </div>
      {/if}
    </li>
  {/if}
{/snippet}

{#if !concert}
  <section class="card"><p>{t('con.gone')}</p></section>
{:else}
  <h2 class="title">{concert.composer ? `${concert.composer}: ` : ''}{concert.title}</h2>
  {#if !d}
    <section class="card setup">
      <h3>{t('con.setup')}</h3>
      <p class="muted">{t('con.setup.desc')}</p>
      {#each KINDS as [k, label]}
        {#if k === 'full' || concert.parts.length}
          <div role="group" aria-label={t(label)}>
            <span class="lbl">{t(label)}</span>
            <div class="chips">
              {#each [1, 2, 3, 4, 5, 6, 0] as n}
                <button class="chip" class:on={settings.concerts[k] === n} aria-pressed={settings.concerts[k] === n}
                  onclick={() => { settings.concerts[k] = n; saveSettings(); }}>{n ? `${n}×` : t('con.any')}</button>
              {/each}
            </div>
          </div>
        {/if}
      {/each}
      <button class="btn primary big" onclick={begin}>{t('con.start')}</button>
    </section>
  {:else}
    {#if d.endedAt}
      <section class="card">
        <h3>{t('con.solution')}</h3>
        {#each concert.solution as s (s)}<Notation path={joinPath(concert.dir, s)} alt={t('con.solution')} />
        {:else}<p class="muted">{t('con.noSolution')}</p>{/each}
      </section>
      <section class="card">
        <h3>{t('err.title')}</h3>
        <p class="muted small rule">{t('err.desc')}</p>
        <ul>
          {#each MISTAKES as k}
            <li class="mistake"><span class="name">{t(`err.${k}`)}</span>
              <span class="count">
                <button class="btn" aria-label={t('err.less', { name: t(`err.${k}`) })} disabled={!d.mistakes?.[k]} onclick={() => countMistake(d, k, -1)}>−</button>
                <b>{d.mistakes?.[k] ?? 0}</b>
                <button class="btn" aria-label={t('err.more', { name: t(`err.${k}`) })} onclick={() => countMistake(d, k, 1)}>+</button>
              </span></li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if d.endedAt}
      <section class="card">
        <h3>{t('con.train')}</h3>
        <p class="muted small rule">{t('con.train.desc')}</p>
        <div class="chips train">
          {#each SEQUENCES as x}<button class="chip" onclick={() => { stop(); go({ name: 'degrees', aim: x }); }}>{t(`seq.${x}`)}</button>{/each}
          <button class="chip" onclick={() => { stop(); go({ name: 'degrees', aim: 'modulation' }); }}>{t('con.train.key')}</button>
        </div>
      </section>
    {/if}
    <section class="card">
      {#if !d.endedAt && (d.limits.full || d.limits.part)}<p class="muted small rule">{t('con.rule')}</p>{/if}
      {#if error}<p class="err" role="alert">{error}</p>{/if}
      <ul>{@render row(concert.full, t('con.full'))}</ul>
      {#if concert.parts.length}
        <h3 class="sub">{t('con.sections')}</h3>
        <ul>{#each concert.parts as p (p.file)}{@render row(p.file, p.label)}{/each}</ul>
      {/if}
    </section>
  {/if}
  {#if past.length && (!d || d.endedAt)}
    <section class="card">
      <h3>{t('con.history')}</h3>
      <ul class="past">
        {#each past as x (x.id)}
          <li><span>{date(x)}{#if x.aborted}{' '}<span class="badge">{t('con.aborted')}</span>{/if}
              <span class="muted small counts">{t('con.history.plays', { full: playsOf(x, concert.full), parts: totalPlays(x) - playsOf(x, concert.full) })}</span></span>
            <button class="btn" aria-label={t('con.delete.of', { date: date(x) })} onclick={() => remove(x)}>{t('common.delete')}</button></li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if d}
    <section class="card nextbar">
      {#if d.endedAt}
        <span class="muted small">{t('con.compare')}</span>
        <div class="btns"><button class="btn primary go" onclick={() => { stop(); setup = true; }}>{t('con.again')}</button></div>
      {:else}
        <span class="muted small">{t('con.finish.hint')}</span>
        <div class="btns">
          {#if !totalPlays(d)}<button class="btn" onclick={() => { stop(); discardDictation(d.id); setup = true; }}>{t('con.change')}</button>
          {:else}<button class="btn" onclick={giveUp}>{t('con.abort')}</button>{/if}
          <button class="btn primary go" onclick={end}>{t('con.finish')}</button>
        </div>
      {/if}
    </section>
  {/if}
{/if}

<style>
  .title { font-size: 20px; margin: 0 0 12px; }
  h3 { font-size: 17px; margin: 0 0 8px; }
  .sub { margin: 16px 0 4px; font-size: 15px; }
  section { margin-bottom: 14px; }
  .setup { max-width: 640px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start; }
  .setup h3, .setup p, .rule { margin: 0; }
  .lbl { display: block; font-weight: 500; margin-bottom: 6px; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .train { margin-top: 10px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 14px; align-items: center; padding: 8px 4px; border-radius: 10px; }
  li + li { border-top: 1px solid var(--line); }
  li.on { background: var(--surface-2); }
  li.mistake { grid-template-columns: minmax(0, 1fr) auto; }
  .count { display: flex; align-items: center; gap: 12px; }
  .count b { min-width: 1.5em; text-align: center; font-variant-numeric: tabular-nums; }
  .play { background: var(--accent); color: var(--on-accent); }
  .name { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .plays { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
  .pips { display: inline-flex; gap: 5px; }
  .pips i { width: 12px; height: 12px; border-radius: 6px; border: 2px solid var(--accent); background: var(--accent); }
  .pips i.used { background: none; border-color: var(--line); }
  .progress { grid-column: 1 / -1; display: flex; gap: 12px; align-items: center; }
  .progress progress, .progress input { flex: 1; min-width: 0; accent-color: var(--accent); }
  .time { font-variant-numeric: tabular-nums; }
  .past li { display: flex; justify-content: space-between; }
  .counts { display: block; margin-top: 2px; }
  .err { color: var(--bad); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
  @media (max-width: 480px) { .pips { display: none; } }
</style>
