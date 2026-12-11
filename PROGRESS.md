# Progress: the harmony finder

Last updated 2026-12-11

## Done
- App built and filed in this folder (`harmony-finder.html`, source in `_app/src/`)
- Tested in Chrome and Safari's engine: upload, play, note edits, presets, MP3 download
- Footer credit added: "Built by Julie Chasen" with her email
- Published at https://claude.ai/artifact/9Y4nJ7DYcbmRD9mUJskHpa (version 1797021031-b459). The link is set to public, so friends can open it. Whether it opens without a Claude account is not checked.

## Not checked
- MP3 download from the real link on a phone (only tested in a simulated sandbox)
- Opening the link signed out, in a private window

## Next, only if Julie asks
- Own web address (free Vercel plan) so friends need no Claude sign-in
- Fixes after she tries her own recordings

## To republish
Edit `_app/src/`, run `node _app/src/test.mjs`, then `python3 _app/build.py`, then publish `harmony-finder.html` as index.html. The artifact is public, so the publish must pass shared_live "public" and artifact_title "Harmony finder".

On GitHub (private): https://github.com/juliechasen-cyber/the-harmony-finder. This folder is its own git repo, separate from the workspace repo. Push changes from here.
