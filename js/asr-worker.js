// Worker de transcrição (timestamps por palavra) rodando no navegador. Dois modelos:
// · "turbo": Whisper large-v3 Turbo (0,8 B) — o mais preciso; vem do Hugging Face na 1ª vez (~560 MB com
//   placa de vídeo/WebGPU, ~760 MB sem) e fica guardado no cache do navegador.
// · "base": Whisper base — leve (80 MB), vem dos arquivos do próprio app; reserva quando o Turbo não roda.
import { pipeline, env } from '../vendor/transformers.min.js';

const BASE = new URL('../', import.meta.url).href;
const MODEL_DIR = BASE + 'models/whisper-base/';
const CACHE_NAME = 'estudio-whisper-base-v1';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.localModelPath = BASE + 'models/';
env.backends.onnx.wasm.wasmPaths = BASE + 'vendor/';
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

const post = (type, data) => self.postMessage({ type, ...data });

let manifest = null;
const ready = {}; // caminho → Promise<ArrayBuffer>

async function openCache() { try { return await caches.open(CACHE_NAME); } catch { return null; } }

function b64ToBytes(s) {
  const bin = atob(s.trim()); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function fetchWithProgress(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Falha ao baixar ${url.split('/').pop()} (${r.status})`);
  const reader = r.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onBytes(value.length); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  return new TextDecoder().decode(all);
}

async function assemble(path, info, totals) {
  const cache = await openCache();
  const key = MODEL_DIR + path;
  if (cache) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) { totals.done += info.partsBytes; post('progress', { stage: 'modelo', frac: totals.done / totals.all, cached: true }); return await hit.arrayBuffer(); }
  }
  const bin = [];
  for (const p of info.parts) {
    const txt = await fetchWithProgress(MODEL_DIR + p, n => { totals.done += n; post('progress', { stage: 'modelo', frac: Math.min(1, totals.done / totals.all) }); });
    bin.push(b64ToBytes(txt));
  }
  let blob = new Blob(bin);
  if (info.gzip) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const buf = await blob.arrayBuffer();
  if (buf.byteLength !== info.bytes) throw new Error(`Modelo corrompido (${path}): tamanho inesperado.`);
  const dig = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map(b => b.toString(16).padStart(2, '0')).join('');
  if (dig !== info.sha256) throw new Error(`Modelo corrompido (${path}): verificação falhou.`);
  if (cache) { try { await cache.put(key, new Response(buf.slice(0))); } catch {} }
  return buf;
}

// cache: o Whisper base sai das partes do app; os arquivos do Hugging Face (Turbo) ficam guardados no navegador
const HF_CACHE = 'estudio-hf-v1';
const ehRemoto = (url) => /huggingface\.co\/|\/_hf\//.test(url);
env.useCustomCache = true;
env.customCache = {
  async match(req) {
    const url = typeof req === 'string' ? req : req.url;
    const m = url.match(/whisper-base\/(onnx\/[^?]+\.onnx)$/);
    if (m && ready[m[1]]) return new Response(await ready[m[1]], { headers: { 'content-type': 'application/octet-stream' } });
    if (ehRemoto(url)) { try { const c = await caches.open(HF_CACHE); return (await c.match(url)) || undefined; } catch { return undefined; } }
    return undefined;
  },
  async put(req, resp) {
    const url = typeof req === 'string' ? req : req.url;
    if (!ehRemoto(url)) return;
    try { const c = await caches.open(HF_CACHE); await c.put(url, resp); } catch {}
  },
};

const corrigirTempo = (p) => {
  // CORREÇÃO do tempo das palavras: a biblioteca passa o nº de quadros do espectrograma (100 por segundo),
  // mas a atenção do codificador tem 50 por segundo. Sem isto o DTW também olha o silêncio de enchimento
  // depois do fim do áudio e, às vezes, joga TODAS as palavras de um trecho para o fim (2× a duração).
  const M = p.model;
  if (M && typeof M._extract_token_timestamps === 'function' && !M.__nfFix) {
    const orig = M._extract_token_timestamps.bind(M);
    M._extract_token_timestamps = (go, heads, nf = null, tp = 0.02) => orig(go, heads, nf == null ? null : Math.ceil(nf / 2), tp);
    M.__nfFix = true;
  }
  return p;
};

// ---------- Whisper large-v3 Turbo ----------
const TURBO = 'onnx-community/whisper-large-v3-turbo_timestamped';
let turbo = null, turboInfo = null;
async function placaDeVideo() {
  try {
    if (!self.navigator || !navigator.gpu) return null;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    return ad ? { f16: ad.features.has('shader-f16') } : null;
  } catch { return null; }
}
async function loadTurbo(host) {
  if (turbo) return turbo;
  if (host) { env.remoteHost = host; env.remotePathTemplate = '{model}/'; }  // espelho do modelo (testes)
  env.allowRemoteModels = true;
  // motor ONNX: o mesmo binário do app (montado das partes, ou do cache)
  if (!env.backends.onnx.wasm.wasmBinary) {
    manifest = manifest || await (await fetch(MODEL_DIR + 'manifest.json')).json();
    env.backends.onnx.wasm.wasmBinary = await assemble('ort-wasm.wasm', manifest.wasm, { all: 1, done: 0 });
  }
  const gpu = await placaDeVideo();
  const tentativas = gpu ? [{ device: 'webgpu', dtype: gpu.f16 ? { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' } : { encoder_model: 'q4', decoder_model_merged: 'q4' } }] : [];
  tentativas.push({ device: 'wasm', dtype: { encoder_model: 'q4', decoder_model_merged: 'q4' } });
  // progresso somando todos os arquivos que estão descendo
  const arq = {};
  const prog = (p) => {
    if (!p || !p.file) return;
    if (p.status === 'progress' && p.total) arq[p.file] = [p.loaded, p.total];
    else if (p.status === 'done' && arq[p.file]) arq[p.file] = [arq[p.file][1], arq[p.file][1]];
    const v = Object.values(arq); const tot = v.reduce((a, x) => a + x[1], 0), got = v.reduce((a, x) => a + x[0], 0);
    if (tot > 5e6) post('progress', { stage: 'modelo', frac: got / tot, mb: Math.round(tot / 1e6), modelo: 'turbo' });
  };
  let ultimoErro = null;
  for (const t of tentativas) {
    try {
      const p = await pipeline('automatic-speech-recognition', TURBO, { ...t, progress_callback: prog });
      turbo = corrigirTempo(p); turboInfo = t; return turbo;
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro || new Error('não consegui carregar o Whisper Turbo');
}

let asr = null;
async function load() {
  if (asr) return asr;
  manifest = await (await fetch(MODEL_DIR + 'manifest.json')).json();
  const totals = { all: 0, done: 0 };
  const all = { ...manifest.arquivos, 'ort-wasm.wasm': manifest.wasm };
  for (const info of Object.values(all)) {
    info.partsBytes = (info.tamanhoPartes || []).reduce((s, n) => s + n, 0); totals.all += info.partsBytes;
  }
  totals.all = totals.all || 1;
  // motor ONNX (wasm) vem do próprio app, entregue direto como binário
  const wasmP = assemble('ort-wasm.wasm', manifest.wasm, totals);
  for (const [path, info] of Object.entries(manifest.arquivos)) ready[path] = assemble(path, info, totals);
  env.backends.onnx.wasm.wasmBinary = await wasmP;
  await Promise.all(Object.values(ready));
  post('progress', { stage: 'iniciando', frac: 1 });
  asr = await pipeline('automatic-speech-recognition', 'whisper-base', {
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    device: 'wasm',
  });
  return corrigirTempo(asr);
}
// modelo pedido pela página; se o Turbo não carregar, cai no base e avisa
// v86: sem placa de vídeo (WebGPU) nesta página, o Turbo roda no processador com 1 núcleo — muitos minutos por
// áudio. Aí vai direto o Whisper base (rápido aqui) e o estúdio avisa uma vez.
let semPlaca = null, avisouCpu = false;
async function modelo(m, host) {
  if (m === 'turbo' && !turbo) {
    if (semPlaca === null) semPlaca = !(await placaDeVideo());
    if (semPlaca) {
      if (!avisouCpu) { avisouCpu = true; post('progress', { stage: 'aviso', msg: 'Esta página não tem acesso à placa de vídeo, e o Whisper Turbo no processador levaria muitos minutos. Transcrevi com o Whisper base, que é rápido aqui. Para o Turbo, use o site ou o app do Mac no Chrome.' }); }
      return load();
    }
  }
  if (m === 'turbo') {
    try { return await loadTurbo(host); }
    catch (e) { post('progress', { stage: 'aviso', msg: 'O Whisper Turbo não carregou neste navegador (' + String(e && e.message || e).slice(0, 120) + '). Usando o Whisper base.' }); }
  }
  return load();
}

// alinhamento forçado: o texto já é conhecido; o Whisper só diz ONDE cada palavra está
// (atenção cruzada + DTW, as mesmas "alignment_heads" do timestamp por palavra)
async function alignText(p, a16, text) {
  const { model, tokenizer, processor } = p; const gc = model.generation_config;
  const { input_features } = await processor(a16);
  const init = [gc.decoder_start_token_id, gc.lang_to_id['<|pt|>'], gc.task_to_id['transcribe'], gc.no_timestamps_token_id];
  let ids = tokenizer.encode(' ' + String(text).trim(), { add_special_tokens: false });
  if (!ids.length) return [];
  // o decodificador do Whisper só aceita 448 posições: texto maior (ex.: o Turbo "repetindo em laço") quebrava o
  // motor com um erro que aparecia só como um número. Fica com o que cabe; o resto é encaixado por proporção.
  const MAXT = ((model.config && model.config.max_target_positions) || 448) - init.length - 2;
  if (ids.length > MAXT) ids = ids.slice(0, MAXT);
  // nº de quadros do espectrograma (100/s); a correção acima converte para a escala da atenção (50/s)
  const out = await model.generate({ inputs: input_features, decoder_input_ids: [...init, ...ids], max_new_tokens: 1, return_token_timestamps: true, num_frames: Math.floor(a16.length / 160), language: 'portuguese', task: 'transcribe' });
  const tt = out.token_timestamps.tolist()[0], seq = out.sequences.tolist()[0].map(Number);
  const words = []; let cur = null;
  for (let k = init.length; k < init.length + ids.length; k++) {
    const piece = tokenizer.decode([seq[k]], { skip_special_tokens: false });
    if (piece.startsWith(' ') || !cur) { if (cur) words.push(cur); cur = { word: piece.trim(), start: tt[k], end: tt[k + 1] ?? tt[k] }; }
    else { cur.word += piece; cur.end = tt[k + 1] ?? cur.end; }
  }
  if (cur) words.push(cur);
  return words.filter(w => w.word);
}

// o Whisper às vezes entra em laço ("e aí e aí e aí…"): corta a repetição depois da 2ª vez
function semLaco(t) {
  const w = t.split(/\s+/).filter(Boolean); if (w.length < 8) return t;
  const out = [];
  for (let i = 0; i < w.length;) {
    let pulou = false;
    for (let n = 1; n <= 6 && !pulou; n++) {
      if (out.length < 2 * n) continue;
      const a = out.slice(-n).join(' ').toLowerCase(), b = out.slice(-2 * n, -n).join(' ').toLowerCase(), c = w.slice(i, i + n).join(' ').toLowerCase();
      if (a === b && c === a) { i += n; pulou = true; }
    }
    if (!pulou) out.push(w[i++]);
  }
  return out.join(' ');
}
// tempos suspeitos: fora do trecho, todos iguais ou quase todos com duração zero
function tempoRuim(words, dur) {
  if (!words.length) return false;
  const fora = words.filter(w => !(isFinite(w.start) && w.start >= -0.05 && w.end <= dur + 0.25 && w.end >= w.start)).length;
  const distintos = new Set(words.map(w => Math.round(w.start * 50))).size;
  const zero = words.filter(w => w.end - w.start < 0.005).length;
  return fora > words.length * 0.15 || (words.length >= 4 && distintos < words.length * 0.5) || zero > words.length * 0.6;
}

// um pedido por vez: dois pedidos ao mesmo tempo no mesmo modelo davam "Session already started" (placa de vídeo)
let filaW = Promise.resolve();
self.onmessage = (e) => { filaW = filaW.then(() => atender(e)).catch(() => {}); };
async function atender(e) {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { await modelo(e.data.modelo, e.data.host); post('loaded', { id, device: turbo && e.data.modelo === 'turbo' && !semPlaca ? turboInfo.device : 'wasm' }); return; }
    if (cmd === 'transcribe') {
      const model = await modelo(e.data.modelo, e.data.host);
      post('progress', { stage: 'transcrevendo', frac: 0 });
      const t0 = performance.now();
      // Turbo: ele reconhece as PALAVRAS (o mais preciso) e o Whisper base encaixa o TEMPO de cada uma
      // (alinhamento forçado). Assim não depende da atenção cruzada do Turbo, que a placa de vídeo nem
      // sempre devolve ("Model outputs must contain cross attentions…").
      if (model === turbo) {
        let texto = null;
        const ouvir = async () => semLaco(String((await turbo(e.data.audio, { language: 'portuguese', task: 'transcribe', return_timestamps: false })).text || '').trim());
        try { texto = await ouvir(); }
        catch (err) {
          // sessão ainda presa na rodada anterior: espera ela soltar e tenta o Turbo de novo antes de cair para o base
          if (/session already started/i.test(String(err && err.message || err))) { await new Promise(r => setTimeout(r, 400)); try { texto = await ouvir(); } catch (err2) { err = err2; } }
          if (texto === null) post('progress', { stage: 'aviso', msg: 'O Whisper Turbo falhou neste trecho (' + String(err && err.message || err).slice(0, 100) + '). Usei o Whisper base.' });
        }
        if (texto !== null) {
          const base = await load();
          let words = [];
          try { words = texto ? await alignText(base, e.data.audio, texto) : []; } catch { words = []; }
          post('result', { id, text: texto, words, realinhado: true, secs: (performance.now() - t0) / 1000 });
          return;
        }
      }
      const baseOuTurbo = model === turbo ? await load() : model;
      // trechos de até ~25 s vêm já cortados no silêncio (asr.js): sem o "chunking" da biblioteca,
      // que em áudios longos perdia trechos inteiros e bagunçava o tempo das palavras
      const opts = { language: 'portuguese', task: 'transcribe', return_timestamps: 'word' };
      if (e.data.chunked !== false) { opts.chunk_length_s = 30; opts.stride_length_s = 5; }
      const out = await baseOuTurbo(e.data.audio, opts);
      let words = (out.chunks || []).map(c => ({ word: (c.text || '').trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.2 }))
        .filter(w => w.word && isFinite(w.start));
      const dur = e.data.audio.length / 16000; let realinhado = false;
      if ((tempoRuim(words, dur) || (!words.length && String(out.text || '').trim())) && String(out.text || '').trim()) {
        // o texto reconhecido está certo, só o tempo não: alinha o texto de novo, palavra por palavra
        try { words = await alignText(baseOuTurbo, e.data.audio, semLaco(String(out.text))); realinhado = true; } catch {}
      }
      post('result', { id, text: out.text, words, realinhado, secs: (performance.now() - t0) / 1000 });
    }
    if (cmd === 'align') {
      // o encaixe (texto já conhecido) é sempre no Whisper base: rápido e preciso para o tempo das palavras.
      // Se um trecho não alinhar, devolve vazio: as palavras dele são encaixadas por proporção, sem derrubar tudo.
      const p = await load();
      let words = [];
      try { words = await alignText(p, e.data.audio, e.data.text); } catch (err) { post('progress', { stage: 'aviso_leve', msg: String(err && err.message || err).slice(0, 80) }); }
      post('result', { id, words });
    }
  } catch (err) {
    post('error', { id, message: String(err && err.message || err) });
  }
};
