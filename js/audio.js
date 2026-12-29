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

// Tira as pausas entre as frases (as regras estão em acharPausas). De cada uma sobram a cauda da última sílaba e a entrada
// da próxima; o meio sai. atropeloMs (opcional): nas pausas de fim de frase, a frase seguinte começa esse tanto antes de a
// anterior terminar (as duas se somam ali, como na montagem). Nas outras, e sem atropeloMs, fica um respiro curto.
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
  // 'ar' = fim de frase, a seguinte entra por cima (atropelo); 'si' = vírgula, encurta com crossfade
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
// v102: dentro da frase nada é cortado. A travadinha do "p", "t", "c" e a parada curta entre duas palavras (medidas em
// narrações reais: 60 a 150 ms, até ~190 ms com ar) são o jeito de falar; tirar isso picota a voz. Só sai pausa ENTRE frases:
//  · pausa de fim de frase: sai inteira, e com atropela a frase seguinte entra por cima do fim da anterior;
//  · pausa menor (vírgula), de FRASE_MS para cima: encurta para um respiro de 100 ms, sem sobrepor palavra nenhuma.
// Fim de frase é a pausa que está entre as maiores desta narração (75% das mais longas), de 280 a 400 ms para cima: quem
// fala corrido faz ponto final com 300 ms; quem fala devagar gasta isso numa vírgula.
export const FRASE_MS = 230;
export function acharPausas(x, sr, { minSilenceMs = FRASE_MS, keepMs = 100, trimEnds = true, ajuste, atropela = false } = {}) {
  const F = analisarFala(x, sr, ajuste); if (!F) return null;
  const { n, H, fala, db } = F;
  let i0 = 0; while (i0 < n && !fala[i0]) i0++;
  let i1 = n - 1; while (i1 > i0 && !fala[i1]) i1--;
  if (i0 >= i1) return null;
  const minF = Math.round(Math.max(FRASE_MS, minSilenceMs) / 10), lado = Math.max(3, Math.round(keepMs / 20)); // quadros de 10 ms
  const ps = []; for (let i = i0; i <= i1; i++) { let j = i; while (j <= i1 && !fala[j]) j++; if (j - i >= minF) ps.push(j - i); if (j > i) i = j; } ps.sort((a, b) => a - b);
  const encF = Math.max(minF, Math.min(40, Math.max(28, Math.round(0.75 * (ps[Math.floor(0.8 * ps.length)] ?? 0)))));
  const fundo = F.topo - 30, cortes = [];
  for (let i = i0; i <= i1; i++) {
    let j = i; const f0 = fala[i]; while (j <= i1 && fala[j] === f0) j++; // trecho [i, j) de fala ou de pausa
    if (!f0 && j - i >= minF) {
      const a = i + lado, b = j - lado;
      if (atropela && j - i >= encF) {
        // 1ª sílaba da frase seguinte (até o 1º silêncio fundo): o atropelo nunca passa de 45% dela, senão uma palavra
        // curta como "No" (de "No Compre 3") fica inteira por baixo do fim da frase anterior e some
        let k = j; while (k <= i1 && fala[k] && db[k] >= fundo) k++;
        cortes.push([a * H, b * H, 'ar', lado * H, (k - j) * 10]);
      } else if (b - a >= 3) cortes.push([a * H, b * H, 'si', lado * H]);
    }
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

// ---------- chamada de abertura ("Mulher, …", "Fala irmão, …", "Olha só, …") ----------
// v102: depois da chamada a frase seguinte entra colada. Ali a parada costuma ser curta e com um resto de voz ("Mulheeer… você"),
// então a regra das pausas não pega; quem diz onde a chamada acaba é a transcrição, e o ponto exato vem do som.
const semAc = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '');
const QUEM = /^(mulher|mulheres|mulherada|amiga|amigas|amigo|amigos|irmao|irma|irmaos|homem|homens|gente|galera|pessoal|menina|meninas|moca|mocas|moco|rapaz|mano|mana|parceiro|parceira|guerreiro|guerreira|campeao|querida|linda|gata|diva|rainha|mae|maes|pai|pais|atencao|opa|eita)$/;
const ANTES = /^(fala|ei|oi|ola|opa|e ai|bom|minha|meu|olha|escuta|calma|para)$/;
export function fimDaChamada(words) { // índice da última palavra da chamada, ou -1
  const t = (k) => semAc(words[k].word ?? words[k].w).trim(), v = (k) => /[,!?:;.…]\s*$/.test(String(words[k].word ?? words[k].w));
  const n = Math.min(3, words.length - 1);
  for (let k = 0; k < n; k++) if (words[k].end <= 2.6 && v(k) && !/\d/.test(t(k))) return k;
  if (n > 0 && QUEM.test(t(0))) return 0;
  if (n > 1 && ANTES.test(t(0)) && (QUEM.test(t(1)) || t(0) === 'olha' && /^(so|isso|aqui)$/.test(t(1)))) return 1;
  return -1;
}
// Que som cada letra faz: L = vogal ou som cheio (alto), D = travada (p, t, k, b, d, g: some por um instante), S = chiado (s, f, ch), Z = v, z, j
function sonsDe(palavra) {
  let w = String(palavra).toLowerCase().replace(/ç/g, 's').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  w = w.replace(/lh/g, 'l').replace(/nh/g, 'n').replace(/ch|sh/g, 'x').replace(/ss|sc(?=[ei])/g, 'x').replace(/rr/g, 'r').replace(/[qg]u(?=[ei])/g, 'k').replace(/qu/g, 'ku').replace(/h/g, '')
    .replace(/g(?=[ei])/g, 'j').replace(/c(?=[ei])/g, 'x').replace(/([aeiou])s(?=[aeiou])/g, '$1z');
  const o = [];
  for (const c of w) {
    const s = /[ptkbdgcq]/.test(c) ? 'D' : /[sxf]/.test(c) ? 'S' : /[vzj]/.test(c) ? 'Z' : 'L', u = o[o.length - 1];
    if (u && u.s === s) { if (s === 'L' && /[aeiouy]/.test(c)) u.v++; } else o.push({ s, v: s === 'L' && /[aeiouy]/.test(c) ? 1 : 0 });
  }
  return o;
}
// Casa a sequência de sons do texto com o áudio e diz onde está a parada depois da chamada: [início, fim) em quadros de 10 ms, ou null.
// É o que separa a parada de verdade da travadinha de dentro da palavra ("ami[g]a") mesmo quando a transcrição erra o tempo.
function acharParada(M, words, k) {
  const { db, agudo, topo } = M, r = (i) => db[i] - topo, g = (i) => agudo ? agudo[i] : 0, nome = (q) => q.word ?? q.w;
  const ate = Math.min(words.length - 1, k + 3), T = Math.min(M.n, Math.round((words[ate].end + 0.4) * 100)), alvo = words[k + 1].start * 100, teto = words[k + 1].end * 100;
  const E = [{ s: 'I', min: 0, max: 60 }], poe = (o, max, em) => o.forEach((e, q) => E.push({ s: e.s, min: e.s === 'L' ? Math.max(3, e.v * 4) : e.s === 'S' ? 3 : 2, max: e.s === 'L' ? max : e.s === 'S' ? 26 : 16, em: q ? null : em }));
  for (let q = 0; q <= k; q++) poe(sonsDe(nome(words[q])), 90);
  const P = E.length; E.push({ s: 'P', min: 0, max: 120 }); const prox = E.length; for (let q = k + 1; q <= ate; q++) poe(sonsDe(nome(words[q])), 60, q > k + 1 ? words[q].start * 100 : null); E.push({ s: 'F', min: 0, max: T }); const trav = E[prox].s === 'D'; if (trav) E[prox].max = 7; // "Mulher, tem…": o "t" some por até 70 ms; o que passa disso é parada
  const custo = { I: (i) => Math.max(0, (r(i) + 14) / 5), P: (i) => Math.max(0, (r(i) + 12) / 5) + (g(i) >= 0.3 && r(i) > -30 ? 1 : 0), D: (i) => Math.min(3, Math.max(0, (r(i) + 13) / 5)), F: () => 0.35,
    L: (i) => Math.max(0, (-9 - r(i)) / 5) + (g(i) >= 0.25 && r(i) < -6 ? 0.8 : 0), S: (i) => (g(i) >= 0.2 ? 0 : 0.7) + (r(i) > -4 ? 0.5 : 0) + (r(i) < -32 ? 1 : 0), Z: (i) => 0.25 + Math.max(0, (-12 - r(i)) / 5) };
  const soma = {}; for (const s in custo) { const a = soma[s] = new Float64Array(T + 1); for (let i = 0; i < T; i++) a[i + 1] = a[i] + custo[s](i); }
  const rodar = (minP, maxP) => {
    let C = new Float64Array(T + 1).fill(Infinity); C[0] = 0; const volta = [];
    E.forEach((e, q) => {
      if (e.em != null) for (let t = 0; t <= T; t++) C[t] += 0.05 * Math.max(0, Math.abs(t - e.em) - 8); // as outras palavras seguram o encaixe no lugar
      const N = new Float64Array(T + 1).fill(Infinity), V = new Int32Array(T + 1), S = soma[e.s], lo = q === P ? minP : e.min, hi = q === P ? maxP : e.max;
      for (let t = lo; t <= T; t++) for (let d = lo; d <= hi && d <= t; d++) { const c = C[t - d] + S[t] - S[t - d]; if (c < N[t]) { N[t] = c; V[t] = t - d; } }
      if (q === P) for (let t = 0; t <= T; t++) N[t] += t > teto ? Infinity : 0.02 * Math.abs(t - alvo); // o tempo da transcrição só desempata
      volta.push(V); C = N;
    });
    let t = T, fim = 0, ini = 0; const total = C[T]; for (let q = E.length - 1; q >= 0; q--) { const u = volta[q][t]; if (q === P) { fim = t; ini = u; } t = u; } return { total, ini, fim };
  };
  const com = rodar(4, 120), sem = rodar(0, 0);
  if (!isFinite(com.total) || com.total / T > 0.6 || sem.total - com.total < 3) return null;
  return [com.ini, com.fim, +(sem.total - com.total).toFixed(1), +(com.total / T).toFixed(2), trav];
}
// → { samples, words, ms, palavra } sem a parada depois da chamada, ou null (não há chamada, ou a fala já vem emendada)
export function colarAbertura(x, sr, words, { atropeloMs = 60 } = {}) {
  if (!words || words.length < 2) return null; const k = fimDaChamada(words); if (k < 0) return null;
  const M = medirSom(x.subarray(0, Math.min(x.length, Math.round(Math.max(6, words[Math.min(words.length - 1, k + 3)].end + 1) * sr))), sr); if (!M) return null;
  const { db, per, agudo, H, n } = M, baixo = M.topo - 12, onde = acharParada(M, words, k); if (!onde) return null;
  let m = onde[0]; for (let i = onde[0]; i < onde[1]; i++) if (db[i] < db[m]) m = i;
  if (db[m] > baixo) return null;
  let a = m; while (a > 1 && db[a - 1] <= baixo) a--; let b = m; while (b < n - 2 && b + 1 < onde[1] + (onde[4] ? 7 : 0) && db[b + 1] <= baixo) b++; if (b - a + 1 < 4) return null; // [a, b] = a parada
  // a palavra seguinte começa antes de ficar alta: consoante com voz ("v", "m") ou com chiado ("s", "ch", "f") já é ela
  let s = b + 1; while (s > m && (per[s - 1] >= 0.5 && db[s - 1] > M.topo - 32 || agudo && agudo[s - 1] >= 0.2 && db[s - 1] > M.topo - 45)) s--; s = Math.min(s, Math.max(a, b - 1));
  if (agudo) while (s > a && agudo[s - 1] >= 0.3 && db[s - 1] > M.topo - 45) s--;
  if (onde[4]) { s = b + 1 - 5; if (s - a < 4) return null; } // o "t", "p", "k" do começo guarda a travadinha dele
  let f = b + 1; while (f < n && db[f] > baixo) f++; const sil = (f - b - 1) * 10; // 1ª sílaba da frase: o atropelo não passa de 45% dela
  const at = Math.round(sr * Math.min(onde[4] ? 20 : atropeloMs, 0.45 * sil) / 1000), mg = Math.min(Math.round(sr * 0.02), Math.floor((s - a) * H / 2));
  const c1 = a * H + mg, c2 = Math.max(c1, s * H - mg), tira = c2 - c1 + 2 * mg + at; if (tira < sr * 0.03) return null;
  const y = encaixarFalas([x.subarray(0, c1), x.subarray(c2)], [{ margem: mg, atropela: true, atropelo: at }], at, Math.round(sr * 0.008), Math.round(sr * 0.012));
  const d = (x.length - y.length) / sr, ini = Math.max(0, s * H / sr - d), nova = (t) => Math.max(ini, t - d); // o tempo das palavras acompanha
  const ws = words.map((q, i) => i < k ? { ...q } : i === k ? { ...q, end: Math.max(q.start + 0.05, ini) } : { ...q, start: i === k + 1 ? ini : nova(q.start), end: Math.max(ini + 0.05, nova(q.end)) });
  return { samples: y, words: ws, ms: Math.round(d * 1000), palavra: words.slice(0, k + 1).map(o => String(o.word ?? o.w).trim()).join(' ').replace(/[,!?:;.…]+$/, ''), em: [c1 / sr, c2 / sr], nota: onde };
}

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
  if (opts.compactar) { onStep('Tirando as pausas entre as frases…'); const antes = x.length; const m0 = medirPausas(x, SR, opts.pausaMinMs ?? FRASE_MS);
    const info = {}; x = compactPauses(x, SR, { minSilenceMs: opts.pausaMinMs ?? FRASE_MS, keepMs: opts.respiroMs ?? 100, atropeloMs: opts.atropeloMs ?? null, info }); const m1 = medirPausas(x, SR, opts.pausaMinMs ?? FRASE_MS);
    pausas = { n: Math.max(m0.n, info.cortes || 0), ar: info.ar || 0, si: (info.cortes || 0) - (info.ar || 0), atropelo: opts.atropeloMs ?? null, seg: +((antes - x.length) / SR).toFixed(2), sobraram: m1.n, maior: m1.maior }; }
  if (opts.velocidade && Math.abs(opts.velocidade - 1) > 0.005) { onStep('Ajustando velocidade sem mudar o tom…'); await new Promise(r => setTimeout(r, 0)); x = timeStretch(x, SR, opts.velocidade); }
  if (opts.tratar) { onStep('Tratando a voz (graves, presença, compressão)…'); await new Promise(r => setTimeout(r, 0)); x = tratarVoz(x, SR); }
  if (opts.normalizar !== false) x = normalizeVoice(x, SR, -16);
  return { samples: x, sampleRate: SR, duration: x.length / SR, pausas, tratada: !!opts.tratar };
}
