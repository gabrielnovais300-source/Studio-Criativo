// Segunda opinião sobre cada take: o Qwen 3.5 (2B, visão) roda no navegador por WebGPU, de graça.
// Ele responde perguntas fechadas sobre o quadro do meio do take; a resposta só AJUSTA a análise que o estúdio
// já fez (js/visao.js) nos pontos em que medimos que ele acerta mais: tem peça na mão? é uma ou são várias?
// Nada aqui manda vídeo para fora do aparelho.
import { quadroNitido } from './video.js?v=105';
import { pesado, registrarModelo } from './vez.js?v=105';

export const QWEN = { modelo: 'onnx-community/Qwen3.5-2B-ONNX', lado: 512, mb: 2200 };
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
  return q.kit === true ? 'várias peças juntas (kit)' : q.kit === false ? 'não é o take do kit' : '';
}

// ---------- navegador ----------
let worker = null, seq = 0, ultimoSinal = 0; const espera = new Map(); let aoBaixar = null;
// v105: entra na fila das tarefas pesadas; carregar pode incluir baixar (2,2 GB na 1ª vez), e isso não segura os outros
registrarModelo('qwen', { grande: true, aberto: () => !!worker, emUso: () => espera.size > 0, soltar: () => soltarQwen() });
const chamar = (msg) => pesado('IA do navegador', () => mandar(msg), { modelo: 'qwen', prio: 1, limite: msg.cmd === 'load' ? 45000 : 400000 });
function mandar(msg) {
  if (!worker) {
    worker = new Worker(new URL('./qwen-worker.js?v=86', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const d = e.data; if (d.tipo === 'baixando') { ultimoSinal = performance.now(); if (aoBaixar) aoBaixar(d); return; } const p = espera.get(d.id); if (!p) return; espera.delete(d.id); d.ok ? p.ok(d) : p.err(new Error(d.erro)); };
    worker.onerror = (e) => { for (const p of espera.values()) p.err(new Error(e.message || 'o Qwen parou')); espera.clear(); worker = null; };
  }
  // vigia: sem resposta (nem progresso do download) por tempo demais, desiste em vez de ficar parado
  return new Promise((ok, err) => { const id = ++seq; const limite = msg.cmd === 'load' ? 600000 : 180000; let visto = performance.now();
    const tic = setInterval(() => { if (performance.now() - Math.max(visto, ultimoSinal) > limite) { clearInterval(tic); espera.delete(id); soltarQwen(); err(new Error('demorou_demais')); } }, 5000);
    espera.set(id, { ok: (d) => { clearInterval(tic); ok(d); }, err: (e) => { clearInterval(tic); err(e); } }); worker.postMessage({ id, ...msg }); });
}
// IA do navegador como reserva sem chave: o mesmo pedido do Claude (texto com as regras e, se houver, a folha de
// imagens), respondido pelo Qwen na placa de vídeo do próprio aparelho. Baixa ~2,2 GB só na 1ª vez.
export async function responderNavegador(prompt, url, maxTokens = 900, aoBaixarCb = null) {
  if (!(await temWebGPU())) throw new Error('sem_webgpu');
  let host = null, modelo = QWEN.modelo; try { host = localStorage.getItem('estudio-hf-host'); modelo = localStorage.getItem('estudio-qwen-modelo') || modelo; } catch {}
  const base = { modelo, host };
  aoBaixar = aoBaixarCb; try { await chamar({ cmd: 'load', ...base }); } finally { aoBaixar = null; }
  const r = await chamar({ cmd: 'ask', ...base, url: url || null, perguntas: [prompt], lado: 896, maxTokens });
  return r.respostas[0] || '';
}
export function soltarQwen() { if (worker) { worker.terminate(); worker = null; espera.clear(); } }
export async function temWebGPU() { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } }

// Confere só os takes que podem ser o take do kit (peça na mão ou suspeita de várias peças na 1ª análise), no
// máximo `max`, do mais provável para o menos. Uma pergunta de sim ou não por take, imagem de 512 px: no teste
// deu a mesma resposta da imagem maior em 20 de 21 takes e custa metade. Devolve { n, kits, seg, total }.
// (A versão anterior fazia duas perguntas longas em TODOS os takes e levava cerca de 1 minuto por take.)
export function candidatosAKit(videos, max = 24) {
  const c = [];
  for (const v of videos) for (const s of v.shots || []) {
    if ((s.problemas && s.problemas.length) || !s.vis) continue;
    const k = s.vis.kit_varias || 0, m = Math.max(0, s.vis.segurando_peca || 0);
    if (k >= 0.8 || (m >= 1.5 && k >= 0.2) || (s.qwen && s.qwen.kit != null)) c.push({ v, s, nota: k + 0.5 * m });
  }
  return c.sort((a, b) => b.nota - a.nota).slice(0, max);
}
// responder (v91): com o Ollama aberto, quem responde é ele (o Qwen3-VL do computador); o do navegador nem carrega
export async function analisarComQwen(videos, { onStep = () => {}, onProgress = () => {}, signal, max = 24, responder = null } = {}) {
  let host = null, device = null, ort = null, lib = null, modelo = QWEN.modelo; // as chaves abaixo só existem nos testes
  try { host = localStorage.getItem('estudio-hf-host'); device = localStorage.getItem('estudio-qwen-device'); ort = localStorage.getItem('estudio-ort-path'); lib = localStorage.getItem('estudio-qwen-lib'); modelo = localStorage.getItem('estudio-qwen-modelo') || modelo; } catch {}
  for (const v of videos) for (const s of v.shots || []) if (s.qwen) aplicarQwen(s);   // respostas que já existem valem sem perguntar de novo
  const lista = candidatosAKit(videos, max);
  const falta = lista.filter(({ s }) => !s.qwen || s.qwen.kit == null || s.qwen.t !== +((s.start + s.end) / 2).toFixed(2));
  if (!falta.length) return { n: lista.length, kits: lista.filter(({ s }) => s.qwen && s.qwen.kit === true).length, seg: 0, total: lista.length };
  if (!responder && device !== 'wasm' && !(await temWebGPU())) throw new Error('sem_webgpu');
  const base = { modelo, host, device, ort, lib };
  const t0 = performance.now(), quem = responder ? 'O Ollama' : 'Qwen';
  if (!responder) {
    aoBaixar = (d) => { onStep(`Baixando o Qwen (só na primeira vez): ${Math.round(d.feito / 1048576)} de ${Math.round(d.total / 1048576)} MB…`); onProgress(0.3 * d.feito / d.total); };
    onStep('Preparando o Qwen no navegador…');
    await chamar({ cmd: 'load', ...base }); aoBaixar = null;
  } else onStep('O Ollama está conferindo os takes que podem ser do kit…');
  const t1 = performance.now();
  for (let i = 0; i < falta.length; i++) {
    if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError');
    const { v, s } = falta[i]; const t = +((s.start + s.end) / 2).toFixed(2);
    const url = await quadroNitido(v, t, 288, 512); if (!url) continue;
    const txt = responder ? await responder(PERGUNTA_KIT, url) : (await chamar({ cmd: 'ask', ...base, url, perguntas: [PERGUNTA_KIT], lado: 512, maxTokens: 2 })).respostas[0];
    s.qwen = { t, kit: lerSimNao(txt), held: null, hand: null, por: responder ? 'ollama' : 'navegador' }; aplicarQwen(s);
    const seg = (performance.now() - t1) / 1000, resta = (falta.length - i - 1) * seg / (i + 1);
    onStep(`${quem} conferindo os takes que podem ser do kit: ${i + 1} de ${falta.length}${i >= 1 && resta > 5 ? ` · faltam uns ${resta > 90 ? Math.round(resta / 60) + ' min' : Math.round(resta) + ' s'}` : ''}…`); onProgress(0.3 + 0.7 * (i + 1) / falta.length);
  }
  return { n: lista.length, kits: lista.filter(({ s }) => s.qwen && s.qwen.kit === true).length, seg: (performance.now() - t0) / 1000, total: lista.length };
}
