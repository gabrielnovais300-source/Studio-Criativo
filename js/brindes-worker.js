// v99: procura cada brinde pelo NOME nos quadros do vídeo (OWL-ViT, código aberto, grátis): devolve as caixas de cada um.
// Só é baixado (~155 MB, uma vez, fica no cache) quando um vídeo tem mais de um brinde para separar. Roda no processador
// do computador de quem usa: os quadros não saem dele.
import { AutoProcessor, AutoTokenizer, OwlViTForObjectDetection, RawImage, env } from '../vendor/transformers.min.js';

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

const MODELO = 'Xenova/owlvit-base-patch32';
let M = null;
async function carregar(host) {
  if (M) return M;
  if (host) { env.remoteHost = host; env.remotePathTemplate = '{model}/'; } // espelho do modelo (testes)
  env.backends.onnx.wasm.wasmBinary = await wasmBinary();
  const progress_callback = (p) => { if (p && p.status === 'progress' && p.total) post('progress', { frac: p.loaded / p.total, file: p.file }); };
  const proc = await AutoProcessor.from_pretrained(MODELO, { progress_callback }), tok = await AutoTokenizer.from_pretrained(MODELO, { progress_callback });
  const model = await OwlViTForObjectDetection.from_pretrained(MODELO, { dtype: 'q8', device: 'wasm', progress_callback });
  return (M = { proc: proc.image_processor || proc, tok, model });
}
const sig = x => 1 / (1 + Math.exp(-x));
const OUTROS = ['a hand', 'a person', 'a table', 'a box', 'a wall']; // o que não é brinde: ajuda a nota a ficar limpa

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    const m = await carregar(e.data.host);
    if (cmd === 'load') { post('ok', { id }); return; }
    if (cmd === 'achar') { // nomes em inglês + um quadro → [{ b: [x0, y0, x1, y1], s: [nota de cada nome] }]
      const nomes = e.data.nomes, q = [...nomes.map(n => 'a photo of a ' + n), ...OUTROS], nq = q.length;
      const bmp = await createImageBitmap(e.data.quadro), c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      const im = new RawImage(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, 4).rgb();
      const txt = m.tok(q, { padding: 'max_length', max_length: 16, truncation: true });
      const o = await m.model({ ...txt, ...(await m.proc(im)) }), L = o.logits.data, B = o.pred_boxes.data, nb = L.length / nq, boxes = [];
      for (let b = 0; b < nb; b++) {
        const s = []; for (let k = 0; k < nomes.length; k++) s.push(+sig(L[b * nq + k]).toFixed(4)); if (Math.max(...s) < 0.01) continue;
        const [cx, cy, w, h] = [B[4 * b], B[4 * b + 1], B[4 * b + 2], B[4 * b + 3]];
        boxes.push({ b: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].map(x => +x.toFixed(3)), s });
      }
      post('ok', { id, boxes }); return;
    }
  } catch (err) { post('error', { id, message: String(err && err.message || err) }); }
};
