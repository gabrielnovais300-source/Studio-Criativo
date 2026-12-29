// Lado da página: conversa com o worker de transcrição.
import { resample, speechRegions } from './audio.js?v=103';
import { alignBlocks } from './align.js?v=103';
import { pesado, registrarModelo } from './vez.js?v=105';

let worker = null, seq = 0;
const pending = new Map();
let progressCb = () => {};

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./asr-worker.js?v=86', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'progress') { progressCb(m); return; }
    const p = pending.get(m.id); if (!p) return;
    pending.delete(m.id);
    if (m.type === 'error') p.reject(new Error(m.message)); else p.resolve(m);
    if (!pending.size) agendarSoltar();
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || 'Falha no worker de transcrição')); pending.clear(); };
  return worker;
}

// modelo de transcrição: 'large-v3' (Whisper large-v3 completo, no servidor — Groq), 'turbo' (Whisper large-v3
// Turbo no navegador) ou 'base' (leve). O large-v3 só existe no site (função /api/transcrever); se ele falhar,
// a transcrição continua sozinha com o Turbo no navegador.
let MODELO = 'turbo';
export function setModelo(m) { MODELO = m === 'base' ? 'base' : m === 'large-v3' ? 'large-v3' : 'turbo'; soBase = false; }
export function getModelo() { return MODELO; }
export const nomeModelo = (m = MODELO) => m === 'large-v3' ? 'large-v3' : m === 'turbo' ? 'large-v3 Turbo' : 'base';
const hfHost = () => { try { return localStorage.getItem('estudio-hf-host'); } catch { return null; } };
// o worker do navegador nunca roda o large-v3 completo (pesado demais): usa o Turbo
let soBase = false; // depois de o motor ficar sem memória com o modelo grande: só o base até recarregar
const modeloLocal = () => MODELO === 'base' || soBase ? 'base' : 'turbo';
// v92: o Whisper sai da memória 30 s depois do último pedido (o Turbo ocupa 1 a 1,5 GB na placa de vídeo e ficava
// carregado a sessão inteira, somando com a IA local que descreve os takes). Na próxima transcrição ele volta do cache
// do navegador em poucos segundos.
let ocioso = null;
function agendarSoltar() { clearTimeout(ocioso); ocioso = setTimeout(() => { if (!pending.size && worker) { try { worker.terminate(); } catch {} worker = null; } }, 30000); }
export const carregado = () => !!worker; // testes
// v105: a transcrição de um áudio inteiro é UMA tarefa pesada (js/vez.js): nada mais usa a placa de vídeo enquanto isso, e o modelo sai
// da memória assim que outra etapa precisar dela (antes ficava mais 30 s, somando com a IA que olha os takes)
// (medido: o Turbo aberto ocupa ~2,5 GB na página e ~1,6 GB na placa)
const soltarJa = () => { clearTimeout(ocioso); if (!pending.size && worker) { try { worker.terminate(); } catch {} worker = null; } };
registrarModelo('whisper', { grande: true, aberto: () => !!worker, emUso: () => pending.size > 0, soltar: soltarJa });
let baixado = null; // na 1ª vez o modelo ainda vai baixar (~560 MB): isso não ocupa a placa, então não segura a fila
async function garantirBaixado() {
  if (baixado || modeloLocal() !== 'turbo' || (MODELO === 'large-v3' && servidorOk())) return;
  try { const c = await caches.open('estudio-hf-v1'); baixado = (await c.keys()).some(r => /whisper-large-v3-turbo.*decoder_model_merged/.test(r.url)); } catch { baixado = true; }
  if (!baixado) { await callSeguro({ cmd: 'load' }).catch(() => {}); baixado = true; }
}
const naVez = (fn) => async (...a) => { await garantirBaixado(); return pesado('transcrição', () => fn(...a), { modelo: 'whisper', prio: 3, limite: 600000 }); };
function reiniciarWorker() {
  if (worker) { try { worker.terminate(); } catch {} worker = null; }
  for (const p of pending.values()) p.reject(new Error('reiniciado')); pending.clear();
}
// erro do motor ONNX (o navegador sem memória para o modelo grande costuma aparecer só como um número)
const erroDeMotor = (e) => { const m = String(e && e.message || e); return /^\s*-?\d{4,}\s*$/.test(m) || /memory|alloc|abort|RuntimeError|out of bounds|wasm|OrtRun|ERROR_CODE/i.test(m); };
// chama o worker; se o motor quebrar, reinicia o worker (libera a memória), passa para o Whisper base e tenta de novo
async function callSeguro(msg) {
  const copia = msg.audio ? msg.audio.slice() : null;
  try { return await call(msg, msg.audio ? [msg.audio.buffer] : []); }
  catch (e) {
    if (!erroDeMotor(e)) throw e;
    const antes = modeloLocal();
    reiniciarWorker(); soBase = true;
    if (antes !== 'base') progressCb({ stage: 'aviso', msg: 'O Whisper large-v3 Turbo falhou neste computador; reiniciei a transcrição com o Whisper base.' });
    try { return await call({ ...msg, ...(copia ? { audio: copia } : {}) }, copia ? [copia.buffer] : []); }
    catch (e2) {
      if (!erroDeMotor(e2)) throw e2;
      reiniciarWorker();
      throw new Error(`O motor de transcrição do navegador falhou de novo (código ${String(e2 && e2.message || e2).trim().slice(0, 20)}). Recarregue a página (Ctrl+F5) e tente de novo${servidorOk() ? ', ou use "Whisper large-v3 (servidor)"' : ''}.`);
    }
  }
}
function call(msg, transfer) {
  if (msg.cmd === 'load' || msg.cmd === 'transcribe' || msg.cmd === 'align') msg = { modelo: modeloLocal(), host: hfHost(), ...msg };
  const vai = () => { clearTimeout(ocioso); const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); getWorker().postMessage({ ...msg, id }, transfer || []); }); };
  return vai();
}

export function onProgress(cb) { progressCb = cb; }
export function preload() { if (MODELO === 'large-v3' && servidorOk()) return Promise.resolve({ device: 'servidor' }); return callSeguro({ cmd: 'load' }); }

// ---- Whisper large-v3 no servidor ----
const servidorOk = () => typeof window !== 'undefined' && !!(window.__estudioWeb && window.__estudioWeb.api);
let largeFalhou = null; // motivo, depois da 1ª falha (o resto vai pelo Turbo no navegador)
function wavB64(a16) {
  const n = a16.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, a16[i])); dv.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  const u8 = new Uint8Array(buf); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function transcreverServidor(piece) {
  const r = await window.__estudioWeb.api('transcrever', { audio: wavB64(piece), idioma: 'pt' });
  return { words: (r.words || []).map(w => ({ word: String(w.word).trim(), start: w.start, end: w.end })).filter(w => w.word) };
}

// Divide o áudio em trechos de no máximo ~24 s, sempre cortando no meio de uma pausa.
// Cada trecho cabe numa janela do Whisper (30 s), então o tempo de cada palavra sai certo.
export function planSegments(a16, sr = 16000, maxLen = 26) {
  const dur = a16.length / sr;
  const regs = speechRegions(a16, sr, { minSilMs: 150 });
  if (!regs.length) return dur > 0 ? [[0, Math.min(dur, maxLen)]] : [];
  // fala contínua longa demais (sem pausa): quebra no ponto mais baixo de energia
  const pieces = [];
  for (const [a, b] of regs) {
    let s = a;
    while (b - s > maxLen + 2) {
      const lo = s + maxLen * 0.7, hi = s + maxLen; let bestT = hi, bestE = Infinity;
      for (let t = lo; t < hi; t += 0.01) {
        const i0 = Math.round(t * sr), i1 = i0 + Math.round(0.02 * sr); let e = 0;
        for (let i = i0; i < i1 && i < a16.length; i++) e += a16[i] * a16[i];
        if (e < bestE) { bestE = e; bestT = t; }
      }
      pieces.push([s, bestT]); s = bestT;
    }
    pieces.push([s, b]);
  }
  const segs = []; let cur = null;
  for (const [a, b] of pieces) {
    if (!cur) { cur = [a, b]; continue; }
    if (b - cur[0] <= maxLen) cur[1] = b;
    else { segs.push(cur); cur = [a, b]; }
  }
  if (cur) segs.push(cur);
  // fronteiras no meio das pausas
  return segs.map(([a, b], i) => [i === 0 ? Math.max(0, a - 0.3) : (segs[i - 1][1] + a) / 2, i === segs.length - 1 ? Math.min(dur, b + 0.4) : (b + segs[i + 1][0]) / 2]);
}

// samples: Float32 mono em sampleRate qualquer → { text, words: [{word, start, end}] } com tempo absoluto (s)
export const transcribe = naVez(async function (samples, sampleRate) {
  largeFalhou = null;
  const a16 = await resample(samples, sampleRate, 16000);
  const D = a16.length / 16000;
  const segs = planSegments(a16, 16000);
  const words = [];
  const run = async (pa, pb) => {
    const piece = a16.slice(Math.round(pa * 16000), Math.round(pb * 16000));
    let r = null;
    if (MODELO === 'large-v3' && servidorOk() && !largeFalhou) {
      try { r = await transcreverServidor(piece); }
      catch (e) { largeFalhou = e.message || String(e); progressCb({ stage: 'aviso', msg: `Whisper large-v3 indisponível (${largeFalhou}). Continuei com o large-v3 Turbo no navegador.` }); }
    }
    if (!r) r = await callSeguro({ cmd: 'transcribe', audio: piece, chunked: false });
    return (r.words || []).map(w => { const s = w.start + pa; return { ...w, start: s, end: Math.max(s + 0.02, w.end + pa) }; });
  };
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i];
    // um pouco de áudio vizinho dos dois lados dá contexto ao Whisper; só fico com as palavras do miolo
    progressCb({ stage: 'transcrevendo', frac: i / segs.length, parte: i + 1, partes: segs.length });
    for (const w of await run(Math.max(0, a - 0.6), Math.min(D, b + 0.6))) {
      const mid = (w.start + w.end) / 2;
      if (mid < a || mid >= b) continue; // pertence ao trecho vizinho
      words.push(w);
    }
  }
  // recupera fala que o Whisper pulou: trecho com voz e sem nenhuma palavra → transcreve de novo só ele,
  // com várias janelas de contexto, e fica com a que melhor cobre a voz sem "alucinar" (repetição em laço)
  const JANELAS = [[1.2, 1.2], [0.4, 0.4], [2.5, 2.5], [0.6, 3.5], [3.5, 0.6], [5, 5]];
  let tentativas = 0;
  for (let round = 0; round < 2; round++) {
    const gaps = voicedGaps(a16, words);
    if (!gaps.length) break;
    for (let gi = 0; gi < gaps.length && gi < 16; gi++) {
      const [g0, g1] = gaps[gi]; let best = null;
      for (const [l, r] of JANELAS) {
        if (tentativas++ > 60) break;
        progressCb({ stage: 'transcrevendo', frac: 0.95, parte: segs.length, partes: segs.length, recuperando: gi + 1 });
        const ws = (await run(Math.max(0, g0 - l), Math.min(D, g1 + r))).filter(w => {
          const mid = (w.start + w.end) / 2;
          return mid >= g0 - 0.05 && mid <= g1 + 0.05 && !words.some(x => mid > x.start && mid < x.end);
        });
        const q = qualidadeRecuperacao(ws, g0, g1);
        if (!best || q > best.q) best = { ws, q };
        if (q >= 0.62) break;
      }
      if (best && best.q > 0.12) for (const w of best.ws) words.push({ ...w, recuperada: true });
    }
    words.sort((x, y) => x.start - y.start);
  }
  words.sort((x, y) => x.start - y.start);
  // garante ordem crescente
  for (let k = 1; k < words.length; k++) if (words[k].start < words[k - 1].start) words[k].start = words[k - 1].start;
  // o Whisper às vezes devolve palavra com duração quase zero: estende para dentro da pausa vizinha
  for (let k = 0; k < words.length; k++) {
    const w = words[k], syl = (String(w.word).toLowerCase().match(/[aeiouáéíóúâêôãõà]+/g) || [1]).length;
    const minW = Math.min(0.32, 0.06 + 0.05 * syl);
    if (w.end - w.start >= minW) continue;
    const prevEnd = k ? words[k - 1].end : 0;
    w.start = Math.max(prevEnd, Math.min(w.start, w.end - minW));
    if (w.end - w.start < minW) { const nextStart = k + 1 < words.length ? words[k + 1].start : w.start + minW; w.end = Math.max(w.end, Math.min(nextStart, w.start + minW)); }
  }
  // o texto sai das próprias palavras mantidas (o texto do trecho repetiria as palavras do contexto vizinho)
  const text = words.map(w => w.word).join(' ').replace(/\s+([-,.!?;:])/g, (m, c) => c === '-' ? '-' : c).replace(/\s+/g, ' ').trim();
  const sobra = voicedGaps(a16, words).reduce((s, [a, b]) => s + b - a, 0);
  return { text, words, partes: segs.length, segs, vozSemTexto: sobra };
});

// nota de uma recuperação: quanto da voz do buraco ficou coberta, sem laço de repetição nem ritmo impossível
function qualidadeRecuperacao(ws, g0, g1) {
  if (!ws.length) return 0;
  const len = Math.max(0.05, g1 - g0);
  const nz = ws.map(w => String(w.word).toLowerCase().replace(/[^a-zà-ú0-9]/g, '')).filter(Boolean);
  const tri = new Map(); for (let i = 0; i + 2 < nz.length; i++) { const k = nz.slice(i, i + 3).join(' '); tri.set(k, (tri.get(k) || 0) + 1); }
  if ([...tri.values()].some(v => v >= 3)) return 0; // "a ilestrada de a ilestrada de…"
  const rate = ws.length / len; if (rate > 7.5) return 0.05;
  let cov = 0; for (const w of ws) cov += Math.max(0, Math.min(w.end, g1) - Math.max(w.start, g0));
  return Math.min(1, cov / len) - (ws.some(w => w.end - w.start > 1.6) ? 0.3 : 0);
}

// trechos com voz (energia) que nenhuma palavra cobre, com pelo menos minGap segundos
function voicedGaps(a16, words, minGap = 0.45) {
  const regs = speechRegions(a16, 16000, { minSilMs: 120 });
  const cov = words.map(w => [w.start - 0.08, w.end + 0.08]).sort((x, y) => x[0] - y[0]);
  const gaps = [];
  for (const [a, b] of regs) {
    let t = a;
    for (const [c0, c1] of cov) {
      if (c1 <= t) continue; if (c0 >= b) break;
      if (c0 - t >= minGap) gaps.push([t, c0]);
      t = Math.max(t, c1); if (t >= b) break;
    }
    if (b - t >= minGap) gaps.push([t, b]);
  }
  return gaps;
}

// fração do intervalo [t0, t1] que tem voz
function voicedFrac(regs, t0, t1) {
  if (t1 <= t0) return 0; let v = 0;
  for (const [a, b] of regs) { const x = Math.max(a, t0), y = Math.min(b, t1); if (y > x) v += y - x; }
  return v / (t1 - t0);
}

// ENCAIXAR: o texto já é conhecido (blocos da legenda). Para cada trecho do áudio (cortado nas pausas),
// o Whisper faz alinhamento forçado do texto que cai ali: toda palavra ganha um tempo, mesmo as que
// o reconhecimento não tinha ouvido. As palavras reconhecidas servem só para dividir o texto entre os trechos.
// o Whisper alinha melhor texto no jeito que ele mesmo escreveria: minúsculas (CAIXA ALTA vira pedaços
// estranhos de token e o tempo da palavra "encolhe"). Não muda a contagem de palavras.
function formaFalada(w, manterPontuacao = false) {
  const m = (typeof self !== 'undefined' && self.__alignMode) || 'auto';
  let x = String(w);
  if (m === 'orig') return x;
  x = x.toLocaleLowerCase('pt-BR');
  if (m === 'lower' || manterPontuacao) return x;
  return x.replace(/[!?.,;:"“”]+/g, '') || x;
}

let cacheA16 = null;
export const encaixar = naVez(async function (samples, sampleRate, lines, asrWords, onStep = () => {}) {
  if (!cacheA16 || cacheA16.src !== samples) cacheA16 = { src: samples, a16: await resample(samples, sampleRate, 16000) };
  const a16 = cacheA16.a16, dur = a16.length / 16000;
  const segs = planSegments(a16, 16000);
  const regs = speechRegions(a16, 16000, { minSilMs: 80 });
  // palavras do texto, com a 1ª estimativa de tempo (âncoras do reconhecimento + interpolação)
  const base = alignBlocks(lines, asrWords || [], dur);
  const sw = []; base.blocks.forEach((b, bi) => b.words.forEach(w => sw.push({ bi, w: w.w, t: ((w.start ?? 0) + (w.end ?? 0)) / 2, matched: !!w.matched })));
  if (!sw.length) return { words: [], blocks: base.blocks };
  // palavras sem âncora: espalha pelo tempo COM VOZ entre as âncoras vizinhas, proporcional ao tamanho da palavra
  const voicedCum = []; { let acc = 0; for (const [a, b] of regs) { voicedCum.push([a, b, acc]); acc += b - a; } }
  const vAt = t => { let v = 0; for (const [a, b, acc] of voicedCum) { if (t <= a) return acc; if (t < b) return acc + t - a; v = acc + b - a; } return v; };
  const tAt = v => { for (const [a, b, acc] of voicedCum) if (v <= acc + (b - a)) return a + Math.max(0, v - acc); return dur; };
  for (let i = 0; i < sw.length;) {
    if (sw[i].matched) { i++; continue; }
    let j = i; while (j < sw.length && !sw[j].matched) j++;
    const tA = i > 0 ? sw[i - 1].t : (regs.length ? regs[0][0] : 0), tB = j < sw.length ? sw[j].t : (regs.length ? regs[regs.length - 1][1] : dur);
    const vA = vAt(tA), vB = vAt(tB), len = sw.slice(i, j).map(x => x.w.length + 1), tot = len.reduce((a, b) => a + b, 0) + (i > 0 ? 1 : 0);
    let c = i > 0 ? 1 : 0;
    for (let k = i; k < j; k++) { c += len[k - i] / 2; sw[k].t = tAt(vA + (vB - vA) * c / tot); c += len[k - i] / 2; }
    i = j;
  }
  // divide as palavras entre os trechos (ordem nunca muda)
  const segOf = t => { let k = 0; while (k < segs.length - 1 && t >= segs[k][1]) k++; return k; };
  let groups = segs.map(() => []); let last = 0;
  sw.forEach((x, i) => { const k = Math.max(last, segOf(x.t)); groups[k].push(i); last = k; });
  const alignRange = async (idx, t0, t1, keep) => { // palavras idx (em ordem) dentro do áudio [t0, t1] → tempos
    if (!idx.length) return [];
    // texto grande demais para uma janela do Whisper (texto colado maior que a fala, por exemplo): divide em
    // pedaços de até 110 palavras, cada um no seu pedaço de áudio (pela estimativa de tempo, com folga)
    if (idx.length > 110) {
      const out = [];
      for (let a = 0; a < idx.length; a += 110) {
        const part = idx.slice(a, a + 110);
        const p0 = Math.max(t0, (a ? sw[part[0]].t : t0) - 1), p1 = Math.min(t1, (a + 110 < idx.length ? sw[part[part.length - 1]].t : t1) + 1);
        out.push(...await alignRange(part, p0, Math.max(p1, p0 + 1), keep));
      }
      return out;
    }
    const piece = a16.slice(Math.round(t0 * 16000), Math.round(t1 * 16000));
    const r = await callSeguro({ cmd: 'align', audio: piece, text: idx.map(i => formaFalada(sw[i].w, keep.has(i))).join(' ') });
    const fw = r.words || [];
    return idx.map((i, n) => {
      const f = fw.length === idx.length ? fw[n] : fw[Math.min(fw.length - 1, Math.round(n * (fw.length - 1) / Math.max(1, idx.length - 1)))];
      if (!f) return null;
      const st = t0 + f.start, en = t0 + Math.max(f.end, f.start + 0.01);
      return { start: st, end: en, voz: voicedFrac(regs, st, en) };
    });
  };
  const passada = async (keep, rotulo) => {
    const res = new Array(sw.length).fill(null);
    // cada trecho com as palavras que caem nele
    for (let k = 0; k < segs.length; k++) {
      onStep(`${rotulo} (trecho ${k + 1} de ${segs.length})…`);
      const out = await alignRange(groups[k], segs[k][0], segs[k][1], keep);
      groups[k].forEach((i, n) => { res[i] = out[n]; });
    }
    // "pontes" de ±7 s em cada fronteira entre trechos: ali o texto e o áudio são contínuos, então uma
    // palavra que caiu no trecho errado volta para o lugar certo; fico só com o miolo (±3,5 s)
    for (let k = 0; k < segs.length - 1; k++) {
      const c = segs[k][1], t0 = Math.max(0, c - 7), t1 = Math.min(dur, c + 7);
      const idx = []; for (let i = 0; i < sw.length; i++) if (res[i] && res[i].start >= t0 && res[i].start < t1) idx.push(i);
      if (idx.length < 2) continue;
      onStep(`Conferindo as emendas entre trechos (${k + 1} de ${segs.length - 1})…`);
      const out = await alignRange(idx, t0, t1, keep);
      idx.forEach((i, n) => { const o = out[n]; if (o && o.start >= c - 3.5 && o.start < c + 3.5) res[i] = o; });
    }
    return res;
  };
  const okRes = i => res[i] && res[i].end - res[i].start >= 0.045;
  // pausas reais (≥ 90 ms) no áudio
  const pausas = [];
  if (regs.length) {
    if (regs[0][0] > 0.09) pausas.push([0, regs[0][0]]);
    for (let k = 0; k + 1 < regs.length; k++) if (regs[k + 1][0] - regs[k][1] >= 0.09) pausas.push([regs[k][1], regs[k + 1][0]]);
    if (dur - regs[regs.length - 1][1] > 0.09) pausas.push([regs[regs.length - 1][1], dur]);
  }
  // 1ª passada SEM pontuação: o "!" de estilo da legenda ("Shorts! Por apenas") não é pausa e faz o
  // Whisper espremer as palavras vizinhas. 2ª passada: a pontuação volta só onde existe pausa de verdade.
  let res = await passada(new Set(), 'Encaixando o texto na fala');
  const keep = new Set();
  for (let i = 0; i + 1 < sw.length; i++) {
    if (!/[!?.,;:…]["”]?$/.test(sw[i].w) || !res[i] || !res[i + 1]) continue;
    const b = (res[i].end + res[i + 1].start) / 2;
    if (pausas.some(([pa, pb]) => b > pa - 0.35 && b < pb + 0.35)) keep.add(i);
  }
  if (keep.size) res = await passada(keep, 'Refinando nas pausas da fala');
  // PAUSAS REAIS (≥ 90 ms) são sempre fronteira de palavra: nenhuma palavra começa, termina ou atravessa
  // uma pausa; a palavra antes dela termina no início da pausa e a seguinte começa no fim dela.
  // (Sem pontuação no texto, o Whisper às vezes estica uma palavra por cima da pausa vizinha.)
  for (const [pa, pb] of pausas) {
    for (const o of res) {
      if (!o || o.end <= pa || o.start >= pb) continue;
      const before = Math.max(0, pa - o.start), after = Math.max(0, o.end - pb), len = Math.max(0.01, o.end - o.start);
      if (before <= 0.012 && after <= 0.012) continue; // inteira dentro da pausa: fica marcada como duvidosa
      if (after >= before) { if (before < 0.35 * len) o.start = Math.max(o.start, pb); }
      else if (after < 0.35 * len) o.end = Math.min(o.end, pa);
    }
    let ib = -1, ia = -1;
    for (let i = 0; i < res.length; i++) { const o = res[i]; if (!o) continue; if (o.end <= pa + 0.012) ib = i; else { if (o.start >= pb - 0.012) ia = i; break; } }
    if (ib >= 0 && res[ib].end < pa && pa - res[ib].end < 0.35 && voicedFrac(regs, res[ib].end, pa) > 0.6) res[ib].end = pa;
    if (ia >= 0 && res[ia].start > pb && res[ia].start - pb < 0.35 && voicedFrac(regs, pb, res[ia].start) > 0.6) res[ia].start = pb;
  }
  for (const o of res) if (o) o.voz = voicedFrac(regs, o.start, o.end);
  const bad = i => !okRes(i) || res[i].voz < 0.2;
  // monta os blocos
  const words = sw.map((x, i) => ({ w: x.w, start: res[i] ? res[i].start : null, end: res[i] ? res[i].end : null, matched: x.matched, ok: !bad(i) }));
  for (let i = 0; i < words.length; i++) if (words[i].start === null) { const p = words[i - 1]; words[i].start = words[i].end = p ? p.end : 0; }
  for (let i = 1; i < words.length; i++) if (words[i].start < words[i - 1].start) words[i].start = words[i - 1].start;
  const blocks = base.blocks.map(b => ({ text: b.text, words: [], start: null, end: null }));
  words.forEach((w, i) => blocks[sw[i].bi].words.push(w));
  for (const b of blocks) {
    if (!b.words.length) continue;
    b.start = b.words[0].start; b.end = Math.max(b.start + 0.01, b.words[b.words.length - 1].end);
    b.matchedFrac = b.words.filter(w => w.ok).length / b.words.length;
  }
  const okFrac = words.filter(w => w.ok).length / words.length;
  return { blocks, words, okFrac, asrFrac: base.cobertura };
});
