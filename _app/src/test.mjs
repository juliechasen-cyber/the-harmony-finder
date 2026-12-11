// node src/test.mjs [vocal.wav]  — checks key, notes and the pitch of every rendered harmony.
import { readFileSync, writeFileSync } from 'node:fs';
const D = new Function(['model.js', 'harmony.js', 'dsp.js'].map(f => readFileSync(new URL('./' + f, import.meta.url), 'utf8')).join('\n') + ';return {prepare,findNotes,writeParts,shiftCurve,renderPart,exampleVoice,trackPitch,lowpass,median,SCALE}')();
const sr = 44100, NAMES = 'C C# D D# E F F# G G# A A# B'.split(' '), nm = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);
let x; const file = process.argv[2];
if (file) { const b = readFileSync(file); x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); } else x = D.exampleVoice(sr);
let t = Date.now(); const p = D.prepare(x, sr), key = p.keys[0]; let bad = 0;
console.log('analyse', Date.now() - t, 'ms for', (x.length / sr).toFixed(1), 's; clarity', p.clarity.toFixed(2), 'tuning', p.tuning.toFixed(2));
console.log('keys', p.keys.slice(0, 3).map(k => NAMES[k.tonic] + ' ' + k.mode + ' ' + k.score.toFixed(2)).join(' | '));
const notes = D.findNotes(p.midi, p.rms, p.tuning, key); console.log(notes.length, 'notes:', notes.slice(0, 40).map(n => nm(n.m)).join(' '));
if (!file) {
  const want = 'D4 G4 B4 G4 B4 A4 G4 E4 D4 G4 B4 G4 B4 A4 D5'; if (notes.map(n => nm(n.m)).join(' ') !== want) { console.log('FAIL notes, want', want); bad++; }
  if (key.tonic !== 7 || key.mode !== 'major') { console.log('FAIL key'); bad++; }
}
const parts = D.writeParts(notes, key);
for (const part of ['hi', 'lo', 'top', 'dn8', 'up8']) {
  t = Date.now(); const y = D.renderPart(x, sr, p.marks, D.shiftCurve(notes, p.midi.length, parts[part]), { cents: 0, wander: 0, seed: 1 }); const ms = Date.now() - t;
  const q = D.trackPitch(D.lowpass(y, sr, 2500), sr); let off = [], peak = 0; for (const v of y) peak = Math.max(peak, Math.abs(v));
  for (const [i, n] of notes.entries()) if (n.b - n.a > 15 && n.m + parts[part][i] < 84 && n.m + parts[part][i] > 36) { const s = parts[part][i], e = []; for (let f = n.a + 5; f < n.b - 4; f++) if (q.midi[f] === q.midi[f]) e.push(q.midi[f] - p.midi[f] - s); if (e.length) off.push(D.median(e)); else off.push(99); }
  const wrong = off.filter(e => Math.abs(e) > 0.3).length; if (!file && wrong) bad++;
  console.log(part, ms + 'ms', notes.slice(0, 15).map((n, i) => nm(n.m + parts[part][i])).join(' '), '| median error', (D.median(off.map(Math.abs)) * 100).toFixed(1), 'cents, wrong', wrong + '/' + off.length, 'peak', peak.toFixed(2));
  if (process.argv[3]) writeFileSync(process.argv[3] + part + '.f32', Buffer.from(y.buffer));
}
process.exit(bad ? 1 : 0);
