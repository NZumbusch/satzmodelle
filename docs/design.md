# Design decisions

The app is built for one way of practising: **hear, play back, and only then look**. These decisions
follow from that and from feedback while using it on a tablet.

## Practising

- **One exercise is one attempt**: practise → submit a recording → compare → rate. Hints, plays,
  recordings, conditions and rating belong to that attempt, and history, statistics and spaced
  repetition all read it.
- **Submitting means a recording.** You record as often as you like, listen, discard, and hand in one
  take; the others are deleted. While practising, earlier recordings are not shown. Without a
  microphone the exercise can be submitted without a recording; the history says so.
- **Compare first, then rate.** The solution (score, piece, original) opens only after submitting. One
  player switches between your recording, the diminution, the original, the skeleton and earlier
  submissions. "Geschafft / Teilweise / Noch nicht" can be changed until "Nächste Aufgabe"; an exercise
  left unrated can be rated later from the history. Nothing done while comparing changes the attempt.
- **Self-rating instead of scoring.** It is honest and fast, and with the recording next to the
  original it is also checked.
- **Hints are free to choose.** Opening, degrees and skeleton are all visible in a fixed place, the
  recommended next one is marked. The more a hint gives away, the more it counts (5, 10, 15 points of
  100). The solution is not a hint and does not depend on the hint settings.
- **Giving up is honest, skipping is free.** "Aufgeben" shows the solution and counts as "Noch nicht".
  "Überspringen" goes on without solution and without rating.
- **The answer stays hidden.** The practice screen shows "Aufgabe 3 von 12" and the player; piece,
  composer and (in blind mode, the default) the model name appear after submitting. Choosing
  categories in the filter is a deliberate spoiler; the piece is not.
- **The key is not a hint.** It is part of the task, shown quietly under "Aufgabe" ("a-Moll · normal")
  and follows transposition, so it always names the key you hear. Tapping it plays a short cadence
  (I–IV–V–I) in that key, on demand, never automatically; it does not use up a play in an exam.
- **The app is called "Gehörbildung" and has three exercises**: *Hören*, *Ganze Stücke* (until 2026 *Konzerte*) and *Nachspielen*, each a card
  on the start page. The library belongs to *Nachspielen*. The top bar keeps to Start, Verlauf, Fortschritt and
  Einstellungen. Package id, database name and storage keys keep the old name, so updates and data are unaffected.
- **Three ways to start** *Nachspielen*: *Heute* (spaced repetition), *Frei üben* (own selection, order and length) and
  *Prüfung*. Only *Prüfung* has conditions; practising from the library or the statistics never does.
- **An exam plays like a teacher**: a fixed number of plays, each from the start, no tempo,
  transposition, seeking, markers or version change. A *minimum time* locks the hints (all, or all but
  the skeleton) and giving up; submitting is always possible. Every recording started is shown as a
  tally mark, also when it is discarded.
- **A session can be continued.** Leaving an exercise records it as abandoned and puts it at the end;
  the rest waits under "Fortsetzen". The next session does not start with the abandoned piece either,
  so changing a setting is no way to an easier start.
- **A history of every opened exercise** and of every listening round and dictation (*Verlauf*). With a minimum time, a piece that was not
  submitted stays hidden there until the time is over. The library itself stays open: with enough
  pieces it does not give the answer away.
- **Spaced repetition** brings all due pieces with up to five new ones mixed in. New pieces come from all
  categories in turn, the least practised category first, because the exam asks for all of them. After that, "Weiter"
  brings the remaining new pieces, and once everything has been practised, the pieces practised
  longest ago. The schedule (SM-2 style: 1 day, 3 days, then × ease; "Noch nicht" resets, "Teilweise"
  barely grows, hints shrink the step) is computed from the attempts, so nothing extra is stored.
- **One definition of "secure".** Filter and statistics use the same value (`lib/mastery.ts`). "Noch nicht
  sicher" means practised but shaky or insecure; pieces never practised are "neu".
- **Statistics stay simple and honest.** A piece is *sicher / wackelig / unsicher / neu* from its last
  five attempts (newest weigh most, hints lower the value). In blind mode the statistics show
  ids and models, not piece names. Chart colours are validated for colour-vision deficiency and always
  come with labels.

## Concerts

- **A dictation, not an exercise.** Concerts are an exercise of their own: you listen and write on paper. There is no
  recording, no hint and no rating, and they do not enter repetition. *Fortschritt* shows the plays each
  dictation took.
- **Two numbers before the start**: plays of the whole and plays of each section, 1–6 or unlimited. They are
  fixed until the dictation ends (changeable only before the first play).
- **A play counts when it starts** and runs from the beginning, without pause or seeking. Stopping it or
  closing the app gives nothing back. When the plays are used up, the recording stays locked until a new
  attempt. Unlimited recordings can be paused and sought.
- **The solution opens only after "Fertig"**; then everything can be played freely to compare.
- **Mistakes are counted by hand** after the solution (model, key, bass note); *Fortschritt* adds them up.
- **One choice of style for the whole app, baroque or classical, in the navigation**; each style shows only the exercises and pieces it has
  (later perhaps a third one). Progress and history stay together. Classical so far: degrees, chords and progressions with a piano accompaniment,
  eleven models named after Gjerdingen, and whole movements. Each model is played where it belongs (a Quiescenza after a cadence), the buttons
  show only its name, and the advice waits behind the question mark. Easy: four models by themselves; medium eight and hard all eleven, with bars around them; very hard three in a row.
- **Special chords** (classical): Neapolitan, augmented sixths, diminished seventh, later applied dominants and the minor subdominant, and the
  augmented sixths told apart; very hard two in a row. They stand where they mostly stand in Mozart's sonatas.
- **Classical music is made from counts, not from memory**: motifs, their order, the left hand and special chords follow the Annotated Mozart
  Sonatas, motifs and the left hand also Sapp's Haydn edition (both CC BY-NC-SA, counted only). Only abstract patterns that occur in several movements are kept.
  Whole bars seldom return exactly, above all in 3/4. Their common rhythms are therefore also filled quarter by quarter with motifs that are common
  by themselves. Triplets come as often as in the sonatas, and the other hand has no notes that fall between them.
- **The piano is played with a touch**: phrases of four bars rise and fall, beats, high notes and sighs differ, a repeated bar is softer. Melody, bass and
  the rest keep their distance, so the bass stays clear. A sound pack may have recordings of softer strokes, which then sound rounder, not only quieter.
- **Fortepianos are imported, not shipped**: good recordings exist, but without a licence to pass them on. So whoever has them makes a sound pack
  for their own devices, and the app shows the choice only where there is one.
- **Whole movements are tapped, not written**: keys as buttons in fifths around the home key (relative minors below, the home key always at the same place),
  special chords, and cadences only on request because there are many. A tap may come late; it is compared with room around the event, and the
  solution says how late it was. A key that is only touched by an applied chord is no mistake. Easy: as often as you like, with the number to find;
  medium 4 plays, hard 2, both with changes on the time line in between; very hard one play without changes. The time line shows the whole movement as a thin strip
  and about 50 seconds of it large (on a phone), so that short keys can be read and dragged; it follows while it plays. Schemata in real movements come later:
  their annotations are not complete.
- **An attempt can be given up without the solution.** It stays in the history as "abgebrochen", so new plays
  are never gained silently. Attempts can be deleted from the history one by one.

## Hearing degrees

- **Always inside a key.** A cadence comes first, then a bass note, a chord or a progression, and the answer is
  its degree. Single intervals without a key are left to other apps.
- **Start small.** The degrees in play are chosen (1, 4 and 5 at first); after a round with nine of ten right
  the app suggests the next one.
- **Compare after answering.** Every degree, or every chord of a progression, can then be heard on its own.
- **Progressions ask for the bass**, not for the chord: I6 is degree 3, as in a bass dictation. The solution names the chords as well.
- **Progressions are set by the engine of the passages**, in four parts: the same rules for the voices, but the chords themselves are
  drawn by chance from usual steps, so that nothing can be guessed from a pattern. A dominant with its leading note in the bass leads to
  I in root position, and the end is never a sixth chord. The solution shows the score.
- **A fourth level, very hard, for progressions**: diminutions, inversions, sevenths and modulations, played like a passage.
- **Very hard Satzmodelle are hidden in passages** (`hidden.ts`): between other chords, often from other degrees, of different length and
  position, with diminutions, at a medium tempo. Otherwise one learns the shape of the voices by heart instead of the harmony. The degrees of the bass are not asked.
- **Modulations are asked with their goal.** The common chord counts in either key, what follows in the new one.
- **A modulation is written into the degrees, not asked below them.** A band under the degrees names the key. A dot below a
  number begins a new key there, the edge can be dragged, choosing the old key joins them. The band looks the same for every progression,
  so nothing tells whether it modulates. Beginning the new key earlier is right as long as every chord from there on belongs to it.
  The solution counts from where the answer changes, if that is a right place, and shows one number per chord, never 6=1.
- **The new key begins at different places**, up to four chords before the end, and closes on I or V. It always used to be V–I at
  the very end, which gave the place away. Only "where does it go?" still closes with V–I at once.
- **Very hard progressions have eight chords and up to three keys.** Each key has its dominant and tonic, the last one may be the
  home key again. The band names the keys (short: G, g) instead of their degrees, which could be counted
  from the first or the last key; the menu says that its degrees are those of the home key. Each change is judged by itself, the second one only where the first
  was found. Applied dominants stay in their key. More than two changes would leave each key little more than V–I.
- **Play is one round button** that stops while it sounds; a switch beside it takes the cadence away. It is back on for each question.
- **Satzmodelle are asked in up to three short steps**: what the bass does (by step or in leaps, down or up), then the name, then the
  variant, which mostly differs in the upper voices (`GROUPS` in `models.ts`). A step with only one answer is left out. One model has one
  name in the whole app; chromatic versions are variants. Easy asks only the first question, against the clock medium does too; hard asks
  all everywhere. Movement, name and whole are counted apart. Against the clock the first tap stops the music and the time.
- **Satzmodelle lead towards the dictations.** The model is named and its bass written as degrees; held notes stay
  held, so that suspensions can be heard. Models with the same bass are meant to be told apart by the upper voices.
- **Passages like in a concerto** put sequences between ordinary chords. A tutti has Vordersatz, Fortspinnung and
  Epilog, a solo modulates and confirms the new key. The answer is written on paper and judged by yourself.
- **The final cadence arrives on the first beat of a bar** of two half notes; where it would not, the dominant is
  lengthened. Sequences may start on either half, which is good practice; the harmonic rhythm is not shaped further.
- **A sequence enters only where it is prepared.** No parallel fifths or octaves, dissonances are prepared and
  resolved. Diminutions come in levels and can be taken away afterwards.
- **Rhythms, contours and their order are counted, not invented.** Half bars of some 220 fast movements (opp. 6 and 8 and
  some 100 further concertos) give the rhythms, what follows what, how two bars are built (ABAB, AABC …) and the shapes relative to the chord. Only rhythms that
  occur in at least three movements are used, and only shapes of half a bar: no phrase of a piece is in the app. Notes may
  reach over the half bar.
- **A passage has a theme.** The opening states it, sequences often take up its beginning or its end, other parts contrast.
- **Of six versions the most Vivaldi-like is played** (`critic.ts`). A classifier that tells passages of the app from
  movements of Vivaldi scored 0.89 (tutti) and 0.86 (solo) before, and about 0.53 and 0.50 now; 0.5 would mean that it cannot tell.
  It only knows the 20 things it looks at, and the passages are chosen by the same things: a check, not a proof.
  The rules of voice leading always come first.
- **The metres come as often as in Vivaldi**: about 65 % common time, 17 % 3/4, 14 % 3/8, the rest 12/8, 9/8 and 6/8, as counted in
  the fast movements. Each family of metres has its own figures, accents, tempo and critic. A harmony that fills half a bar of common
  time fills a bar of 3/4, 3/8 or 9/8; two that share it get two crotchets and one in 3/4, or a bar each in 3/8. The score shows the metre.
- **Cadences in 3/4 may be hemiolas**: three harmonies of two crotchets, with the fourth and sixth on the dominant.
- **Diminutions are motifs, not decoration of single notes.** A part keeps one or two figures, the middle voice answers
  or accompanies, and tuttis and solos have their own: repeated notes and broken chords, octaves in the bass; in solos
  bariolage, waves of scales and repeated quavers, now and then syncopated. Figures and their weights follow a count of
  45 fast movements from opp. 3, 6 and 8 and of the sequences in them, not single passages: in tuttis the violins often go
  together, in solos the bass is calmer and the middle voice held, after the beat or silent. Two bars seldom repeat one
  figure: others answer it and it returns; in a sequence the answer comes within the bar, so that the steps stay alike.
  Now and then the bass has the semiquavers and the violins go in quavers.
  How often each voice repeats notes, steps and leaps was compared with them and with RV 156, 393, 395, 397 and 577.
  Dotted quavers with two quick notes and swift scales are rare guests, as in op. 8.
  Some solos have triplets, and a part that begins with them keeps them.
- **Figures lead into each other**: of several motifs that fit, the one that reaches the next harmony mostly by step is taken. In the solos
  of opp. 6 and 8 about 45 % of the figures do so and 12 % leap a fourth or fifth. Within a part the pace stays, and neighbouring
  parts contrast in pace or in kind (steps, broken chords, repeated notes). Some figures begin after a rest, like an upbeat.
- **Motifs belong together.** For each bar of opp. 6 and 8 in common time it was counted how it relates to the one before:
  a motif goes on (same rhythm, mostly also the same shape on other notes), or a new one keeps the end, the beginning or
  both halves in turn of the old one, or it contrasts in pace and kind. New motifs of the app do so about as often. A motif keeps its
  shape when it returns, a new one is joined by step more than a repeated one, and parts of solos often end with a breath.
- **Players show the motifs** (`gestures` in `mix.ts`): a sequence grows upwards and eases downwards, a bar played again is
  softer, a new motif begins firmly after a tiny breath; chords with a tritone get more bow, the ones they go to less. Sizes
  follow the rules of Friberg and Sundberg (KTH), without their changes of tempo.
- **Strokes bite and rustle** (`coloured` and `rustle` in `sampler.ts`): compared with eleven recordings, the overtones of the samples stood
  too still. Of seven remedies tried singly only two helped: some noise of bow and breath, which clean samples lack, and an edge that is brighter at the
  beginning of each stroke than after it. Uneven loudness, more wandering pitch and a second set of body resonances made no difference.
- **The bass speaks and lets go**: its notes are shorter before leaps and repeated notes, its stresses are stronger, and every stroke of middle
  length eases after its beginning, the low instruments most. In recordings the low register comes and goes 2 to 16 times a second, samples held it.
- **Bound notes slide a little** (`SLIDE` in `sampler.ts`): in solos some stepwise semiquavers and pairs of quavers are bound; the second begins
  a little on the side of the first and no stroke is heard. Voices with the same rhythm agree on how long their notes sound. Real recorded
  transitions between two notes would be better, but no free baroque library with them was found.
- **Left and right have less in common** (`floor` in `stage.ts`): one short set of reflections from close to the players, different for each ear.
- **Chords outside sequences may move in crotchets** (`QUICK` in `phrases.ts`), with figures only: a bar of common time in six has a new harmony on each
  crotchet; in Vivaldi it is one in five.
- **What is prepared in the background may take longer** (`MOST` in `quality.ts`): up to 0.7 seconds for a second of music, against 0.3 where somebody waits.
- **The balance follows the texture**: what moves most leads, the same rhythm goes along, repeated and held notes stay behind.
  The bass never steps back. Repeated quick notes differ slightly in recording, loudness and pitch; the tempo stays strict.
- **Lines are shaped, the beat is not.** Parts swell by about 2.6 dB and come back, bar lines and
  half bars weigh, repeated and leaping notes are detached, the last one grows to its close; a
  dissonance on the beat weighs and its resolution is light; some stepwise semiquavers of a solo are bound; long notes swell
  and the last ones ring. Louder notes of strings and winds are also brighter, by the amount measured between pp and ff in
  recordings of the University of Iowa (0.55 dB above 2 kHz for each dB). In tuttis the soloists play along with their groups,
  as was usual, and the keyboard has fuller chords; in solos it is thinner and sometimes broken.
- **Openings and closes follow the bass steps of the scores**: to and fro between tonic and dominant or fourth degree,
  closes on 4 – 5 – 1, 3 – 4 – 5 – 1 or 4 – 1 – 5 – 1, some of them hurried, with a harmony on each quaver.
- **A tutti can be a whole ritornello**, as an option and at the hard level: head, one or two
  sequences, cadence and mostly an epilogue, about 14 bars; only about every fourth stops on a half close in between, as
  in the scores; the opening ritornellos of 33 movements from opp. 6 and 8 have
  18 in the middle of their range. The head or the epilogue often comes twice with the same notes; the solution shows it once.
- **A tutti may begin in unison and end with an epilogue**, as about every tenth bar of the tuttis is in unison. The
  score then says "unis." and the keyboard adds no chord: the harmony is to be heard from the bass alone.
- **Violins lead the tuttis**, solos belong to them or to the flute. A long note before a close may have a trill.
- **Falling fifths vary as in the concertos**: about a third have applied dominants, rising pairs nearly half. A solo may
  close with the rule of the octave or a dominant pedal, a major key may borrow the chords before its last dominant
  from the minor. The name of the model stays the same, the score shows the difference.
- **The balance can be made harder.** As in recordings the bass can be weaker, more so in solos, and parts loud or soft.
  By default the melody of the ensemble is in front of the bass, far more so in solos; with the solution the bass can be brought to the front.
- **The continuo can change** (baroque ensemble): harpsichord, lute, or in solos only a viola as a high bass. The score
  keeps the written register, as the dictation asks for the bass and not for its octave.
- **Three voices, or four with a viola**, as an option. The viola completes the chords and holds what stays. It also takes
  the seventh of a dominant where it already has the note, so that the violins need not leap to it.
- **A bassoon plays now and then** (baroque ensemble, can be switched off): at random it joins the cello for a part, or
  takes over a solo, an octave lower than written. Then either only the continuo accompanies, always below the solo, or in
  a sequence only violas and violins, so that the bass lies among or above the bassoon's notes. In recordings of four
  bassoon concertos the low bass is silent for about a tenth of the solos; here it is more often, for practice.
- **The keyboard plays a figured bass** in decorated passages, one chord for each harmony, and does not double the figures.
  "Medium" is the pace of a recorded allegro.
- **Some decorated passages are in 3/4**, as several of the concertos: one harmony then lasts a bar of three crotchets.
- **The solution is a score of all voices**, with figures and marked dissonances, so that the voice leading can be read.
- **Weak spots come more often**, in every listening exercise and at every level; one switch turns it off. The weights come
  from the last rounds, newer ones count more, and what something is mistaken for comes along. Secure things stay in the
  round. In single degrees, chords and Satzmodelle a mistake also comes back two to four questions later. *Fortschritt*
  lists the weakest spots, but only where there are enough answers.
- **A mistake has a cause.** Right notes counted on in the old key are one mistake, not three wrong degrees. What the solution
  can tell is noted in every listening exercise: modulation missed, wrong goal, line shifted, another note of the chord, accidental
  missed, and for Satzmodelle movement, name or variant. The solution says it in a sentence.
- **A cause has its own round** (*Gezielt üben*, eight questions): not the same question again, but the one thing by itself in one key,
  then next to what it is confused with, then as difficult as the person's level. Afterwards an ordinary round asks it unexpectedly.
- **Ordinary rounds lean towards the mistakes without saying so** (`tune.ts`, the switch *Schwächen öfter üben*): what one exercise shows
  counts in the others; up to four of ten questions are made for the latest causes, mostly as a partner that begins alike and differs just where it
  went wrong, never next to each other. Often wrong: fewer figures. Hardly any more: longer. Just learnt: asked once more. A mistake also
  comes back in another shape in the same round. Nothing appears that the level does not have.
- ***Fortschritt* answers one question first: what to practise next**, at most three things with a button. Then each exercise in one
  line (level, secure or not, rising or falling); all other numbers open on a tap. The three tabs are built alike.
- **Solos modulate as often to each key as in the scores**: counted in 227 fast movements, where about 80 % of
  the changes of key go to a neighbour in the circle of fifths. From major V, II and VI lead, then III and IV; from minor III and
  V, then VI, IV and VII.
- **Sequences come as often as in the scores, and move as fast** (`WEIGHT` and `pace` in `sequences.ts`): the same program found repeated
  bars in those movements and in passages of the app. Falling fifths are more than a quarter of what can be told apart, four in ten in common
  time change harmony on each crotchet; rising 5–6 mostly takes a whole bar for a step. The rarest models come a little more often than there, for practice.
- **"Wo bin ich?"** stops a passage somewhere: name the degree in the bass, and in solos the key. The six keys
  offered are the neighbours in the circle of fifths, minor under its relative major. Noticing a modulation and naming its
  key are counted apart. It never stops on an applied dominant or while the key is still open, that is before the first dominant of the new key.
  Where a chord follows its own dominant (G7 to C in G major), both readings count as right, IV of the old key and I of the new one.
- **Exercises are calculated before they sound** (`clips.ts`), in parts of three seconds, and the next question while the present one
  is answered. Mixing many instruments live made phones crackle, above all in the background.
- **The halls are real ones**, and every player has a seat: a concert hall (Detmold), a chamber hall and a baroque church (both in
  Cremona). The second violins sit opposite the first ones or beside them, the listener near or further back. By default all three
  change from passage to passage, mostly the concert hall and seldom the church; the settings fix each of them. A passage keeps its
  room when it is heard again. The church is shortened and less of it is heard, most of all in the low notes, so that the bass stays clear from the back too.
  The settings change the reverberation and the bass of each hall, on top of the level of difficulty; a sample passage plays the change.
  A violone plays an octave below the cellos in a tutti. Width and low end were set by measuring against recordings of
  eleven baroque concertos; the melody stays in front of the bass.
- **The sound is set by measuring, not by taste.** The whole is compared with eleven recorded concertos in some 80 respects (tone,
  width, how partials, attacks and loudness move). On average it now differs from them about as much as one of them from the
  others. For that a group has two or three desks that are never quite together, held notes wander by a few cents, a soloist's long
  notes get a light vibrato, the groups float up to 18 ms around the strict beat as people do, keyboards, strings and winds share the
  tuning of Vallotti (piano and organ alone stay even), and the tone has more body and less edge than the closely recorded samples.
- **Quality follows the device, never the exercise.** The computing time of each passage decides about the next one: every
  player with an own place in the hall and groups of several desks, one shared place, or a shorter hall. Notes, balance and tempo are always the same.
- **"Wohin geht es?"** plays a progression and asks only for the key in which it closes, out of the same six. About four in five
  modulate; every one ends with V–I. The solution names what tells the goal: whether the old 1 or the old 7 fits the last chord,
  and whether that is major or minor (after Stevens, *Journal of Music Theory Pedagogy* 30).
- **A progression in major that closes on V after its own dominant** (C, then D7–G) counts as staying or as modulating to V,
  as long as the degrees fit the key that was named. ♯7 is accepted for the leading note in major.
- **Ordinary chords may come before a Satzmodell**, as an option and at the hard level: two to five that end on the dominant,
  some of them the beginning of another model that breaks off; about every fifth model still starts at once. Only the model
  is asked. The time runs from its first chord, and a tap before that counts as a mistake.
- **Every listening exercise has the same controls**: play with or without the cadence, stop, how far it is, how often it was
  heard. How often one may listen can be limited, as in a dictation. A round that was left continues with the plays that remain.
- **Your own answer can be heard** after a mistake: the same passage with the bass that was answered. **"Five similar
  questions"** are put next in the round, on what was wrong; after a concerto the missed model or the modulation starts such a round.
- **The solution is read while it sounds**: the score has bar lines, and the place that is played is marked.
- **Satzmodelle auf Zeit** is a switch of the Satzmodelle: one play, a tap as soon as the model is recognised. Only right answers enter the average.
- **Easy, medium, hard, own choice.** One tap starts a round; degrees, sequences, bass and continuo only show under
  *eigene Wahl*, which no level ever changes. After nine of ten right the next level is suggested.
- Rounds are stored after every answer. History and progress show them, with what was mistaken for what; they do
  not enter repetition.

## Player

- **Markers instead of an A–B loop.** You listen, tap where sections start, name them, and practise
  section by section. "Abschnitt wiederholen" loops the current section until you pause.
- **No repeat counts, no automatic key cycling.** Both were tried and removed: pressing play again is
  simpler, and transposing by hand is enough.
- **A minimal player.** Visible are only transport, waveform and markers. Tempo, transposition, count-in
  and volume live in one options panel (sliders icon next to the time); while something differs from the
  default the icon is highlighted and small badges show tempo and key.
- **The next step is always in the same place.** A bar at the bottom holds skip, give up and submit while
  practising, and the rating while comparing. On a tablet in landscape the player and the recordings
  stay on the left, notes scroll on the right.
- **Nothing plays into a recording.** Starting a recording stops all playback, and playing is locked
  until it ends. Own recordings always start at 100 % and are never transposed.
- **Pictures of notes cannot be transposed**, so they say which key they are in when you hear another one.
- **Speed keeps the pitch, transposition keeps the speed.** For MusicXML the app re-renders in the new
  key (exact); recordings are pitch-shifted.

## Forms and explanations

- **No walls of text.** An explanation waits behind a "?" next to what it explains. What one has to know for a task opens by
  itself the first time and never again. What changes with a choice, such as the note on a level, stays visible in one line.
- **The navigation is a sidebar**: the styles, with the exercises of the chosen one unfolded, below them Verlauf, Fortschritt and
  Einstellungen. From 1000 px of width it stays open; below that it is a drawer, and the bar says which style is on. Tapping another
  style opens it in place, tapping the chosen one leads to its start. Screens with notes and a player (Nachspielen, whole pieces)
  take the whole width. More styles only add a line. Navigation and start screen show only what can be practised: whole pieces and
  Nachspielen appear with their material, which comes in under Einstellungen, Material; no line points that out. What was left unfinished is offered only in
  its own style, one listening round per style. A floating bar at the bottom is kept as an idea for an optional second layout.
- **Settings are a list** that says how everything is set; each line opens its own page (on a tablet beside the list). Deleting has
  a page of its own.
- **A solution reads from top to bottom**: right or not and what it was; the own answer beside the solution, only where they
  differ; the degrees in columns, solution above the own ones; what went wrong; the score; then other answers to compare, folded up.
  The question itself is gone by then. "Five similar ones" and "continue" stand together at the lower edge.
- **No answer stands alone in a second row** (`Choice`): one row where all fit, otherwise rows of nearly equal length.
- **What is seldom changed is folded up** and shows its value while closed. The next step (start, check, continue) stays in
  reach at the lower edge.

## Material and privacy

- **No material in the app or the repository.** Teaching material usually belongs to its author. The
  app imports a library at runtime into private storage; CI blocks media and score files in git.
- **Folder names mean nothing; `model.json` is the truth.** Model ids are the stable keys for progress,
  edits and markers, so libraries can be rebuilt, renamed and extended.
- **Own exercises come from MusicXML** (Dorico, MuseScore, Sibelius export). A note-entry editor may follow.
- **Everything online is opt-in and private**: Drive sync uses the hidden app folder of the user's own
  Drive; the update check only fetches a small version file.

## Data

- **Old data is converted once, completely.** Formats of earlier versions are known only to
  `lib/legacy.ts`, which is used when something old comes in (database, backup, Drive, settings). The
  rest of the app knows one format.

## Platform

- **Svelte + Capacitor**: one small web code base, native where it matters (background audio, file
  saving, Google sign-in, installing updates).
- **A browser version for iPhone, iPad and computers**, published beside the APK from the same build. It runs offline and
  belongs on the home screen, because Safari may delete the data of a page that is not opened for a while. Google Drive
  sync, playing in the background and installing updates stay with the Android app.
- **Tablet first** (landscape and portrait, 8–13"), phone layout works. German UI, English optional.
