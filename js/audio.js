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
// atropeloMs (opcional): onde a pausa tinha respiração (o ar entre uma frase e outra), ela sai inteira e a frase
// seguinte começa esse tanto antes de a anterior terminar (as duas se somam ali, como na montagem). Pausa só de
// silêncio continua como antes: as curtas ficam, as longas viram um respiro curto. Sem atropeloMs, toda pausa longa
// vira respiro curto, com crossfade.
export function compactPauses(x, sr, opts = {}) {
  const { fadeMs = 8, atropeloMs = null, info } = opts;
  const atropela = atropeloMs !== null && atropeloMs !== undefined;
  const r = acharPausas(x, sr, { ...opts, atropela }); if (!r) return x.slice();
  if (info) { info.cortes = r.cortes.length; info.ar = r.cortes.filter(c => c[2] === 'ar').length; }
  const pieces = [], juntas = []; let pos = r.ini;
  for (const c of r.cortes) { pieces.push(x.subarray(pos, c[0])); juntas.push(c); pos = c[1]; }
  pieces.push(x.subarray(pos, r.fim));
  const fade = Math.round(sr * fadeMs / 1000);
  if (!atropela) return crossfadeJoin(pieces.filter(p => p.length), fade);
  // v91 (todas): 'ar' = entre frases, a seguinte entra por cima (atropelo); 'mi' = silêncio curto, com crossfade
  if (info) info.en = r.cortes.filter(c => c[2] === 'mi').length;
  return encaixarFalas(pieces, juntas.map(c => ({ margem: c[3], atropela: c[2] === 'ar', atropelo: c[2] === 'ar' && c[4] != null ? Math.round(sr * Math.min(atropeloMs, 0.45 * c[4]) / 1000) : undefined })), Math.round(sr * atropeloMs / 1000), fade, Math.round(sr * 0.015));
}
// Emenda as partes. Em cada junta com `atropela`, a parte anterior termina e a seguinte começa com `margem`
// amostras de respiro: a fala da seguinte começa `atropelo` amostras antes de a fala da anterior acabar; o respiro
// final some em cosseno, o inicial entra em seno (até `entrada` amostras) e o resto soma por cima. Nas outras juntas,
// só um crossfade de `fade` amostras.
export function encaixarFalas(pieces, juntas, atropelo, fade, entrada) {
  if (pieces.length < 2) return pieces[0] ? pieces[0].slice() : new Float32Array(1);
  const J = (i) => juntas[i - 1] || { margem: 0, atropela: false };
  const sob = pieces.map((p, i) => {
    if (i === 0) return 0;
    const j = J(i), quer = j.atropela ? 2 * j.margem + (j.atropelo ?? atropelo) : fade;
    return Math.max(0, Math.min(Math.max(fade, quer), pieces[i - 1].length - 1, p.length - 1));
  });
  const total = pieces.reduce((s, p, i) => s + p.length - sob[i], 0), out = new Float32Array(Math.max(1, total));
  let pos = 0;
  pieces.forEach((p, i) => {
    const o0 = pos - sob[i], last = i === pieces.length - 1;
    const ji = i === 0 ? null : J(i), jo = last ? null : J(i + 1);
    const fi = !ji ? 0 : Math.max(1, Math.min(ji.atropela ? Math.min(entrada, ji.margem) : sob[i], p.length));
    // a anterior some ao longo do atropelo inteiro (não só no respiro): a 1ª consoante da seguinte não fica escondida
    const fo = !jo ? 0 : Math.max(1, Math.min(jo.atropela ? jo.margem + (jo.atropelo ?? atropelo) : fade, p.length));
    for (let k = 0; k < p.length; k++) {
      let w = 1;
      if (k < fi) w = Math.sin((k + 0.5) / fi * Math.PI / 2);
      if (fo && k >= p.length - fo) w *= Math.cos((k - (p.length - fo) + 0.5) / fo * Math.PI / 2);
      out[o0 + k] += p[k] * w;
    }
    pos = o0 + p.length;
  });
  return out.subarray(0, pos);
}
// Onde cortar: { ini, fim, cortes: [[a, b) em amostras] } (null = não mexe).
// Funciona com gravação de verdade (ruído de sala, ventilador, celular, eco, respiração):
//  1. mede o ruído de fundo do próprio áudio e o nível da voz;
//  2. acha os núcleos de fala pela VIBRAÇÃO da voz (sílabas sonoras são periódicas; ruído e respiração não são);
//  3. protege o começo e o fim de cada palavra (consoantes como "s", "f", "ch", "p" não vibram, mas são fala):
//     a proteção segue enquanto o som está bem acima do ruído de fundo, até 250 ms;
//  4. o que sobra entre uma fala e outra (silêncio, ruído, respiração) sai, deixando um respiro curto de cada lado.
// todas (v91): nenhum silêncio fica. Pausa de frase (≥ minSilenceMs, ou com respiração) sai inteira e a frase seguinte
// entra por cima da anterior (atropelo); vão entre palavras (≥ 30 ms, o que sobrou depois de proteger as consoantes)
// sai também e as palavras ficam encostadas. O que a fala tem por dentro (oclusivas, transições) nunca é tocado.
export function acharPausas(x, sr, { minSilenceMs = 150, keepMs = 80, trimEnds = true, ajuste, atropela = false, todas = false } = {}) {
  const F = analisarFala(x, sr, ajuste); if (!F) return null;
  const { n, H, fala, db, per, agudo, chao } = F;
  let i0 = 0; while (i0 < n && !fala[i0]) i0++;
  let i1 = n - 1; while (i1 > i0 && !fala[i1]) i1--;
  if (i0 >= i1) return null;
  const minF = Math.max(2, Math.round(minSilenceMs / 10)), lado = Math.max(2, Math.round(keepMs / 20)); // respiro por lado (quadros de 10 ms)
  // pausa com ar: no miolo dela (fora 20 ms de cada ponta), a maior parte é respiração — som sem vibração e sem
  // chiado, bem acima do silêncio de verdade. Pausa de silêncio só tem a cauda da sílaba e depois cai no fundo.
  const piso = Math.max(percentile(db, 0.02) + 12, F.topo - 45);
  const comAr = (i, j) => {
    if (!agudo) return false; const a = i + 2, b = j - 2; if (b - a < 4) return false;
    let q = 0; for (let k = a; k < b; k++) if (db[k] >= piso && per[k] < 0.5 && agudo[k] < 0.45) q++;
    return q >= 4 && q >= 0.6 * (b - a);
  };
  // "f", "s", "ch" fracos no meio da frase ("que a|f|ina") não vibram e ficam ~34 dB abaixo da voz: curtos (< 180 ms) e
  // com chiado agudo quase o tempo todo, são consoante, não pausa
  const chiado = (i, j) => { if (!agudo || j - i >= 18) return false; let q = 0; for (let k = i; k < j; k++) if (agudo[k] >= 0.2 && db[k] > F.topo - 48) q++; return q >= 0.7 * (j - i); };
  const cortes = [];
  // todas: silêncio DENTRO da fala (fim de palavra encostado na seguinte, oclusiva longa) fica com 30 ms (o bastante
  // para a consoante soar) e o resto sai, com crossfade curto. v99: a partir de 50 ms e de 30 dB abaixo da voz (antes
  // 80 ms e 35 dB): sobravam ~3,5 s de vãos em 42 s de fala, agora ~0,6 s. O que tem chiado agudo ("f", "s", "x"
  // fracos) é consoante, não silêncio, e nunca é cortado (medido com o Whisper: sem essa proteção "afina" virava "arina")
  const fundo = F.topo - 30, meio = Math.round(sr * 0.015), miMin = 5;
  const mudo = k => db[k] < fundo && !(agudo && agudo[k] >= 0.2 && db[k] > F.topo - 52);
  const fundoCurto = (i, j) => { // só o silêncio de verdade sai; som no meio (palavra fraca, "no", "e") fica
    for (let k = i; k < j; k++) { if (!mudo(k)) continue; let q = k; while (q < j && mudo(q)) q++; if (q - k >= miMin) { const a = k * H + meio, b = q * H - meio; if (b - a >= sr * 0.01) cortes.push([a, b, 'mi', meio]); } k = q; }
  };
  for (let i = i0; i <= i1; i++) {
    let j = i; const f0 = fala[i]; while (j <= i1 && fala[j] === f0) j++; // trecho [i, j) de fala ou de pausa
    if (f0) { if (todas && atropela) fundoCurto(i, j); i = j - 1; continue; }
    if (atropela && !(todas && chiado(i, j)) && (comAr(i, j) || (todas && j - i >= minF))) { // pausa de frase: sai inteira; a seguinte entra por cima
      const l = Math.min(lado, Math.floor((j - i - 1) / 2)), a = i + l, b = j - l;
      // 1ª sílaba da frase seguinte (até o 1º silêncio fundo): o atropelo nunca passa de 45% dela, senão uma palavra
      // curta como "No" (de "No Compre 3") fica inteira por baixo do fim da frase anterior e some
      let k = j; while (k <= i1 && fala[k] && db[k] >= fundo) k++;
      if (l >= 0 && b > a) cortes.push([a * H, b * H, 'ar', l * H, todas ? (k - j) * 10 : null]);
    } else if (atropela && todas) fundoCurto(i, j);           // vão curto entre palavras: tira o silêncio de dentro
    else if (j - i >= minF) { const a = i + lado, b = j - lado; if (b - a >= 3) cortes.push([a * H, b * H, 'si', lado * H]); }
    i = j - 1;
  }
  const ini = trimEnds ? Math.max(0, i0 - 3) * H : 0, fim = trimEnds ? Math.min(n, i1 + 1 + 8) * H : x.length;
  return { ini, fim, cortes };
}

// Fala quadro a quadro (10 ms): { n, H, fala: Uint8Array, db, chao, topo }
// resp: respiração ≥ resp quadros (sem vibração, abaixo de topo − respAlto, pouco chiado agudo) sai como pausa,
// mesmo grudada numa palavra; respMargem quadros ficam junto da sílaba (0 = não procura respiração)
export const AJUSTE_FALA = { per: 0.5, forte: 38, alto: 14, cons: 30, consChao: 4, juntar: 12, protege: 25, sobe: 99, folga: 3, resp: 12, respAlto: 12, respAgudo: 0.45, respMargem: 3, respMargemAntes: 5, rabo: 1 };
export function medirSom(x, sr) {
  const H = Math.round(sr * 0.01), n = Math.floor(x.length / H); if (n < 20) return null;
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = i * H, f = k + H; k < f; k++) e += x[k] * x[k]; db[i] = 10 * Math.log10(e / H + 1e-12); }
  const topo = percentile(db, 0.95), chao = Math.min(percentile(db, 0.08), topo - 12);
  // chiado agudo (fração da energia acima de 4 kHz): alto em s, x, ch; baixo na respiração
  let agudo = null;
  if (sr >= 12000) {
    agudo = new Float32Array(n);
    const w0 = 2 * Math.PI * 4000 / sr, cw = Math.cos(w0), al = Math.sin(w0) / (2 * Math.SQRT1_2), a0 = 1 + al;
    const b0 = (1 + cw) / 2 / a0, b1 = -(1 + cw) / a0, b2 = b0, a1 = -2 * cw / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0; // dois estágios: 4ª ordem
    for (let i = 0; i < n; i++) {
      let e = 0;
      for (let k = i * H, f = k + H; k < f; k++) {
        const s0 = x[k], y0 = b0 * s0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = s0; y2 = y1; y1 = y0;
        const v0 = b0 * y0 + b1 * u1 + b2 * u2 - a1 * v1 - a2 * v2; u2 = u1; u1 = y0; v2 = v1; v1 = v0; e += v0 * v0;
      }
      agudo[i] = Math.min(1, (e / H) / (Math.pow(10, db[i] / 10) + 1e-12));
    }
  }
  // vibração da voz: autocorrelação normalizada em 8 kHz, tom entre 70 e 400 Hz, janela de 30 ms (só onde há som)
  const d = Math.max(1, Math.round(sr / 8000)), sr8 = sr / d, m = Math.floor(x.length / d), y = new Float32Array(m);
  for (let i = 0; i < m; i++) { let s = 0; for (let k = 0; k < d; k++) s += x[i * d + k]; y[i] = s / d; }
  const W = Math.round(sr8 * 0.03), lMin = Math.floor(sr8 / 400), lMax = Math.ceil(sr8 / 70), per = new Float32Array(n);
  const calc = Math.max(chao + 3, topo - 45);
  for (let i = 0; i < n; i++) {
    if (db[i] < calc) continue;
    const c = Math.round((i + 0.5) * H / d) - (W >> 1); if (c < 0 || c + W + lMax >= m) continue;
    let e0 = 0; for (let k = 0; k < W; k++) e0 += y[c + k] * y[c + k];
    let best = 0;
    for (let L = lMin; L <= lMax; L++) { let r = 0, e1 = 0; for (let k = 0; k < W; k++) { r += y[c + k] * y[c + k + L]; e1 += y[c + k + L] * y[c + k + L]; } const v = r / Math.sqrt(e0 * e1 + 1e-20); if (v > best) best = v; }
    per[i] = best;
  }
  return { n, H, db, per, chao, topo, agudo };
}
export function decidirFala(M, aj = AJUSTE_FALA) {
  aj = { ...AJUSTE_FALA, ...(aj || {}) };
  const { n, db, per, chao, topo } = M, faixa = Math.max(12, topo - chao);
  const forte = Math.max(chao + 0.3 * faixa, topo - aj.forte), alto = topo - aj.alto; // forte: pode ser sílaba; alto: é fala, vibrando ou não
  // núcleos: som forte e vibrando (sílaba sonora), ou muito alto
  const fala = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (db[i] >= forte && (per[i] >= aj.per || db[i] >= alto)) fala[i] = 1;
  // tira núcleos isolados de 10–20 ms (estalo, ruído tonal curto)
  for (let i = 0; i < n; i++) if (fala[i]) { let j = i; while (j < n && fala[j]) j++; if (j - i < 3) for (let k = i; k < j; k++) fala[k] = 2; i = j; }
  for (let i = 0; i < n; i++) if (fala[i] === 2) fala[i] = 0;
  // une sílabas da mesma palavra (vão curto entre núcleos: oclusiva, transição)
  for (let i = 0; i < n; i++) if (!fala[i]) { let j = i; while (j < n && !fala[j]) j++; if (i > 0 && j < n && j - i <= aj.juntar) for (let k = i; k < j; k++) fala[k] = 1; i = j; }
  // protege consoantes no começo e no fim da palavra: segue enquanto o som está acima do ruído de fundo e não volta
  // a subir (se sobe de novo, já é outra coisa: respiração, estalo, ruído)
  const cons = Math.max(chao + aj.consChao, topo - aj.cons), ext = new Uint8Array(fala);
  for (let i = 0; i < n; i++) {
    if (!fala[i]) continue;
    // (atravessa quedas curtas, de até `folga` quadros, dentro da mesma consoante)
    const ok = (k) => { for (let f = 0; f <= aj.folga; f++) { const kk = k + f * passo; if (kk >= 0 && kk < n && !fala[kk] && db[kk] >= cons) return true; } return false; };
    let passo = -1;
    if (i === 0 || !fala[i - 1]) { let mn = db[i]; for (let k = i - 1, q = 0; k >= 0 && q < aj.protege && !fala[k] && ok(k) && db[k] <= mn + aj.sobe; k--, q++) { ext[k] = 1; mn = Math.min(mn, db[k]); } }
    passo = 1;
    if (i === n - 1 || !fala[i + 1]) { let mn = db[i]; for (let k = i + 1, q = 0; k < n && q < aj.protege && !fala[k] && ok(k) && db[k] <= mn + aj.sobe; k++, q++) { ext[k] = 1; mn = Math.min(mn, db[k]); } }
  }
  // respiração e rabo surdo: som sem vibração, mais baixo que a fala e sem chiado agudo (s, x, ch ficam). Sai como
  // pausa quando é longo demais para ser consoante (≥ resp quadros) ou quando encosta numa pausa (o fim da frase
  // que só respira, o ar antes de começar a falar); fica uma margem curta junto da sílaba.
  if (aj.resp && M.agudo) {
    const lim = topo - aj.respAlto, ag = M.agudo, nuc = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (db[i] >= forte && (per[i] >= aj.per || db[i] >= alto)) nuc[i] = 1;
    const cand = (k) => ext[k] && !nuc[k] && per[k] < aj.per && db[k] < lim && ag[k] < aj.respAgudo;
    const fim = new Uint8Array(ext);
    for (let i = 0; i < n; i++) {
      if (!cand(i)) continue;
      let j = i; while (j < n && cand(j)) j++;
      const antes = i > 0 && ext[i - 1], depois = j < n && ext[j];
      if (j - i >= aj.resp || (aj.rabo && (!antes || !depois))) {
        const a = antes ? i + aj.respMargem : i, b = depois ? j - (aj.respMargemAntes ?? aj.respMargem) : j;
        for (let k = a; k < b; k++) fim[k] = 0;
      }
      i = j;
    }
    return { ...M, fala: fim };
  }
  return { ...M, fala: ext };
}
export function analisarFala(x, sr, aj) { const M = medirSom(x, sr); return M ? decidirFala(M, aj) : null; }

// Quantas pausas (≥ minMs) há entre uma fala e outra e quanto somam: para conferir o resultado.
export function medirPausas(x, sr, minMs = 150) {
  const F = analisarFala(x, sr); if (!F) return { n: 0, seg: 0, maior: 0 };
  const { n, fala } = F; let i0 = 0; while (i0 < n && !fala[i0]) i0++; let i1 = n - 1; while (i1 > i0 && !fala[i1]) i1--;
  let q = 0, soma = 0, maior = 0;
  for (let i = i0; i <= i1; i++) { if (fala[i]) continue; let j = i; while (j <= i1 && !fala[j]) j++; const ms = (j - i) * 10; if (ms >= minMs) { q++; soma += ms; } if (ms > maior) maior = ms; i = j; }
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

// Tratamento da voz (como num estúdio): corte de graves abaixo de 80 Hz (ruído de sala, sopro), um leve brilho de
// presença em 3 kHz (+2 dB, a voz fica mais clara por cima da música) e uma compressão suave (3:1 acima de -20 dB),
// depois o volume volta ao padrão. Tudo com filtros biquad (RBJ) e ganho por envelope — sem artefatos audíveis.
function biquad(x, sr, tipo, f0, Q, dbGain = 0) {
  const A = Math.pow(10, dbGain / 40), w0 = 2 * Math.PI * f0 / sr, cw = Math.cos(w0), sw = Math.sin(w0), al = sw / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  if (tipo === 'highpass') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; } // peaking
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i]; const o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
export function tratarVoz(x, sr) {
  let y = biquad(x, sr, 'highpass', 80, 0.707);
  y = biquad(y, sr, 'peaking', 3000, 1.0, 2);
  // compressão suave: envelope RMS (ataque 5 ms, soltura 120 ms), 3:1 acima de -20 dBFS
  const aA = Math.exp(-1 / (0.005 * sr)), aR = Math.exp(-1 / (0.12 * sr)), lim = -20, razao = 3;
  let env = 0; const out = new Float32Array(y.length);
  for (let i = 0; i < y.length; i++) {
    const v = y[i] * y[i]; env = v > env ? aA * env + (1 - aA) * v : aR * env + (1 - aR) * v;
    const db = 10 * Math.log10(env + 1e-12);
    const red = db > lim ? (db - lim) * (1 - 1 / razao) : 0;
    out[i] = y[i] * Math.pow(10, -red / 20);
  }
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
    const info = {}; x = compactPauses(x, SR, { minSilenceMs: opts.pausaMinMs ?? 150, keepMs: opts.respiroMs ?? 80, atropeloMs: opts.atropeloMs ?? null, todas: !!opts.todas, info }); const m1 = medirPausas(x, SR, opts.pausaMinMs ?? 150);
    pausas = { n: Math.max(m0.n, info.cortes || 0), ar: info.ar || 0, en: info.en || 0, todas: !!opts.todas, atropelo: opts.atropeloMs ?? null, seg: +((antes - x.length) / SR).toFixed(2), sobraram: m1.n, maior: m1.maior }; }
  if (opts.velocidade && Math.abs(opts.velocidade - 1) > 0.005) { onStep('Ajustando velocidade sem mudar o tom…'); await new Promise(r => setTimeout(r, 0)); x = timeStretch(x, SR, opts.velocidade); }
  if (opts.tratar) { onStep('Tratando a voz (graves, presença, compressão)…'); await new Promise(r => setTimeout(r, 0)); x = tratarVoz(x, SR); }
  if (opts.normalizar !== false) x = normalizeVoice(x, SR, -16);
  return { samples: x, sampleRate: SR, duration: x.length / SR, pausas, tratada: !!opts.tratar };
}
