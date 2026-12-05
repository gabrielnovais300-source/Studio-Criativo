// Segunda opinião sobre cada take: o Qwen 3.5 (2B, visão) roda no navegador por WebGPU, de graça.
// Ele responde perguntas fechadas sobre o quadro do meio do take; a resposta só AJUSTA a análise que o estúdio
// já fez (js/visao.js) nos pontos em que medimos que ele acerta mais: tem peça na mão? é uma ou são várias?
// Nada aqui manda vídeo para fora do aparelho.
import { quadroNitido } from './video.js?v=39';

export const QWEN = { modelo: 'onnx-community/Qwen3.5-2B-ONNX', lado: 768, mb: 2200 };
export const PERGUNTA = `Look at this frame from a clothing ad and answer exactly in this format, nothing else:
held: <number of separate garments held up in the hands and not worn; 0 if none>
view: <front, back or side>
shot: <full body, half body or close-up>
hand: <what the hand is doing: in pocket, pulling waistband, holding drawstring, stretching fabric, touching fabric, holding garment, or none>`;
export const PERGUNTA_KIT = 'Is the person holding two or more separate garments in their hands (for example a stack, a fan or a pair of shorts in different colors)? Answer yes or no.';

// "held: 1 view: front shot: half body hand: holding garment" → { held, view, shot, hand }
export function lerResposta(txt) {
  const t = String(txt || '').toLowerCase(); const pega = (k) => { const m = t.match(new RegExp(k + '\\s*:\\s*([^\\n]*?)(?=\\s*(?:held|view|shot|hand)\\s*:|$)', 's')); return m ? m[1].trim() : ''; };
  const h = pega('held').match(/\d+/); const v = pega('view'), s = pega('shot'), m = pega('hand');
  return {
    held: h ? Math.min(9, +h[0]) : null,
    view: /back/.test(v) ? 'costas' : /side/.test(v) ? 'lado' : /front/.test(v) ? 'frente' : null,
    shot: /full/.test(s) ? 'corpo inteiro' : /half/.test(s) ? 'meio corpo' : /close/.test(s) ? 'close' : null,
    hand: /pocket/.test(m) ? 'bolso' : /waistband/.test(m) ? 'cos' : /drawstring/.test(m) ? 'cordao' : /stretch/.test(m) ? 'esticando' : /touch/.test(m) ? 'tecido' : /garment|holding/.test(m) ? 'peca' : /none|no /.test(m) ? 'nada' : null,
  };
}
export const lerSimNao = (txt) => { const t = String(txt || '').trim().toLowerCase(); return /^y|^sim/.test(t) ? true : /^n/.test(t) ? false : null; };

// O que o Qwen muda na análise do take (z = desvios em relação aos outros takes do projeto).
// Medido em 40 takes do projeto de teste contra a descrição do Claude: o Qwen acertou "peça na mão" em 40 de 40
// e "uma peça ou várias" em 29 de 32 (a 1ª análise: 38 e 28, e era ela que confundia a apresentadora com uma peça
// só com o kit). Em "de costas/de lado" e no que a mão faz ele errou demais (4 certos em 10 "de costas"), então
// essas respostas NÃO entram. Só piso e teto: aplicar duas vezes dá o mesmo resultado.
export function fundir(z, q) {
  if (!z || !q) return z;
  const o = { ...z }; const piso = (k, v) => { o[k] = Math.max(o[k] ?? 0, v); }, teto = (k, v) => { o[k] = Math.min(o[k] ?? 0, v); };
  const naMao = q.hand === 'peca' || (q.held || 0) >= 1;
  if (q.kit === true) { piso('kit_varias', 2.4); piso('segurando_peca', 1.5); }
  else if (q.kit === false) teto('kit_varias', 0.4);            // uma peça só na mão nunca é kit
  if (naMao) piso('segurando_peca', 1.5);                    // o resto da análise fica como estava
  return o;
}
export function aplicarQwen(shot) {
  if (!shot || !shot.qwen || !shot.vis) return;
  shot.vis = fundir(shot.vis, shot.qwen);
  const d = descreverQwen(shot.qwen); if (d) shot.desc = String(shot.desc || '').replace(/ · Qwen: .*$/, '') + ' · Qwen: ' + d;
  if (shot.mom) shot.mom = shot.mom.map(m => ({ ...m, z: fundir(m.z, shot.qwen) }));
}
export function descreverQwen(q) {
  if (!q) return '';
  return q.kit === true ? 'várias peças na mão' : (q.hand === 'peca' || (q.held || 0) >= 1) ? 'uma peça na mão' : q.held === 0 ? 'peça vestida, nada na mão' : '';
}

// ---------- navegador ----------
let worker = null, seq = 0, ultimoSinal = 0; const espera = new Map(); let aoBaixar = null;
function chamar(msg) {
  if (!worker) {
    worker = new Worker(new URL('./qwen-worker.js?v=39', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const d = e.data; if (d.tipo === 'baixando') { ultimoSinal = performance.now(); if (aoBaixar) aoBaixar(d); return; } const p = espera.get(d.id); if (!p) return; espera.delete(d.id); d.ok ? p.ok(d) : p.err(new Error(d.erro)); };
    worker.onerror = (e) => { for (const p of espera.values()) p.err(new Error(e.message || 'o Qwen parou')); espera.clear(); worker = null; };
  }
  // vigia: sem resposta (nem progresso do download) por tempo demais, desiste em vez de ficar parado
  return new Promise((ok, err) => { const id = ++seq; const limite = msg.cmd === 'load' ? 600000 : 180000; let visto = performance.now();
    const tic = setInterval(() => { if (performance.now() - Math.max(visto, ultimoSinal) > limite) { clearInterval(tic); espera.delete(id); soltarQwen(); err(new Error('demorou_demais')); } }, 5000);
    espera.set(id, { ok: (d) => { clearInterval(tic); ok(d); }, err: (e) => { clearInterval(tic); err(e); } }); worker.postMessage({ id, ...msg }); });
}
export function soltarQwen() { if (worker) { worker.terminate(); worker = null; espera.clear(); } }
export async function temWebGPU() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }

// Passa por todos os takes usáveis. Devolve { n, kits, seg }. Take que já tem resposta não é perguntado de novo.
export async function analisarComQwen(videos, { onStep = () => {}, onProgress = () => {}, signal } = {}) {
  let host = null, device = null, ort = null, lib = null, modelo = QWEN.modelo; // as chaves abaixo só existem nos testes
  try { host = localStorage.getItem('estudio-hf-host'); device = localStorage.getItem('estudio-qwen-device'); ort = localStorage.getItem('estudio-ort-path'); lib = localStorage.getItem('estudio-qwen-lib'); modelo = localStorage.getItem('estudio-qwen-modelo') || modelo; } catch {}
  if (device !== 'wasm' && !(await temWebGPU())) throw new Error('sem_webgpu');
  const base = { modelo, host, device, ort, lib };
  const lista = []; for (const v of videos) for (const s of v.shots || []) if (!s.problemas || !s.problemas.length) lista.push({ v, s });
  const t0 = performance.now();
  aoBaixar = (d) => { onStep(`Baixando o Qwen (só na primeira vez): ${Math.round(d.feito / 1048576)} de ${Math.round(d.total / 1048576)} MB…`); onProgress(0.3 * d.feito / d.total); };
  onStep('Preparando o Qwen no navegador…');
  await chamar({ cmd: 'load', ...base }); aoBaixar = null;
  let n = 0, kits = 0;
  for (let i = 0; i < lista.length; i++) {
    if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError');
    const { v, s } = lista[i]; const t = +((s.start + s.end) / 2).toFixed(2);
    if (!s.qwen || s.qwen.t !== t) {
      const url = await quadroNitido(v, t, 432, 768); if (!url) continue;
      const r1 = await chamar({ cmd: 'ask', ...base, url, perguntas: [PERGUNTA], lado: QWEN.lado, maxTokens: 40 });
      const q = { ...lerResposta(r1.respostas[0]), t, kit: null };
      // a pergunta do kit só para quem pode ser kit: peça na mão segundo o Qwen ou suspeita da primeira análise
      const z = s.vis || {};
      if (q.hand === 'peca' || (q.held || 0) >= 1 || (z.kit_varias || 0) >= 0.8) { const r2 = await chamar({ cmd: 'ask', ...base, url, perguntas: [PERGUNTA_KIT], lado: QWEN.lado, maxTokens: 4 }); q.kit = lerSimNao(r2.respostas[0]); }
      s.qwen = q;
    }
    aplicarQwen(s); n++; if (s.qwen.kit === true) kits++;
    const seg = (performance.now() - t0) / 1000, falta = (lista.length - i - 1) * seg / (i + 1);
    onStep(`Qwen olhando os takes: ${i + 1} de ${lista.length}${i >= 3 ? ` · faltam uns ${falta > 90 ? Math.round(falta / 60) + ' min' : Math.round(falta) + ' s'}` : ''}…`); onProgress(0.3 + 0.7 * (i + 1) / lista.length);
  }
  return { n, kits, seg: (performance.now() - t0) / 1000 };
}
