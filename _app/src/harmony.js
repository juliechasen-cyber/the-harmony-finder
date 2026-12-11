// Which chord is the tune sitting on, and which note should each harmony part sing over it?
// "Home" is the major scale that shares the song's notes (C for both C major and A minor).
const CH = [[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [7, 'maj'], [9, 'min'], [4, 'maj'], [2, 'maj'], [9, 'maj'], [10, 'maj'], [5, 'min']]
  .map(([r, q]) => ({ r, q, t: [r, (r + (q === 'maj' ? 4 : 3)) % 12, (r + 7) % 12] }));
const NC = CH.length, HOME = [0, 2, 4, 5, 7, 9, 11], m12 = a => ((a % 12) + 12) % 12;
const homeOf = key => key.mode === 'major' ? key.tonic : (key.tonic + 3) % 12;
// 0 = belongs to the chord, 1 = a half step from a chord note (the "wrong note" sound), between = passes unnoticed
const MISFIT = CH.map(c => Array.from({ length: 12 }, (_, p) => c.t.includes(p) ? 0 : c.t.some(q => m12(p - q) === 1 || m12(q - p) === 1) ? 1 : m12(p - c.r) === 10 ? 0.4 : 0.55));

// ---- the two small learned networks: one names the key, one names the chord under each note ----
function unpack({ m, b }) {
  const s = atob(b), P = {}; let o = 0;
  for (const [name, shape, scale] of m) { const n = shape.reduce((p, q) => p * q), v = new Float32Array(n); for (let i = 0; i < n; i++) { const c = s.charCodeAt(o++); v[i] = (c > 127 ? c - 256 : c) * scale; } P[name] = v; }
  return P;
}
const NET = {}; const net = k => NET[k] ??= unpack(MODEL[k]);
const sig = v => 1 / (1 + Math.exp(-v));
function linear(P, name, X, relu) {
  const B = P[name + '.bias'], A = P[name + '.weight'], H = B.length, I = A.length / H;
  return X.map(x => { const y = new Float32Array(H); for (let h = 0; h < H; h++) { let v = B[h]; for (let i = 0; i < I; i++) v += A[h * I + i] * x[i]; y[h] = relu && v < 0 ? 0 : v; } return y; });
}
function gru(P, name, X) {
  const N = X.length, pass = back => {
    const s = back ? '_l0_reverse' : '_l0', A = P[name + '.weight_ih' + s], U = P[name + '.weight_hh' + s], ba = P[name + '.bias_ih' + s], bu = P[name + '.bias_hh' + s], H = ba.length / 3, I = X[0].length, out = new Array(N); let h = new Float32Array(H);
    for (let k = 0; k < N; k++) {
      const t = back ? N - 1 - k : k, x = X[t], a = new Float32Array(3 * H), u = new Float32Array(3 * H), g = new Float32Array(H);
      for (let r = 0; r < 3 * H; r++) { let p = ba[r], q = bu[r]; for (let i = 0; i < I; i++) p += A[r * I + i] * x[i]; for (let i = 0; i < H; i++) q += U[r * H + i] * h[i]; a[r] = p; u[r] = q; }
      for (let i = 0; i < H; i++) { const r = sig(a[i] + u[i]), z = sig(a[H + i] + u[H + i]); g[i] = (1 - z) * Math.tanh(a[2 * H + i] + r * u[2 * H + i]) + z * h[i]; }
      out[t] = h = g;
    }
    return out;
  };
  const f = pass(false), b = pass(true); return f.map((v, i) => { const o = new Float32Array(v.length * 2); o.set(v); o.set(b[i], v.length); return o; });
}
// What the networks see of each note: scale position, length, gaps and the steps around it.
function describe(notes, home) {
  const N = notes.length, mid = a => { const s = [...a].sort((p, q) => p - q), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }, lg = v => Math.max(-2.5, Math.min(2.5, Math.log(Math.max(v, 0.03) / 0.3))), cl = (v, m) => Math.max(-m, Math.min(m, v));
  const len = notes.map(n => (n.b - n.a) / 100), ml = mid(len), mm = mid(notes.map(n => n.m)), gap = i => i < 0 || i >= N - 1 ? 2 : Math.min(2, Math.max(0, notes[i + 1].a - notes[i].b) / 100);
  return notes.map((n, i) => {
    const x = new Float32Array(22); x[m12(n.m - home)] = 1;
    const p = i ? cl((n.m - notes[i - 1].m) / 6, 2) : 0, q = i < N - 1 ? cl((notes[i + 1].m - n.m) / 6, 2) : 0;
    x.set([lg(len[i]), lg(i < N - 1 ? (notes[i + 1].a - n.a) / 100 : len[i]), gap(i - 1), gap(i), p, q, Math.abs(p), Math.abs(q), cl((n.m - mm) / 6, 3), lg(len[i] / ml * 0.3)], 12); return x;
  });
}
function chordOdds(notes, home) {
  if (!notes.length) return [];
  const P = net('chord'), y = linear(P, 'out', gru(P, 'g2', gru(P, 'g1', linear(P, 'inp', describe(notes, home), true))));
  return y.map(v => { const m = Math.max(...v), e = Array.from(v, a => Math.exp(a - m)), z = e.reduce((a, b) => a + b); return e.map(a => a / z); });
}
function rankKeys(notes) {
  if (!notes.length) return [{ tonic: 0, mode: 'major', score: 0 }];
  // A long song does not need every note to settle the key.
  const P = net('key'), use = notes.length > 240 ? notes.slice(0, 160).concat(notes.slice(-80)) : notes, out = [];
  for (let h = 0; h < 12; h++) {
    const y = linear(P, 'out', gru(P, 'g1', linear(P, 'inp', describe(use, h), true))); let a = 0, b = 0, n = 1e-6;
    for (const [e, c, m] of y) { const w = Math.log1p(Math.exp(c)); a += e * w; b += m * w; n += w; }
    const pm = sig(b / n); out.push({ tonic: h, mode: 'major', score: a + Math.log(1 - pm + 1e-9) }, { tonic: (h + 9) % 12, mode: 'minor', score: a + Math.log(pm + 1e-9) });
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---- writing the parts ----
const GAP = { 2: 1.1, 3: 0, 4: 0, 5: 0.12, 6: 0.45, 7: 0.3, 8: 0.32, 9: 0.4, 10: 0.9, 11: 1.4, 12: 0.9 };
const W = { chord: 1.6, scale: 0.9, move: 0.035, leap: 0.1, hold: 0.3, shape: 0.03 };
// One singable line: fits the chords, keeps a natural distance from the tune, moves no more than it must.
function arrange(notes, odds, home, part, under) {
  const N = notes.length, cand = [], cost = [], from = [], dir = part === 'lo' ? -1 : 1, out = new Array(N); if (!N) return out;
  for (let i = 0; i < N; i++) {
    const n = notes[i], base = part === 'top' ? under[i] : n.m, w = W.chord * Math.min(1, 0.25 + (n.b - n.a) / 40), cs = [], co = [], fr = [];
    for (let g = 2; g <= 12; g++) {
      const h = base + dir * g, p = m12(h - home); let c = GAP[g], mis = 0, inn = 0;
      if (part === 'top') { const q = h - n.m; c += q > 12 ? 0.3 * (q - 12) : q === 12 ? 0.25 : q === 11 || q === 6 ? 0.2 : 0; }
      for (let s = 0; s < NC; s++) { mis += odds[i][s] * MISFIT[s][p]; if (CH[s].t.includes(p)) inn += odds[i][s]; }
      c += w * mis; if (!HOME.includes(p)) c += W.scale * (1 - inn);
      let best = 0, bi = -1;
      if (i) {
        const rest = (n.a - notes[i - 1].b) / 100, k = rest > 1 ? 0.3 : 1, dm = n.m - notes[i - 1].m; best = Infinity;
        for (let j = 0; j < cand[i - 1].length; j++) { const dh = h - cand[i - 1][j], a = Math.abs(dh), v = cost[i - 1][j] + k * (W.move * a + W.leap * Math.max(0, a - Math.max(4, Math.abs(dm))) + (dm === 0 && a ? W.hold : 0) + W.shape * Math.abs(dh - dm)); if (v < best) { best = v; bi = j; } }
      }
      cs.push(h); co.push(c + best); fr.push(bi);
    }
    cand.push(cs); cost.push(co); from.push(fr);
  }
  let j = cost[N - 1].indexOf(Math.min(...cost[N - 1]));
  for (let i = N - 1; i >= 0; i--) { out[i] = cand[i][j]; j = from[i][j]; }
  return out;
}
// Every part as semitones from the lead, note by note.
function writeParts(notes, key) {
  const home = homeOf(key), odds = chordOdds(notes, home), hi = arrange(notes, odds, home, 'hi'), lo = arrange(notes, odds, home, 'lo'), top = arrange(notes, odds, home, 'top', hi), d = v => v.map((h, i) => h - notes[i].m);
  return { hi: d(hi), lo: d(lo), top: d(top), up8: notes.map(() => 12), dn8: notes.map(() => -12) };
}
