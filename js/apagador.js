// v101: ponte entre a página e o apagador de escrita (js/apagador-worker.js). Um trecho de vídeo cru com legenda ou letreiro
// queimado é limpo uma vez e guardado: a prévia, a gravação e os outros criativos usam o mesmo resultado.
import { textosNoTrecho, tratarTexto } from './textos.js?v=114';
import { openVideo, seek } from './video.js?v=114';
import { pesado, registrarModelo } from './vez.js?v=105';

const NW = () => { try { return (navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 8) >= 8 ? 2 : 1; } catch { return 1; } };
const espelho = () => { try { return localStorage.getItem('estudio-apagador-host') || ''; } catch { return ''; } };
let WS = [], seq = 0, desliga = 0; const pend = new Map(), ouvintes = new Set();
export const estadoApagador = { fazendo: 0, baixando: 0, semIA: '', onde: '' };
export const ouvirApagador = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
const avisar = () => { for (const f of ouvintes) try { f(estadoApagador); } catch {} };
function novo() {
  const w = { w: new Worker(new URL('./apagador-worker.js?v=114', import.meta.url), { type: 'module' }), n: 0 };
  w.w.onmessage = (e) => {
    const m = e.data; if (m.type === 'baixando') { estadoApagador.baixando = m.frac < 1 ? m.frac : 0; avisar(); return; } if (m.type === 'diag') { (self.__apagar ||= []).push(m); return; }
    const p = pend.get(m.id); if (!p) return; if (m.type === 'progresso') { p.prog && p.prog(m.frac); return; }
    pend.delete(m.id); w.n--; if (m.type === 'error') p.rej(Object.assign(new Error(m.message), { naoAbre: m.naoAbre })); else p.res(m);
    if (!pend.size) { clearTimeout(desliga); desliga = setTimeout(() => { if (!pend.size) { for (const x of WS) try { x.w.terminate(); } catch {} WS = []; } }, 60000); } // parado, devolve a memória
  };
  w.w.onerror = (e) => { WS = WS.filter(x => x !== w); for (const [id, p] of pend) if (p.w === w) { pend.delete(id); p.rej(new Error(e.message || 'o apagador de escrita parou')); } };
  WS.push(w); return w;
}
const largar = () => { clearTimeout(desliga); if (pend.size) return; for (const x of WS) try { x.w.terminate(); } catch {} WS = []; };
registrarModelo('apagador', { aberto: () => WS.length > 0, emUso: () => pend.size > 0, soltar: largar });
// v105: usa a placa de vídeo, então entra na fila (js/vez.js); na gravação, o take da vez e o próximo dividem a mesma vez
const pedir = (msg, prog, tr) => pesado(msg.cmd === 'provar' ? 'prova da escrita' : 'apagador de escrita', () => mandar(msg, prog, tr), { modelo: 'apagador', prio: msg.cmd === 'provar' ? 0 : 2, juntos: msg.cmd === 'provar' ? 1 : NW() });
function mandar(msg, prog, tr) {
  clearTimeout(desliga); const w = WS.length < NW() && !WS.some(x => !x.n) ? novo() : WS.reduce((a, b) => b.n < a.n ? b : a, WS[0] || novo()); w.n++;
  return new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej, w, prog }); w.w.postMessage({ ...msg, id, host: espelho(), diag: !!self.__apagarDiag }, tr || []); });
}
// vídeo que o navegador só abre tocando (formato fora do comum): os quadros vão daqui, um a um
async function quadrosNaMao(vid, a, b) {
  const el = await openVideo(vid.file), out = []; try { for (let t = a; t <= b + 1e-3 && out.length < 150; t += 1 / 30) { await seek(el, t); out.push({ t: el.currentTime, bmp: await createImageBitmap(el) }); } } finally { try { el.pause(); URL.revokeObjectURL(el.src); el.remove(); } catch {} } return out;
}
const chaveV = (vid) => vid.file ? `${vid.file.name}|${vid.file.size}|${vid.file.lastModified || 0}` : vid.id;
async function comQuadros(vid, msg, a, b, prog) {
  try { if (vid.naoAbre) throw Object.assign(new Error(''), { naoAbre: true }); return await pedir({ ...msg, vidId: chaveV(vid), file: vid.file }, prog); }
  catch (e) { if (!e.naoAbre) throw e; vid.naoAbre = true; const quadros = await quadrosNaMao(vid, a, b); return pedir({ ...msg, vidId: chaveV(vid) + '|m' + a.toFixed(2), quadros }, prog, quadros.map(q => q.bmp)); }
}
// prova no vídeo: este texto está parado na tela ou anda com a cena?
export async function provar(vid, itens) { if (vid.naoAbre || !vid.file) return null; try { return (await pedir({ cmd: 'provar', vidId: chaveV(vid), file: vid.file, itens })).itens; } catch (e) { if (e.naoAbre) vid.naoAbre = true; return null; } }

// ---------- trechos limpos ----------
const feitos = new Map(); // vídeo → [{ a, b, p: Promise, lista: [{t, caixa, blob}], bytes, uso }]
let relogio = 0;
function guardar() { // ~250 MB no máximo: sai o que faz mais tempo que não é usado
  const T = []; let s = 0; for (const [k, L] of feitos) for (const g of L) if (g.lista) { T.push([k, g]); s += g.bytes; } T.sort((x, y) => x[1].uso - y[1].uso); for (const [k, g] of T) { if (s < 250e6) break; if (g.preso) continue; s -= g.bytes; feitos.set(k, feitos.get(k).filter(x => x !== g)); }
}
// o trecho [a, b] do vídeo cru tem escrita na tela? → { vid, a, b, caixas, c0, c1 } para apagar, ou null
export function escritaNoTrecho(vid, shot, a, b) {
  if (!tratarTexto() || !vid || !vid.file) return null; const L = textosNoTrecho(vid, a, b); if (!L.length) return null;
  return { vid, a, b, caixas: L.map(x => x.box), c0: shot ? Math.min(shot.start, a) : Math.max(0, a - 0.3), c1: shot ? Math.max(shot.end, b) : b + 0.3 };
}
export function limparTrecho(x, prog) { // → grupo com a lista de remendos (vazia = não havia escrita de verdade)
  const k = chaveV(x.vid), L = feitos.get(k) || []; feitos.set(k, L); let g = L.find(g => g.a <= x.a + 0.02 && g.b >= x.b - 0.02); if (g) { g.uso = ++relogio; if (prog && !g.lista) g.ouve.add(prog); return g.p; }
  g = { a: x.a, b: x.b, lista: null, bytes: 0, uso: ++relogio, ouve: new Set(prog ? [prog] : []) }; L.push(g); estadoApagador.fazendo++; avisar();
  g.p = comQuadros(x.vid, { cmd: 'limpar', a: x.a, b: x.b, c0: x.c0, c1: x.c1, caixas: x.caixas }, Math.max(0, x.a - 0.3), x.b + 0.3, f => { for (const o of g.ouve) try { o(f); } catch {} })
    .then(r => { g.lista = r.remendos.filter(q => q.blob).sort((p, q) => p.t - q.t); g.bytes = g.lista.reduce((s, q) => s + q.blob.size, 0); g.ms = r.ms; g.nitidez = r.nitidez ?? 1; estadoApagador.semIA = r.semIA || ''; estadoApagador.onde = r.onde || ''; guardar(); return g; })
    .catch(e => { feitos.set(k, (feitos.get(k) || []).filter(q => q !== g)); if (/^sem a IA/.test(e && e.message || '')) estadoApagador.semIA = e.message; throw e; }).finally(() => { estadoApagador.fazendo--; estadoApagador.baixando = 0; avisar(); });
  return g.p;
}
export function limpoJa(x) { const g = (feitos.get(chaveV(x.vid)) || []).find(g => g.a <= x.a + 0.02 && g.b >= x.b - 0.02); return g && g.lista ? g : null; }
export function esquecerVideo(vid) { feitos.delete(chaveV(vid)); for (const w of WS) w.w.postMessage({ cmd: 'soltar', vidId: chaveV(vid) }); }

// ---------- remendos prontos para desenhar ----------
// abre (descomprime) os remendos de um trecho; em(t) devolve os do quadro que está na tela
export async function abrirRemendos(g, a, b) {
  g.preso = (g.preso || 0) + 1; const L = g.lista.filter(q => q.t >= a - 0.05 && q.t <= b + 0.05), R = []; let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < L.length) { const q = L[i++]; R.push({ t: q.t, caixa: q.caixa, bmp: await createImageBitmap(q.blob) }); } })); R.sort((x, y) => x.t - y.t); g.preso--;
  const ts = [...new Set(R.map(q => q.t))], porT = new Map(ts.map(t => [t, R.filter(q => q.t === t)])), dt = ts.length > 1 ? (ts[ts.length - 1] - ts[0]) / (ts.length - 1) : 0.04; let fechado = false;
  return {
    n: R.length,
    em(t) { if (fechado || !ts.length) return null; let lo = 0, hi = ts.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] < t) lo = m + 1; else hi = m; } const k = lo > 0 && Math.abs(ts[lo - 1] - t) < Math.abs(ts[lo] - t) ? lo - 1 : lo; return Math.abs(ts[k] - t) <= Math.max(0.05, dt * 1.2) || (k === 0 || k === ts.length - 1) && Math.abs(ts[k] - t) < 0.3 ? porT.get(ts[k]) : null; }, // na ponta, vale o último remendo por uns quadros
    fechar() { if (fechado) return; fechado = true; for (const q of R) try { q.bmp.close(); } catch {} },
  };
}
// limpa e abre de uma vez (para quem vai desenhar o take agora)
// v114: se o que a IA desenhou ficou mais liso que a imagem em volta (um borrão), avisa: quem desenha usa o corte limpo no lugar
export const BORRAO = 0.45;
export async function remendosDoTake(x, prog) { const g = await limparTrecho(x, prog); if (!g.lista.length) return null; if (g.nitidez < BORRAO) throw Object.assign(new Error('a escrita saiu, mas ficou borrado (' + g.nitidez + ')'), { borrao: true }); return abrirRemendos(g, x.a, x.b); }

