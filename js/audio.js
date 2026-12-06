// Áudio da narração: decodificar, juntar vários arquivos, compactar pausas longas (o "atropelado"
// do programa Python), acelerar sem mudar o tom (WSOLA), normalizar e reamostrar.

let _ctx = null;
function ctx() {
  if (!_ctx) _ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  return _ctx;
}

export async function decodeFile(file) {
  const buf = await file.arrayBuffer();
  return await ctx().decodeAudioData(buf);
}

export function toMono(ab) {
  const n = ab.length, ch = ab.numberOfChannels;
  const out = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / ch; }
  return out;
}

export async function resample(samples, fromRate, toRate) {
  if (fromRate === toRate) return samples.slice();
  const len = Math.ceil(samples.length * toRate / fromRate);
  const off = new OfflineAudioContext(1, len, toRate);
  const b = off.createBuffer(1, samples.length, fromRate);
  b.copyToChannel(samples, 0);
  const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
  const r = await off.startRendering();
  return r.getChannelData(0).slice();
}

function frameDb(x, sr, hopMs = 10) {
  const H = Math.round(sr * hopMs / 1000), n = Math.floor(x.length / H);
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0; const o = i * H;
    for (let k = 0; k < H; k++) { const v = x[o + k]; s += v * v; }
    db[i] = 10 * Math.log10(s / H + 1e-12);
  }
  return { db, H };
}

function percentile(arr, p) {
  const a = Array.from(arr).sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))];
}

// Trechos de fala (VAD simples por energia, adaptado ao nível do próprio áudio)
export function speechRegions(x, sr, { minSilMs = 120 } = {}) {
  const { db, H } = frameDb(x, sr, 10);
  if (!db.length) return [];
  const floor = percentile(db, 0.08), top = percentile(db, 0.95);
  const thr = Math.max(floor + 0.28 * (top - floor), top - 45);
  const minSil = Math.round(minSilMs / 10);
  const regs = []; let st = -1, silRun = 0;
  for (let i = 0; i < db.length; i++) {
    const sp = db[i] > thr;
    if (sp) { if (st < 0) st = i; silRun = 0; }
    else if (st >= 0) { silRun++; if (silRun >= minSil) { regs.push([st * H / sr, (i - silRun + 1) * H / sr]); st = -1; silRun = 0; } }
  }
  if (st >= 0) regs.push([st * H / sr, (db.length - silRun) * H / sr]);
  return regs;
}

// Tira as pausas entre as frases. Pausa = trecho em que o som fica 30 dB ou mais abaixo da voz (silêncio,
// respiração, chiado de fundo) por minSilenceMs ou mais. De cada pausa sobra só um respiro curto: a cauda da
// última sílaba, a entrada da próxima e keepMs no total; o meio sai, com micro crossfade (sem estalo).
// A régua antiga usava o piso de ruído do arquivo: em voz gerada (piso em −85 dB) qualquer respiração contava como
// fala e a pausa ficava inteira.
export function compactPauses(x, sr, { minSilenceMs = 150, keepMs = 80, fadeMs = 8, trimEnds = true } = {}) {
  const H = Math.round(sr * 0.005), n = Math.floor(x.length / H); if (n < 20) return x.slice();
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = i * H, f = k + H; k < f; k++) e += x[k] * x[k]; db[i] = 10 * Math.log10(e / H + 1e-12); }
  const top = percentile(db, 0.95), voz = top - 30, cauda = top - 42;
  const minF = Math.max(2, Math.round(minSilenceMs / 5)), g0 = Math.max(2, Math.round(keepMs / 10)), gMax = g0 + 6; // respiro por lado: keep/2 … keep/2 + 30 ms
  let i0 = 0; while (i0 < n && db[i0] <= voz) i0++;
  let i1 = n - 1; while (i1 > i0 && db[i1] <= voz) i1--;
  if (i0 >= i1) return x.slice();
  const cortes = [];                                          // [quadro inicial, quadro final) que saem
  for (let i = i0; i <= i1; i++) {
    if (db[i] > voz) continue;
    let j = i; while (j <= i1 && db[j] <= voz) j++;           // pausa = [i, j)
    if (j - i >= minF) {
      let a = 0; while (a < gMax && i + a < j && db[i + a] > cauda) a++;        // cauda da sílaba que acabou
      let b = 0; while (b < gMax && j - 1 - b > i && db[j - 1 - b] > cauda) b++; // entrada da sílaba que vem
      const ca = i + Math.min(gMax, Math.max(g0, a + 3)), cb = j - Math.min(gMax, Math.max(g0, b + 3));
      if (cb - ca >= 4) cortes.push([ca, cb]);
    }
    i = j;
  }
  const ini = trimEnds ? Math.max(0, i0 - 6) * H : 0, fim = trimEnds ? Math.min(n, i1 + 1 + 16) * H : x.length;
  const pieces = []; let pos = ini;
  for (const [a, b] of cortes) { pieces.push(x.subarray(pos, a * H)); pos = b * H; }
  pieces.push(x.subarray(pos, fim));
  return crossfadeJoin(pieces.filter(p => p.length), Math.round(sr * fadeMs / 1000));
}
// Quantas pausas (≥ minMs, 30 dB abaixo da voz) há no áudio e quanto somam: para conferir o resultado.
export function medirPausas(x, sr, minMs = 150) {
  const H = Math.round(sr * 0.005), n = Math.floor(x.length / H); if (n < 20) return { n: 0, seg: 0, maior: 0 };
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = i * H, f = k + H; k < f; k++) e += x[k] * x[k]; db[i] = 10 * Math.log10(e / H + 1e-12); }
  const voz = percentile(db, 0.95) - 30; let i0 = 0; while (i0 < n && db[i0] <= voz) i0++; let i1 = n - 1; while (i1 > i0 && db[i1] <= voz) i1--;
  let q = 0, soma = 0, maior = 0;
  for (let i = i0; i <= i1; i++) { if (db[i] > voz) continue; let j = i; while (j <= i1 && db[j] <= voz) j++; const ms = (j - i) * 5; if (ms >= minMs) { q++; soma += ms; } if (ms > maior) maior = ms; i = j; }
  return { n: q, seg: +(soma / 1000).toFixed(2), maior };
}

export function crossfadeJoin(pieces, fade) {
  let total = pieces.reduce((s, p) => s + p.length, 0) - fade * Math.max(0, pieces.length - 1);
  const out = new Float32Array(Math.max(1, total));
  let pos = 0;
  pieces.forEach((p, i) => {
    if (i === 0) { out.set(p, 0); pos = p.length; return; }
    const f = Math.min(fade, p.length, pos);
    const start = pos - f;
    for (let k = 0; k < f; k++) { const w = k / f; out[start + k] = out[start + k] * (1 - w) + p[k] * w; }
    out.set(p.subarray(f), pos);
    pos = start + p.length;
  });
  return out.subarray(0, pos);
}

// WSOLA: acelera (ou desacelera) mantendo o tom da voz.
export function timeStretch(x, sr, rate) {
  if (Math.abs(rate - 1) < 0.005) return x.slice();
  const N = Math.round(sr * 0.04) & ~1, Hs = N / 2, Ha = Hs * rate;
  const tol = Math.round(sr * 0.012), dec = Math.max(1, Math.round(sr / 8000));
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const outLen = Math.ceil(x.length / rate) + N;
  const out = new Float32Array(outLen), norm = new Float32Array(outLen);
  let prev = 0; let k = 0;
  for (;; k++) {
    const o = k * Hs; const nominal = Math.round(k * Ha);
    if (nominal + N + tol >= x.length || o + N >= outLen) break;
    let best = nominal;
    if (k > 0) {
      const tgt = prev + Hs; let bestC = -Infinity;
      for (let d = -tol; d <= tol; d += dec) {
        const p = nominal + d; if (p < 0) continue;
        let c = 0;
        for (let i = 0; i < Hs; i += dec) c += x[p + i] * x[tgt + i];
        if (c > bestC) { bestC = c; best = p; }
      }
    }
    for (let i = 0; i < N; i++) { out[o + i] += x[best + i] * win[i]; norm[o + i] += win[i]; }
    prev = best;
  }
  const len = Math.min(outLen, k * Hs + Hs);
  for (let i = 0; i < len; i++) if (norm[i] > 1e-3) out[i] /= norm[i];
  return out.subarray(0, len);
}

// Normalização simples por RMS dos trechos de fala + limitador de pico.
export function normalizeVoice(x, sr, targetDb = -16) {
  const regs = speechRegions(x, sr);
  let s = 0, n = 0;
  for (const [a, b] of regs) for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) { s += x[i] * x[i]; n++; }
  if (!n) return x.slice();
  const rmsDb = 10 * Math.log10(s / n + 1e-12);
  let g = Math.pow(10, (targetDb - rmsDb) / 20);
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  if (peak * g > 0.95) g = 0.95 / peak;
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] * g;
  return out;
}

export function peaks(x, n) {
  const out = new Float32Array(n), step = x.length / n;
  for (let i = 0; i < n; i++) {
    let m = 0; const a = Math.floor(i * step), b = Math.min(x.length, Math.floor((i + 1) * step));
    for (let k = a; k < b; k++) { const v = Math.abs(x[k]); if (v > m) m = v; }
    out[i] = m;
  }
  return out;
}

export function encodeWav(x, sr) {
  const n = x.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}

// Prepara a narração final a partir de 1+ arquivos (em ordem de nome).
export async function buildNarration(files, opts, onStep = () => {}) {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }));
  const SR = 48000; const parts = [];
  for (const f of sorted) { onStep(`Lendo ${f.name}…`); const ab = await decodeFile(f); parts.push(await resample(toMono(ab), ab.sampleRate, SR)); }
  let x = parts.length === 1 ? parts[0] : crossfadeJoin(parts, Math.round(SR * 0.01));
  let pausas = null;
  if (opts.compactar) { onStep('Tirando as pausas entre as frases…'); const antes = x.length; const m0 = medirPausas(x, SR, opts.pausaMinMs ?? 150);
    x = compactPauses(x, SR, { minSilenceMs: opts.pausaMinMs ?? 150, keepMs: opts.respiroMs ?? 80 }); const m1 = medirPausas(x, SR, opts.pausaMinMs ?? 150);
    pausas = { n: m0.n, seg: +((antes - x.length) / SR).toFixed(2), sobraram: m1.n, maior: m1.maior }; }
  if (opts.velocidade && Math.abs(opts.velocidade - 1) > 0.005) { onStep('Ajustando velocidade sem mudar o tom…'); await new Promise(r => setTimeout(r, 0)); x = timeStretch(x, SR, opts.velocidade); }
  if (opts.normalizar !== false) x = normalizeVoice(x, SR, -16);
  return { samples: x, sampleRate: SR, duration: x.length / SR, pausas };
}
