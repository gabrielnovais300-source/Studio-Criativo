// Worker da análise visual no navegador (sem chave do Claude): o modelo SigLIP (imagem ↔ texto) transforma
// cada quadro em um vetor; quem compara esse vetor com o que a fala pede é o js/visao.js.
// O motor ONNX (wasm) é o mesmo da transcrição (vem do próprio app); o modelo vem do Hugging Face na 1ª vez
// e fica guardado no cache do navegador.
import { AutoProcessor, SiglipVisionModel, RawImage, Tensor, env } from '../vendor/transformers.min.js';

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

// v104: vários quadros de uma vez, já no tamanho do modelo. O recorte sai direto em 224×224 (antes passava por uma cópia
// 7× maior) e a placa recebe todos juntos, em vez de um pedido por quadro.
const T = 224, tela = new OffscreenCanvas(T, T), gt = tela.getContext('2d', { willReadFrequently: true, alpha: false });
function noTamanho(bmp, [x0, y0, x1, y1], out, o) {
  const W = bmp.width, H = bmp.height, sx = Math.round(x0 * W), sy = Math.round(y0 * H), w = Math.max(1, Math.round((x1 - x0) * W)), h = Math.max(1, Math.round((y1 - y0) * H)), k = T / Math.max(w, h), dw = w * k, dh = h * k;
  gt.fillStyle = '#000'; gt.fillRect(0, 0, T, T); gt.imageSmoothingQuality = 'medium'; gt.drawImage(bmp, sx, sy, w, h, (T - dw) / 2, (T - dh) / 2, dw, dh);
  const d = gt.getImageData(0, 0, T, T).data, n = T * T; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[o + c * n + i] = d[i * 4 + c] / 127.5 - 1;
}
// Assinatura do enquadramento (ideia do Corte Seco): o que aparece em cada canto da tela. Dois takes só ficam perto se o mesmo
// assunto estiver no mesmo lugar e do mesmo tamanho. Sai de graça do modelo que já roda: 7×4 regiões, resumidas em 96 números.
const RY = 7, RX = 4, SD = 96; let PROJ = null;
function projetor(D) { if (PROJ) return PROJ; let s = 12345; PROJ = new Int8Array(D * SD); for (let i = 0; i < PROJ.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; PROJ[i] = (s >> 16) & 1 ? 1 : -1; } return PROJ; }
function assinatura(h, k, L, D, razao) { // h: [n, L, D]; razao = largura/altura do quadro dentro do quadrado
  const G = Math.round(Math.sqrt(L)), P = projetor(D), w = razao >= 1 ? 1 : razao, hh = razao >= 1 ? 1 / razao : 1, soma = new Float32Array(RY * RX * D), out = new Float32Array(RY * RX * SD);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const u = ((x + 0.5) / G - 0.5) / w + 0.5, v = ((y + 0.5) / G - 0.5) / hh + 0.5; if (u < 0 || u >= 1 || v < 0 || v >= 1) continue; const r = Math.floor(v * RY) * RX + Math.floor(u * RX), a = (k * L + y * G + x) * D; for (let i = 0; i < D; i++) soma[r * D + i] += h[a + i]; }
  for (let r = 0; r < RY * RX; r++) { let n = 0; for (let j = 0; j < SD; j++) { let s = 0; for (let i = 0; i < D; i++) s += P[j * D + i] * soma[r * D + i]; out[r * SD + j] = s; n += s * s; } n = Math.sqrt(n) || 1; for (let j = 0; j < SD; j++) out[r * SD + j] /= n; }
  return out;
}
// quadro praticamente igual a outro do mesmo take (o produto parado na tela): vale a leitura já feita
const mini = new OffscreenCanvas(18, 32), gm = mini.getContext('2d', { willReadFrequently: true, alpha: false });
const reduzir = (b) => { gm.imageSmoothingQuality = 'medium'; gm.drawImage(b, 0, 0, 18, 32); const d = gm.getImageData(0, 0, 18, 32).data, g = new Uint8Array(576); for (let i = 0; i < 576; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; return g; };
const igualzinho = (a, b) => { let s = 0; for (let i = 0; i < 576; i++) { const d = Math.abs(a[i] - b[i]); if (d > 26) return false; s += d; } return s / 576 < 2.6; };
// v105: em duas partes. "preparar" (recortar e encolher, no processador) não ocupa a placa; "rodar" espera a vez dela (js/vez.js). A placa
// recebe sempre a mesma porção, 1 quadro (3 recortes) por vez, com um respiro entre uma e outra: na v104 iam até 8 quadros juntos, de
// tamanhos diferentes a cada take, e ela guardava memória para cada tamanho (medido: 2,5 GB no pico; assim, 0,7 GB)
const prontos = new Map(), dormir = (ms) => new Promise(r => setTimeout(r, ms));
async function preparar({ quadros: todos, modelo, host }) {
  await load(modelo, host); const bmpsT = await Promise.all(todos.map(async q => createImageBitmap(q.blob || await (await fetch(q.url)).blob())));
  const quadros = [], bmps = [], minis = [], de = todos.map((q, i) => { const m = reduzir(bmpsT[i]), k = minis.findIndex((x, j) => quadros[j].crops.length === q.crops.length && igualzinho(x, m)); if (k >= 0) { if (q.sig) quadros[k] = { ...quadros[k], sig: true }; bmpsT[i].close && bmpsT[i].close(); return k; } quadros.push(q); bmps.push(bmpsT[i]); minis.push(m); return quadros.length - 1; });
  const nC = quadros.reduce((s, q) => s + q.crops.length, 0), N = 3 * T * T, dados = new Float32Array(nC * N), razao = []; let o = 0;
  quadros.forEach((q, i) => { const b = bmps[i]; razao.push(b.width / b.height); for (const c of q.crops) { noTamanho(b, c, dados, o); o += N; } b.close && b.close(); });
  return { quadros, de, nC, N, dados, razao };
}
async function rodar({ quadros, de, nC, N, dados, razao }, { porcao = 3, respiro = 0.15 }) {
    const { model } = M, vecs = [], sigs = []; let ini = 0, qi = 0, ci = 0;
    while (ini < nC) { const t0 = performance.now(), n = Math.min(porcao, nC - ini), out = await model({ pixel_values: new Tensor('float32', dados.subarray(ini * N, (ini + n) * N), [n, 3, T, T]) }), t = out.pooler_output || out.image_embeds, D = t.dims[t.dims.length - 1], h = out.last_hidden_state;
      for (let k = 0; k < n; k++) { const f = new Float32Array(D); let m = 0; for (let i = 0; i < D; i++) { const v = t.data[k * D + i]; m += v * v; } m = Math.sqrt(m) || 1; for (let i = 0; i < D; i++) f[i] = t.data[k * D + i] / m; vecs.push(f);
        if (ci === 0) sigs.push(quadros[qi].sig && h ? assinatura(h.data, k, h.dims[1], h.dims[2], razao[qi]) : null); if (++ci === quadros[qi].crops.length) { ci = 0; qi++; } }
      for (const x of Object.values(out)) try { x.dispose && x.dispose(); } catch {}
      ini += n; if (respiro) await dormir(Math.min(400, Math.max(6, (performance.now() - t0) * respiro))); }
    let v = 0; const R = quadros.map((q, i) => ({ vecs: vecs.slice(v, v += q.crops.length), sig: sigs[i] })); return de.map(k => R[k]);
}

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { const m = await load(e.data.modelo, e.data.host, e.data.device); post('loaded', { id, device: m.device }); return; }
    if (cmd === 'preparar') { prontos.set(id, await preparar(e.data)); post('preparado', { id }); return; }
    if (cmd === 'rodar') { const p = prontos.get(e.data.de); prontos.delete(e.data.de); post('lote', { id, r: await rodar(p, e.data) }); return; }
    if (cmd === 'largar') { prontos.delete(e.data.de); return; }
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
