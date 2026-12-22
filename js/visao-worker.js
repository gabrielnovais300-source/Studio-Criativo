// Worker da análise visual no navegador (sem chave do Claude): o modelo SigLIP (imagem ↔ texto) transforma
// cada quadro em um vetor; quem compara esse vetor com o que a fala pede é o js/visao.js.
// O motor ONNX (wasm) é o mesmo da transcrição (vem do próprio app); o modelo vem do Hugging Face na 1ª vez
// e fica guardado no cache do navegador.
import { AutoProcessor, SiglipVisionModel, RawImage, env } from '../vendor/transformers.min.js';

const BASE = new URL('../', import.meta.url).href;
const WHISPER = BASE + 'models/whisper-base/';
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = BASE + 'vendor/';
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

const post = (type, data) => self.postMessage({ type, ...data });
const b64ToBytes = (s) => { const bin = atob(s.trim()); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };

// motor wasm: reaproveita o que a transcrição já guardou no cache (ou monta das partes do app)
async function wasmBinary() {
  let cache = null; try { cache = await caches.open('estudio-whisper-base-v1'); } catch {}
  const key = WHISPER + 'ort-wasm.wasm';
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return await hit.arrayBuffer(); }
  const man = await (await fetch(WHISPER + 'manifest.json')).json(); const info = man.wasm;
  const bin = []; for (const p of info.parts) bin.push(b64ToBytes(await (await fetch(WHISPER + p)).text()));
  let blob = new Blob(bin);
  if (info.gzip) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const buf = await blob.arrayBuffer();
  if (cache) { try { await cache.put(key, new Response(buf.slice(0))); } catch {} }
  return buf;
}

let M = null;
async function load(modelo, host, device = 'wasm') {
  if (M) return M;
  if (host) { env.remoteHost = host; env.remotePathTemplate = '{model}/'; } // espelho do modelo (testes)
  env.backends.onnx.wasm.wasmBinary = await wasmBinary();
  const prog = (p) => { if (p && p.status === 'progress' && p.total) post('progress', { stage: 'modelo', frac: p.loaded / p.total, file: p.file }); };
  const proc = await AutoProcessor.from_pretrained(modelo, { progress_callback: prog });
  let model = null, usado = 'wasm';
  if (device === 'webgpu') { // placa de vídeo: o modelo em fp16 (o q8 não roda bem nela)
    try {
      const ad = self.navigator && navigator.gpu && await navigator.gpu.requestAdapter();
      if (ad) { model = await SiglipVisionModel.from_pretrained(modelo, { dtype: ad.features.has('shader-f16') ? 'fp16' : 'fp32', device: 'webgpu', progress_callback: prog }); usado = 'webgpu'; }
    } catch { model = null; }
  }
  if (!model) model = await SiglipVisionModel.from_pretrained(modelo, { dtype: 'q8', device: 'wasm', progress_callback: prog });
  M = { proc, model, device: usado };
  return M;
}

// recorte (frações do quadro) encaixado num quadrado com borda preta, sem distorcer
function recorte(bmp, [x0, y0, x1, y1]) {
  const W = bmp.width, H = bmp.height, sx = Math.round(x0 * W), sy = Math.round(y0 * H), w = Math.max(1, Math.round((x1 - x0) * W)), h = Math.max(1, Math.round((y1 - y0) * H));
  const s = Math.max(w, h), c = new OffscreenCanvas(s, s), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
  g.drawImage(bmp, sx, sy, w, h, (s - w) >> 1, (s - h) >> 1, w, h);
  const d = g.getImageData(0, 0, s, s);
  return new RawImage(d.data, s, s, 4).rgb();
}

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { const m = await load(e.data.modelo, e.data.host, e.data.device); post('loaded', { id, device: m.device }); return; }
    if (cmd === 'embed') {
      const { proc, model } = await load(e.data.modelo, e.data.host);
      const bmp = await createImageBitmap(await (await fetch(e.data.url)).blob());
      const imgs = e.data.crops.map(b => recorte(bmp, b)); bmp.close && bmp.close();
      const inp = await proc(imgs);
      const out = await model(inp);
      const t = out.pooler_output || out.image_embeds; const D = t.dims[t.dims.length - 1];
      const vecs = [];
      for (let k = 0; k < imgs.length; k++) {
        const v = t.data.slice(k * D, (k + 1) * D); let n = 0; for (let i = 0; i < D; i++) n += v[i] * v[i]; n = Math.sqrt(n) || 1;
        const f = new Float32Array(D); for (let i = 0; i < D; i++) f[i] = v[i] / n; vecs.push(f);
      }
      post('embed', { id, vecs });
      return;
    }
  } catch (err) { post('error', { id, message: String(err && err.message || err) }); }
};
