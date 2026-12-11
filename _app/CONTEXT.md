# _app: how the app is built

Edit `src/`, then `python3 _app/build.py` writes `../harmony-finder.html`. Then republish the phone copy.

| File | Job |
|---|---|
| `src/page.html` | the screen, playback, downloads |
| `src/dsp.js` | finds the notes, sings the parts in the same voice |
| `src/harmony.js` | finds the key and likely chords, writes each part |
| `src/model.js` | learned tables used by `harmony.js`; made by `training/export.py` |
| `src/lame.js` | MP3 encoder (lamejs 1.2.7, LGPL) |
| `training/` | how the tables were learned, for reference. The song data is not kept here |

**Test:** `node _app/src/test.mjs` (add a raw 44.1 kHz mono f32 file to check a real voice).

## Measured 2026-12-10
- 40 real amateur singers (vocadito, CC BY 4.0): steady note right 90.8% of the time; two human annotators agree with each other 91.6%.
- 515 held-back songs (POP909, Nottingham, OpenEWLD, Open Hymnal), average of the four sets, old plain thirds and fifths → now:
  harmony a half step from a chord note 24% → 14%; harmony in the chord 51% → 71%; right scale 88% → 96%.

## Limits
One voice only. Chords are guessed from the melody, not read from a backing track. Edits are not saved. The phone copy saves MP3 only.
