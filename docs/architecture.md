# Architecture

```
app/
├── src/
│   ├── App.svelte              shell: navigation (Sidebar.svelte), bar, routing (a small stack in state.svelte.ts)
│   ├── components/             screens and widgets
│   │   ├── StartScreen         the three exercises, what can be continued
│   │   ├── ReplayScreen        playing back: today / free / exam
│   │   ├── practice/           Practice (session), Exercise, Hints, Takes, Compare, Rating, Summary
│   │   ├── AttemptDetail, HistoryList (rows: AttemptRow, RoundRow, DictationRow), Recordings
│   │   ├── Dialog              the one dialog; replaces confirm() and prompt()
│   │   ├── Player              waveform, markers, speed, transposition (one per track list)
│   │   ├── ScoreView           MusicXML via OpenSheetMusicDisplay (lazy-loaded)
│   │   ├── StatsScreen         progress per exercise (HearingStats, ConcertStats; plain CSS bar charts, tap readouts)
│   │   ├── ConcertsScreen, ConcertDictation   concerts: limited plays, solution after finishing
│   │   ├── Sidebar             the navigation: styles with their exercises, history, progress, settings
│   │   ├── GalantRound, PianoScore  hearing classical models, and their printed score
│   │   ├── Movement, Timeline, BarsView   a whole movement to tap along: marks, time line, bars of the score
│   │   ├── DegreesScreen       listening: exercise, level and settings, or the round that was left
│   │   ├── DegreeRound         bass notes, chords or progressions after a cadence
│   │   ├── ModelRound          hearing Satzmodelle: what the bass does, which variant, its degrees
│   │   ├── PhraseRound         passages like in a concerto, written on paper, then the solution
│   │   ├── WhereRound          a passage stops: degree of the bass, home or new key
│   │   ├── GoalRound           where a progression goes
│   │   ├── PlayBar, RoundEnd   the same controls and the same end for every listening round
│   │   ├── Score               the voices on two staves, tap a chord to hear it
│   │   ├── LibraryBrowser, ModelDetail, ExerciseEditor, UpdateCard, …
│   │   ├── Settings, settings/  a list that says how everything is set, and one page for each line
│   │   ├── Verdict, Steps      the solution of a listening question: verdict, answer beside solution, degrees in columns
│   │   ├── Info, Toggle, Choice, Fold  the four building blocks of every form: explanation behind “?”, switch, one of a few, closed part with its value
│   └── lib/                    logic, mostly framework-free and unit-tested
└── android/                    Capacitor project; native plugins in app/src/main/java/…
```

## Data

Everything lives in **IndexedDB** in the WebView's private storage (`lib/db.ts`):

| store | content |
|---|---|
| `files` | library files, keyed `<packId>/<path>` |
| `models` | parsed `model.json` per id, with the pack it came from (`user` = own exercises) |
| `packs` | one entry per import (name, date, categories) |
| `attempts` | every opened exercise: hints, plays, recordings, conditions, rating, plus piece details so removed pieces can still be named |
| `session` | the running session, only on this device |
| `concerts` | parsed `concert.json` per id, with its pack |
| `dictations` | every dictation of a concert: limits, plays, start and end; deleted ones leave a mark, so that they are deleted on other devices too |
| `rounds` | every listening round: exercise, level, right answers and mix-ups per degree, model or sequence |
| `overrides` | the user's edits of a model: title, difficulty, added audio, **markers** |
| `userfiles` | files the user added (own exercises, added audio) |
| `recordings` | submitted recordings; the attempt points to them (`recordingIds`) |

Settings are small and live in `localStorage` (`lib/state.svelte.ts`).

An attempt goes through `practising → submitted → rated`, or ends as `skipped` or `abandoned`
(`lib/attempt.ts`, pure functions). Takes stay in memory until one is submitted; attempt and recording
are then stored in one transaction. Running attempts are neither synced nor backed up.

Databases before version 4 had `progress` and `history` instead of `attempts`. The upgrade converts and
checks everything inside the version-change transaction: if anything fails, the old database stays as it
was and the app says so. Ids of converted attempts are derived from the old data, so two devices or a
backup imported twice give the same attempts.

## Main modules (`app/src/lib`)

| module | does |
|---|---|
| `library.ts` | manifest parsing, filter, hints, solution, task/score selection (pure, tested) |
| `importer.ts` | streaming zip import (fflate), folder import, packs; finds the library root by `library.json` / `model.json` |
| `concerts.ts`, `concerts.svelte.ts` | concerts for dictation: manifest, limited plays (pure, tested); dictations in memory and database |
| `style.ts` | baroque or classical: which exercises and pieces belong to which (pure, tested) |
| `galant.ts` | the models of the classical style (after Gjerdingen) and the special chords, the excerpts around them, questions (pure, tested) |
| `classic.ts` | classical piano music from a skeleton of two voices: motifs, figures and melodies of the left hand in the frequencies of `sonatas.ts`, checks (pure, tested) |
| `sonatas.ts` | made by `tools/count_sonatas.py`: how often abstract patterns occur in piano sonatas by Mozart and Haydn, what follows what, which left hand goes with how busy a right one |
| `pianoxml.ts`, `engrave.ts` | that music as MusicXML (pure, tested), and OpenSheetMusicDisplay as it draws it |
| `movement.ts` | a whole movement: taps, and how they are compared with the annotations (pure, tested) |
| `levels.ts` | easy, medium, hard as ready-made settings for the listening exercises (pure, tested) |
| `hidden.ts` | a Satzmodell hidden in a passage with diminutions (pure, tested) |
| `where.ts` | where a passage may stop, and which degree and key that is (pure, tested) |
| `rounds.ts`, `rounds.svelte.ts` | results of rounds, merging rounds and dictations for sync and backup (pure, tested); rounds in memory and database |
| `activity.ts` | one history of all exercises, plays per concert (pure, tested) |
| `degrees.ts`, `cadence.ts` | questions, voicing, modulations and answers for hearing degrees (pure, tested); cadence, and playing what `clips.ts` has calculated |
| `listening.svelte.ts` | one round for all listening exercises: questions, plays and their limit, answers, saving, what sounds now, the next question calculated ahead |
| `running.ts` | the round that is going on, kept in localStorage, so that it continues after the app was closed |
| `ownbass.ts` | the bass that was answered as notes, to hear it instead of the right one (pure, tested) |
| `player.ts` | audio engine for recordings and rendered scores: position, section loop, count-in; the sound itself comes from the audio thread |
| `tape.ts`, `tape.worklet.ts` | that audio thread: SoundTouch (tempo, pitch), jumps and loops without a click (pure, tested) and its AudioWorklet |
| `sources.ts` | track sources: file, blob (recording) or score (synthesised and cached per transposition) |
| `musicxml.ts`, `synth.ts` | MusicXML parser (partwise, ties, chords, backup/forward, tempo map) and offline rendering of scores |
| `sounds.ts` | piano sounds the user imports (zip made by `tools/make_sound_pack.py`), stored only on the device |
| `sampler.ts`, `sampledata.ts` | instruments: single notes from `public/samples`, pitch-shifted by at most a few semitones; bowed and blown notes are short strokes, or begin with one (`SHORT`, never the same recording twice in a row); instruments are loaded when some music needs them and let go when memory is short; synthesised fallback |
| `stage.ts` | seats of the players, the measured halls (impulse responses for the places on the stage), distance of the listener, limiter |
| `tips.ts` | which explanations were already seen: they open by themselves only once |
| `room.ts` | which hall, seating and listener's place a passage gets: fixed in the settings or changing (pure, tested) |
| `quality.ts` | how much the device can calculate: three levels chosen from the measured computing time (pure rules tested) |
| `models.ts` | the Satzmodelle as steps of the scale, their families by the bass, questions, held notes and answers (pure, tested) |
| `sequences.ts` | the sequences as cells with the steps they may start on (pure) |
| `phrases.ts` | passages: opening, sequence (or a whole ritornello with one or two sequences, now and then a half close, and repeats) or ordinary chords, cadence or modulation; a search finds the smoothest upper voices that keep the rules (pure, tested) |
| `metre.ts` | the metres, how long a harmony, a bar and a figure are in each, their tempo, and how often each is chosen (pure, tested) |
| `diminution.ts` | motifs of up to two bars for all three voices (short strings, notation explained in the file), a theme that returns in sequences; another contour of the same rhythm where one does not fit, checks for parallels and clashes (pure, tested) |
| `figures.ts` | the rhythms of half a bar (in other metres of a bar or a dotted crotchet), their contours and what follows what, counted in some 220 fast movements by Vivaldi (generated, tested) |
| `critic.ts`, `critic-weights.ts` | which of several versions of a passage is most like Vivaldi, by 20 things one hears in four bars; the weights are learned (pure, tested) |
| `mix.ts` | balance of bass, middle and top, dynamics and articulation, and the chords of the keyboard, as marks on the notes (pure, tested) |
| `score.ts`, `glyphs.ts` | layout of the small score with ties, beams, figures and marked dissonances (pure, tested); outlines of the signs from Bravura (SIL OFL 1.1) |
| `ensemble.ts` | who plays what: string sections per voice; baroque ensemble: cellos with violone (one cello in a solo) and harpsichord, lute or small organ, figured-bass realisation, strings, flute, recorder, bassoon, violins or a solo violin on top |
| `viola.ts` | the optional fourth voice of a passage, found after the other three |
| `web.ts`, `scripts/web-app.mjs`, `scripts/sw-template.js` | browser version: sound on Apple devices, lasting storage; the service worker for offline use, written by the build |
| `leadin.ts` | chords before a Satzmodell with their voice leading (pure, tested) |
| `need.ts`, `weak.ts` | weak spots in listening (pure, tested): weights that let them come more often and mistakes that come back in a round; the list in *Fortschritt*, also major/minor, tutti/solo, root position/inversion (`by` in a round) |
| `mistakes.ts` | why an answer was wrong (pure, tested): causes from the solution, stored as `why` in a round, or read from the items of older rounds |
| `drills.ts` | rounds on one mistake (pure, tested): settings and questions; such a round carries `drill` and does not count in the standing |
| `tune.ts` | ordinary rounds that follow the latest mistakes: weights across exercises, questions made for a cause (pure, tested) |
| `plan.ts` | *Fortschritt* (pure, tested): what to practise next, what has become better, how secure each exercise is |
| `examples.ts` | questions of the last 40 listening rounds for the history: in the store `examples`, only on this device, not in the backup or on Drive |
| `markers.ts` | markers per track, sections between markers |
| `own.ts` | exercises made in the app |
| `attempt.ts` | one attempt as a state machine, hint points, lists, merge (newer state wins, conflict-free) (pure, tested) |
| `attempts.svelte.ts`, `practice.svelte.ts` | attempts in memory and database; the running session and its steps |
| `recorder.svelte.ts`, `compare.ts` | microphone and takes of one attempt; tracks to compare after submitting |
| `mastery.ts` | how secure a piece is: the one definition for filter and statistics (pure, tested) |
| `legacy.ts` | conversion of old databases, backups, `progress.json` and settings; nothing else knows them (pure, tested) |
| `drive.ts`, `sync.svelte.ts` | Drive REST, sync of the attempts, sync triggers |
| `units.ts`, `syncplan.ts`, `fullsync.ts` | full sync: packs, own exercises, edits, recordings as zip units; plan with tombstones |
| `backup.ts`, `zipwriter.ts` | backup of everything; a stored-zip writer that streaming readers can unpack |
| `updater.ts`, `updates.svelte.ts` | self-update: manifest check, download with SHA-256, install |
| `srs.ts`, `session.ts` | spaced repetition: schedule from the attempts, today's session (due + new mixed), continue (new, then oldest), order of a running session (pure, tested) |
| `stats.ts` | statistics: per-model summaries, hint histogram, weeks, streak (pure, tested) |
| `i18n.ts` | all UI strings, German and English |

## Native plugins (Java, `android/app/src/main/java/…`)

| plugin | does |
|---|---|
| `BackgroundAudioPlugin` + `PlaybackService` | media foreground service: playback continues in the background, notification and lock-screen controls |
| `DriveAuthPlugin` | Google authorization for the Drive app folder only (`drive.appdata`) |
| `FileExportPlugin` | save a large file (backup) where the user picks, via the Storage Access Framework |
| `AppUpdaterPlugin` | download an APK over https with SHA-256 check, open Android's installer |

## Audio

Recordings are decoded once and played in an AudioWorklet: untouched at their own tempo and pitch, otherwise
through SoundTouch, which gives speed without pitch change and pitch shifting in one place. Scores are rendered to an AudioBuffer with an
OfflineAudioContext; a transposition re-renders them exactly instead of pitch-shifting. Positions are
kept in seconds of the original, so markers stay valid at any speed.

## Tests

`vitest` runs the logic tests in Node (fake IndexedDB, happy-dom for the XML parser). Python tests cover
the library tools with synthetic data. `tools/flow_test.cjs` runs the whole practice flow in a browser
with the demo library and a simulated microphone. `lib/fixtures/database-v3.json` is a database of the
last version before attempts, with the values that version computed. See [development.md](development.md).
