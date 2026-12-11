# The harmony finder: the pipeline

Record it, harmonize it, sing it.

| Stage | Job | Input | Output | Human check |
|---|---|---|---|---|
| `01_record` | one clean solo vocal per song | Julie's voice | `output/<song>.m4a` | one voice, no instruments |
| `02_harmonize` | harmonies for that song | 01's output | `output/<song> - <part>.mp3` | does every note sound right? |

Factory (same for every song): `harmony-finder.html` and `_app/`
Product (new for each song): each stage's `output/`, kept out of git

A song is done when its file is in `02_harmonize/output/`.
