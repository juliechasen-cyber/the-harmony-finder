# Harmony finder

Record one voice, get harmony parts you can hear, edit, learn and download.

**[Try it: open the Harmony finder](https://claude.ai/artifact/9Y4nJ7DYcbmRD9mUJskHpa)** (opens on claude.ai)

![The Harmony finder showing the example melody, harmony notes on a pitch grid, and the parts, key and download panels](docs/screenshot.png)

## What it does

- Choose a vocal recording (one voice, no instruments). The app finds the notes and the key.
- Pick a stack: Duet, Trio, Pop stack or Choir. Parts include octave above, top, high, low and octave below, with the lead vocal in the middle.
- Turn each part on or off, set its volume, or tap **Hear alone** to learn it by itself.
- Tap a harmony note to move it. Loop any section.
- If notes sound off, try another key.
- Add an instrumental as a backing track (optional).
- Download the full mix as MP3.

It runs in the browser and uploads nothing. Open `harmony-finder.html` on its own, no install.

## Files

- `harmony-finder.html`: the finished single-file app
- `_app/src/`: the source it is built from. Do not edit the HTML by hand.
- `_app/training/`: scripts for the model that picks harmony notes
- `01_record/`, `02_harmonize/`: folders for each song's recording and harmonies (kept out of git)

## Build and test

```
node _app/src/test.mjs
python3 _app/build.py
```

Built by Julie Chasen.
