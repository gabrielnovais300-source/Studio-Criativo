// v99: a ponte entre a página e o detector de brindes (js/brindes-worker.js). Pega ~4 quadros por segundo do vídeo
// (no máximo 28), pede as caixas de cada brinde e deixa as contas para o js/recortes.js.
import { separarBrindes, janelaDoRecorte } from './recortes.js?v=99';
import { nomeEmIngles } from './brindes.js?v=112';
import { openVideo, seek } from './video.js?v=112';
import { registrarModelo } from './vez.js?v=105';

let W = null, seq = 0; const pend = new Map(); let onProg = () => {};
function worker() {
  if (W) return W;
  W = new Worker(new URL('./brindes-worker.js?v=99', import.meta.url), { type: 'module' });
  W.onmessage = (e) => { const m = e.data; if (m.type === 'progress') { onProg(m); return; } const p = pend.get(m.id); if (!p) return; pend.delete(m.id); if (m.type === 'error') p.rej(new Error(m.message)); else p.res(m); };
  W.onerror = (e) => { for (const p of pend.values()) p.rej(new Error(e.message || 'o detector de brindes parou')); pend.clear(); W = null; };
  return W;
}
const pedir = (msg, transf) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej }); worker().postMessage({ ...msg, id }, transf || []); });
registrarModelo('brindes', { aberto: () => !!W, emUso: () => pend.size > 0, soltar: () => soltarDetector() });
// quem ainda esperava uma resposta é avisado (senão a procura ficava parada para sempre e segurava os próximos vídeos)
export function soltarDetector() { if (W) { try { W.terminate(); } catch {} W = null; const L = [...pend.values()]; pend.clear(); for (const p of L) p.rej(new Error('procura cancelada')); } }
const espelho = () => { try { return localStorage.getItem('estudio-modelo-host') || ''; } catch { return ''; } };

async function quadros(v, tempos, lado = 512) {
  const el = await openVideo(v.file); const out = [];
  try {
    const w = el.videoWidth || v.width, h = el.videoHeight || v.height, e = Math.min(1, lado / Math.max(w, h)), c = new OffscreenCanvas(Math.max(2, Math.round(w * e)), Math.max(2, Math.round(h * e))), g = c.getContext('2d');
    for (const t of tempos) { await seek(el, t); g.drawImage(el, 0, 0, c.width, c.height); out.push(await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 })); }
  } finally { try { const u = el.src; el.removeAttribute('src'); el.load(); el.remove(); if (u) URL.revokeObjectURL(u); } catch {} }
  return out;
}
// v: vídeo do brinde (de analyzeVideo: file, duration, cuts, width, height) · nomes: ['cinto de couro', …]
// → para cada nome: null ou { start, end, pico, det, recorte: null | { z, cx, cy } }
export async function acharBrindes(v, nomes, { onStep = () => {}, onProgress = () => {}, parou = () => false } = {}) {
  const segue = () => { if (parou()) throw new Error('procura cancelada'); };
  onProg = (p) => { if (/onnx/.test(p.file || '')) onStep(`Baixando a IA que separa os brindes (só na 1ª vez): ${Math.round(100 * p.frac)}%`); };
  await pedir({ cmd: 'load', host: espelho() });
  const dur = v.duration || 0, n = Math.max(3, Math.min(28, Math.ceil(dur * 4))), tempos = Array.from({ length: n }, (_, i) => Math.min(Math.max(0, dur - 0.05), (i + 0.5) * dur / n));
  segue(); const ims = await quadros(v, tempos), en = nomes.map(nomeEmIngles), Q = [];
  for (let i = 0; i < ims.length; i++) { segue(); onStep(`Procurando ${nomes.join(', ')} no vídeo… (${i + 1} de ${ims.length})`); const r = await pedir({ cmd: 'achar', nomes: en, quadro: ims[i], host: espelho() }); Q.push({ t: tempos[i], boxes: r.boxes }); onProgress((i + 1) / ims.length); }
  const cortes = (v.cuts || []).map(c => typeof c === 'number' ? c : c && c.t).filter(Number.isFinite);
  const R = separarBrindes(Q, nomes.length, cortes, dur);
  const um = r => ({ start: r.start, end: r.end, pico: r.pico, det: r.det, recorte: r.recorte ? janelaDoRecorte(r.recorte, r.outras, v.width || 720, v.height || 1280) : null });
  return R.map(r => r && { ...um(r), mais: r.mais.map(um) });
}
