// node eval.mjs model.json [odd|even] : key and harmony quality on songs the tables never saw
import { readFileSync } from 'node:fs';
const load = (over = {}) => new Function(readFileSync('eng/model.js', 'utf8') + readFileSync('eng/harmony.js', 'utf8') + ';Object.assign(W,' + JSON.stringify(over.W || {}) + ');return {rankKeys,chordOdds:(n,h)=>({odds:chordOdds(n,h)}),arrange,homeOf,CH,HOME,W}')();
const mod = (a, n) => ((a % n) + n) % n, rel = k => k.mode === 'major' ? k.tonic : (k.tonic + 3) % 12;
export const toNotes = s => s.mel.map(([a, b, m]) => ({ a: Math.round(a * 100), b: Math.round(b * 100), m })).filter(x => x.b > x.a);
export function run(D, songs, pick, opt = {}) {
  const T = {}; let n = 0, ex = 0, rl = 0, chT = 0, chOK = 0, full = 0, fullT = 0; const mv = {}, gaps = {};
  songs.forEach((s, si) => { if (s.keys.length !== 1 || !pick(si)) return; const notes = toNotes(s); if (notes.length < 8) return; const K = { tonic: s.keys[0][2], mode: s.keys[0][3] };
    const k = D.rankKeys(notes)[0]; n++; if (k.tonic === K.tonic && k.mode === K.mode) ex++; if (rel(k) === rel(K)) rl++;
    if (opt.keyOnly) return; const home = rel(opt.trueKey ? K : k);
    let odds = D.chordOdds(notes, home).odds;
    if (opt.oracle) odds = notes.map((q, i) => { const v = new Float64Array(D.CH.length); for (const c of s.chords) { const o = Math.min(q.b / 100, c[1]) - Math.max(q.a / 100, c[0]); if (o <= 0) continue; const iv = c[4].map(p => mod(p - c[2], 12)), d = mod(c[2] - home, 12), t = iv.includes(4) ? 'maj' : iv.includes(3) ? 'min' : null; let z = D.CH.findIndex(x => x.r === d && (!t || x.q === t)); if (z < 0) z = D.CH.findIndex(x => x.r === d); if (z >= 0) v[z] += o; } const z = v.reduce((a, b) => a + b); return z ? Array.from(v, x => x / z) : odds[i]; });
    const P = { lead: notes.map(q => q.m) }; P.hi = D.arrange(notes, odds, home, 'hi'); P.lo = D.arrange(notes, odds, home, 'lo'); P.top = D.arrange(notes, odds, home, 'top', P.hi);
    for (const p in P) { const M = mv[p] ??= { n: 0, s: 0, leap: 0 }, G = gaps[p] ??= {}; P[p].forEach((h, i) => { if (i) { const a = Math.abs(h - P[p][i - 1]); M.n++; M.s += a; if (a > 5) M.leap++; } const g = Math.abs(h - notes[i].m); G[g] = (G[g] || 0) + 1; }); }
    notes.forEach((q, i) => { for (const c of s.chords) { const a = q.a / 100, b = q.b / 100, o = Math.min(b, c[1]) - Math.max(a, c[0]); if (o <= 0.02) continue;
      const g = odds[i].indexOf(Math.max(...odds[i])); chT += o; if (c[4].includes(mod(D.CH[g].t[0] + home, 12)) && c[4].includes(mod(D.CH[g].t[1] + home, 12)) && mod(D.CH[g].r + home, 12) === c[2]) chOK += o;
      if (c[4].includes(mod(q.m, 12))) { fullT += o; const z = new Set([P.lead[i], P.hi[i], P.lo[i]].map(v => mod(v, 12))); if (c[4].slice(0, 3).every(v => z.has(v))) full += o; }
      for (const p in P) { const h = mod(P[p][i], 12), R = T[p] ??= { t: 0, ch: 0, cl: 0, lt: 0, lch: 0, lcl: 0 }, inn = c[4].includes(h), cl = !inn && c[4].some(v => [1, 11].includes(mod(h - v, 12))), L = b - a >= 0.4;
        R.t += o; if (inn) R.ch += o; if (cl) R.cl += o; if (L) { R.lt += o; if (inn) R.lch += o; if (cl) R.lcl += o; } } } });
  });
  return { n, exact: ex / n, same: rl / n, chord: chOK / chT, triad: full / fullT, T, mv, gaps };
}
export const show = (t, r) => { console.log(`${t}: ${r.n} songs | key exact ${r.exact.toFixed(3)} same notes ${r.same.toFixed(3)} | chord right ${r.chord.toFixed(3)} full triad ${r.triad.toFixed(3)}`);
  for (const p in r.T) { const q = r.T[p], m = r.mv[p], G = r.gaps[p], N = Object.values(G).reduce((a, b) => a + b); console.log('  ' + p.padEnd(5), 'in chord', (q.ch / q.t).toFixed(3), 'rubs', (q.cl / q.t).toFixed(3), '| held: in', (q.lch / q.lt).toFixed(3), 'rubs', (q.lcl / q.lt).toFixed(3), '| step', (m.s / m.n).toFixed(2), 'leaps', (m.leap / m.n).toFixed(3), '| gaps', Object.entries(G).filter(e => e[1] / N > .02).map(e => e[0] + ':' + Math.round(e[1] / N * 100)).join(' ')); } };
export { load };
if (process.argv[1].endsWith('eval.mjs')) {
  const D = load(), ids = JSON.parse(readFileSync('ev/testids.json'));
  for (const f of ['pop', 'nott', 'ewld', 'hymn']) { const t = new Set(ids[f]), S = JSON.parse(readFileSync(`ev/${f}.json`)).filter(s => t.has(s.id)); show(f, run(D, S, () => true)); }
}
