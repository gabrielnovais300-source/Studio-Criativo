// v101: APAGA A ESCRITA DO VÍDEO CRU (legenda chinesa, letreiro, etiqueta) nos trechos que vão para o criativo.
// Roda inteiro no computador de quem usa, fora da página. Para cada trecho:
//  1. lê os quadros do arquivo (js/leitor.js) e procura texto neles (o mesmo detector da análise);
//  2. acha as LETRAS, não a caixa (js/letras.js), e em que quadros cada frase está na tela;
//  3. põe no lugar o que está atrás: pixels do próprio vídeo quando a cena anda, e uma IA de reconstrução de imagem
//     (MI-GAN, licença MIT, ~28 MB, baixada uma vez) no que nunca aparece (js/apagar.js);
//  4. confere: passa o detector no resultado e, se ainda ler alguma coisa, apaga a faixa inteira.
// Devolve só o pedacinho mudado de cada quadro ("remendo"). O vídeo original não é tocado.
import { AutoModel, Tensor, env } from '../vendor/transformers.min.js';
import { fonteRapida, abrirTake } from './leitor.js?v=105';
import { apagar, crescer, mover, piramide } from './apagar.js?v=101';
import { frases, mascara, restoDaEscrita, ondeEstaOTexto } from './letras.js?v=101';
import { criarDetector, motorWasm } from './texto-modelo.js?v=101';

const BASE = new URL('../', import.meta.url).href;
const MODELO = 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan.onnx', BYTES = 29546882;
const post = (type, data, tr) => self.postMessage({ type, ...data }, tr || []);
const detector = criarDetector(env, AutoModel, Tensor);
const M0 = Math.min, M1 = Math.max;

// ---------- a IA que desenha o que falta ----------
let IA = null, iaBuf = null, semIA = '';
detector.arquivo(/apagador\/onnx\/model\.onnx(\?|$)/, () => iaBuf); detector.arquivo(/apagador\/config\.json(\?|$)/, () => '{"model_type": "custom"}');
async function baixarIA(host) {
  let cache = null; try { cache = await caches.open('estudio-apagador-v1'); } catch {}
  const key = BASE + 'apagador/migan.onnx'; if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) { const b = await hit.arrayBuffer(); if (b.byteLength === BYTES) return b; } }
  const r = await fetch(host || MODELO); if (!r.ok) throw new Error('não baixou a IA de apagar escrita (' + r.status + ')');
  const pedacos = []; let n = 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; pedacos.push(value); n += value.length; post('baixando', { frac: n / BYTES }); }
  const buf = await new Blob(pedacos).arrayBuffer(); if (buf.byteLength !== BYTES) throw new Error('a IA de apagar escrita veio incompleta');
  if (cache) try { await cache.put(key, new Response(buf.slice(0))); } catch {} return buf;
}
const LADO = 512;
async function rodarIA(m, rgb, mask) { const r = await m({ image: new Tensor('uint8', rgb, [1, 3, LADO, LADO]), mask: new Tensor('uint8', mask, [1, 1, LADO, LADO]) }), t = Object.values(r)[0], d = t.data || await t.getData(); return d; }
async function carregarIA(host) {
  if (IA) return IA;
  IA = (async () => {
    env.backends.onnx.wasm.wasmBinary = env.backends.onnx.wasm.wasmBinary || await motorWasm();
    iaBuf = await baixarIA(host);
    const abrir = (device) => AutoModel.from_pretrained('apagador', { dtype: 'fp32', device, local_files_only: true });
    // teste rápido: fundo liso com um buraco no meio tem que voltar liso (placa de vídeo com defeito não passa daqui)
    const provar = async (m) => { const n = LADO * LADO, rgb = new Uint8Array(3 * n).fill(120), k = new Uint8Array(n).fill(255); for (let y = 240; y < 272; y++) k.fill(0, y * LADO + 200, y * LADO + 312); const t = performance.now(), d = await rodarIA(m, rgb, k); let e = 0; for (let y = 240; y < 272; y++) for (let x = 200; x < 312; x++) e = M1(e, Math.abs(d[y * LADO + x] - 120)); if (!(e < 60)) throw new Error('resultado estranho'); return performance.now() - t; };
    if (self.navigator && navigator.gpu) { try { const ad = await navigator.gpu.requestAdapter(); if (ad) { const m = await abrir('webgpu'); await provar(m); return { m, onde: 'placa de vídeo', ms: await provar(m) }; } } catch (e) { console.info('apagador: sem placa de vídeo:', e && e.message || e); } }
    const m = await abrir('wasm'); return { m, onde: 'processador', ms: await provar(m) };
  })();
  try { const r = await IA; iaBuf = null; return r; } catch (e) { IA = null; iaBuf = null; throw e; }
}
// desenha o buraco em pedaços de 512 pontos na resolução original (nada é encolhido: não perde nitidez)
const JX = [0, 56, -48, 24, -72, 80], JY = [0, -40, 48, 24, -56, 32]; // o pedaço muda de lugar a cada quadro-chave: um defeito do modelo não fica parado
async function desenhar(d, W, H, B, ci, outros) { // outros: mais escrita por perto (a IA não pode copiar dela)
  let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (B[y * W + x]) { x0 = M0(x0, x); x1 = M1(x1, x + 1); y0 = M0(y0, y); y1 = M1(y1, y + 1); }
  const L = LADO, falta = B.slice(), eixo = (a, b, lim, j) => { const v = []; let p; if (b - a <= L - 120) { const g = (L - (b - a)) / 2 - 50; p = M1(0, M0(M1(0, lim - L), ((a + b) >> 1) - L / 2 + M1(-g, M0(g, j)))); } else p = M1(0, M0(lim - L, a - 100 + M0(40, j))); p = Math.round(M1(0, p)); for (;;) { v.push(p); if (p + L >= b + 40 || p + L >= lim) break; p = M0(lim - L, p + L - 180); } return v; };
  const xs = eixo(x0, x1, W, JX[ci % 6]), ys = eixo(y0, y1, H, JY[ci % 6]), esp = (v, n) => { if (v < 0) v = -v; if (v >= n) v = 2 * n - 2 - v; return M1(0, M0(n - 1, v)); }, { m } = await IA, n = L * L;
  for (const py of ys) for (const px of xs) {
    const rgb = new Uint8Array(3 * n), k = new Uint8Array(n).fill(255); let tem = 0;
    for (let y = 0, q = 0; y < L; y++) { const Y = esp(py + y, H) * W; for (let x = 0; x < L; x++, q++) { const i = Y + esp(px + x, W); rgb[q] = d[i * 4]; rgb[n + q] = d[i * 4 + 1]; rgb[2 * n + q] = d[i * 4 + 2]; if (falta[i]) { k[q] = 0; tem++; } else if (outros && outros[i]) k[q] = 0; } }
    if (!tem) continue; const r = await rodarIA(m, rgb, k), fx = px === xs[xs.length - 1] ? L : L - 60, fy = py === ys[ys.length - 1] ? L : L - 60;
    for (let y = 0; y < fy && py + y < H; y++) for (let x = 0; x < fx && px + x < W; x++) { const i = (py + y) * W + px + x; if (!falta[i]) continue; const q = y * L + x; d[i * 4] = r[q]; d[i * 4 + 1] = r[n + q]; d[i * 4 + 2] = r[2 * n + q]; falta[i] = 0; }
  }
  return d;
}
// sem a IA (sem internet na primeira vez): fundo suave tirado das bordas, só para nunca deixar a escrita
function suave(d, W, H, B) {
  let nv = [{ w: W, h: H, c: new Float32Array(W * H * 3), a: new Float32Array(W * H) }]; for (let i = 0; i < W * H; i++) if (!B[i]) { nv[0].a[i] = 1; for (let c = 0; c < 3; c++) nv[0].c[i * 3 + c] = d[i * 4 + c]; }
  while (nv[nv.length - 1].w > 2 && nv[nv.length - 1].h > 2) { const p = nv[nv.length - 1], w = (p.w + 1) >> 1, h = (p.h + 1) >> 1, q = { w, h, c: new Float32Array(w * h * 3), a: new Float32Array(w * h) }; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const i = y * p.w + x, j = (y >> 1) * w + (x >> 1); if (!p.a[i]) continue; q.a[j]++; for (let c = 0; c < 3; c++) q.c[j * 3 + c] += p.c[i * 3 + c]; } for (let j = 0; j < w * h; j++) if (q.a[j]) { for (let c = 0; c < 3; c++) q.c[j * 3 + c] /= q.a[j]; q.a[j] = 1; } nv.push(q); }
  for (let l = nv.length - 2; l >= 0; l--) { const p = nv[l], q = nv[l + 1]; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const i = y * p.w + x; if (p.a[i]) continue; const X = M0(q.w - 1.001, M1(0, (x - 0.5) / 2)), Y = M0(q.h - 1.001, M1(0, (y - 0.5) / 2)), x0 = X | 0, y0 = Y | 0, x1 = M0(q.w - 1, x0 + 1), y1 = M0(q.h - 1, y0 + 1), fx = X - x0, fy = Y - y0; for (let c = 0; c < 3; c++) p.c[i * 3 + c] = (q.c[(y0 * q.w + x0) * 3 + c] * (1 - fx) + q.c[(y0 * q.w + x1) * 3 + c] * fx) * (1 - fy) + (q.c[(y1 * q.w + x0) * 3 + c] * (1 - fx) + q.c[(y1 * q.w + x1) * 3 + c] * fx) * fy; p.a[i] = 1; } }
  for (let i = 0; i < W * H; i++) if (B[i]) for (let c = 0; c < 3; c++) d[i * 4 + c] = nv[0].c[i * 3 + c]; return d;
}

// ---------- quadros ----------
const respirar = () => new Promise(r => setTimeout(r, 0));
const tela = (w, h) => new OffscreenCanvas(w, h);
const arquivos = new Map(); // id do vídeo → { file, fonte, T: tempos dos quadros em ordem, passo }
async function abrir(vidId, file, quadros) {
  if (quadros) { // quadros já prontos, lidos pela página (vídeo que o navegador só abre tocando)
    const Q = quadros.filter((q, i) => !i || q.t > quadros[i - 1].t + 1e-4), T = Q.map(q => q.t); for (const q of Q) { q.bmp.videoWidth = q.bmp.width; q.bmp.videoHeight = q.bmp.height; }
    return { mao: Q, T, dt: T.length > 1 ? (T[T.length - 1] - T[0]) / (T.length - 1) : 1 / 30, passo: 1 };
  }
  let a = arquivos.get(vidId); if (a && a.file === file) return a;
  const fonte = await fonteRapida(file); if (!fonte) throw Object.assign(new Error('o navegador não abre este vídeo direto do arquivo'), { naoAbre: true });
  const T = fonte.q.map(q => q.t).sort((x, y) => x - y), dt = (T[T.length - 1] - T[0]) / M1(1, T.length - 1), passo = dt < 1 / 45 ? 2 : 1; a = { file, fonte, T, dt, passo }; arquivos.set(vidId, a); return a;
}
// lê os quadros [i0, i1] (de `passo` em `passo`) e entrega um a um
async function lerQuadros(a, i0, i1, cada) {
  if (a.mao) { for (let i = i0; i <= i1 && i < a.mao.length; i++) await cada(a.mao[i].bmp, a.mao[i].t); return; }
  const n = Math.floor((i1 - i0) / a.passo) + 1, fps = 1 / (a.dt * a.passo), L = await abrirTake(a.fonte, a.T[i0], n, fps); let ult = -1;
  try { for (let k = 0; k < n; k++) { const im = await L.quadro(k); if (Math.abs(im.currentTime - ult) < 1e-6) continue; ult = im.currentTime; await cada(im, ult); } } finally { L.fechar(); }
}
// quadro 9:16 de base (o mesmo recorte central que o gravador usa), em pontos do vídeo cru, e a escala de trabalho
function base(vw, vh) { const s = M1(1080 / vw, 1920 / vh), bw = 1080 / s, bh = 1920 / s, k = M0(1, 1080 / bw); return { x: (vw - bw) / 2, y: (vh - bh) / 2, w: bw, h: bh, k, W: Math.round(bw * k), H: Math.round(bh * k) }; }

const uniao = (a, b) => [M0(a[0], b[0]), M0(a[1], b[1]), M1(a[2], b[2]), M1(a[3], b[3])];
const toca = (a, b, f = 0) => a[0] - f < b[2] && a[2] + f > b[0] && a[1] - f * 0.5625 < b[3] && a[3] + f * 0.5625 > b[1];
const area = (b) => M1(0, b[2] - b[0]) * M1(0, b[3] - b[1]);
const dentro = (a, b) => { const i = [M1(a[0], b[0]), M1(a[1], b[1]), M0(a[2], b[2]), M0(a[3], b[3])]; return i[2] > i[0] && i[3] > i[1] ? area(i) / M1(1e-9, area(a)) : 0; };

// ---------- um trecho ----------
// { vidId, file, a, b: trecho usado; c0, c1: limites da cena; caixas: [[x0,y0,x1,y1]] já conhecidas; prontos: tempos que já têm remendo }
async function limpar(p) {
  const A = await abrir(p.vidId, p.file, p.quadros), T = A.T, primeiro = (t) => { let i = T.findIndex(x => x >= t - 1e-4); if (i < 0) i = T.length - 1; return i - i % A.passo; };
  const c0 = M1(p.c0 ?? 0, p.a - 0.3), c1 = M0(p.c1 ?? 1e9, p.b + 0.3), i0 = M1(primeiro(c0), 0), i1 = M1(i0, primeiro(c1 - A.dt * A.passo)), caixas = (p.caixas || []).map(b => b.slice()), achados = [];
  const vis = []; let B = null; const det = tela(320, 576), dg = det.getContext('2d', { willReadFrequently: true });
  // 1) uma passada: em que instantes há quadro e onde o detector lê texto
  const cadaDet = M1(1, Math.round(0.2 / (A.dt * A.passo)));
  let k = 0; await lerQuadros(A, i0, i1, async (im, t) => {
    if (!B) B = base(im.videoWidth, im.videoHeight);
    if (k++ % cadaDet === 0) { dg.drawImage(im, B.x, B.y, B.w, B.h, 0, 0, 320, 576); achados.push({ t, caixas: await detector.detectarPixels(dg.getImageData(0, 0, 320, 576).data) }); }
    vis.push(t);
  });
  if (!vis.length) return [];
  const todas = []; for (const q of achados) for (const b of q.caixas) todas.push({ t: q.t, b: b.slice(0, 4) });
  // 2) o que é escrita da tela: o que a análise já marcou, e o que passa na prova "parado na tela com a cena andando"
  const regs = []; const por = (b) => { for (const r of regs) if (toca(r, b, 0.055)) { const u = uniao(r, b); r.splice(0, 4, ...u); return; } regs.push(b.slice(0, 4)); };
  for (const b of caixas) if (todas.some(x => dentro(x.b, [b[0] - 0.02, b[1] - 0.015, b[2] + 0.02, b[3] + 0.015]) > 0.4)) por(b);
  const conhecida = (b) => regs.some(r => dentro(b, [r[0] - 0.02, r[1] - 0.012, r[2] + 0.02, r[3] + 0.012]) > 0.5); for (const x of todas) if (conhecida(x.b)) por(x.b);
  const soltas = []; for (const x of todas) if (!conhecida(x.b)) { const s = soltas.find(s => toca(s.b, x.b) && dentro(x.b, s.b) > 0.3); if (s) { s.b = uniao(s.b, x.b); s.n++; } else soltas.push({ b: x.b, n: 1, t: x.t }); }
  if (soltas.length) {
    const q = soltas.slice(0, 6).map(s => { const m = 0.09, R = quadrado([s.b[0] - m, s.b[1] - m * 0.5625, s.b[2] + m, s.b[3] + m * 0.5625], B, 0); return { s, R, D: [] }; }); // 0,6 s em volta de onde ele foi visto (a frase pode trocar logo depois)
    await lerQuadros(A, i0, i1, async (im, t) => { for (const z of q) if (Math.abs(t - z.s.t) <= 0.3 && (!z.u || t - z.u > 0.045)) { z.u = t; z.D.push(pedaco(im, B, z.R)); } });
    for (const z of q) { if (z.D.length < 4) continue; const b = z.s.b, bx = [Math.round(b[0] * B.W) - z.R.x, Math.round(b[1] * B.H) - z.R.y, Math.round(b[2] * B.W) - z.R.x, Math.round(b[3] * B.H) - z.R.y].map((v, i) => M1(0, M0(i % 2 ? z.R.h : z.R.w, v))); const r = ondeEstaOTexto(z.D, z.R.w, z.R.h, bx, { esc: 1080 / B.W, piramide, mover }); z.s.r = r; if (r.tela || p.geo && p.geo.some(g => dentro(b, g) > 0.5)) por(b); }
  }
  let mudou = true; while (mudou) { mudou = false; for (let i = 0; i < regs.length && !mudou; i++) for (let j = i + 1; j < regs.length; j++) if (toca(regs[i], regs[j], 0.055)) { const u = uniao(regs[i], regs[j]); regs[i].splice(0, 4, ...u); regs.splice(j, 1); mudou = true; break; } }
  if (p.diag) post('diag', { id: p.id, regs, soltas: soltas.map(s => ({ b: s.b, n: s.n, r: s.r })), det: achados.length, quadros: vis.length });
  if (!regs.length) return vis.filter(t => t >= p.a - 0.02 && t <= p.b + 0.02).map(t => ({ t, limpo: true }));
  // 3) cada faixa de escrita, separada
  let onde = 'nenhuma'; try { const r = await carregarIA(p.host); onde = r.onde; semIA = ''; } catch (e) { semIA = String(e && e.message || e); }
  const saida = [], msIA = p.msTeste || (IA ? (await IA).ms : 0); // msTeste: imita a placa de vídeo nos testes
  // take comprido vai em pedaços de ~0,9 s (a memória não cresce com o tamanho dele); cada um continua o desenho do anterior
  const np = M1(1, Math.ceil((p.b - p.a) / 0.95 - 0.15)), corte = (i) => p.a + (p.b - p.a) * i / np;
  for (const [ri, reg] of regs.entries()) {
    let passado = null; for (let i = 0; i < np; i++) { const q = { ...p, a: corte(i), b: corte(i + 1), primeiro: !i, ultimo: i === np - 1 }, j0 = M1(i0, primeiro(q.a - 0.3)), j1 = M0(i1, primeiro(q.b + 0.3)); const r = await limparFaixa(q, A, B, reg, regs.filter(r => r !== reg), j0, M1(j0, j1), todas, msIA, passado, (f) => post('progresso', { id: p.id, frac: (ri + (i + f) / np) / regs.length })); saida.push(...r.out); passado = r.passado; }
  }
  return saida;
}
// prova: cada texto está parado na TELA ou anda com a cena? (0,6 s de vídeo em volta de onde ele foi visto)
async function provar(p) {
  const A = await abrir(p.vidId, p.file), T = A.T, out = []; let B = null;
  for (const x of p.itens) {
    try {
      const a = M1(x.c0 ?? 0, x.t - 0.3), b = M0(x.c1 ?? 1e9, x.t + 0.3), ach = (t) => { let i = T.findIndex(q => q >= t - 1e-4); if (i < 0) i = T.length - 1; return i - i % A.passo; }, i0 = ach(a), i1 = M1(i0, ach(b - A.dt * A.passo)), D = []; let R = null, u = -1;
      if (i1 - i0 < 5 * A.passo) { out.push(null); continue; }
      await lerQuadros(A, i0, i1, async (im, t) => { if (!B) B = base(im.videoWidth, im.videoHeight); if (!R) { const m = 0.09; R = quadrado([x.box[0] - m, x.box[1] - m * 0.5625, x.box[2] + m, x.box[3] + m * 0.5625], B, 0); } if (t - u < 0.045) return; u = t; D.push(pedaco(im, B, R)); });
      const bx = [Math.round(x.box[0] * B.W) - R.x, Math.round(x.box[1] * B.H) - R.y, Math.round(x.box[2] * B.W) - R.x, Math.round(x.box[3] * B.H) - R.y].map((v, i) => M1(0, M0(i % 2 ? R.h : R.w, v)));
      out.push(D.length >= 4 ? ondeEstaOTexto(D, R.w, R.h, bx, { esc: 1080 / B.W, piramide, mover }) : null);
    } catch (e) { if (e && e.naoAbre) throw e; out.push(null); }
    await respirar();
  }
  return out;
}
// retângulo em pontos de trabalho, par, dentro do quadro e com tamanho mínimo
function quadrado(b, B, min) {
  const eixo = (a, z, lim) => { a = Math.floor(a * lim); z = Math.ceil(z * lim); if (z - a < min) { const m = (a + z) / 2; a = Math.round(m - min / 2); z = a + min; } if (a < 0) { z = M0(lim, z - a); a = 0; } if (z > lim) { a = M1(0, a - (z - lim)); z = lim; } a -= a % 2; z -= (z - a) % 2; return [a, z - a]; }; const [x, w] = eixo(b[0], b[2], B.W), [y, h] = eixo(b[1], b[3], B.H); return { x, y, w, h };
}
let pc = null; // um retângulo do quadro, em pixels
function pedaco(im, B, R) { if (!pc || pc.width < R.w || pc.height < R.h) pc = tela(M1(R.w, pc ? pc.width : 0), M1(R.h, pc ? pc.height : 0)); const g = pc.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, B.x + R.x / B.k, B.y + R.y / B.k, R.w / B.k, R.h / B.k, 0, 0, R.w, R.h); return g.getImageData(0, 0, R.w, R.h).data; }

async function limparFaixa(p, A, B, reg, outras, i0, i1, todas, msIA, passado, avisar) {
  // altura da letra: a mediana das linhas que o detector leu nesta faixa
  const hs = todas.filter(x => dentro(x.b, reg) > 0.5).map(x => M0((x.b[2] - x.b[0]) * B.W, (x.b[3] - x.b[1]) * B.H)).sort((a, b) => a - b), alt = M1(16, M0(hs.length ? hs[hs.length >> 1] : 1e9, (reg[2] - reg[0]) * B.W, (reg[3] - reg[1]) * B.H)), m = alt * 1.15 + 24, R = quadrado([reg[0] - m / B.W, reg[1] - m / B.H, reg[2] + m / B.W, reg[3] + m / B.H], B, 0), E = quadrado([R.x / B.W, R.y / B.H, (R.x + R.w) / B.W, (R.y + R.h) / B.H], B, LADO), W = R.w, H = R.h, dx = R.x - E.x, dy = R.y - E.y;
  const D = [], X = [], ts = []; await lerQuadros(A, i0, i1, async (im, t) => { D.push(pedaco(im, B, R)); X.push((p.primeiro ? t >= p.a - 0.02 : t > p.a + 1e-4) && (p.ultimo ? t <= p.b + 0.02 : t <= p.b + 1e-4) ? pedaco(im, B, E) : null); ts.push(t); });
  const C = ts.map(t => passado && passado.get(t) || null); // quadros que o pedaço de trás já limpou
  const n = D.length, box = [Math.round(reg[0] * B.W) - R.x, Math.round(reg[1] * B.H) - R.y, Math.round(reg[2] * B.W) - R.x, Math.round(reg[3] * B.H) - R.y].map((v, i) => M1(0, M0(i % 2 ? H : W, v)));
  // frase por frase: em que quadros há texto de verdade
  const FR = frases(D, W, H, box), px = (b) => [M1(0, Math.round(b[0] * B.W) - R.x), M1(0, Math.round(b[1] * B.H) - R.y), M0(W, Math.round(b[2] * B.W) - R.x), M0(H, Math.round(b[3] * B.H) - R.y)], cx = tela(320, 576).getContext('2d', { willReadFrequently: true });
  const noQuadro = async (d) => { const c = tela(W, H); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), W, H), 0, 0); cx.fillStyle = '#808080'; cx.fillRect(0, 0, 320, 576); cx.drawImage(c, 0, 0, W, H, R.x / B.W * 320, R.y / B.H * 576, W / B.W * 320, H / B.H * 576); return (await detector.detectarPixels(cx.getImageData(0, 0, 320, 576).data)).filter(b => dentro(b, [reg[0] - 0.02, reg[1] - 0.012, reg[2] + 0.02, reg[3] + 0.012]) > 0.3); };
  const mk = new Array(n).fill(null), info = []; let nada = new Uint8Array(W * H);
  const cheia = (u) => { const M = new Uint8Array(W * H), f = Math.round(alt * 0.22) + 4; for (let y = M1(0, u[1] - f); y < M0(H, u[3] + f); y++) M.fill(1, y * W + M1(0, u[0] - f), y * W + M0(W, u[2] + f)); return M; };
  for (const [a, z] of FR) {
    if (z - a < 4) continue; // pedacinho (animação da legenda, ou a cena mexendo rápido): decide depois, pelas frases vizinhas
    let cs = todas.filter(x => x.t >= ts[a] - 1e-4 && x.t <= ts[z - 1] + 1e-4 && dentro(x.b, reg) > 0.3).map(x => x.b); if (!cs.length) { cs = (await noQuadro(D[(a + z) >> 1])).map(b => b.slice(0, 4)); }
    if (!cs.length) { info.push({ a, z, vazia: true }); continue; }
    const u = px(cs.reduce(uniao)), r = p.caixaInteira ? null : mascara(D.slice(a, z), W, H, u, { alt }), q = r && r.m.some(v => v) ? r : null, M = q ? q.m : cheia(u); info.push({ a, z, q, M, u }); for (let i = a; i < z; i++) mk[i] = M;
  }
  const firmes = info.filter(f => !f.vazia), iouP = (a, b) => { const i = [M1(a[0], b[0]), M1(a[1], b[1]), M0(a[2], b[2]), M0(a[3], b[3])], s = i[2] > i[0] && i[3] > i[1] ? area(i) : 0; return s / M1(1, area(a) + area(b) - s); };
  for (const [a, z] of FR) {
    if (z - a >= 4) continue; const perto = firmes.filter(f => Math.abs(f.a - z) <= 10 || Math.abs(a - f.z) <= 10), m = (a + z) >> 1, f = perto.find(f => f.q && restoDaEscrita(D[m], f.q, W, H) > 0.3); if (f) { for (let i = a; i < z; i++) mk[i] = f.M; continue; }
    const cs = (await noQuadro(D[m])).map(b => b.slice(0, 4)); if (!cs.length) continue; const u = px(cs.reduce(uniao)); // o detector também lê etiqueta e estampa: só vale no lugar da legenda
    if (firmes.length ? !perto.some(f => iouP(f.u, u) > 0.35) : dentro(cs.reduce(uniao), reg) < 0.6) continue; const M = cheia(u); info.push({ a, z, q: null, M, u }); for (let i = a; i < z; i++) mk[i] = M;
  }
  // entrada e saída da frase: enquanto ainda dá para ver o desenho dela, continua apagando; troca de frase: as duas
  for (const f of info) { if (f.vazia) continue; for (const dir of [-1, 1]) for (let c = 1, i = dir < 0 ? f.a - 1 : f.z; c <= 12 && i >= 0 && i < n; c++, i += dir) { if (c > 2 && !(f.q && restoDaEscrita(D[i], f.q, W, H) > 0.3)) break; if (!mk[i]) mk[i] = f.M; else if (mk[i] !== f.M) { const M = mk[i].slice(); for (let j = 0; j < M.length; j++) M[j] |= f.M[j]; mk[i] = M; } } }
  // outra escrita dentro desta região (é apagada na vez dela): não serve de referência para nada
  const caixaDe = (R) => { let T = null; for (const o of outras) { const e = 10, x0 = M1(0, Math.round(o[0] * B.W) - R.x - e), y0 = M1(0, Math.round(o[1] * B.H) - R.y - e), x1 = M0(R.w, Math.round(o[2] * B.W) - R.x + e), y1 = M0(R.h, Math.round(o[3] * B.H) - R.y + e); if (x1 <= x0 || y1 <= y0) continue; T = T || new Uint8Array(R.w * R.h); for (let y = y0; y < y1; y++) T.fill(1, y * R.w + x0, y * R.w + x1); } return T; };
  const outR = caixaDe(R), outE = caixaDe(E), jv = new Map(), comV = (q) => { if (!outR) return q; if (!jv.has(q.m)) { const v = q.m.slice(); for (let i = 0; i < v.length; i++) v[i] |= outR[i]; jv.set(q.m, v); } q.v = jv.get(q.m); return q; };
  const Q = D.map((d, i) => C[i] ? { d: C[i], m: nada, v: outR || undefined } : comV({ d, m: mk[i] || nada })), alvo = (i) => !!X[i] && !!mk[i]; if (!Q.some((q, i) => alvo(i))) return { out: ts.filter((t, i) => X[i]).map(t => ({ t, limpo: true })), passado: null };
  let anterior = -1; for (let i = 0; i < n; i++) if (C[i]) anterior = i;
  // quanto mais lenta a IA neste computador, menos quadros vão para ela (os do meio seguem pelo movimento)
  const lados = M1(1, Math.ceil((box[2] - box[0] - 330) / 332) + 1) * M1(1, Math.ceil((box[3] - box[1] - 330) / 332) + 1), na = Q.filter((q, i) => alvo(i)).length, cabe = msIA ? M1(4, Math.round(9000 / (msIA * lados))) : 60, passo = M1(2, M0(6, Math.max(3, Math.ceil(na / cabe))));
  const ia = semIA ? async (d, w, h, F) => suave(new Uint8ClampedArray(d), w, h, F) : async (d, w, h, F, k, ci) => {
    const e = new Uint8ClampedArray(X[k]), b = new Uint8Array(E.w * E.h); for (let y = 0; y < H; y++) { const o = ((dy + y) * E.w + dx) * 4; e.set(d.subarray(y * W * 4, (y + 1) * W * 4), o); b.set(F.subarray(y * W, (y + 1) * W), (dy + y) * E.w + dx); }
    await desenhar(e, E.w, E.h, b, ci, outE); const out = new Uint8ClampedArray(d.length); for (let y = 0; y < H; y++) out.set(e.subarray(((dy + y) * E.w + dx) * 4, ((dy + y) * E.w + dx + W) * 4), y * W * 4); return out; };
  const diag = {}, fazer = (Q) => apagar(Q, W, H, ia, { alvo, passo, respirar, diag, maxChaves: M1(4, cabe), anterior, avisar: (f) => avisar(0.85 * f) }); let res = await fazer(Q);
  // conferência: o detector ainda lê alguma coisa? então a faixa inteira daquela frase é refeita
  let refez = 0; if (!p.caixaInteira) { const ids = []; for (const f of info) if (!f.vazia) { const m = [...Array(f.z - f.a).keys()].map(i => i + f.a).filter(i => res[i]); if (m.length) ids.push([f, m[m.length >> 1]]); }
    for (const [f, i] of ids) { const b = await noQuadro(res[i]); if (b.length) { const u = px(b.map(x => x.slice(0, 4)).reduce(uniao)), M = f.M.slice(), e = 8; for (let y = M1(0, u[1] - e); y < M0(H, u[3] + e); y++) M.fill(1, y * W + M1(0, u[0] - e), y * W + M0(W, u[2] + e)); for (let j = 0; j < n; j++) if (mk[j] && !C[j] && (j >= f.a && j < f.z || mk[j] === f.M)) Q[j] = comV({ d: D[j], m: M }); refez++; } }
    if (refez) res = await fazer(Q); }
  if (p.diag) post('diag', { id: p.id, faixa: reg, R, E, frases: info.map(f => ({ a: f.a, z: f.z, vazia: !!f.vazia, letras: !!f.q })), passo, refez, apagar: diag, msIA });
  // remendos: só o retângulo das letras, com a beirada da máscara suavizada (o resto do quadro é o original)
  const out = []; for (let i = 0; i < n; i++) {
    if (!X[i]) continue; const r = res[i]; if (!r) { out.push({ t: ts[i], limpo: true }); continue; } const M = Q[i].m; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) if (M[k]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
    x0 = M1(0, x0 - 3); y0 = M1(0, y0 - 3); x1 = M0(W, x1 + 3); y1 = M0(H, y1 + 3); const w = x1 - x0, h = y1 - y0, im = new ImageData(w, h), F1 = crescer(M, W, H, 1), F2 = crescer(F1, W, H, 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y0 + y) * W + x0 + x, o = (y * w + x) * 4; if (!F2[k]) continue; const s = r[k * 4 + 3] ? r : D[i]; im.data[o] = s[k * 4]; im.data[o + 1] = s[k * 4 + 1]; im.data[o + 2] = s[k * 4 + 2]; im.data[o + 3] = M[k] ? 255 : F1[k] ? 190 : 90; }
    const c = tela(w, h); c.getContext('2d').putImageData(im, 0, 0); const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.97 });
    out.push({ t: ts[i], caixa: [(R.x + x0) / B.W, (R.y + y0) / B.H, (R.x + x1) / B.W, (R.y + y1) / B.H], blob, w, h });
  }
  avisar(1); const fica = new Map(); for (let i = n - 1, k = 0; i >= 0 && k < 6; i--) if (res[i]) { fica.set(ts[i], res[i]); k++; } return { out, passado: fica };
}

let fila = Promise.resolve();
self.onmessage = (e) => {
  const p = e.data;
  if (p.cmd === 'soltar') { arquivos.delete(p.vidId); return; }
  fila = fila.then(async () => {
    try {
      if (p.cmd === 'limpar') { const t = performance.now(), remendos = await limpar(p); post('ok', { id: p.id, remendos, ms: Math.round(performance.now() - t), semIA, onde: IA ? (await IA).onde : '' }); return; }
      if (p.cmd === 'provar') { post('ok', { id: p.id, itens: await provar(p) }); return; }
      if (p.cmd === 'carregar') { await carregarIA(p.host); post('ok', { id: p.id, onde: (await IA).onde, msIA: (await IA).ms }); }
    } catch (err) { post('error', { id: p.id, message: String(err && err.message || err), naoAbre: !!(err && (err.naoAbre || err.naoSuporta)) }); }
    finally { for (const q of p.quadros || []) try { q.bmp.close(); } catch {} }
  });
};
