// Worker que ACHA TEXTO QUEIMADO nos quadros (letreiro chinês, legenda, etiqueta do vídeo do fornecedor).
// Modelo: detector de texto PP-OCRv3 (PaddleOCR, licença Apache-2.0), ~2,4 MB, vem dos arquivos do próprio app.
// Roda no mesmo motor ONNX (wasm) da transcrição. Recebe quadros 320×576 (9:16) e devolve as caixas de texto
// de cada quadro, em frações do quadro. Quem decide o que é letreiro fixo (e o que é só a logo bordada na
// peça, que mexe junto com a pessoa) é o js/textos.js.
import { AutoModel, Tensor, env } from '../vendor/transformers.min.js';

const BASE = new URL('../', import.meta.url).href;
const DIR = BASE + 'models/texto-det/';
const WHISPER = BASE + 'models/whisper-base/';
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.localModelPath = BASE + 'models/';
env.backends.onnx.wasm.wasmPaths = BASE + 'vendor/';
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

const LW = 320, LH = 576;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const b64ToBytes = (s) => { const bin = atob(s.trim()); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };

async function montar(dir, info, cacheName) {
  let cache = null; try { cache = await caches.open(cacheName); } catch {}
  const key = dir + (info.chave || info.parts[0]);
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return await hit.arrayBuffer(); }
  const bin = []; for (const p of info.parts) { const r = await fetch(dir + p); if (!r.ok) throw new Error('Falha ao baixar ' + p); bin.push(b64ToBytes(await r.text())); }
  let blob = new Blob(bin);
  if (info.gzip) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const buf = await blob.arrayBuffer();
  if (info.bytes && buf.byteLength !== info.bytes) throw new Error('Arquivo do modelo corrompido.');
  if (cache) { try { await cache.put(key, new Response(buf.slice(0))); } catch {} }
  return buf;
}
// motor wasm: o mesmo da transcrição (cache dela ou montado das partes do app)
async function wasmBinary() {
  let cache = null; try { cache = await caches.open('estudio-whisper-base-v1'); } catch {}
  const key = WHISPER + 'ort-wasm.wasm';
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return await hit.arrayBuffer(); }
  const man = await (await fetch(WHISPER + 'manifest.json')).json();
  return await montar(WHISPER, { ...man.wasm, chave: 'ort-wasm.wasm' }, 'estudio-whisper-base-v1');
}

let M = null, modeloBuf = null;
env.useCustomCache = true;
env.customCache = {
  async match(req) {
    const url = typeof req === 'string' ? req : req.url;
    if (/texto-det\/onnx\/model\.onnx(\?|$)/.test(url) && modeloBuf) return new Response(modeloBuf.slice(0), { headers: { 'content-type': 'application/octet-stream' } });
    return undefined;
  },
  async put() {},
};
async function load() {
  if (M) return M;
  M = (async () => {
    if (!env.backends.onnx.wasm.wasmBinary) env.backends.onnx.wasm.wasmBinary = await wasmBinary();
    const man = await (await fetch(DIR + 'manifest.json')).json();
    modeloBuf = await montar(DIR, { ...man.arquivos['onnx/model.onnx'], chave: 'model.onnx' }, 'estudio-texto-det-v1');
    return await AutoModel.from_pretrained('texto-det', { dtype: 'fp32', device: 'wasm', local_files_only: true });
  })();
  try { return await M; } catch (e) { M = null; throw e; }
}

// mapa de probabilidade de texto → caixas (componentes conectados acima de 0,3, nota média ≥ 0,5),
// expandidas como no PaddleOCR (área × 1,6 / perímetro)
function caixas(p, W, H, thr = 0.3, minNota = 0.5) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) if (p[i] > thr) m[i] = 1;
  // dilatação 3×3
  const d = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue;
    for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx >= 0 && xx < W) d[yy * W + xx] = 1; } }
  }
  const lab = new Int32Array(W * H), out = [], pilha = new Int32Array(W * H);
  let n = 0;
  for (let i = 0; i < d.length; i++) {
    if (!d[i] || lab[i]) continue;
    n++; let topo = 0; pilha[topo++] = i; lab[i] = n;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, area = 0, soma = 0;
    while (topo) {
      const j = pilha[--topo], x = j % W, y = (j / W) | 0;
      area++; soma += p[j];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; const k = yy * W + xx; if (d[k] && !lab[k]) { lab[k] = n; pilha[topo++] = k; } } }
    }
    const nota = soma / area;
    if (nota < minNota || area < 12) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, ex = area * 1.6 / (2 * (w + h));
    out.push([Math.max(0, (x0 - ex) / W), Math.max(0, (y0 - ex) / H), Math.min(1, (x1 + 1 + ex) / W), Math.min(1, (y1 + 1 + ex) / H), +nota.toFixed(3)].map((v, k) => k < 4 ? +v.toFixed(4) : v));
  }
  return out;
}

const tela = new OffscreenCanvas(LW, LH), g = tela.getContext('2d', { willReadFrequently: true });
async function detectar(bmp) {
  const model = await load();
  g.drawImage(bmp, 0, 0, LW, LH);
  const px = g.getImageData(0, 0, LW, LH).data, N = LW * LH, x = new Float32Array(3 * N);
  for (let i = 0, j = 0; i < N; i++, j += 4) for (let c = 0; c < 3; c++) x[c * N + i] = (px[j + c] / 255 - MEAN[c]) / STD[c];
  const out = await model({ x: new Tensor('float32', x, [1, 3, LH, LW]) });
  const t = Object.values(out)[0];
  const [, , oh, ow] = t.dims;
  return caixas(t.data, ow, oh);
}

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { await load(); self.postMessage({ type: 'ok', id }); return; }
    if (cmd === 'detectar') {
      const res = [];
      for (const q of e.data.quadros) {
        try { res.push({ t: q.t, caixas: await detectar(q.bmp) }); } finally { try { q.bmp.close(); } catch {} }
      }
      self.postMessage({ type: 'ok', id, res });
      return;
    }
  } catch (err) {
    for (const q of (e.data.quadros || [])) { try { q.bmp.close(); } catch {} }
    self.postMessage({ type: 'error', id, message: String(err && err.message || err) });
  }
};
