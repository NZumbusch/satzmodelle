# <img src="docs/images/icon.png" alt="" width="40" align="top"> Gehörbildung

An app for ear training (Android, and in the browser for iPhone, iPad and computers) with three exercises: listening (degrees, progressions, models, passages),
bass dictation from real recordings, and playing back **Satzmodelle** (voice-leading models such as Fauxbourdon,
Quintfall or Parallelismus).

When playing back, you hear a short *Diminution*, try to play it back by ear, and only then
ask for help: the opening notes, the scale degrees, the skeleton. You record yourself, submit the
recording, and then compare it with the score and the original. The answer never shows up by accident.

The app ships **without any teaching material**. You import your own library (a folder or zip in a
[simple format](docs/library-format.md)), or create exercises in the app from MusicXML exported from
Dorico, MuseScore or Sibelius.

<p>
  <img src="docs/images/practice.png" alt="Practice screen with player, own recordings and hints" width="49%">
  <img src="docs/images/compare.png" alt="After submitting: own recording and original in one player, with the score" width="49%">
</p>

*(Screenshots use the synthetic demo library.)*

## Features

- **Practise, submit, compare, rate**: record yourself, hand in the take you like, then hear it next to the
  diminution and the original with the score in view, and rate it yourself.
- **Three ways to start**: *today* (Anki-style spaced repetition with new pieces mixed in), *free practice*
  (models, difficulty, tempo, only new or not yet secure) and *exam*. An interrupted session can be continued.
- **Hints of your choice**: opening, degrees, skeleton. The more a hint gives away, the more it counts.
  Blind mode hides even the model's name until you submit. The key is shown with the task; tap it to
  hear a cadence in that key.
- **Exam**: a limited number of plays at fixed tempo, like a teacher playing in a test, a minimum time
  before hints, and a tally of every recording you start.
- **Concerts for dictation**: a whole movement and its sections with a limited number of plays each; you
  write on paper, and the solution opens only when you finish.
- **Hearing degrees**: after a cadence, name bass notes, chords or whole progressions, also with modulations;
  or recognise Satzmodelle, first by what the bass does, then the variant (falling fifths, fauxbourdon, 7-6, 5-6, Monte,
  Parallelismus, carousel, rule of the octave and more) and the degrees of the bass;
  or write down whole passages like those of a Vivaldi concerto (tutti or modulating solo, with or without
  diminutions) and compare them with a score of all voices.
- **Where am I?**: a passage stops, and you name the bass degree and, if it has modulated, the new key. **Against the clock**:
  one play per model, with your reaction time.
- **After a mistake**: hear your own answer next to the right one, or get five similar questions. The number of plays can be
  limited, and a round you left continues where it was.
- **Levels**: easy, medium, hard or your own choice, down to single degrees, sequences, bass balance and continuo.
- **History**: every listening round, dictation and piece in one list; pieces with recording, hints and outcome; timed exercises you did not
  submit stay hidden until their time is over.
- **Player for practising by ear**: speed 50–150 % without changing pitch, transposition (exact for
  MusicXML, pitch-shifted for recordings), **markers** you place while listening to split a piece into
  sections, jump to them and repeat one section, optional count-in, background playback with
  lock-screen controls.
- **Own exercises from MusicXML**: rendered as a score, played with sampled piano, organ, strings, harpsichord or
  a baroque ensemble (continuo, strings, flute, bassoon), so any tempo and key works.
- **Progress**: what to practise next, from the causes of your mistakes (a modulation missed although the notes were right,
  confused goals, degrees, models), each with a round of its own; how many plays each dictation took; for playing back it
  shows how secure each piece is, success rate, hints needed, strong and weak models, weekly
  activity, and what to practise next. Pieces removed from the library keep their progress.
- **Google Drive (optional)**: progress sync, full sync of library and own material, backups, all in the
  hidden app folder of your own Drive.
- **Backups**: one file with everything, restore by merging or replacing.
- **Self-updating**: every push to `main` builds a signed APK; the installed app offers the update.
- German interface, English optional; light, dark or automatic theme; tablet first, phone works.

## Install

Download the APK from the project page: **<https://nzumbusch.github.io/satzmodelle/>**. Android asks
once to allow installing from this source. Later versions install from inside the app
(*Einstellungen → App und Updates → Nach Updates suchen*).

iPhone, iPad and computers use the same app in the browser: **<https://nzumbusch.github.io/satzmodelle/app/>**. On Apple
devices add it to the home screen (*Teilen → Zum Home-Bildschirm*); then it runs offline and keeps its data.

Then import a library (*Bibliothek importieren*). To try the app without material, generate the
synthetic demo library:

```bash
python3 tools/make_demo_library.py demo --zip demo.zip --format mp3   # needs Pillow; mp3 needs ffmpeg
```

## Your material stays yours

The library is stored only in the app's private storage on the device and excluded from Android
backups. The app has no analytics. It goes online only for what you turn on: the update check
(GitHub Pages) and Google Drive sync into your own Drive. This repository never contains teaching
material; CI enforces that ([privacy check](tools/privacy_check.py)). The only audio in it are free
[instrument samples](app/public/samples/README.md) (Salamander Grand Piano, CC BY 3.0; Sonatina Symphonic Orchestra,
CC Sampling Plus 1.0, non-commercial only; VSCO 2 CE and VCSL, CC0) and three measured halls (Detmold and Cremona, CC BY 4.0).

## Documentation

| | |
|---|---|
| [Library format](docs/library-format.md) | folder layout, `model.json`, roles, MusicXML scores |
| [Architecture](docs/architecture.md) | how the app is put together |
| [Design decisions](docs/design.md) | what the app does and deliberately does not do, and why |
| [Google Drive and backups](docs/google-drive.md) | sync, backups, one-time Google Cloud setup |
| [Releases and updates](docs/releases.md) | versions, signing, CI, self-update |
| [Development](docs/development.md) | setup, tests, tools, building a library from a raw archive |

## Tech

Svelte 5, TypeScript, Vite, Capacitor 8 (Android), IndexedDB, Web Audio with
[SoundTouch](https://github.com/cutterbl/SoundTouchJS) for time-stretching,
[OpenSheetMusicDisplay](https://opensheetmusicdisplay.org/) for scores, small native plugins in Java.
