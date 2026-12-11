// Harmony engine. Pure functions, no DOM: runs in a Web Worker and in node (test.mjs).
const HOP_S = 0.01, FMIN = 65, FMAX = 1050;
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const median = a => { if (!a.length) return 0; const s = Array.from(a).sort((p, q) => p - q); return s[s.length >> 1]; };
const mod = (a, n) => ((a % n) + n) % n;

function lowpass(x, sr, fc) {
  const M = 24, h = new Float64Array(2 * M + 1); let sum = 0;
  for (let i = -M; i <= M; i++) {
    const s = i ? Math.sin(2 * Math.PI * fc / sr * i) / (Math.PI * i) : 2 * fc / sr;
    sum += h[i + M] = s * (0.5 + 0.5 * Math.cos(Math.PI * i / (M + 1)));
  }
  const y = new Float32Array(x.length);
  for (let n = 0; n < x.length; n++) {
    let a = h[M] * x[n];
    for (let k = 1; k <= M; k++) a += h[M + k] * ((n - k >= 0 ? x[n - k] : 0) + (n + k < x.length ? x[n + k] : 0));
    y[n] = a / sum;
  }
  return y;
}

// Pitch track: YIN-style candidates every 10 ms, then the smoothest believable path through them.
function trackPitch(lp, sr, progress) {
  const D = Math.max(1, Math.round(sr / 14700)), fs = sr / D, N = Math.floor(lp.length / D);
  const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = lp[i * D];
  const hop = fs * HOP_S, F = Math.max(1, Math.floor(N / hop)), W = Math.round(fs * 0.025);
  const t0 = Math.floor(fs / FMAX), t1 = Math.ceil(fs / FMIN), d = new Float64Array(t1 + 2);
  const rms = new Float32Array(F), cands = [];
  for (let f = 0; f < F; f++) {
    const c = Math.round(f * hop); let e = 0;
    for (let j = Math.max(0, c - (W >> 1)), z = Math.min(N, c + (W >> 1)); j < z; j++) e += x[j] * x[j];
    rms[f] = Math.sqrt(e / W);
  }
  const loud = Float32Array.from(rms).sort()[Math.floor(F * 0.95)] || 0, gate = Math.max(loud * 0.025, 1e-4);
  for (let f = 0; f < F; f++) {
    const list = []; cands.push(list);
    if (progress && f % 500 === 0) progress(f / F);
    if (rms[f] < gate) continue;
    const c = Math.round(f * hop); let run = 0; d[0] = 1;
    for (let t = 1; t <= t1 + 1; t++) {
      const s = c - ((W + t) >> 1); let a = 0;
      const lo = Math.max(0, -s), hi = Math.min(W, N - s - t);
      for (let j = lo; j < hi; j++) { const q = x[s + j] - x[s + j + t]; a += q * q; }
      run += a; d[t] = run > 0 ? a * t / run : 1;
    }
    for (let t = t0; t <= t1; t++) if (d[t] < 0.6 && d[t] <= d[t - 1] && d[t] < d[t + 1]) {
      const den = d[t - 1] - 2 * d[t] + d[t + 1], o = den ? 0.5 * (d[t - 1] - d[t + 1]) / den : 0;
      const hz = fs / (t + o); list.push({ m: 69 + 12 * Math.log2(hz / 440), v: Math.max(0, d[t] - 0.25 * (d[t - 1] - d[t + 1]) * o) });
    }
    list.sort((p, q) => p.v - q.v); list.length = Math.min(list.length, 5);
    // A small penalty for lower readings of the same frame stops the tracker settling an octave too low.
    const top = Math.max(...list.filter(c => c.v < list[0].v + 0.12).map(c => c.m));
    for (const c of list) c.k = c.v + Math.max(0, top - c.m) * 0.009;
  }
  // Viterbi. The last state of every frame is "not singing".
  let cost = [0]; const back = [];
  for (let f = 0; f < F; f++) {
    const cur = cands[f], prev = f ? cands[f - 1] : [], nc = [], bk = [];
    for (let i = 0; i <= cur.length; i++) {
      const uv = i === cur.length; let best = Infinity, bi = 0;
      for (let j = 0; j < cost.length; j++) {
        const pu = j === cost.length - 1;
        const tr = uv ? (pu ? 0 : 0.2) : pu ? 0.2 : Math.min(1.2, Math.abs(cur[i].m - prev[j].m) * 0.09);
        if (cost[j] + tr < best) { best = cost[j] + tr; bi = j; }
      }
      nc.push(best + (uv ? 0.32 : cur[i].k)); bk.push(bi);
    }
    cost = nc; back.push(bk);
  }
  const midi = new Float32Array(F).fill(NaN); let s = cost.indexOf(Math.min(...cost)), clear = 0, loudN = 0;
  for (let f = F - 1; f >= 0; f--) { if (s < cands[f].length) midi[f] = cands[f][s].m; s = back[f][s]; }
  // Bridge tiny dropouts inside a held note so the harmony does not flicker.
  for (let f = 1; f < F; f++) if (midi[f] !== midi[f] && midi[f - 1] === midi[f - 1]) {
    let e = f; while (e < F && midi[e] !== midi[e] && rms[e] > loud * 0.1) e++;
    if (e < F && e - f <= 6 && Math.abs(midi[e] - midi[f - 1]) < 1.5) for (let k = f, u = midi[f - 1], v = midi[e]; k < e; k++) midi[k] = u + (v - u) * (k - f + 1) / (e - f + 1);
  }
  for (let f = 0; f < F; f++) if (rms[f] > loud * 0.2) { loudN++; if (cands[f].length && cands[f][0].v < 0.2) clear++; }
  return { midi, rms, clarity: loudN ? clear / loudN : 0 };
}

const voicedRuns = (midi, minLen) => {
  const runs = [];
  for (let f = 0; f < midi.length; f++) if (midi[f] === midi[f]) { let e = f; while (e < midi.length && midi[e] === midi[e]) e++; if (e - f >= minLen) runs.push([f, e]); f = e; }
  return runs;
};

function tuningOf(midi) {
  let a = 0, b = 0;
  for (const m of midi) if (m === m) { a += Math.cos(2 * Math.PI * m); b += Math.sin(2 * Math.PI * m); }
  return Math.atan2(b, a) / (2 * Math.PI);
}

// Turn the wobbling pitch line into steady notes. With a key, notes outside it need clearer evidence.
function findNotes(midi, rms, tuning, key) {
  const notes = [], CH = 4.5, inKey = key && new Set(SCALE[key.mode].map(s => (s + key.tonic) % 12));
  for (const [a, b] of voicedRuns(midi, 5)) {
    let lo = 200, hi = 0; for (let f = a; f < b; f++) { lo = Math.min(lo, midi[f]); hi = Math.max(hi, midi[f]); }
    lo = Math.floor(lo - tuning) - 1; hi = Math.ceil(hi - tuning) + 1;
    const S = hi - lo + 1; let cost = new Float64Array(S); const back = [];
    for (let f = a; f < b; f++) {
      let bi = 0; for (let s = 1; s < S; s++) if (cost[s] < cost[bi]) bi = s;
      const n = new Float64Array(S), bk = new Int16Array(S);
      for (let s = 0; s < S; s++) {
        const sw = cost[bi] + CH < cost[s], q = Math.min(2.5, Math.abs(midi[f] - tuning - lo - s));
        bk[s] = sw ? bi : s;
        n[s] = (sw ? cost[bi] + CH : cost[s]) + q * q + (inKey && !inKey.has(mod(lo + s, 12)) ? 0.15 : 0);
      }
      cost = n; back.push(bk);
    }
    let s = 0; for (let i = 1; i < S; i++) if (cost[i] < cost[s]) s = i;
    let end = b;
    for (let f = b - 1; f >= a; f--) {
      const p = back[f - a][s];
      if (f === a || p !== s) { let w = 0; for (let k = f; k < end; k++) w += rms[k]; notes.push({ a: f, b: end, m: lo + s, w }); end = f; }
      s = p;
    }
  }
  return tidy(notes.sort((p, q) => p.a - q.a));
}

// Slides between notes are not notes: fold very short pieces into a touching neighbour, then join repeats split by a blip.
function tidy(notes) {
  const out = notes.map(n => ({ ...n }));
  const join = (n, o) => { n.a = Math.min(n.a, o.a); n.b = Math.max(n.b, o.b); n.w += o.w; };
  for (let i = 0; i < out.length; i++) {
    const n = out[i], p = out[i - 1], q = out[i + 1]; if (n.b - n.a >= 9) continue;
    const tp = p && n.a - p.b <= 2, tq = q && q.a - n.b <= 2; if (!tp && !tq) continue;
    join(tq && (!tp || Math.abs(q.m - n.m) <= Math.abs(p.m - n.m)) ? q : p, n); out.splice(i--, 1);
  }
  for (let i = 1; i < out.length; i++) if (out[i].m === out[i - 1].m && out[i].a - out[i - 1].b <= 3) { join(out[i - 1], out[i]); out.splice(i--, 1); }
  return out.filter(n => n.b - n.a >= 6);
}

// One mark per vocal-cord pulse, so grains can be re-spaced without changing the vowel.
function pitchMarks(lp, midi, sr) {
  const hop = sr * HOP_S, N = lp.length, marks = [];
  let up = 0, dn = 0; for (let i = 0; i < N; i++) { const v = lp[i]; if (v > 0) up += v * v * v; else dn -= v * v * v; }
  const pol = up >= dn ? 1 : -1;
  for (const [a, b] of voicedRuns(midi, 3)) {
    const s0 = Math.max(0, Math.round((a - 0.5) * hop)), s1 = Math.min(N - 1, Math.round((b - 0.5) * hop));
    const period = t => { const p = Math.min(b - 1, Math.max(a, t / hop)), i = Math.floor(p), j = Math.min(b - 1, i + 1), m = midi[i] + (midi[j] - midi[i]) * (p - i); return sr / (440 * 2 ** ((m - 69) / 12)); };
    let seed = s0; for (let i = s0; i <= s1; i++) if (lp[i] * pol > lp[seed] * pol) seed = i;
    const step = (m, dir) => {
      const T = period(m), c = m + dir * T, r = Math.max(2, Math.round(T * 0.16)), H = Math.round(T * 0.6), c0 = Math.round(c), m0 = Math.round(m);
      let best = -9, bo = 0, pk = 1e-9; const sc = [];
      for (let o = -r; o <= r; o++) pk = Math.max(pk, Math.abs(lp[c0 + o] || 0));
      for (let o = -r; o <= r; o++) {
        let xy = 0, xx = 1e-9, yy = 1e-9;
        for (let k = -H; k <= H; k += 2) { const u = lp[m0 + k] || 0, v = lp[c0 + o + k] || 0; xy += u * v; xx += u * u; yy += v * v; }
        const q = xy / Math.sqrt(xx * yy) + 0.12 * pol * (lp[c0 + o] || 0) / pk - 0.1 * Math.abs(o) / r;
        sc.push(q); if (q > best) { best = q; bo = o; }
      }
      const k = bo + r, l = sc[k - 1], h = sc[k + 1]; let fr = 0;
      if (l !== undefined && h !== undefined) { const den = l - 2 * best + h; if (den < 0) fr = Math.max(-0.5, Math.min(0.5, 0.5 * (l - h) / den)); }
      return c0 + bo + fr + (m - m0);
    };
    const L = [], R = [seed];
    for (let m = seed; ;) { const n = step(m, 1); if (n > s1 || n <= m) break; R.push(n); m = n; }
    for (let m = seed; ;) { const n = step(m, -1); if (n < s0 || n >= m) break; L.push(n); m = n; }
    const t = L.reverse().concat(R); if (t.length < 3) continue;
    marks.push({ t, T: t.map((_, i) => i === 0 ? t[1] - t[0] : i === t.length - 1 ? t[i] - t[i - 1] : (t[i + 1] - t[i - 1]) / 2) });
  }
  return marks;
}

function shiftCurve(notes, F, shift) {
  const raw = new Float32Array(F).fill(NaN);
  notes.forEach((n, i) => raw.fill(shift[i], n.a, n.b));
  let l = NaN; for (let f = 0; f < F; f++) raw[f] === raw[f] ? l = raw[f] : raw[f] = l;
  l = 0; for (let f = F - 1; f >= 0; f--) raw[f] === raw[f] ? l = raw[f] : raw[f] = l;
  const out = new Float32Array(F);
  for (let f = 0; f < F; f++) { let s = 0; for (let k = -2; k <= 2; k++) s += raw[Math.min(F - 1, Math.max(0, f + k))]; out[f] = s / 5; }
  return out;
}

// Pitch-synchronous overlap-add: keeps the singer's own tone while moving the pitch.
function renderPart(x, sr, marks, shift, take) {
  const N = x.length, y = new Float32Array(N), cover = new Float32Array(N), hop = sr * HOP_S, F = shift.length;
  const ph = take.seed * 1.7, at = (t) => { const p = Math.min(F - 1, Math.max(0, t / hop)), i = Math.floor(p), j = Math.min(F - 1, i + 1), s = t / sr;
    return shift[i] + (shift[j] - shift[i]) * (p - i) + (take.cents + take.wander * (Math.sin(s * 2.1 + ph) * 0.6 + Math.sin(s * 5.3 + ph * 2.3) * 0.4)) / 100; };
  for (const { t, T } of marks) {
    for (let i = 0; i < t.length; i++) for (let n = Math.max(0, Math.ceil(t[i] - T[i])), z = Math.min(N - 1, t[i] + T[i]); n <= z; n++) cover[n] += 0.5 + 0.5 * Math.cos(Math.PI * (n - t[i]) / T[i]);
    let i = 0;
    for (let ts = t[0]; ts <= t[t.length - 1];) {
      while (i < t.length - 1 && Math.abs(t[i + 1] - ts) <= Math.abs(t[i] - ts)) i++;
      const r = 2 ** (at(ts) / 12), P = T[i], g = 1 / Math.sqrt(r), off = t[i] - ts;
      for (let n = Math.max(0, Math.ceil(ts - P)), z = Math.min(N - 1, ts + P); n <= z; n++) {
        const s = n + off, k = Math.floor(s), u = s - k; if (k < 1 || k + 2 >= N) continue;
        const p0 = x[k - 1], p1 = x[k], p2 = x[k + 1], p3 = x[k + 2];
        const v = p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
        y[n] += v * g * (0.5 + 0.5 * Math.cos(Math.PI * (n - ts) / P));
      }
      ts += P / r;
    }
  }
  // Breaths and consonants stay, quieter, so stacked parts do not hiss.
  for (let n = 0; n < N; n++) y[n] += x[n] * Math.max(0, 1 - cover[n]) * 0.4;
  return y;
}

// Example melody: opening of "Amazing Grace" (public domain), sung by a synthetic "ah".
function exampleVoice(sr) {
  const tune = [[62, 1], [67, 2], [71, .5], [67, .5], [71, 2], [69, 1], [67, 2], [64, 1], [62, 2], [62, 1], [67, 2], [71, .5], [67, .5], [71, 2], [69, 1], [74, 4]], beat = 0.62;
  const total = tune.reduce((a, n) => a + n[1], 0) * beat + 0.6, x = new Float32Array(Math.round(total * sr)), K = 22, ph = new Float64Array(K + 1);
  const gain = f => [[700, 110, 1], [1220, 120, .5], [2600, 180, .22], [3300, 220, .12]].reduce((a, [c, w, g]) => a + g / (1 + ((f - c) / w) ** 2), 0.02);
  let t0 = 0.25, cur = tune[0][0]; const breaths = new Set([8]);
  tune.forEach(([m, b], i) => {
    const len = b * beat, a = Math.round(t0 * sr), z = Math.round((t0 + len) * sr), rel = breaths.has(i) ? 0.25 : 0.05;
    const amp = new Float64Array(K + 1); for (let k = 1; k <= K; k++) { const f = k * 440 * 2 ** ((m - 69) / 12); amp[k] = f < 9000 ? gain(f) / Math.sqrt(k) : 0; }
    for (let n = a; n < z; n++) {
      const t = (n - a) / sr, left = (z - n) / sr; cur += (m - cur) * (1 - Math.exp(-1 / (sr * 0.022)));
      const f = 440 * 2 ** ((cur + 0.22 * Math.min(1, t / 0.5) * Math.sin(2 * Math.PI * 5.4 * t) - 69) / 12), env = Math.min(1, t / 0.05, left / rel) ** 1.3; let v = 0;
      for (let k = 1; k <= K; k++) { ph[k] += 2 * Math.PI * k * f / sr; v += amp[k] * Math.sin(ph[k]); }
      x[n] = v * env * 0.3;
    }
    t0 += len;
  });
  return x;
}

function prepare(x, sr, progress) {
  const lp = lowpass(x, sr, 2500), p = trackPitch(lp, sr, progress), tuning = tuningOf(p.midi);
  const first = findNotes(p.midi, p.rms, tuning, null), keys = rankKeys(first);
  return { lp, ...p, tuning, keys, marks: pitchMarks(lp, p.midi, sr) };
}
