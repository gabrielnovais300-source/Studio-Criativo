// Worker de transcrição: Whisper base (timestamps por palavra) rodando no navegador.
// O modelo vem dos arquivos do próprio app (partes em base64 compactadas) e fica guardado no
// cache do navegador depois da primeira vez.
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

env.useCustomCache = true;
env.customCache = {
  async match(req) {
    const url = typeof req === 'string' ? req : req.url;
    const m = url.match(/whisper-base\/(onnx\/[^?]+\.onnx)$/);
    if (!m || !ready[m[1]]) return undefined;
    return new Response(await ready[m[1]], { headers: { 'content-type': 'application/octet-stream' } });
  },
  async put() {},
};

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
  // CORREÇÃO do tempo das palavras: a biblioteca passa o nº de quadros do espectrograma (100 por segundo),
  // mas a atenção do codificador tem 50 por segundo. Sem isto o DTW também olha o silêncio de enchimento
  // depois do fim do áudio e, às vezes, joga TODAS as palavras de um trecho para o fim (2× a duração).
  const M = asr.model;
  if (M && typeof M._extract_token_timestamps === 'function' && !M.__nfFix) {
    const orig = M._extract_token_timestamps.bind(M);
    M._extract_token_timestamps = (go, heads, nf = null, tp = 0.02) => orig(go, heads, nf == null ? null : Math.ceil(nf / 2), tp);
    M.__nfFix = true;
  }
  return asr;
}

// alinhamento forçado: o texto já é conhecido; o Whisper só diz ONDE cada palavra está
// (atenção cruzada + DTW, as mesmas "alignment_heads" do timestamp por palavra)
async function alignText(p, a16, text) {
  const { model, tokenizer, processor } = p; const gc = model.generation_config;
  const { input_features } = await processor(a16);
  const init = [gc.decoder_start_token_id, gc.lang_to_id['<|pt|>'], gc.task_to_id['transcribe'], gc.no_timestamps_token_id];
  const ids = tokenizer.encode(' ' + String(text).trim(), { add_special_tokens: false });
  if (!ids.length) return [];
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

// tempos suspeitos: fora do trecho, todos iguais ou quase todos com duração zero
function tempoRuim(words, dur) {
  if (!words.length) return false;
  const fora = words.filter(w => !(isFinite(w.start) && w.start >= -0.05 && w.end <= dur + 0.25 && w.end >= w.start)).length;
  const distintos = new Set(words.map(w => Math.round(w.start * 50))).size;
  const zero = words.filter(w => w.end - w.start < 0.005).length;
  return fora > words.length * 0.15 || (words.length >= 4 && distintos < words.length * 0.5) || zero > words.length * 0.6;
}

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { await load(); post('loaded', { id }); return; }
    if (cmd === 'transcribe') {
      const model = await load();
      post('progress', { stage: 'transcrevendo', frac: 0 });
      const t0 = performance.now();
      // trechos de até ~25 s vêm já cortados no silêncio (asr.js): sem o "chunking" da biblioteca,
      // que em áudios longos perdia trechos inteiros e bagunçava o tempo das palavras
      const opts = { language: 'portuguese', task: 'transcribe', return_timestamps: 'word' };
      if (e.data.chunked !== false) { opts.chunk_length_s = 30; opts.stride_length_s = 5; }
      const out = await model(e.data.audio, opts);
      let words = (out.chunks || []).map(c => ({ word: (c.text || '').trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.2 }))
        .filter(w => w.word && isFinite(w.start));
      const dur = e.data.audio.length / 16000; let realinhado = false;
      if ((tempoRuim(words, dur) || (!words.length && String(out.text || '').trim())) && String(out.text || '').trim()) {
        // o texto reconhecido está certo, só o tempo não: alinha o texto de novo, palavra por palavra
        words = await alignText(model, e.data.audio, out.text); realinhado = true;
      }
      post('result', { id, text: out.text, words, realinhado, secs: (performance.now() - t0) / 1000 });
    }
    if (cmd === 'align') {
      const p = await load();
      post('result', { id, words: await alignText(p, e.data.audio, e.data.text) });
    }
  } catch (err) {
    post('error', { id, message: String(err && err.message || err) });
  }
};
