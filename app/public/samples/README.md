# Instrument samples

Free recordings of single notes, used to play cadences, scale degrees and MusicXML scores. No teaching material.

| folder | instrument | source | licence |
|---|---|---|---|
| `piano` | Yamaha C5 grand piano | *Salamander Grand Piano V3* by Alexander Holm, <https://archive.org/details/SalamanderGrandPianoV3> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `organ` | pipe organ, stopped flute | *VSCO 2: Community Edition* by Versilian Studios (Sam Gossner, Simon Dalzell), <https://github.com/sgossner/VSCO-2-CE> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `flute` | flute with vibrato | as above | CC0 1.0 |
| `bassoon` | bassoon | as above | CC0 1.0 |
| `violone` | double bass without vibrato, in place of a violone | as above | CC0 1.0 |
| `harpsichord` | French harpsichord | *Versilian Community Sample Library* by Versilian Studios, <https://github.com/sgossner/VCSL> | CC0 1.0 |
| `italian` | Italian harpsichord | as above | CC0 1.0 |
| `positive` | Renaissance organ, 8' | as above | CC0 1.0 |
| `recorder` | baroque tenor and (from d'') alto recorder | as above | CC0 1.0 |
| `solocello` | cello without vibrato, played by Kamila Borowiak | *Karoryfer x bigcat cello* by Karoryfer Lecolds and bigcat instruments, <https://github.com/sfzinstruments/karoryfer-bigcat.cello> | CC0 1.0 |
| `lute` | classical guitar with nylon strings, in place of a lute | *Spanish classical guitar* by roberto@zenvoid.org, FreePats project, <https://github.com/freepats/spanish-classical-guitar> | CC0 1.0 |
| `violin1`, `violin2`, `viola`, `cello`, `solo` | string sections, solo violin | *Sonatina Symphonic Orchestra* by Mattias Westlund, continued by Peter Eastman, <https://github.com/peastman/sso> | [CC Sampling Plus 1.0](https://creativecommons.org/licenses/sampling+/1.0/) |
| `hall` | the concert hall in Detmold, measured from seven places on its stage | *Open Database of Spatial Room Impulse Responses at Detmold University of Music* by Sebastià V. Amengual Garí, Banu Sahin, Dusty Eddy and Malte Kob, <https://doi.org/10.5281/zenodo.4007388>, set C, seat 57 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `hall/chamber` | the Auditorium Arvedi of the violin museum in Cremona, from five places on its stage | *The Sound of the Violin's Home: A Higher-Order Room Impulse Response Dataset of the Arvedi Auditorium in Cremona* by Federico Miotello, Gioele Greco, Paolo Ostan, Francesca Del Gaudio, Luca Comanducci, Raffaele Malvermi, Mirco Pezzoli and Fabio Antonacci, <https://zenodo.org/records/20098848>, seat A309 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `hall/church` | the church of Santi Marcellino e Pietro in Cremona, from three places | *ChurchIR: A Dataset of Multichannel Church Impulse Responses for Spatial Audio Applications* by Riccardo Giampiccolo, Sofia Parrinelli and Fabio Antonacci, <https://doi.org/10.5281/zenodo.14901751>, third row | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

`short-…` holds real short notes of the same players, from the same source, in several takes (`a`, `b` …) or for more
notes, so that a repeated note never sounds twice the same.

The recordings of the Sonatina orchestra may only be passed on **non-commercially**, with credit. Replace them before selling anything that
contains them. Everything else here may also be used commercially.

Changes: every third note or so, shortened, level evened out, encoded as MP3; all but the piano tuned to
equal temperament at a' = 440 Hz; organ, flute and bassoon mono,
with a crossfaded loop, and so is the double bass; the hall made stereo from an omnidirectional and a figure-of-eight microphone (mid and side), without the direct sound and faded out after 1.25 s; the two rooms in Cremona made stereo in the same way from spherical microphones, faded out after 1.35 s and 2.4 s, the church with a shorter reverberation, as when it is full; solo cello, recorder and small organ mono, slow swells evened out; the string sections keep their own loop points. File names are MIDI note numbers.

`tools/samples.sha256` lists these files; `tools/privacy_check.py` accepts exactly them and no other audio.
