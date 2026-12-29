// Estúdio de Criativos — 6 etapas: narração → legenda → vídeos e takes → seleção → sincronia → exportar.
import { splitBlocks, categoriasDaFala, CATEGORIAS, stripAccents, detectOffer, consertarTermos } from './text.js?v=103';
import { alignBlocks, calibrateCapcut, toSrt, parseSrt, validateCoverage, fmtSrtTime, similarity } from './align.js?v=103';
import { buildNarration, colarAbertura, peaks, speechRegions, encodeWav, decodeFile, timeStretch } from './audio.js?v=103';
import { ritmoDeReferencia, RITMO } from './ritmo.js?v=103';
import { Montagem, ligarFora } from './podcast-ui.js?v=103';
import * as PM from './podcast.js?v=103';
import { toMono, resample } from './audio.js?v=103';
import * as asr from './asr.js?v=105';
import * as ui from './ui.js?v=113';
import { analyzeVideo, lerVideoInteiro, procurarEscrita, thumbAt, marcarParecidos, MOTIVOS } from './video.js?v=114';
import * as vez from './vez.js?v=105';
import { marcarTextos, tratarTexto, mudouTratarTexto, provarTextos } from './textos.js?v=114';
import { provar, ouvirApagador } from './apagador.js?v=114';
import { lerMusicas, publicoDoCaminho, nomeLimpo, chaveMusica } from './musicas.js?v=100';
import { montarPassos } from './passos.js?v=111';
import { brindesDaFala, fraseDoNome } from './brindes.js?v=112';
import { acharBrindes, soltarDetector } from './detector.js?v=114';
import { montarListaBrindes } from './brindes-lista.js?v=111';
import { setProduto, produtoDaFala, PRODUTO, DE_VESTIR, exigencia, falaVisual, anguloDoTake, segmentSlots, ritmoDaPeca, evitarTrechos, planDeterministic, validatePlan, BRINDE, setBrinde, ehBrinde, falaDoBrinde, chaveDoNome, setVelocidade, scoreShot, freeWindows, enrichPlan, nivelConfianca, literalScore, literalNoTrecho, pedidoDe, mostraBrinde, BRINDES, PESO_NOTA, RITMOS, TAGS, PROBLEMAS, PARTES } from './planner.js?v=114';
import { analisarNoNavegador, pecaDaFala, soltarVisao } from './visao.js?v=114';
import { analisarComQwen, responderNavegador, temWebGPU, soltarQwen } from './qwen.js?v=114';
import { getSample, resetSample, imageLimits, tagShots, planWithClaude, acceptClaudePlan, escolherVendo, errorText, legendaComClaude } from './ai.js?v=114';
import * as el from './eleven.js?v=86';
import * as gem from './gemini.js?v=86';
import * as vox from './voxcpm.js?v=103';
import { promptRoteiros, lerRoteiros } from './roteiros.js?v=86';
import { separarRoteiros, lerArquivoDeRoteiro, ARQ_ROT, COMO } from './separar.js?v=103';
import { renderVideo, stickerTimeline, framingFor, amostraPainel, W as RW, H as RH } from './render.js?v=114';
import * as PR from './presets.js?v=86';
import { valorPorMenos } from './mov.js?v=103';
import { Preview } from './preview.js?v=114';
import { renderTimeline, setPlayhead } from './timeline.js?v=114';
import { makeZip, emPartes } from './zip.js?v=86';
import { montarProjeto } from './ponte.js?v=114';
import * as VM from './variacoes.js?v=93';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (t, d = 2) => (Math.round(t * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',');
const S = { publico: 'M', versao: 'C1', narrFiles: null, narrOrigem: '', narrGerada: false, narration: null, words: null, transcript: '', legSrc: '', blocksManual: false,
  blocks: [], videos: [], slots: [], plan: [], render: null, offer: null, selK: -1, selB: -1, music: null, lastGen: null, fila: [], rotExtras: [], prontos: [] };
window.__estudio = S; // ajuda a testar/depurar
const IA_USO = { claude: 0, reserva: {} }; S.ia = null; // quem analisou: o Claude ou a IA reserva
const modoIA = () => { try { return window.__estudioWeb && window.__estudioWeb.iaLocal ? window.__estudioWeb.iaLocal.modo() : 'claude'; } catch { return 'claude'; } };
// v99: quem analisa (a 1ª pergunta do estúdio). Uma escolha só, para TUDO: legenda, takes e conferência antes de gravar.
// 'claude' = só o Claude · 'pc' = só a IA deste computador (Ollama; sem ele, a do navegador) · 'logica' = nenhuma IA.
// Nada entra no lugar da escolhida: se ela não responder, o estúdio para e pergunta (perguntarMotor).
const MOTOR_K = 'estudio-motor';
const motor = () => { try { const m = localStorage.getItem(MOTOR_K); return m === 'claude' || m === 'pc' || m === 'logica' ? m : ''; } catch { return ''; } };
const MOTOR_NOME = { claude: 'Claude', pc: 'IA do computador', logica: 'Só a lógica' };
const quemIA = () => motor() === 'logica' ? 'A lógica do estúdio' : modoIA() === 'local' ? (S.ia && S.ia.reserva && /navegador/.test(S.ia.reserva.provedor || '') ? 'A IA do navegador' : ollamaVisto() ? 'O Ollama' : 'A IA do computador') : modoIA() === 'gratis' ? `A IA grátis${S.ia && S.ia.reserva ? ` (${S.ia.reserva.provedor})` : ''}` : S.ia && S.ia.reserva ? `A IA reserva (${S.ia.reserva.provedor})` : 'O Claude';
const quemia = () => quemIA().replace(/^A /, 'a ').replace(/^O /, 'o ');
const iaMin = () => { const q = quemIA(); return q.charAt(0).toLowerCase() + q.slice(1); }; // "o Claude", "a IA grátis"
globalThis.__nomeIA = quemIA; // js/ai.js usa nas mensagens de andamento
// IA que monta e revisa os vídeos gerados: segue a escolha da análise até a pessoa mudar na Exportação
const GER_K = 'estudio-ia-gerar';
const iaGerarManual = () => { try { return localStorage.getItem(GER_K); } catch { return null; } };
// v91: com o Ollama no computador (visto nas últimas 2 semanas, ou o app do Mac), quem confere os takes na geração é ele
const ollamaVisto = () => { if (window.__estudioApp && window.__estudioApp.ollama) return true; try { return Date.now() - (+localStorage.getItem('estudio-ollama-visto') || 0) < 14 * 864e5; } catch { return false; } };
const iaGerar = () => motor() ? (motor() === 'pc' ? 'local' : 'claude') : iaGerarManual() || (ollamaVisto() || modoIA() === 'local' ? 'local' : modoIA() === 'claude' ? 'claude' : 'gratis');
const quemRev = () => modoIA() === 'local' && (!S.ia || !S.ia.reserva || /Ollama/.test(S.ia.reserva.provedor || '')) ? 'O Ollama' : quemIA();

// ---------- interface: avisos, progresso, etapas ----------
const ESPELHO = { stVid: 'stVid1', pVid: 'pVid1', vmSt: 'pbSt', vmPG: 'pbPG' }; // o andamento dos vídeos aparece também na tela da Narração
function status(id, msg, kind = '') { for (const k of [id, ESPELHO[id]]) { const e = k && $(k); if (!e) continue; e.textContent = msg || ''; e.className = 'status' + (kind ? ' ' + kind : ''); } }
function prog(id, f) { for (const k of [id, ESPELHO[id]]) { const e = k && $(k); if (e) e.style.width = `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`; } }
function toast(msg, kind = '') {
  if ((kind === 'ok' || !kind) && PASSOS && PASSOS.simples()) return; // no passo a passo o andamento já está na tela: só avisos e erros aparecem
  const t = document.createElement('div'); t.className = 'toast' + (kind ? ' ' + kind : ''); t.textContent = msg;
  $('toasts').appendChild(t); setTimeout(() => t.remove(), kind === 'err' ? 9000 : 5000);
}
function stepState(s, st) { ui.setEstado(s, { k: st || 'todo', badge: '' }); }
let curStep = 's1';
var PASSOS = null; // v99: o passo a passo (js/passos.js)
function etapasPassos() { try { if (PASSOS && PASSOS.simples()) PASSOS.ver(); else brindeTela(); } catch {} }
// desfazer/refazer da seleção e da sincronia (cópia do plano inteiro antes de cada mudança)
let pv = null; // o player da pré-visualização (criado na Sincronia)
const hist = ui.criarHistorico({
  tirar: () => JSON.stringify({ slots: S.slots, plan: S.plan, ritmo: $('ritmo').value, selK: S.selK, blocks: S.blocks }),
  aplicar: (snap) => { const o = JSON.parse(snap); S.slots = o.slots; S.plan = o.plan; $('ritmo').value = o.ritmo; S.selK = o.selK; if (o.blocks) { S.blocks = o.blocks; legendaMudou(false); } if (S.slots.length && S.narration) afterPlan('Voltei a seleção.'); else { S.plan = []; renderBoard(); drawTimeline(); refreshButtons(); } },
});
function go(s, focus = false) {
  if (PASSOS) { if (PASSOS.simples()) s = 'passos'; else if (s === 'passos') s = 'home'; } // no passo a passo a tela é uma só
  curStep = s; ui.mostrar(s, { focar: focus });
  for (const [id, v] of [['btnHome', 'home'], ['btnVisao', 'sv']]) { const b = $(id); if (!b) continue; if (s === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (s === 's6') try { acabamentoMudou(); } catch {}
  if (s === 's2' && S.narration && !(S.words && S.words.length) && !S.blocks.length && !alignBusy && !pipeRunning && S.legModo !== 'colar') {
    if ($('cortarSil').checked && mt.takes.length) status('stAlign', 'Você marcou "Recortar os silêncios": na Narração, confira o recorte e clique em "Usar e transcrever".', '');
    else alignNow().catch(() => {});
  }
  if (s === 'sp') renderPadrao();
  if (s === 'home') renderHome();
  dockNext();
  if (s === 'sv') renderVisao();
  if (s === 's4') { renderBoard(); if (S.planSujo) { S.planSujo = false; renderPlanTable(); renderValidation(); renderQA(); } }
  if (s === 's6' && S.planSujo) renderQA();
  if (s === 's5') { drawTimeline(); renderSync(); }
  if (s === 's6') renderQA();
  if (s !== 's5' && pv) pv.pause();
}
$('steps').addEventListener('click', e => { const b = e.target.closest('.step'); if (b) go(b.dataset.s, true); });
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, true); });
$('btnPadrao').addEventListener('click', () => go('sp', true));
// Início: o estado de cada etapa nos cartões e o botão "Continuar" na primeira etapa que falta
function renderHome() {
  const TX = { done: 'Pronta', work: 'Trabalhando…', warn: 'Com avisos', err: 'Com erro', todo: 'A fazer' };
  let prox = null, feitas = 0;
  for (const e of ui.ETAPAS) { const st = ui.estado(e.id); const k = st.k || 'todo'; if (k === 'done' || k === 'warn') feitas++; else if (!prox) prox = e;
    const em = document.querySelector(`#hmSteps [data-st=${e.id}]`); if (em) { em.textContent = k === 'todo' && st.sum ? st.sum : (TX[k] || 'A fazer') + (k !== 'todo' && st.sum ? ' · ' + st.sum : ''); em.dataset.k = k; } }
  const c = $('hmCont'); c.hidden = !feitas; if (feitas) { const e = prox || ui.ETAPAS[5]; c.textContent = 'Continuar em ' + e.nome; c.onclick = () => go(e.id, true); }
  $('hmStart').textContent = feitas ? 'Voltar à narração' : 'Começar um criativo';
  // com progresso, o principal é continuar: ele vem primeiro e ganha o botão cheio
  $('hmStart').classList.toggle('pri', !feitas); c.classList.toggle('pri', !!feitas);
  if (feitas && c.nextElementSibling !== $('hmStart')) c.after($('hmStart')); else if (!feitas && $('hmStart').nextElementSibling !== c) $('hmStart').after(c);
  try { cartaoLeva(feitas, prox); } catch (e) { console.warn('início', e); }
  renderAtividade();
}
// v86 · Início no padrão de app de banco: o cartão em destaque é a leva atual (vídeos gerados, etapas prontas)
function cartaoLeva(feitas, prox) {
  const h = new Date().getHours(); $('hxHi').textContent = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const n = ui.ETAPAS.length;
  let gerados = 0, total = 0, rodando = false;
  try { gerados = VMS.saidos ? VMS.saidos.size : 0; total = VMS.itens ? VMS.itens.length : 0; rodando = !!VMS.rodando; } catch {}
  $('hxN').textContent = gerados;
  $('hxDe').textContent = total ? `de ${total} vídeo${total > 1 ? 's' : ''} gerado${gerados === 1 ? '' : 's'}` : `vídeo${gerados === 1 ? '' : 's'} gerado${gerados === 1 ? '' : 's'}`;
  const prod = ($('produto') && $('produto').value || '').trim();
  const aud = S.narration ? 1 + (S.fila ? S.fila.length : 0) : 0, vid = S.videos.length, tk = S.videos.reduce((a, v) => a + (v.shots ? v.shots.length : 0), 0);
  const partes = [];
  if (aud) partes.push(`${aud} áudio${aud > 1 ? 's' : ''}`);
  if (vid) partes.push(`${vid} vídeo${vid > 1 ? 's' : ''} cru${vid > 1 ? 's' : ''}${tk ? ` · ${tk} takes` : ''}`);
  $('hxProd').textContent = (prod ? prod + (partes.length ? ' · ' : '') : '') + (partes.join(' · ') || (prod ? '' : 'Comece pela narração e os vídeos crus do produto.'));
  $('hxBar').style.width = `${Math.round(100 * feitas / n)}%`; $('hxBarW').setAttribute('aria-valuenow', feitas);
  $('hxSt').textContent = feitas >= n ? 'As seis etapas estão prontas' : `${feitas} de ${n} etapas prontas${prox ? ' · próxima: ' + prox.nome : ''}`;
  const pill = $('hxPill'), k = rodando ? 'gerando' : feitas >= n ? 'pronto' : feitas || aud || vid ? 'montando' : 'vazio';
  pill.dataset.k = k; pill.textContent = { gerando: 'Gerando', pronto: 'Pronto para gerar', montando: 'Em montagem', vazio: 'Sem projeto' }[k];
  $('hxEtN').textContent = `${feitas}/${n}`;
}
// atividade recente (como o extrato do banco): vídeos gerados, exportações, legenda e takes prontos
const ATIV_K = 'estudio-atividade';
const ATIV_IC = { video: 'i-film', zip: 'i-out', exp: 'i-out', leg: 'i-cap', takes: 'i-film', audio: 'i-mic', err: 'i-out' };
function lerAtividade() { try { return JSON.parse(localStorage.getItem(ATIV_K) || '[]'); } catch { return []; } }
function atividade(t, titulo, detalhe = '') {
  const L = lerAtividade(); L.unshift({ t, titulo, detalhe, q: Date.now() }); L.length = Math.min(L.length, 40);
  try { localStorage.setItem(ATIV_K, JSON.stringify(L)); } catch {}
  if (curStep === 'home') renderAtividade(true);
}
function quandoTxt(q) {
  const d = (Date.now() - q) / 1000; if (d < 60) return 'agora';
  if (d < 3600) return `há ${Math.round(d / 60)} min`;
  const dt = new Date(q), hoje = new Date(); const hh = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (dt.toDateString() === hoje.toDateString()) return hh;
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') + ' · ' + hh;
}
function renderAtividade(novo = false) {
  const L = lerAtividade().slice(0, 8), ul = $('hxAtiv'); if (!ul) return;
  $('hxVazio').hidden = !!L.length; $('hxLimpa').hidden = !L.length;
  ul.innerHTML = L.map((a, i) => `<li data-t="${esc(a.t)}"${novo && !i ? ' class="novo"' : ''}><span class="hx-ic" aria-hidden="true"><svg><use href="#${ATIV_IC[a.t] || 'i-film'}"/></svg></span><span><b>${esc(a.titulo)}</b>${a.detalhe ? `<small>${esc(a.detalhe)}</small>` : ''}</span><time datetime="${new Date(a.q).toISOString()}">${quandoTxt(a.q)}</time></li>`).join('');
}
$('hxLimpa').addEventListener('click', () => { try { localStorage.removeItem(ATIV_K); } catch {} renderAtividade(); });
$('hxTudo').addEventListener('click', () => $('btnAll').click());
// Celular: o botão "próxima" mora na doca das etapas (uma barra só no rodapé)
function dockNext() {
  const b = $('dockNext'); if (!b) return;
  const nx = curStep === 'home' ? { dataset: { go: 's1' }, textContent: 'Começar' } : document.querySelector(`#${curStep} [data-next]`);
  b.hidden = !nx; if (!nx) return;
  const nome = curStep === 'home' ? 'Começar' : (ui.ETAPAS.find(e => e.id === nx.dataset.go) || {}).nome || (nx.dataset.go === 'sb' ? 'Brindes' : 'Próxima');
  $('dockNextTxt').textContent = nome; b.setAttribute('aria-label', curStep === 'home' ? 'Começar um criativo' : 'Próxima etapa: ' + nome);
  b.classList.toggle('pri', !!(nx.classList && nx.classList.contains('pri')) || curStep === 'home');
  b.onclick = () => go(nx.dataset.go, true);
}
document.addEventListener('etapas', () => { dockNext(); if (curStep === 'home') renderHome(); });
// Celular: textos longos do cabeçalho e dos avisos abrem com um toque
document.addEventListener('click', e => { const p = e.target.closest('.sh-l > p, .status'); if (p && !e.target.closest('a,button') && matchMedia('(max-width: 899px)').matches) p.classList.toggle('aberto'); });
window.addEventListener('hashchange', () => { const id = ui.idDoHash(location.hash); if (id && id !== curStep) go(id, true); });
function segInit(id, cb) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    cb && cb(b.dataset.v, true); save();
  });
}
const segVal = id => $(id).querySelector('[aria-pressed=true]')?.dataset.v;
function segSet(id, v) { for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', x.dataset.v === v ? 'true' : 'false'); }
function dropZone(labelId, input, onFiles) {
  const z = $(labelId);
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); });
  z.addEventListener('dragleave', () => z.classList.remove('over'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); const f = [...(e.dataTransfer?.files || [])]; if (f.length) onFiles(f); });
  input.addEventListener('change', () => { const f = [...input.files]; if (f.length) onFiles(f); input.value = ''; });
}

// tema claro/escuro
function temaEfetivo() { const t = document.documentElement.dataset.theme; return t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
$('btnTema').addEventListener('click', () => {
  const n = temaEfetivo() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n;
  try { localStorage.setItem('estudio-tema', n); } catch {}
  drawWave(); drawTimeline();
});

// ---------- persistência leve (texto e ajustes; arquivos não ficam salvos) ----------
const FIELDS = ['produto', 'roteiro', 'rtBrief', 'gTag', 'maxChars', 'advMs', 'preMs', 'postMs', 'minDurMs', 'pausaMin', 'respiro', 'atropeloFr', 'velocidade', 'preco', 'desconto', 'porMenos', 'ofTop', 'ofBig', 'ritmo', 'musVol', 'modelo', 'fps', 'descQuando', 'ctaEstilo', 'ctaTexto', 'ctaTopTxt', 'ctaBigTxt', 'precoEstilo', 'descEstilo', 'precoDe', 'parcelas', 'precoChamada', 'corPers'];
const manual = new Set(); // ajustes que a pessoa fez à mão (não sobrescrevo)
function save() {
  try {
    const o = { migr10: true, migr31: true, migr36: true, migr40: true, migr57: true, migr70: true, migr73: true, migr75: true, migr88: true, migr91: true, migr101: true, migr102: true, ritmoFala: segVal('ritmoFala'), fadeTakes: $('fadeTakes').checked, tirarLeg: segVal('tirarLeg'), tratarVoz: $('tratarVoz').checked, brinde: S.brinde ? { tem: S.brinde.tem, nome: S.brinde.itens.map(i => i.nome).filter(Boolean).join(' e ') || S.brinde.nome, itens: S.brinde.itens.map(i => ({ id: i.id, nome: i.nome })), modo: S.brinde.modo, frase: S.brinde.frase || '' } : null, tirarPausas: $('tirarPausas').checked, usarQwen: $('usarQwen').checked, pedacos: $('pedacos').checked, roteiros: S.roteiros || [], rotExtras: S.rotExtras || [], rotVozes: S.rotVozes || [], gSexo: S.gSexo || 'F', legModo: S.legModo, blocosColados: S.legModo === 'colar' ? $('blocos').value : '', publico: S.publico, publicoManual: !!S.publicoManual, versao: S.versao, legenda: segVal('legenda'), paleta: segVal('paleta'), quemAnalisa: segVal('quemAnalisa'), enquadrar: segVal('enquadrar'), cortarSil: $('cortarSil').checked, modeloAsr: $('modeloAsr').value, motorVoz: S.motorVoz || 'gemini', gVoz: $('gVoz') ? $('gVoz').value : '', gModelo: $('gModelo') ? $('gModelo').value : '', gEstilo: $('gEstilo') ? $('gEstilo').value : '', compactar: $('compactar').checked, cta: $('cta').checked, descOn: $('descOn').checked, moldura: $('moldura').checked, selosMov: $('selosMov').checked, autoTag: $('autoTag').checked, voz: $('voz').value, tab: narrTab, manual: [...manual], lastGen: S.lastGen };
    for (const f of FIELDS) o[f] = $(f).value;
    localStorage.setItem('estudio-v3', JSON.stringify(o));
  } catch {}
}
function load() {
  let o = null; try { o = JSON.parse(localStorage.getItem('estudio-v3') || 'null'); } catch {}
  if (!o) return null;
  for (const f of FIELDS) if (o[f] !== undefined && $(f)) $(f).value = o[f];
  // v86: a música passou a ficar em -30 dB por padrão (projetos salvos com o padrão antigo, -20, descem uma vez)
  try { if (localStorage.getItem('estudio-mus30') !== '1') { if (String(o.musVol) === '-20') $('musVol').value = '-30'; localStorage.setItem('estudio-mus30', '1'); } } catch {}
  if (!o.migr31) $('ritmo').value = 'auto'; // versão 31: corte por palavra, no ritmo medido nos 22 criativos (pelo tipo de peça)
  $('tirarPausas').checked = o.migr36 && o.migr91 ? o.tirarPausas !== false : true;
  if (!o.migr91) { try { localStorage.removeItem(GER_K); } catch {} } $('compactar').checked = $('tirarPausas').checked; if (!o.migr40) { $('pausaMin').value = 150; $('respiro').value = 80; }
  $('cta').checked = o.cta !== false; if (o.descOn !== undefined) $('descOn').checked = !!o.descOn; descTxt(); $('moldura').checked = !!o.moldura; $('selosMov').checked = !!o.selosMov; $('autoTag').checked = o.autoTag !== false; $('usarQwen').checked = !!o.usarQwen; S.roteiros = Array.isArray(o.roteiros) ? o.roteiros : []; if (S.roteiros.length) { renderRoteiros(); $('rtBox').open = true; } S.rotExtras = Array.isArray(o.rotExtras) ? o.rotExtras : []; S.rotVozes = Array.isArray(o.rotVozes) ? o.rotVozes : []; S.gSexo = o.gSexo || 'F'; segSet('gSexo', S.gSexo); renderRotExtras(); $('pedacos').checked = !!o.pedacos;
  (o.manual || []).forEach(m => manual.add(m));
  S.lastGen = o.lastGen || null;
  if (o.fadeTakes !== undefined) $('fadeTakes').checked = o.migr75 ? !!o.fadeTakes : true; // v75: o fade volta ligado para todos
  if (o.tratarVoz !== undefined) $('tratarVoz').checked = !!o.tratarVoz;
  if (o.brinde && S.brinde) { S.brinde.tem = !!o.brinde.tem; S.brinde.nome = o.brinde.nome || ''; S.brinde.itens = Array.isArray(o.brinde.itens) && o.brinde.itens.length ? o.brinde.itens.map(i => ({ id: String(i.id || ''), nome: String(i.nome || '') })).filter(i => i.id) : itensDoNome(o.brinde.nome).map((nome, i) => ({ id: 'b' + (i + 1), nome })); S.brinde.modo = o.brinde.modo === 'manual' ? 'manual' : 'auto'; S.brinde.frase = o.brinde.frase || ''; segSet('temBrinde', S.brinde.tem ? 'sim' : 'nao'); segSet('brindeOnde', S.brinde.modo); $('brindeFrase').value = S.brinde.frase; try { brindeUi(); } catch {} }
  if (o.legModo === 'colar') { $('blocos').value = o.blocosColados || ''; }
  return o;
}
document.addEventListener('input', e => { if (e.target.matches('input,textarea,select')) save(); });
const NOME_PERFIL = { calcado: 'calçado', intima: 'roupa íntima', roupa: 'roupa', acessorio: 'acessório', casa: 'para casa', outro: 'produto' };
// v96: o produto sai da própria narração ("as calças Aurora…" → Calça Aurora): o campo Produto nem aparece na tela
const falaTexto = () => S.transcript || (S.blocks || []).map(b => b.text).join(' ') || '';
let _lido = { t: null, r: { tipo: '', nome: '', completo: '' } };
function produtoLido() { const t = falaTexto(); if (t !== _lido.t) { let r = { tipo: '', nome: '', completo: '' }; try { r = produtoDaFala(t); } catch (e) { console.warn('produto da fala', e); } _lido = { t, r }; } return _lido.r; }
function updateProj() {
  const p = $('produto').value.trim() || produtoLido().completo || (S.narrOrigem && !/^\d+ arquivos$|^montagem/.test(S.narrOrigem) ? S.narrOrigem.replace(/\.[a-z0-9]+$/i, '') : 'Novo criativo');
  const tem = S.transcript || $('produto').value.trim();
  $('projLine').innerHTML = `<b>${esc(p)}</b>${tem ? ` <span class="t2" title="O que cada fala pede na imagem segue o tipo do produto">${esc(NOME_PERFIL[PRODUTO.perfil] || '')}</span>` : ''}`;
}
$('produto').addEventListener('input', () => { updateProj(); try { produtoAtual(); } catch {} });

// ---------- downloads ----------
let _dl;
async function downloads() { if (_dl !== undefined) return _dl; try { _dl = window.claude ? await window.claude.use('downloads') : null; } catch { _dl = null; } return _dl; }
async function saveFile(filename, data, stId) {
  const d = await downloads();
  if (d) {
    try { await d.save({ filename, data }); status(stId, `${filename} salvo.`, 'ok'); toast(`${filename} salvo.`, 'ok'); return; }
    catch (e) { status(stId, e.code === 'declined' ? 'Download cancelado.' : `Não deu pra salvar (${e.code || e.message}).`, 'err'); return; }
  }
  if (window.claude) { status(stId, 'Este visualizador não permite baixar arquivos. Abra o app no Claude pelo computador.', 'err'); return; }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000); // vídeo grande: solta a memória depois que o download começou
  status(stId, `${filename} baixado.`, 'ok');
}
const slug = () => (($('produto').value || 'criativo') + ' ' + S.versao).trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');

// ---------- público e versão ----------
function marcarPessoaOposta() { // depende do público escolhido na edição
  for (const v of S.videos) for (const s of v.shots) {
    if (!s.genero) continue;
    s.problemas = (s.problemas || []).filter(p => p !== 'pessoa_oposta'); if (!DE_VESTIR()) continue; // num produto para casa, quem aparece não importa
    if ((S.publico === 'M' && s.genero === 'homem') || (S.publico === 'H' && s.genero === 'mulher')) s.problemas.push('pessoa_oposta');
  }
}
function publicoAuto() {
  const tx = ' ' + (S.transcript || S.blocks.map(b => b.text).join(' ') || $('roteiro').value || '').toLowerCase() + ' ';
  const f = (tx.match(/\b(mulher(es)?|feminin[ao]s?|garotas?|meninas?|moças?|amiga|linda|maravilhosa|cropped|vestidos?|saias?|blusas?|biquínis?)\b/g) || []).length;
  const m = (tx.match(/\b(homens?|masculin[ao]s?|mano|parceiro|irmão|brother|cuecas?|patrão|bonitão)\b/g) || []).length;
  if (f !== m) return f > m ? 'M' : 'H';
  let h = 0, w = 0; for (const v of S.videos) for (const x of v.shots) { if (x.genero === 'homem') h++; else if (x.genero === 'mulher') w++; }
  return h > w * 1.5 ? 'H' : 'M';
}
function aplicarPublicoAuto() { if (S.publicoManual) return; const v = publicoAuto(); if (v !== S.publico) setPublico(v); } // quem escolheu à mão manda
function setPublico(v, user) {
  S.publico = v; segSet('publico', v); document.documentElement.classList.toggle('masc', v === 'H');
  marcarPessoaOposta(); if (S.videos.length) renderVideos();
  if (!manual.has('paleta')) segSet('paleta', v === 'H' ? 'verde' : 'rosa');
  vozesDoProduto(); updateProj();
  if (user && S.blocks.length && S.slots.length && !S.prontos.length && !pipeRunning) { // refaz o encaixe para o público novo
    S.publicoMudouEm = Date.now();
    if (!S.plan.some(p => p && p.fonte === 'manual')) { S.plan = []; S.slots = []; renderBoard(); }
    toast(S.fila.length ? 'Público mudou: refazendo o encaixe dos takes de cada áudio.' : S.plan.length ? 'Público mudou: você trocou takes à mão, então refaça a seleção (Seleção dos takes).' : 'Público mudou: refazendo o encaixe dos takes.', '');
    encaixarAuto();
  }
  drawWave(); schedulePreview();
  segSet('publicoVis', v); try { renderVisuais(); vmPublicoMudou(); } catch {} // (no começo, as variações ainda não existem)
}
segInit('publico', (v, user) => setPublico(v, user));
try { $('guia').hidden = !!localStorage.getItem('estudio-guia-ok'); } catch { $('guia').hidden = false; }
$('guiaOk').addEventListener('click', () => { $('guia').hidden = true; try { localStorage.setItem('estudio-guia-ok', '1'); } catch {} $('btnAtalhos').focus(); toast('O passo a passo fica em "Como usar", no topo.', ''); });
segInit('publicoNarr', (v, user) => { if (user) S.publicoManual = true; setPublico(v, user); save(); });
// produto masculino = só vozes masculinas (Gemini, ElevenLabs, VoxCPM, roteiros extras e variações); feminino = só femininas
function vozesDoProduto() {
  const h = S.publico === 'H', sx = h ? 'M' : 'F', gen = h ? 'male' : 'female';
  S.gSexo = sx; segSet('gSexo', sx); segSet('publicoNarr', S.publico);
  $('pubNarrNota').textContent = `Só vozes ${h ? 'masculinas' : 'femininas'} na geração dos áudios.`;
  if ($('vmSexoNota')) $('vmSexoNota').textContent = `(só ${h ? 'masculinas' : 'femininas'}: o produto é ${h ? 'masculino' : 'feminino'})`;
  // vozes do outro sexo saem: as buscadas no ElevenLabs para o outro público e as dos roteiros extras
  if (extraGenero && extraGenero !== gen) { extraVoices = []; extraGenero = ''; vozesBuscadas = false; }
  S.rotVozes = (S.rotVozes || []).map((id, k) => gem.VOZES.some(x => x.id === id && x.sexo === sx) ? id : '');
  fillVoices(); if (typeof fillGVoz === 'function') fillGVoz();
  if (S.rotVozes.some(x => !x) && (S.rotExtras || []).length) distribuirVozes();
  // VoxCPM (criar voz): a descrição de exemplo acompanha o produto; a padrão do outro sexo é trocada
  const vc = $('voxCtrl'); if (vc) { vc.placeholder = vc.dataset[h ? 'phM' : 'phF'] || vc.placeholder; if (vc.value.trim() === VOX_DESC[h ? 'F' : 'M']) vc.value = VOX_DESC[sx]; }
  carregarVozesSePrecisar().catch(() => {});
}
const VOX_DESC = { F: 'mulher jovem, voz animada e clara, fala rápido com entusiasmo de vendedora', M: 'homem adulto, voz grave e firme, fala rápido com energia de vendedor' };
segInit('publicoVis', (v, user) => { if (user) S.publicoManual = true; setPublico(v, user); });
function setVersao(v) {
  S.versao = v; segSet('versaoSeg', v);
  try { if (S.brinde) aplicarBrinde(); } catch {} // a posição do brinde do modelo vale para os outros criativos
  if (!manual.has('legenda')) segSet('legenda', (+String(v).slice(1) || 1) % 2 === 0 ? 'caixa_alta' : 'mov');
  updateProj(); schedulePreview();
}
segInit('versaoSeg', v => setVersao(v));
segInit('legenda', v => { manual.add('legenda'); segSet('legendaSync', v); schedulePreview(); save(); });
segInit('legendaSync', v => { manual.add('legenda'); segSet('legenda', v); schedulePreview(); save(); });
segInit('paleta', () => { manual.add('paleta'); schedulePreview(); save(); });
segInit('enquadrar', () => { schedulePreview(); save(); });
// v101: escrita queimada no vídeo bruto (legenda chinesa, letreiro): apagar com a IA (padrão) ou não mexer
const tirarLegAplicar = () => { try { localStorage.setItem('estudio-escrita', segVal('tirarLeg') === 'nada' ? 'nada' : 'ia'); for (const k of ['estudio-legenda-bruta', 'estudio-legenda-cor']) localStorage.removeItem(k); } catch {} mudouTratarTexto(); };
segInit('ritmoFala', () => { if (S.narrFiles) status('stNarr', 'Ritmo trocado. Toque em Aplicar para refazer esta narração; as próximas já entram assim.'); });
segInit('tirarLeg', () => { tirarLegAplicar(); for (const v of S.videos) { marcarTextos(v); if (tratarTexto() && v.file && !Array.isArray(v.textos) && !v.lendoTextos) { v.lendoTextos = true; esperarTextos(v, procurarEscrita(v.file, v.shots).finally(() => { v.lendoTextos = false; })); } } renderVideos(); schedulePreview(); save(); });
let avisouIA = false;
ouvirApagador(e => {
  const el = $('pvEscrita'); if (el) { el.hidden = !e.fazendo; el.textContent = e.baixando ? `Baixando a IA que apaga a escrita (só na primeira vez) · ${Math.round(e.baixando * 100)}%` : 'Apagando a escrita dos vídeos…'; }
  if (e.semIA && !avisouIA) { avisouIA = true; toast('Não consegui baixar a IA que apaga a escrita (precisa de internet na primeira vez). Vou tirar a escrita pelo enquadramento.', 'warn'); }
});

// ---------- 1) narração ----------
let narrTab = 'up';
function setTab(t) {
  narrTab = t;
  if (PASSOS && PASSOS.simples()) return; // no passo a passo as caixas ficam onde ele as pôs
  $('tabGen').setAttribute('aria-selected', t === 'gen'); $('tabUp').setAttribute('aria-selected', t === 'up');
  $('pGen').hidden = t !== 'gen'; $('pUp').hidden = t !== 'up';
  $(t === 'gen' ? 'vidSlotGen' : 'vidSlotUp').appendChild($('vidBox1')); // a caixa dos vídeos acompanha a aba (ao lado do áudio, ou embaixo do gerar)
  save();
}
$('tabGen').addEventListener('click', () => setTab('gen')); $('tabUp').addEventListener('click', () => setTab('up'));
$('tabGen').parentElement.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = narrTab === 'gen' ? 'up' : 'gen'; setTab(n); $(n === 'gen' ? 'tabGen' : 'tabUp').focus(); } });
$('modelo').innerHTML = el.MODELOS.map(m => `<option value="${m.id}">${esc(m.nome)}</option>`).join('');
let extraVoices = [], extraGenero = '';
function fillVoices(keep) {
  const def = el.VOZES_PADRAO[S.publico], other = el.VOZES_PADRAO[S.publico === 'H' ? 'M' : 'H'], gen = S.publico === 'H' ? 'male' : 'female';
  const list = [def, ...extraVoices.filter(v => v.voice_id !== def.voice_id && v.voice_id !== other.voice_id && (!v.gender || v.gender === gen))];
  const cur = keep || $('voz').value;
  $('voz').innerHTML = list.map((v, i) => `<option value="${esc(v.voice_id)}">${esc(v.name)}${i === 0 ? ' (padrão)' : ''}</option>`).join('');
  $('voz').value = keep && list.some(v => v.voice_id === cur) ? cur : def.voice_id;
}
function rotStats() {
  const t = $('roteiro').value; const words = (t.match(/\S+/g) || []).length;
  $('rotStats').innerHTML = words ? `<span><b>${words}</b> palavras</span><span>≈ <b>${num(words / (ritmoRef() ? 3.5 : 2.75), 0)} s</b> de fala</span>${S.motorVoz === 'eleven' ? `<span>≈ <b>${el.estimateCredits(t)}</b> créditos</span>` : ''}` : '';
}
$('roteiro').addEventListener('input', rotStats);
// o botão só aparece se a busca automática falhar (para tentar de novo)
$('btnVozes').addEventListener('click', () => { vozesBuscadas = false; carregarVozesSePrecisar().catch(() => {}); });
$('voz').addEventListener('change', save);
$('velocidade').addEventListener('input', () => $('velVal').textContent = num(+$('velocidade').value) + '×');
$('atropeloFr').addEventListener('input', () => $('atropeloVal').textContent = $('atropeloFr').value + ' ms');
$('musVol').addEventListener('input', () => { $('musVolVal').textContent = $('musVol').value + ' dB'; schedulePreview(); });

// ---------- motor de voz: Gemini TTS (padrão no site) ou ElevenLabs ----------
let geminiOk = false, elevenOk = false;
$('gModelo').innerHTML = gem.MODELOS.map(m => `<option value="${m.id}">${esc(m.nome)}</option>`).join('');
// vozes femininas, masculinas ou todas (a voz já escolhida continua na lista mesmo fora do filtro)
function vozesOpcoes(sel) {
  const sx = S.gSexo || 'F', def = gem.VOZ_PADRAO[S.publico] || 'Fenrir';
  return gem.VOZES.filter(v => sx === 'T' || v.sexo === sx || v.id === sel).map(v => `<option value="${v.id}"${v.id === sel ? ' selected' : ''}>${v.id} · ${esc(v.desc)}${v.id === def ? ' (padrão)' : ''}</option>`).join('');
}
function vozPadraoDoFiltro() { const sx = S.gSexo || 'F'; return sx === 'M' ? 'Fenrir' : sx === 'F' ? 'Laomedeia' : (gem.VOZ_PADRAO[S.publico] || 'Laomedeia'); }
function fillGVoz(keep) {
  const ok = keep && gem.VOZES.some(v => v.id === keep && (S.gSexo === 'T' || v.sexo === (S.gSexo || 'F'))) ? keep : ($('gVoz').value && gem.VOZES.some(v => v.id === $('gVoz').value && (S.gSexo === 'T' || v.sexo === (S.gSexo || 'F'))) ? $('gVoz').value : vozPadraoDoFiltro());
  $('gVoz').innerHTML = vozesOpcoes(ok); $('gVoz').value = ok;
  if (typeof renderRotExtras === 'function' && $('rotExtras')) renderRotExtras();
}
segInit('gSexo', v => { S.gSexo = v; segSet('gSexo', v); fillGVoz(); save(); });
fillGVoz();
$('gEstilo').value = gem.ESTILO_PADRAO;
$('gEstiloPadrao').addEventListener('click', () => { $('gEstilo').value = gem.ESTILO_PADRAO; save(); });
['gVoz', 'gModelo', 'gEstilo'].forEach(id => $(id).addEventListener('change', save));
function genEstado() {
  const m = S.motorVoz || 'gemini', ok = m === 'gemini' ? geminiOk : m === 'vox' ? !!voxOnde : elevenOk;
  $('genGemini').hidden = m !== 'gemini'; $('genEleven').hidden = m !== 'eleven'; $('genVox').hidden = m !== 'vox'; $('btnVozes').hidden = m !== 'eleven' || !vozesFalhou;
  if (m === 'vox') voxUi();
  if (m !== 'eleven') $('btnGenLast').hidden = true; else $('btnGenLast').hidden = !(S.lastGen && S.lastGen.flow_id);
  $('btnGen').disabled = !ok || genBusy; $('btnSerie').disabled = !ok || genBusy || pipeRunning; $('btnVozes').disabled = !elevenOk;
  const web = !!window.__estudioWeb;
  $('genNote').textContent = m === 'vox' ? (voxOnde ? `VoxCPM2 (código aberto) ${voxOnde === 'local' ? 'rodando no seu Mac' : 'no seu servidor'}: clona a voz do áudio enviado em 48 kHz, sem créditos.` : 'VoxCPM2: clona a sua voz ou cria uma nova, de graça, num servidor seu. Abra o app do Mac ou configure VOXCPM_URL no site.')
    : m === 'gemini'
    ? (geminiOk ? 'Gemini TTS do Google com a persona "The Game Show Host" (vibrante e teatral), em português do Brasil. Usa a sua chave do Gemini (cobrada pelo Google).'
      : web ? 'Para gerar a voz com o Gemini, coloque a chave GEMINI_API_KEY nas variáveis do projeto na Vercel e publique de novo.' : 'O Gemini TTS funciona no site (Vercel). Aqui no Claude, use o ElevenLabs ou envie o áudio pronto.')
    : (elevenOk ? 'Gasta créditos da sua conta ElevenLabs (cerca de 1 por caractere).' + (web ? '' : ' Na primeira vez o Claude pede permissão para usar o conector.')
      : web ? 'Para gerar a voz com o ElevenLabs neste site, coloque a chave ELEVENLABS_API_KEY nas variáveis do projeto na Vercel.' : 'O ElevenLabs não está conectado na sua conta do Claude.');
  rotStats();
  if (m === 'eleven') carregarVozesSePrecisar().catch(() => {}); // as vozes em português da conta entram sozinhas
}
function setMotor(v) { S.motorVoz = v === 'eleven' ? 'eleven' : v === 'vox' ? 'vox' : 'gemini'; segSet('motorVoz', S.motorVoz); genEstado(); if ($('rotExtras')) renderRotExtras(); }
// ---------- VoxCPM: clonar a voz enviada / criar uma voz ----------
let voxOnde = ''; // 'local' (app do Mac), 'site' ou ''
S.voxRef = null; // { samples, sampleRate, nome } — o áudio cuja voz é clonada
segInit('voxModo', () => voxUi());
$('voxCfg').addEventListener('input', () => { $('voxCfgTxt').textContent = (+$('voxCfg').value).toFixed(1).replace('.', ','); });
dropZone('dropVoxRef', $('voxRefFile'), async files => {
  const f = files.find(x => /^audio\//.test(x.type) || EXT_AUD.test(x.name)); if (!f) { toast('Solte um áudio.', 'err'); return; }
  try { const ab = await decodeFile(f); let x = toMono(ab); S.voxRef = { samples: x, sampleRate: ab.sampleRate, nome: f.name }; $('voxRefTxt').textContent = `${f.name} · ${num(x.length / ab.sampleRate, 1)} s · trocar`; $('dropVoxRef').classList.add('has'); voxUi(); }
  catch (e) { toast('Não consegui ler o áudio: ' + e.message, 'err'); }
});
function voxReferencia() { // a referência: o áudio solto aqui ou a narração enviada (não gerada)
  if (S.voxRef) return S.voxRef;
  if (S.narration && !S.narrGerada) {
    // a referência vai cortada em 25 s; o texto dela (modo fiel) é só o que cabe nesses 25 s
    const LIM = 25, ws = (S.words || []).filter(w => w && w.end != null && w.end <= LIM);
    const transcript = ws.length ? ws.map(w => w.word || w.w || '').join(' ').replace(/\s+/g, ' ').trim() : (S.narration.duration <= LIM ? S.transcript || '' : '');
    return { samples: S.narration.samples, sampleRate: S.narration.sampleRate, nome: S.narrOrigem || 'narração enviada', transcript, maxS: LIM };
  }
  return null;
}
function voxUi() {
  const modo = segVal('voxModo'), ref = voxReferencia();
  $('voxCtrlBox').hidden = modo === 'fiel'; $('voxRefBox').hidden = false;
  $('voxRefTxt').textContent = S.voxRef ? `${S.voxRef.nome} · ${num(S.voxRef.samples.length / S.voxRef.sampleRate, 1)} s · trocar` : ref ? `Vou clonar a voz de "${ref.nome}" (${num(ref.samples.length / ref.sampleRate, 0)} s). Solte outro áudio para trocar.` : 'Usa o áudio da Narração enviada, ou solte outro aqui';
  $('voxNota').textContent = !voxOnde ? 'O VoxCPM precisa de um servidor: abra o app do Mac (ele sobe o servidor local) ou coloque VOXCPM_URL no site.'
    : modo === 'criar' ? `VoxCPM ${voxOnde === 'local' ? 'no seu Mac' : 'no servidor'}: descreva a voz (sexo, idade, tom, emoção, ritmo). Sem áudio de referência, ele cria uma voz nova. Com referência + descrição, clona o timbre e muda o jeito de falar.`
    : modo === 'fiel' ? `VoxCPM ${voxOnde === 'local' ? 'no seu Mac' : 'no servidor'}: clona cada detalhe da voz usando o áudio e o que ele diz (a transcrição). ${ref && ref.transcript ? 'A transcrição da narração já existe.' : 'A referência é transcrita pelo próprio servidor.'}`
    : `VoxCPM ${voxOnde === 'local' ? 'no seu Mac' : 'no servidor'}: clona o timbre da referência; a descrição (opcional) muda emoção e ritmo. Não gasta créditos.`;
}
async function voxGerar(texto, onStep) {
  const modo = segVal('voxModo'), ref = modo === 'criar' ? (S.voxRef || null) : voxReferencia();
  if (modo !== 'criar' && !ref) throw new Error('Envie o áudio de referência (ou a narração) para clonar a voz.');
  let promptText = '';
  if (modo === 'fiel' && ref) { promptText = ref.transcript || ''; if (!promptText) { onStep('Transcrevendo a referência no servidor…', 0.03); promptText = await vox.transcrever(ref).catch(() => ''); } }
  return vox.generate({ texto, ref, promptText, control: modo === 'fiel' ? '' : ($('voxCtrl').value.trim() || (modo === 'criar' ? VOX_DESC[S.publico === 'H' ? 'M' : 'F'] : '')), cfg: +$('voxCfg').value || 2 }, onStep);
}
segInit('motorVoz', v => { setMotor(v); save(); });

let genBusy = false;
// com muitos roteiros, se uma voz falhar, gerar de novo cria só as que faltaram (as prontas não gastam cota nem crédito outra vez)
const VOZ_PRONTA = new Map(); let vozFaltou = false;
async function umaVez(p, gerar) { const k = JSON.stringify(p); if (VOZ_PRONTA.has(k)) return VOZ_PRONTA.get(k); const r = await gerar(p); VOZ_PRONTA.set(k, r); return r; }
async function generateNarration() {
  const text = $('roteiro').value.trim();
  if (!text) { setTab('gen'); go('s1', true); toast('Escreva o roteiro para gerar a voz.', 'err'); throw new Error('sem roteiro'); }
  if (genBusy) throw new Error('já gerando');
  if (!vozFaltou) VOZ_PRONTA.clear(); vozFaltou = true;
  genBusy = true; $('btnGen').disabled = true; $('btnGenLast').disabled = true; stepState('s1', 'work');
  serieCards(1 + rotExtrasTexto().length); etapa(0, 'voz', 'work');
  if (S.motorVoz === 'vox') {
    try {
      const extras = rotExtrasTexto(), tot = 1 + extras.length;
      const r = await voxGerar(text, (m, f) => { status('stNarr', (extras.length ? 'C1: ' : '') + m); prog('pNarr', f * 0.9 / tot); });
      const outros = [], erros = [];
      etapa(0, 'voz', 'done'); S.vozId = 'vox:ref'; S.vozNome = 'Voz clonada (VoxCPM)';
      for (let k = 0; k < extras.length; k++) { etapa(k + 1, 'voz', 'work'); try { const rk = await voxGerar(extras[k], (m, f) => { status('stNarr', `C${k + 2}: ` + m); prog('pNarr', (k + 1 + f) * 0.9 / tot); });
          outros.push({ files: [new File([rk.bytes], `narracao_c${k + 2}_voxcpm.${rk.ext}`, { type: rk.type })], nome: `Roteiro ${k + 2} · VoxCPM`, roteiro: extras[k], gerada: true, vozId: 'vox:ref', voz: 'Voz clonada (VoxCPM)' }); etapa(k + 1, 'voz', 'done'); } catch (e) { erros.push(`C${k + 2}: ${vox.errorText(e)}`); etapa(k + 1, 'voz', 'err'); } }
      reiniciarCriativos(); setFila(outros);
      await useNarrationFiles([new File([r.bytes], `narracao_voxcpm.${r.ext}`, { type: r.type })], `VoxCPM · voz clonada`, true);
      vozFaltou = erros.length > 0; if (erros.length) status('stNarr2', 'Nem todas as vozes saíram. ' + erros.join(' '), 'warn');
    } catch (e) { stepState('s1', 'err'); status('stNarr', vox.errorText(e), 'err'); prog('pNarr', 0); throw e; }
    finally { genBusy = false; genEstado(); }
    return;
  }
  if ((S.motorVoz || 'gemini') === 'gemini') {
    try {
      const voz = $('gVoz').value;
      const cfg = { voz, modelo: $('gModelo').value, estilo: $('gEstilo').value, tag: $('gTag').value };
      const extras = rotExtrasTexto(), tot = 1 + extras.length;
      const r = await umaVez({ texto: text, ...cfg }, p => gem.generate(p, (m, f) => { status('stNarr', (extras.length ? 'C1: ' : '') + m); prog('pNarr', f * 0.9 / tot); }));
      const outros = [], erros = [];
      const vozesX = rotExtrasVozes();
      etapa(0, 'voz', 'done'); S.vozId = 'gemini:' + voz; S.vozNome = voz;
      for (let k = 0; k < extras.length; k++) { const vk = vozesX[k] || voz; etapa(k + 1, 'voz', 'work'); try { const rk = await umaVez({ texto: extras[k], ...cfg, voz: vk }, p => gem.generate(p, (m, f) => { status('stNarr', `C${k + 2} (${vk}): ` + m); prog('pNarr', (k + 1 + f) * 0.9 / tot); }));
          outros.push({ files: [new File([rk.bytes], `narracao_c${k + 2}_gemini_${vk}.wav`, { type: rk.type })], nome: `Roteiro ${k + 2} · Gemini ${vk}`, roteiro: extras[k], gerada: true, vozId: 'gemini:' + vk, voz: vk }); etapa(k + 1, 'voz', 'done'); } catch (e) { erros.push(`C${k + 2}: ${gem.errorText(e)}`); etapa(k + 1, 'voz', 'err'); } }
      reiniciarCriativos(); setFila(outros);
      await useNarrationFiles([new File([r.bytes], `narracao_gemini_${voz}.wav`, { type: r.type })], `Gemini TTS · ${voz}`, true);
      vozFaltou = erros.length > 0; if (erros.length) status('stNarr2', 'Nem todas as vozes saíram. ' + erros.join(' ') + ' Clique em "Gerar narração" de novo para tentar.', 'warn');
    } catch (e) { stepState('s1', 'err'); status('stNarr', gem.errorText(e), 'err'); prog('pNarr', 0); throw e; }
    finally { genBusy = false; genEstado(); }
    return;
  }
  try {
    const r = await umaVez({ text, voice_id: $('voz').value, model_id: $('modelo').value }, p => el.generate(p, (m, f) => { status('stNarr', m); prog('pNarr', f * 0.9); }));
    S.lastGen = { flow_id: r.flow_id, generation_id: r.generation_id, voz: $('voz').selectedOptions[0]?.textContent.replace(' (padrão)', '') || '', quando: Date.now() }; save();
    $('btnGenLast').hidden = !r.flow_id;
    const extras = rotExtrasTexto(), outros = [], erros = [], vozesX = rotExtrasVozesEl(), nomeV = id => (vozesElLista().find(v => v.voice_id === id) || {}).name || id;
    etapa(0, 'voz', 'done'); S.vozId = $('voz').value; S.vozNome = nomeV(S.vozId);
    for (let k = 0; k < extras.length; k++) { const vk = vozesX[k] || $('voz').value; etapa(k + 1, 'voz', 'work'); try { const rk = await umaVez({ text: extras[k], voice_id: vk, model_id: $('modelo').value }, p => el.generate(p, (m, f) => { status('stNarr', `C${k + 2} (${nomeV(vk)}): ` + m); prog('pNarr', 0.5 + (k + f) * 0.4 / extras.length); }));
        outros.push({ files: [new File([rk.bytes], `narracao_c${k + 2}_elevenlabs.${rk.ext}`, { type: rk.type })], nome: `Roteiro ${k + 2} · ElevenLabs · ${nomeV(vk)}`, roteiro: extras[k], gerada: true, vozId: vk, voz: nomeV(vk) }); etapa(k + 1, 'voz', 'done'); } catch (e) { erros.push(`C${k + 2}: ${el.errorText(e)}`); etapa(k + 1, 'voz', 'err'); } }
    reiniciarCriativos(); setFila(outros);
    await useNarrationFiles([new File([r.bytes], `narracao_elevenlabs.${r.ext}`, { type: r.type })], `ElevenLabs · ${S.lastGen.voz}${r.credits ? ` · ${r.credits} créditos` : ''}`, true);
    vozFaltou = erros.length > 0; if (erros.length) status('stNarr2', 'Nem todas as vozes saíram. ' + erros.join(' '), 'warn');
  } catch (e) { stepState('s1', 'err'); status('stNarr', el.errorText(e), 'err'); prog('pNarr', 0); throw e; }
  finally { genBusy = false; $('btnGen').disabled = false; $('btnGenLast').disabled = false; }
}
$('btnGen').addEventListener('click', () => generateNarration().catch(() => {}));
// ---------- roteiros em várias versões (Gemini) ----------
function palavras(t) { return (String(t).match(/\S+/g) || []).length; }
function renderRoteiros() {
  const L = S.roteiros || []; const box = $('rtLista');
  box.innerHTML = L.map((r, i) => `<div class="rt-card" data-i="${i}"><div class="rt-top"><b>${i + 1}. ${esc(r.angulo || 'Versão ' + (i + 1))}</b><span class="mute sm" data-st></span></div>
    <textarea class="rt-txt" aria-label="Roteiro ${i + 1}">${esc(r.texto)}</textarea>
    <div class="row mt4"><button class="btn sm" type="button" data-usar>Usar este roteiro em um criativo</button></div></div>`).join('');
  box.querySelectorAll('.rt-card').forEach(c => { const i = +c.dataset.i, ta = c.querySelector('textarea'); const st = () => { c.querySelector('[data-st]').textContent = `${palavras(ta.value)} palavras · cerca de ${num(palavras(ta.value) / 3.45, 0)} s`; }; st();
    ta.addEventListener('input', () => { L[i].texto = ta.value; st(); save(); }); });
}
// os roteiros dos outros criativos (o 1º é o campo "Roteiro 1")
function rotExtrasTexto() { return (S.rotExtras || []).map(t => String(t || '').trim()).filter(Boolean); }
function rotExtrasVozes() { return (S.rotExtras || []).map((t, k) => [String(t || '').trim(), (S.rotVozes || [])[k]]).filter(x => x[0]).map(x => x[1]); } // na mesma ordem do rotExtrasTexto
// cada roteiro com uma voz diferente: Gemini (vozes do sexo escolhido, em sequência) e ElevenLabs (vozes da conta
// do público, em sequência; repete só se acabarem). A pessoa pode trocar a voz de cada roteiro.
function vozesElLista() { return [...$('voz').options].map(o => ({ voice_id: o.value, name: o.textContent.replace(' (padrão)', '') })); }
function vozElDistinta(k) { // k = índice do roteiro extra (C2 = 0)
  const L = vozesElLista(); if (!L.length) return '';
  const c1 = $('voz').value, outras = L.filter(v => v.voice_id !== c1 && v.voice_id !== el.VOZES_PADRAO[S.publico === 'H' ? 'M' : 'H'].voice_id);
  return outras.length ? outras[k % outras.length].voice_id : c1;
}
function vozGemDistinta(k) {
  const sx = S.gSexo || 'F', c1 = $('gVoz').value || vozPadraoDoFiltro();
  const outras = gem.VOZES.filter(v => (sx === 'T' || v.sexo === sx) && v.id !== c1);
  return outras.length ? outras[k % outras.length].id : c1;
}
function distribuirVozes() { // uma voz diferente por roteiro (automático; a pessoa pode mudar depois)
  const L = S.rotExtras || []; S.rotVozes = []; S.rotVozesEl = [];
  L.forEach((t, k) => { S.rotVozes[k] = vozGemDistinta(k); S.rotVozesEl[k] = vozElDistinta(k); });
  S.vozesAuto = true; renderRotExtras(); save();
}
function renderRotExtras() {
  const box = $('rotExtras'); const L = S.rotExtras || [];
  S.rotVozes = S.rotVozes || []; S.rotVozesEl = S.rotVozesEl || [];
  const EL = vozesElLista(), elv = S.motorVoz === 'eleven';
  box.innerHTML = L.map((t, k) => { const vz = S.rotVozes[k] && gem.VOZES.some(v => v.id === S.rotVozes[k]) ? S.rotVozes[k] : vozGemDistinta(k); S.rotVozes[k] = vz;
    const ve = S.rotVozesEl[k] && EL.some(v => v.voice_id === S.rotVozesEl[k]) ? S.rotVozesEl[k] : vozElDistinta(k); S.rotVozesEl[k] = ve;
    return `<div class="rot-x" data-k="${k}"><div class="rt-top"><label for="rotX${k}">Roteiro ${k + 2} <span class="mute">(criativo C${k + 2})</span></label><button class="btn sm" type="button" data-tira aria-label="Tirar o roteiro ${k + 2}">Tirar</button></div><textarea id="rotX${k}" class="short">${esc(t)}</textarea>
      <div class="rot-voz"${elv ? ' hidden' : ''}><label for="rotV${k}">Voz do roteiro ${k + 2}</label><select id="rotV${k}" data-voz>${vozesOpcoes(vz)}</select></div>
      <div class="rot-voz"${elv ? '' : ' hidden'}><label for="rotE${k}">Voz do roteiro ${k + 2} (ElevenLabs)</label><select id="rotE${k}" data-voz-el>${EL.map(v => `<option value="${esc(v.voice_id)}"${v.voice_id === ve ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div></div>`; }).join('');
  box.querySelectorAll('.rot-x').forEach(d => { const k = +d.dataset.k; d.querySelector('textarea').addEventListener('input', e => { S.rotExtras[k] = e.target.value; save(); });
    d.querySelector('[data-voz]').addEventListener('change', e => { S.rotVozes[k] = e.target.value; S.vozesAuto = false; save(); renderRotExtras(); });
    d.querySelector('[data-voz-el]').addEventListener('change', e => { S.rotVozesEl[k] = e.target.value; S.vozesAuto = false; save(); renderRotExtras(); }); });
  const nv = new Set(L.map((t, k) => elv ? S.rotVozesEl[k] : S.rotVozes[k]).concat([elv ? $('voz').value : $('gVoz').value]));
  box.classList.toggle('muitos', L.length > 3); $('btnRotLimpa').hidden = !L.length;
  $('vozesNota').hidden = !L.length; $('vozesNota').textContent = L.length ? `${L.length + 1} roteiros · ${nv.size} voz${nv.size > 1 ? 'es' : ''} diferente${nv.size > 1 ? 's' : ''}${nv.size < L.length + 1 ? elv ? ' (faltam vozes: clique em "Mais vozes em português" ou troque à mão)' : S.motorVoz === 'vox' ? '' : ' (o Gemini não tem mais vozes; as últimas repetem)' : ', uma em cada'}.` : '';
}
function rotExtrasVozesEl() { return (S.rotExtras || []).map((t, k) => [String(t || '').trim(), (S.rotVozesEl || [])[k]]).filter(x => x[0]).map(x => x[1]); }
function porRoteiro(texto) { // no primeiro lugar vago: Roteiro 1, depois um novo
  if (!$('roteiro').value.trim()) { $('roteiro').value = texto; rotStats(); } else { (S.rotExtras = S.rotExtras || []).push(texto); renderRotExtras(); }
  save();
}
$('rotExtras').addEventListener('click', e => { const b = e.target.closest('[data-tira]'); if (!b) return; const k = +b.closest('.rot-x').dataset.k; S.rotExtras.splice(k, 1); (S.rotVozes || []).splice(k, 1); (S.rotVozesEl || []).splice(k, 1); renderRotExtras(); save(); });
// ---------- v103: vários roteiros colados de uma vez (js/separar.js acha onde cada um começa) ----------
let rotAntes = null; // para o Desfazer
const rotEstado = () => ({ um: $('roteiro').value, extras: [...(S.rotExtras || [])], vozes: [...(S.rotVozes || [])], vozesEl: [...(S.rotVozesEl || [])] });
function rotPor(L) { // L = todos os roteiros, na ordem
  $('roteiro').value = L[0] || ''; S.rotExtras = L.slice(1); if (S.vozesAuto !== false) distribuirVozes(); else renderRotExtras();
  $('roteiro').dispatchEvent(new Event('input')); save(); carregarVozesSePrecisar().catch(() => {});
}
function rotAviso(txt, desfaz = false) { const e = $('stColar'); e.hidden = !txt; e.querySelector('span').textContent = txt; $('btnRotDesfaz').hidden = !desfaz; }
$('btnRotDesfaz').addEventListener('click', () => { const a = rotAntes; if (!a) return; rotAntes = null; $('roteiro').value = a.um; S.rotExtras = a.extras; S.rotVozes = a.vozes; S.rotVozesEl = a.vozesEl; renderRotExtras(); $('roteiro').dispatchEvent(new Event('input')); save(); rotAviso(''); });
// texto = o que foi colado ou lido do arquivo; alvo = a caixa onde a pessoa colou (se ela está vazia ou toda marcada, o texto dela sai)
async function receberRoteiros(texto, { alvo = null, origem = '' } = {}) {
  const r = separarRoteiros(texto), novos = r.lista.map(x => x.texto); if (!novos.length) { rotAviso(`Não achei texto de roteiro${origem ? ` em ${origem}` : ''}.`); return 0; }
  const chave = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), caixas = [$('roteiro').value, ...(S.rotExtras || [])].map(t => String(t || '').trim());
  if (alvo != null) caixas[alvo] = ''; const tem = caixas.filter(Boolean), so = novos.filter(t => !tem.some(x => chave(x) === chave(t)));
  let L = novos, modo = 'trocar';
  if (tem.length) {
    const q = await ui.confirmar({ titulo: `Achei ${novos.length} roteiro${novos.length > 1 ? 's' : ''}`, texto: `Já ${tem.length > 1 ? `existem ${tem.length} roteiros` : 'existe 1 roteiro'} aqui. Quer trocar pelos novos ou ficar com todos?`, ok: 'Trocar pelos novos', nao: 'Ficar com todos' });
    if (q === null) return 0; if (!q) { L = [...tem, ...so]; modo = 'somar'; }
  }
  rotAntes = rotEstado(); if (modo === 'trocar') S.vozesAuto = true; rotPor(L);
  const n = L.length, rep = r.repetidos + (modo === 'somar' ? novos.length - so.length : 0);
  rotAviso(`${novos.length > 1 ? `Separei ${novos.length} roteiros${COMO[r.como] ? ` ${COMO[r.como]}` : ''}.` : 'Coloquei 1 roteiro.'}${rep ? ` ${rep} repetido${rep > 1 ? 's ficaram' : ' ficou'} de fora.` : ''} ${n > 1 ? `São ${n} criativos: C1 a C${n}.` : ''}`.trim(), true);
  if (narrTab !== 'gen') setTab('gen'); document.dispatchEvent(new CustomEvent('roteiros-prontos', { detail: n })); return novos.length;
}
async function receberArquivosRoteiro(files) {
  const T = []; for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }))) try { T.push(await lerArquivoDeRoteiro(f)); } catch (e) { toast(`Não consegui ler ${f.name}: ${e.message || e}`, 'err'); }
  if (!T.length) return; // um arquivo com vários roteiros, ou vários arquivos com um roteiro cada
  const L = T.length === 1 ? null : T.flatMap(t => separarRoteiros(t).lista.map(x => x.texto));
  await receberRoteiros(L ? JSON.stringify(L) : T[0], { origem: files.length === 1 ? files[0].name : `${files.length} arquivos` });
}
function aoColarRoteiro(e) {
  const ta = e.target.closest('#roteiro, #rotExtras textarea'); if (!ta) return; const cd = e.clipboardData; if (!cd) return;
  const arq = [...(cd.files || [])].filter(f => ARQ_ROT.test(f.name)); if (arq.length) { e.preventDefault(); receberArquivosRoteiro(arq); return; }
  const t = cd.getData('text/plain'), todo = !ta.value.trim() || (ta.selectionStart === 0 && ta.selectionEnd === ta.value.length); if (!t) return;
  const r = separarRoteiros(t), k = ta.id === 'roteiro' ? 0 : +ta.id.replace('rotX', '') + 1;
  if (r.lista.length > 1) { e.preventDefault(); receberRoteiros(t, { alvo: todo ? k : null }); return; }
  if (r.como === 'titulo' && r.lista.length === 1 && todo) { e.preventDefault(); ta.value = r.lista[0].texto; ta.dispatchEvent(new Event('input', { bubbles: true })); } // "ROTEIRO 1" não é fala
}
$('pGen').addEventListener('paste', aoColarRoteiro);
// digitou (ou o navegador colou por outro caminho): ao sair da caixa, confere se há mais de um
$('roteiro').addEventListener('change', () => { const r = separarRoteiros($('roteiro').value); if (r.lista.length > 1 && ['titulo', 'numero', 'separador', 'tabela'].includes(r.como)) receberRoteiros($('roteiro').value, { alvo: 0 }); });
for (const [ev, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) $('rotCola').addEventListener(ev, e => { if (![...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files')) return; e.preventDefault(); $('rotCola').classList.toggle('over', !!on); if (ev === 'drop') receberSoltos([...e.dataTransfer.files]); });
$('btnRotArq').addEventListener('click', () => $('rotArq').click());
$('rotArq').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) receberArquivosRoteiro(f); });
$('btnRotLimpa').addEventListener('click', () => { rotAntes = rotEstado(); rotPor([]); rotAviso('Tirei todos os roteiros.', true); $('roteiro').focus(); });
$('btnMaisRot').addEventListener('click', () => { (S.rotExtras = S.rotExtras || []).push(''); if (S.vozesAuto !== false) distribuirVozes(); else renderRotExtras(); const t = $('rotX' + (S.rotExtras.length - 1)); if (t) t.focus(); carregarVozesSePrecisar(); });
$('btnDistVozes').addEventListener('click', () => { distribuirVozes(); toast('Cada roteiro ficou com uma voz diferente.', 'ok'); });
// ElevenLabs: com vários roteiros, busca as vozes da conta sozinho (para dar uma diferente a cada um)
var vozesBuscadas = false, vozesFalhou = false, buscandoVozes = false;
// ElevenLabs: as vozes em português do público (feminino/masculino) da conta entram sozinhas na lista
async function carregarVozesSePrecisar() {
  const g = S.publico === 'H' ? 'male' : 'female';
  if (S.motorVoz !== 'eleven' || !(elevenOk || el.TESTE.listVoices) || buscandoVozes || (vozesBuscadas && extraGenero === g)) return;
  buscandoVozes = true; vozesFalhou = false; $('btnVozes').hidden = true;
  status('stNarr', `Buscando as vozes ${g === 'male' ? 'masculinas' : 'femininas'} em português da sua conta do ElevenLabs…`);
  try {
    extraVoices = await el.listVoices({ gender: g }); extraGenero = g; vozesBuscadas = true; fillVoices($('voz').value);
    if ((S.rotExtras || []).length) { if (S.vozesAuto !== false) distribuirVozes(); else renderRotExtras(); }
    status('stNarr', `${extraVoices.length + 1} vozes ${g === 'male' ? 'masculinas' : 'femininas'} em português na lista (a padrão e as da sua conta).`, 'ok');
  } catch (e) {
    vozesBuscadas = false; vozesFalhou = true; $('btnVozes').hidden = false; $('btnVozes').textContent = 'Buscar as vozes de novo';
    status('stNarr', 'Não consegui buscar as vozes da sua conta: ' + el.errorText(e), 'err');
  } finally { buscandoVozes = false; }
}
$('rtLista').addEventListener('click', e => { const b = e.target.closest('[data-usar]'); if (!b) return; const r = (S.roteiros || [])[+b.closest('.rt-card').dataset.i]; if (!r) return; porRoteiro(r.texto); toast(`Roteiro adicionado: agora são ${1 + rotExtrasTexto().length} criativo${rotExtrasTexto().length ? 's' : ''}.`, 'ok'); });
$('btnRoteiros').addEventListener('click', async () => {
  const brief = $('rtBrief').value.trim(), base = $('roteiro').value.trim();
  if (brief.length < 15 && base.length < 40) { status('stRot', 'Descreva o produto e a oferta (material, kit, preço, detalhes, tamanhos) para eu criar os roteiros.', 'warn'); $('rtBrief').focus(); return; }
  $('btnRoteiros').disabled = true; status('stRot', 'Criando os roteiros no Gemini…');
  try {
    const ped = { brief, base, n: +$('rtN').value || 4, seg: +$('rtDur').value || 32, publico: S.publico }; let L;
    if (geminiOk) L = await gem.roteiros(ped);
    else { // dentro do Claude (sem a chave do Gemini): o próprio Claude escreve os roteiros
      const sample = await getSample(); if (!sample) { const e = new Error('Para criar roteiros, abra o estúdio no site (com a chave do Gemini) ou dentro do Claude.'); e.code = 'sem_motor'; throw e; }
      status('stRot', 'Criando os roteiros com o Claude…'); L = lerRoteiros(await sample.json(promptRoteiros(ped), { modelTier: 'default' })).slice(0, ped.n); }
    if (!L.length) throw new Error('vieram vazios');
    S.roteiros = L.map(r => ({ ...r }));
    // sem roteiro escrito ainda: cada versão pedida já vira um criativo (Roteiro 1, 2, 3…); dá para tirar ou editar
    if (!base && !rotExtrasTexto().length) { $('roteiro').value = L[0].texto; rotStats(); S.rotExtras = L.slice(1).map(r => r.texto); renderRotExtras(); S.roteiros = []; }
    renderRoteiros(); save();
    status('stRot', S.roteiros.length ? `${L.length} versões criadas. Use as que quiser nos criativos e clique em "Gerar narração".` : `${L.length} roteiros criados: cada um é um criativo (C1 a C${L.length}). Edite ou tire o que quiser e clique em "Gerar narração".`, 'ok');
  } catch (e) { status('stRot', e && e.code === 'sem_motor' ? e.message : geminiOk ? gem.errorText(e).replace('não gerou a voz', 'não criou os roteiros') : 'O Claude não criou os roteiros: ' + errorText(e), 'err'); }
  finally { $('btnRoteiros').disabled = false; }
});
// ---------- dentro da Pagefy (/criativos): o produto feito lá vira o roteiro daqui ----------
// As duas ferramentas ficam no mesmo endereço; a Pagefy guarda o último produto gerado neste navegador
// (localStorage 'pagefy-produto') e o estúdio lê: nome, público, oferta, preço e os pontos da copy.
const naPagefy = location.pathname.startsWith('/criativos');
function produtoPagefy() { try { const p = JSON.parse(localStorage.getItem('pagefy-produto') || 'null'); return p && p.nome ? p : null; } catch { return null; } }
function briefDoProduto(p) {
  const L = [`Produto: ${p.nome}${p.tipo ? ` (${p.tipo})` : ''}.`];
  if (p.oferta) L.push(`Oferta: ${p.oferta}.`); if (p.preco) L.push(`Preço: ${p.preco}${p.desconto ? ` (desconto de ${p.desconto})` : ''}.`);
  if (p.cores && p.cores.length) L.push(`Cores: ${p.cores.join(', ')}.`);
  if (p.infos) L.push(`Informações: ${p.infos}`);
  if (p.pontos && p.pontos.length) L.push('O que a página do produto diz:\n- ' + p.pontos.join('\n- '));
  return L.join('\n').slice(0, 2400);
}
function renderPagefy() {
  $('pfLink').hidden = !naPagefy; const p = naPagefy ? produtoPagefy() : null; $('pfBox').hidden = !p; if (!p) return;
  $('pfNome').textContent = 'Produto da Pagefy: ' + p.nome;
  $('pfInfo').textContent = [p.secao === 'masculino' ? 'masculino' : 'feminino', p.oferta, p.preco].filter(Boolean).join(' · ');
}
$('btnPfRot').addEventListener('click', async () => {
  const p = produtoPagefy(); if (!p) return; const n = +$('pfN').value || 2, b = $('btnPfRot');
  b.disabled = true; status('stPf', 'Criando os roteiros a partir da página do produto…');
  try {
    S.publicoManual = true; setPublico(p.secao === 'masculino' ? 'H' : 'M', true);
    S.gSexo = p.secao === 'masculino' ? 'M' : 'F'; segSet('gSexo', S.gSexo); fillGVoz(); // a voz acompanha o público do produto
    const ped = { brief: briefDoProduto(p), base: '', n: Math.max(2, n), seg: 32, publico: S.publico }; let L;
    if (geminiOk) L = await gem.roteiros(ped);
    else { const sample = await getSample(); if (!sample) throw new Error('sem a chave do Gemini neste endereço'); L = lerRoteiros(await sample.json(promptRoteiros(ped), { modelTier: 'default' })); }
    L = L.slice(0, n); if (!L.length) throw new Error('vieram vazios');
    $('roteiro').value = L[0].texto; rotStats(); S.rotExtras = L.slice(1).map(r => r.texto); S.rotVozes = []; renderRotExtras();
    if (p.preco && !$('preco').value.trim()) $('preco').value = p.preco; if (p.desconto && !$('desconto').value.trim()) $('desconto').value = p.desconto;
    save(); status('stPf', `${L.length} roteiro${L.length > 1 ? 's' : ''} criado${L.length > 1 ? 's' : ''} a partir do produto. Confira o texto, escolha a voz de cada um e clique em "Gerar narração".`, 'ok');
  } catch (e) { status('stPf', 'Não consegui criar os roteiros: ' + (geminiOk ? gem.errorText(e) : (e && e.message || e)), 'err'); }
  finally { b.disabled = false; }
});
renderPagefy(); window.addEventListener('focus', renderPagefy);
// amostra da voz escolhida (uma frase curta; fica guardada para não gerar de novo)
const amostras = new Map(); let amostraTocando = null;
$('btnVozAmostra').addEventListener('click', async () => {
  const voz = $('gVoz').value, chave = voz + '|' + $('gModelo').value, b = $('btnVozAmostra');
  if (amostraTocando) { amostraTocando.pause(); amostraTocando = null; }
  try {
    if (!amostras.has(chave)) { b.disabled = true; b.textContent = 'Gerando a amostra…';
      const r = await gem.generate({ texto: 'Olha só essa novidade! Corre, que a oferta acaba hoje. Clique em Saiba Mais e garanta o seu.', voz, modelo: $('gModelo').value, estilo: $('gEstilo').value, tag: $('gTag').value });
      amostras.set(chave, URL.createObjectURL(new Blob([r.bytes], { type: r.type }))); }
    amostraTocando = new Audio(amostras.get(chave)); await amostraTocando.play();
  } catch (e) { toast(gem.errorText(e), 'err'); }
  finally { b.disabled = false; b.textContent = 'Ouvir esta voz'; }
});
$('btnGenLast').addEventListener('click', async () => {
  if (!S.lastGen) return; $('btnGenLast').disabled = true; stepState('s1', 'work');
  try {
    const r = await el.fetchGeneration(S.lastGen.flow_id, S.lastGen.generation_id, (m, f) => { status('stNarr', m); prog('pNarr', f * 0.9); });
    await useNarrationFiles([new File([r.bytes], `narracao_elevenlabs.${r.ext}`, { type: r.type })], `ElevenLabs · ${S.lastGen.voz}`, true);
  } catch (e) { stepState('s1', 'err'); status('stNarr', el.errorText(e), 'err'); }
  finally { $('btnGenLast').disabled = false; }
});
// ---------- montagem dos takes (estilo podcast) ----------
const cortarSil = () => $('cortarSil').checked;
function setModoAudio(v) {
  segSet('modoAudio', v); $('cortarSil').checked = v === 'takes';
  if (!(S.narration && S.narrFiles)) $('narrDropTxt').textContent = 'Solte os áudios aqui ou clique para escolher';
  $('narrDropDica').textContent = 'MP3, WAV ou M4A. Mande quantos quiser: cada áudio vira um criativo e a transcrição começa sozinha.';
  $('montagem').hidden = v !== 'takes' || !mt.takes.length;
}
const roteiroAtual = () => $('mtRoteiro').value.trim() || $('roteiro').value.trim() || blockLines().join(' ');
const mt = new Montagem({
  transcrever: (x, sr) => { S.asrDono = 'montagem'; return transcreverEmFila(x, sr).finally(() => { S.asrDono = null; }); },
  roteiro: roteiroAtual,
  toast,
  onBaixar: (blob, nome) => saveFile(nome, blob, 'mtStatus'),
  onUsar: r => useNarrationMix(r).catch(e => { console.error('montagem', e); status('mtStatus', 'Não consegui usar a montagem: ' + (e.message || e), 'err'); }),
});
ligarFora(mt); window.__mt = mt; // ajuda a testar/depurar
$('mtRotBox').addEventListener('toggle', () => { if ($('mtRotBox').open && !$('mtRoteiro').value.trim()) $('mtRoteiro').value = $('roteiro').value.trim() || blockLines().join(' '); });
segInit('modoAudio', v => setModoAudio(v));
$('cortarSil').addEventListener('change', async () => {
  const on = cortarSil(); setModoAudio(on ? 'takes' : 'pronto'); save();
  if (on && S.narrFiles && S.narrFiles.length && !mt.takes.length) mt.adicionar(S.narrFiles).catch(e => toast('Não consegui recortar: ' + e.message, 'err'));
  else if (!on && S.narrFiles && S.narrFiles.length && mt.takes.length) useNarrationFiles(S.narrFiles, S.narrOrigem, false).catch(() => {});
});
async function useNarrationMix(r, { quieto = false } = {}) {
  if (!quieto && (S.plan.length || (S.blocks.length && S.blocksManual === false)) && !(await ui.confirmar({ titulo: 'Trocar a narração?', texto: `A legenda encaixada${S.plan.length ? ' e a seleção dos takes' : ''} da narração atual ${S.plan.length ? 'serão refeitas' : 'será refeita'} com a montagem nova.`, ok: 'Usar a montagem' }))) return;
  let x = r.samples, words = r.words;
  const vel = ritmoRef() ? 1 : +$('velocidade').value; // no ritmo das referências, a velocidade entra depois da transcrição
  if (Math.abs(vel - 1) > 0.005) { // velocidade das configurações: acelera sem mudar o tom, e as palavras acompanham
    status('mtStatus', `Ajustando a velocidade (${num(vel)}×) sem mudar o tom…`); await new Promise(res => setTimeout(res, 0));
    x = timeStretch(x, r.sampleRate, vel); if (words) words = words.map(w => ({ ...w, start: w.start / vel, end: w.end / vel }));
  }
  S.narration = { samples: x, sampleRate: r.sampleRate, duration: x.length / r.sampleRate };
  S.narrFiles = null; S.narrOrigem = `montagem de ${r.takes} takes`; S.narrGerada = false;
  narracaoPronta(S.narrOrigem, false, false, `Montagem de ${r.takes} takes · ${isFinite(r.lufs) ? num(r.lufs, 1) + ' LUFS' : 'volume original'}`);
  if (words && words.length) { S.words = words; S.transcript = words.map(w => String(w.word).trim()).join(' ').replace(/\s+/g, ' ').trim(); }
  if (quieto) return;
  status('mtStatus', `Narração montada enviada para a legenda${words ? ' (já com o tempo de cada palavra, transcrito take a take)' : ''}.`, 'ok');
  if (!pipeRunning) { go('s2', true); alignNow().catch(() => {}); }
}
// áudio e vídeo podem chegar juntos em qualquer caixa: cada arquivo vai para o lugar certo
const EXT_AUD = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|weba|aiff?)$/i, EXT_VID = /\.(mp4|mov|webm|m4v|avi|mkv)$/i;
function separarArquivos(files) {
  const aud = [], vid = [];
  for (const f of files) { const t = f.type || ''; if (/^audio\//.test(t) || (!/^video\//.test(t) && EXT_AUD.test(f.name))) aud.push(f); else if (/^video\//.test(t) || EXT_VID.test(f.name)) vid.push(f); }
  return { aud, vid };
}
// ---------- Brinde: "Este produto tem brinde?" ----------
// Sim → nome + vídeos do brinde (grupo à parte, só entra na fala do brinde ou perto do fim) + automático ou à mão.
// A resposta vale para a série toda (C1, C2… e as variações): não é perguntada de novo.
S.brinde = { tem: false, nome: '', itens: [], modo: 'auto', usar: null, frase: '' };
const vidsBrinde = () => S.videos.filter(v => v.pool === 'brinde');
// v93: um cartão por brinde (nome + os vídeos dele). O nome antigo ("relógio tático e óculos de sol") vira dois cartões.
const novoIdBrinde = () => 'b' + (Math.max(0, ...S.brinde.itens.map(i => +String(i.id).slice(1) || 0)) + 1);
function itensDoNome(nome) { return String(nome || '').split(/\s*(?:,|\+|&|\/|;|\be\b|\bmais\b)\s*/i).map(x => x.trim()).filter(Boolean); }
// a palavra do nome que a fala precisa dizer, como foi digitada ("relógio", com acento)
function palavraDoBrinde(nome) { if (fraseDoNome(nome)) return String(nome).trim(); const ch = chaveDoNome(nome); if (!ch) return ''; const tira = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return String(nome).split(/[^\p{L}\p{N}]+/u).find(w => tira(w) === ch) || ch; }
function brindeNomeDe(id) { const it = S.brinde.itens.find(i => i.id === id); return it && it.nome ? it.nome : 'o brinde'; }
let brLista = null; // a lista de brindes do modo completo: a mesma do passo a passo (js/brindes-lista.js)
function brindeUi() {
  if (!S.brinde.itens.length) S.brinde.itens.push({ id: 'b1', nome: '' });
  aplicarBrinde(); brindeTela();
}
function porTexto(e, t) { if (e.textContent !== t) e.textContent = t; }
const nomesEm = L => L.length > 1 ? `${L.slice(0, -1).join(', ')} e ${L[L.length - 1]}` : L[0] || '';
// só a tela (a lista, o título e as opções): pode ser chamada a qualquer hora, não muda nada do projeto
function brindeTela() {
  const tem = S.brinde.tem, manual = S.brinde.modo === 'manual', nomeados = S.brinde.itens.filter(i => (i.nome || '').trim()), n = nomeados.length, cit = tem ? [] : brindesCitados().map(b => b.nome);
  brindeNoMenu(tem, nomeados, cit); brindeBarra();
  $('brindeSim').hidden = !tem;
  porTexto($('brindeResumo'), !tem ? (cit.length ? `Sua narração cita ${nomesEm(cit)}. Marque Sim para mandar ${cit.length > 1 ? 'os vídeos' : 'o vídeo'}.` : 'Sem brinde: todos os takes são do produto.')
    : S.brinde.auto && n ? `Sua narração cita ${n} brinde${n > 1 ? 's' : ''}.` : 'Mande o vídeo de cada brinde.');
  if (!tem) return;
  if (brLista) brLista.ver();
  $('brindeSt').toggleAttribute('data-lendo', !!brindeBusy); // enquanto lê, o andamento já está no cartão
  const extras = [manual ? 'eu escolho os takes' : '', (S.brinde.frase || '').trim() ? 'com frase' : '', S.brinde.usar ? 'alguns takes desmarcados' : ''].filter(Boolean);
  porTexto($('brindeOpT'), `Mais opções dos brindes${extras.length ? ' · ' + extras.join(' · ') : ''}`);
  porTexto($('brindeNota'), manual
    ? 'Desmarque os takes que não devem entrar. Na Sincronia, cada trecho tem o botão "É do brinde" para você escolher onde ele entra (e "Tirar o brinde daqui" para tirar).'
    : 'O take de cada brinde entra na palavra dele e fica até a vírgula ou o “e”; o último vai até o fim da frase, mesmo que dê um take bem rápido.');
  const html = S.brinde.itens.map(it => {
    const takes = videosDoBrinde(it.id).flatMap(v => v.shots.filter(sh => sh.brindeItem === it.id).map(sh => ({ v, sh }))); if (!takes.length) return '';
    return `<fieldset class="brinde-grupo"><legend>${esc(it.nome || 'Brinde')}</legend><div class="brinde-takes">${takes.map(({ v, sh }) => `<label title="${esc(v.name)} · ${num(sh.start, 1)}–${num(sh.end, 1)} s"><input type="checkbox" data-br="${esc(sh.id)}"><img src="${thumbAt(v, (sh.start + sh.end) / 2) || ''}" alt="Take ${esc(sh.id)}" loading="lazy"><span>${esc(sh.id)} · ${num(sh.end - sh.start, 1)} s</span></label>`).join('')}</div></fieldset>`;
  }).join('');
  if (brTakesHtml !== html) { brTakesHtml = html; $('brindeTakes').innerHTML = html; $('brindeTakesBox').hidden = !html; }
  for (const x of $('brindeTakes').querySelectorAll('[data-br]')) x.checked = !S.brinde.usar || S.brinde.usar.has(x.dataset.br);
}
let brTakesHtml = '';
// v113: no modo completo a geração começa sozinha, e o brinde enviado depois ficava de fora sem ninguém avisar. Agora, se a narração cita
// um brinde que ainda não tem vídeo, o estúdio para na tela Brindes antes de gerar (como no passo a passo). "Não" ou "Gerar sem" seguem
let brEspera = false, brTarde = false, brDispensa = ''; // esperando a resposta · chegou com a geração andando · leva em que a pessoa disse que não tem
const baseDaLeva = () => [S.narrOrigem, S.fila.map(it => it.nome).join(',')].join('#');
function brindesPendentes() { // os que a fala cita e ainda não têm vídeo
  if (!S.brinde.tem) return brindesCitados().map(b => b.nome); if (vidsBrinde().some(v => !v.brindeItem)) return [];
  return S.brinde.itens.filter(i => (i.nome || '').trim() && !videosDoBrinde(i.id).length && S.slots.some(sl => sl.brindeItem === i.id)).map(i => i.nome);
}
function brindeBarra() {
  const cx = $('brSegura'), b = $('brSeguraB'); let rod = false; try { rod = !!VMS.rodando; } catch {} if (rod) brEspera = false; if (!S.brinde.tem) brTarde = false;
  cx.hidden = !(brTarde || brEspera); if (cx.hidden) return; const p = brTarde ? [] : brindesPendentes();
  porTexto($('brSeguraT'), brTarde ? (rod ? 'A geração já tinha começado: estes vídeos estão saindo sem o brinde novo.' : 'Os vídeos saíram sem o brinde novo.')
    : p.length ? `Esperei para gerar, porque sua narração cita ${nomesEm(p)}. Mande ${p.length > 1 ? 'os vídeos' : 'o vídeo'} aqui embaixo.` : 'Brindes no lugar. Já pode gerar.');
  cx.classList.toggle('ok', !brTarde && !p.length);
  porTexto(b, b.dataset.indo ? 'Parando…' : brTarde ? (rod ? 'Parar e gerar de novo com o brinde' : 'Gerar de novo com o brinde') : p.length ? `Gerar sem ${p.length > 1 ? 'os brindes' : 'o brinde'}` : 'Gerar os vídeos'); b.classList.toggle('pri', !p.length); if (!b.dataset.indo) b.disabled = !!brindeBusy;
}
function brindeSeguir() { brEspera = false; brDispensa = baseDaLeva(); brindeTela(); autoExportar(); }
$('brSeguraB').addEventListener('click', async () => {
  if (!brTarde) { brindeSeguir(); return; }
  const b = $('brSeguraB'); b.dataset.indo = '1'; b.disabled = true; brindeBarra();
  try { if (VMS.rodando) { $('vmParar').click(); for (let i = 0; i < 400 && VMS.rodando; i++) await new Promise(r => setTimeout(r, 300)); } go('s6', true); vmRodar().catch(vmFalhou).finally(() => renderPronto()); setTimeout(renderPronto, 60); } // o vmRodar refaz a seleção com o brinde
  finally { delete b.dataset.indo; b.disabled = false; }
});
// v113: o item "Brindes" do menu e o atalho na Narração dizem como está, em qualquer tela
function brindeNoMenu(tem, nomeados, cit) {
  const b = $('btnBrindes'); if (!b) return; const falta = nomeados.filter(i => !videosDoBrinde(i.id).length && !vidsBrinde().some(v => !v.brindeItem)).length, n = nomeados.length;
  const k = !tem ? (cit.length ? 'warn' : '') : brindeBusy ? 'work' : n && !falta ? 'done' : 'warn';
  const t = !tem ? (cit.length ? `A narração cita ${cit.length}` : 'Envie, se tiver') : brindeBusy ? 'Abrindo o vídeo…' : !n ? 'Escreva o nome' : falta ? `Falta${falta > 1 ? 'm' : ''} ${falta} vídeo${falta > 1 ? 's' : ''}` : `${n} pronto${n > 1 ? 's' : ''}`;
  if ((b.dataset.state || '') !== k || $('sum-sb').textContent !== t) { if (k) b.dataset.state = k; else delete b.dataset.state; $('sum-sb').textContent = t; setTimeout(() => { try { docaStatus(); } catch {} }, 0); }
  const r = !tem ? (cit.length ? `Sua narração cita ${nomesEm(cit)}.` : 'O vídeo de cada brinde entra na hora em que a voz fala o nome dele.') : !n ? 'Marcado que tem. Falta escrever o nome e enviar o vídeo.' : falta ? `Falta o vídeo de ${nomesEm(nomeados.filter(i => !videosDoBrinde(i.id).length).map(i => i.nome))}.` : `${nomesEm(nomeados.map(i => i.nome))}: tudo pronto.`;
  for (const e of document.querySelectorAll('[data-br-resumo]')) porTexto(e, r);
  for (const e of document.querySelectorAll('.br-atalho .btn')) porTexto(e, k === 'done' ? 'Ver os brindes' : 'Enviar os brindes');
}
function aplicarBrinde() {
  const itens = S.brinde.itens.filter(i => (i.nome || '').trim());
  setBrinde({ tem: S.brinde.tem, nome: itens.map(i => i.nome).join(' e ') || S.brinde.nome, itens, modo: S.brinde.modo, usar: S.brinde.usar || null, frac: S.modelo && S.modelo.versao !== S.versao && S.modelo.brindeFrac || null, frase: S.brinde.frase || '' }); // a posição do modelo vale para os OUTROS criativos (no próprio, voltava sempre ao lugar antigo)
}
// v84: sugestões para a frase do brinde: as falas da legenda deste áudio (as que citam o brinde primeiro)
function brindeSugestoes() {
  const dl = $('brindeFrasesSug'); if (!dl || !S.brinde.tem) return;
  const re = /brinde|presente|gr[aá]tis|leva junto|vem junto|ganh|mimo/i;
  const txts = [...new Set((S.blocks || []).map(b => String(b.text || '').trim()).filter(t => t.length > 2))];
  txts.sort((a, b) => (re.test(b) ? 1 : 0) - (re.test(a) ? 1 : 0));
  dl.innerHTML = txts.slice(0, 40).map(t => `<option value="${esc(t)}"></option>`).join('');
}
// onde cada brinde entrou (para conferir de relance)
function brindeOndeTxt() {
  if (!S.brinde.tem || !S.plan.length) return '';
  const quando = p => `${num(S.slots[p.slot].t0, 1)} s`;
  const partes = [];
  for (const it of S.brinde.itens.filter(i => i.nome)) {
    const ps = S.plan.filter(p => p && p.brinde && p.brindeItem === it.id && S.slots[p.slot]);
    const citado = S.slots.some(sl => sl.brindeItem === it.id);
    if (ps.length) partes.push(`${it.nome} em ${ps.map(quando).join(', ')}${citado ? ' (na palavra)' : ''}`);
    else if (citado) partes.push(`${it.nome}: a fala cita, mas falta o vídeo dele`);
  }
  const soltos = S.plan.filter(p => p && p.brinde && !p.brindeItem && S.slots[p.slot]);
  if (soltos.length) partes.push(`brinde em ${soltos.map(quando).join(', ')}`);
  const fr = S.slots.find(sl => sl.brindeFrase);
  if ((S.brinde.frase || '').trim() && !fr && !partes.length) return `A frase do brinde não aparece na fala deste áudio (${S.versao || 'C1'}) e nenhum brinde ficou.`;
  return partes.length ? `${partes.join(' · ')}. Confira na Sincronia (trechos em roxo).` : '';
}
segInit('temBrinde', v => { S.brinde.tem = v === 'sim'; if (S.brinde.tem) BR.preencherCitados(); else brDispensa = S.narration ? baseDaLeva() : '*'; brindeUi(); if (S.plan.length) replanejarPorBrinde(true); if (!S.brinde.tem && brEspera) brindeSeguir(); });
segInit('brindeOnde', v => { S.brinde.modo = v; brindeUi(); if (S.plan.length) replanejarPorBrinde(); });
$('brindeTakes').addEventListener('change', e => {
  if (!e.target.closest('[data-br]')) return; const todos = [...$('brindeTakes').querySelectorAll('[data-br]')];
  S.brinde.usar = new Set(todos.filter(x => x.checked).map(x => x.dataset.br)); if (S.brinde.usar.size === todos.length) S.brinde.usar = null;
  aplicarBrinde(); brindeTela(); if (S.plan.length) replanejarPorBrinde();
});
$('brindeFrase').addEventListener('change', () => {
  S.brinde.frase = $('brindeFrase').value.trim(); aplicarBrinde(); save();
  if (S.plan.length) replanejarPorBrinde(true);
});
$('brindeFrase').addEventListener('focus', brindeSugestoes);
let brindeBusy = null;
const videosDoBrinde = id => vidsBrinde().filter(v => v.brindeItem === id || v.shots.some(sh => sh.brindeItem === id));
// v99: monta os takes de um vídeo de brinde.
// - v112: vídeo enviado no CARTÃO de um brinde (v.exato): é aquele vídeo, do começo, sem análise nenhuma e só para aquele brinde;
// - vídeo com vários ("tenho um vídeo só com todos"): `achados` diz em que segundos e em que pedaço do quadro cada um
//   aparece (js/detector.js), e o vídeo inteiro fica para quando não dá para separar: segue na tela até o último brinde.
function takesDoVideoBrinde(v, achados = null, unico = null) {
  const deQuem = v.brindeItem || unico;
  const base = v.limpos || (v.limpos = v.shots.filter(sh => !sh.inteiro && !sh.dividido)), comum = { pool: 'brinde', claude: true, soBrinde: true, qtd: 0, partes: [], tags: [] }, out = [];
  const nomeDe = id => (S.brinde.itens.find(i => i.id === id) || {}).nome || 'brinde';
  if (v.exato && v.brindeItem) return [{ ...comum, start: 0, end: +Math.max(0.1, (v.duration || 1) - 0.03).toFixed(3), sharp: 20, motion: 0, exato: true, brindeItem: v.brindeItem, desc: `brinde: ${nomeDe(v.brindeItem)}`, objetos: [nomeDe(v.brindeItem)], id: `${v.id}-S1` }];
  const outrosAqui = achados && Object.entries(achados).some(([id, r]) => id !== deQuem && r);
  // sem nenhum take limpo (vídeo curto ou tremido), vale o vídeo inteiro: o vídeo do brinde nunca fica sem entrar
  if (deQuem && !(outrosAqui && achados[deQuem])) for (const sh of base.length ? base : [{ start: 0, end: +Math.max(0.1, (v.duration || 1) - 0.03).toFixed(3), sharp: 10, motion: 0 }]) out.push({ ...sh, ...comum, brindeItem: deQuem, desc: `brinde: ${nomeDe(deQuem)}`, objetos: [nomeDe(deQuem)] });
  for (const [id, r] of Object.entries(achados || {})) {
    if (!r || (id === deQuem && !outrosAqui)) continue;
    for (const t of [r, ...(r.mais || [])]) out.push({ ...comum, start: t.start, end: t.end, pico: t.pico, det: t.det, sharp: 20, motion: 0, dividido: true, ...(t.recorte ? { recorte: t.recorte } : {}), brindeItem: id, desc: `brinde: ${nomeDe(id)}`, objetos: [nomeDe(id)] });
  }
  out.push({ ...comum, start: 0, end: +Math.max(0.1, (v.duration || 1) - 0.03).toFixed(3), sharp: 10, motion: 0, inteiro: true, brindeItem: null, desc: 'vídeo dos brindes', objetos: [] });
  return out.map((sh, k) => ({ ...sh, id: `${v.id}-S${k + 1}` }));
}
// v110: um brinde só e nenhum vídeo no cartão dele: o vídeo enviado em "todos" é dele (não há o que separar)
function brindeUnico(lista) { const n = S.brinde.itens.filter(i => (i.nome || '').trim()); return n.length === 1 && !lista.some(v => v.brindeItem) ? n[0].id : null; }
function renumerarBrindes(lista) {
  const unico = brindeUnico(lista);
  lista.forEach((v, i) => { v.id = 'B' + (i + 1); v.shots = takesDoVideoBrinde(v, v.achados || null, unico); });
  S.videos = [...S.videos.filter(v => v.pool !== 'brinde'), ...lista];
}
// o que falta separar? Só o vídeo enviado em "tenho um vídeo só com todos": a IA grátis procura nele cada brinde pelo nome.
// O vídeo do cartão de um brinde nunca é procurado, nem para achar outro brinde que ainda está sem vídeo.
let brProcura = null; // a procura dos brindes em andamento: um vídeo novo cancela (ele pode ser justamente o que faltava)
async function dividirBrindes() {
  const itens = S.brinde.itens.filter(i => (i.nome || '').trim()), vb = vidsBrinde(); if (!vb.length || !itens.length) return;
  const unico = brindeUnico(vb), semVideo = itens.filter(i => i.id !== unico && !vb.some(v => v.brindeItem === i.id)); let falhou = ''; const eu = brProcura = { parou: false };
  for (const v of vb) {
    const alvo = v.brindeItem || !semVideo.length ? [] : itens; // vídeo de cartão, ou cada brinde já com o seu: nada a procurar
    const ch = alvo.map(i => i.id + ':' + i.nome).join('|'); if (v.achadosDe === ch) continue;
    if (!alvo.length) { v.achados = null; v.achadosDe = ch; continue; }
    try {
      status('stBrinde', `Separando os brindes em ${v.name}…`); etapasPassos();
      const r = await acharBrindes(v, alvo.map(i => i.nome), { onStep: m => { status('stBrinde', m); etapasPassos(); }, onProgress: f => prog('pBrinde', f), parou: () => eu.parou });
      v.achados = Object.fromEntries(alvo.map((i, k) => [i.id, r[k]])); v.achadosDe = ch;
    } catch (e) { if (eu.parou) { v.achados = null; v.achadosDe = null; break; } console.warn('separar brindes', e); falhou = String(e && e.message || e); v.achados = null; }
  }
  if (brProcura === eu) brProcura = null;
  soltarDetector(); // o modelo (155 MB) sai da memória
  renumerarBrindes(vb); if (eu.parou) return; // quem cancelou procura de novo, se ainda precisar
  const ok = itens.filter(i => videosDoBrinde(i.id).length), nao = itens.filter(i => !videosDoBrinde(i.id).length);
  if (falhou) status('stBrinde', `Não consegui rodar a IA que separa os brindes (${falhou.slice(0, 120)}). O vídeo fica na tela do primeiro ao último brinde.`, 'warn');
  else if (unico) status('stBrinde', `Vídeo de ${itens[0].nome} pronto. Entra quando a fala disser “${palavraDoBrinde(itens[0].nome) || 'o nome dele'}”.`, 'ok');
  else if (vb.some(v => !v.brindeItem)) status('stBrinde', `${ok.length ? `Separei ${ok.map(i => i.nome).join(', ')}.` : ''}${nao.length ? ` Não achei ${nao.map(i => i.nome).join(', ')} separado: nessa hora o vídeo dos brindes segue na tela.` : ''}`.trim(), nao.length ? 'warn' : 'ok');
}
// itemId = o brinde do cartão em que o vídeo foi solto; 'todos' = um vídeo que mostra vários brindes
const brindeErro = new Map(); // brinde (ou 'todos') → por que o último vídeo não abriu
let brLendo = null; const brFila = new Map(); // brLendo: o brinde cujo vídeo está sendo lido agora (ou 'todos') · brFila: os que chegaram e esperam a vez
function receberBrindes(files, itemId) {
  const vids = files.filter(f => /^video\//.test(f.type) || EXT_VID.test(f.name)); if (!vids.length) { toast('Não reconheci esses arquivos como vídeo.', 'err'); return; }
  const dono = itemId === 'todos' ? (S.brinde.itens.length === 1 && (S.brinde.itens[0].nome || '').trim() ? S.brinde.itens[0].id : null) : itemId && S.brinde.itens.some(i => i.id === itemId) ? itemId : (S.brinde.itens[0] || {}).id || 'b1';
  const antes = brindeBusy || Promise.resolve(); brFila.set(dono || 'todos', vids[0].name); brindeErro.delete(dono || 'todos');
  if (brProcura) { brProcura.parou = true; soltarDetector(); }
  status('stBrinde', `Recebi ${vids.length > 1 ? `${vids.length} vídeos` : vids[0].name}…`);
  const meu = brindeBusy = antes.catch(() => {}).then(async () => {
    const it = S.brinde.itens.find(i => i.id === dono) || { id: dono, nome: '' };
    const out = [], ruins = [], eraDele = !!dono && brindeUnico(vidsBrinde()) === dono; let done = 0; brLendo = dono || 'todos'; brFila.delete(brLendo);
    for (const f of vids) {
      const old = vidsBrinde().find(v => v.name === f.name && v.file.size === f.size && !!v.exato === !!dono && (!dono || v.brindeItem === dono)); // o mesmo arquivo pode servir a dois brindes
      if (old) { old.achadosDe = null; out.push(old); done++; continue; }
      try {
        if (dono) { status('stBrinde', `Abrindo ${f.name}…`); out.push({ ...await lerVideoInteiro(f), file: f, pool: 'brinde', brindeItem: dono, crop: 'C', exato: true, textos: [] }); done++; continue; }
        const lendo = `Lendo ${f.name} (${done + 1} de ${vids.length})…`, ocup = vez.estado().dono; let leu = !ocup;
        status('stBrinde', leu ? lendo : `Recebi ${f.name}. Leio assim que terminar: ${ocup}…`); etapasPassos();
        const a = await analyzeVideo(f, fr => { if (!leu) { leu = true; status('stBrinde', lendo); etapasPassos(); } prog('pBrinde', (done + fr) / vids.length); }, { prio: 4 }); // quem enviou está esperando na tela: é o próximo da fila
        const { textosP, ...info } = a;
        // cada take do brinde já vem "descrito": é ESTE brinde, sem a peça (a análise da IA não precisa olhar)
        const nv = { ...info, limpos: info.shots, file: f, pool: 'brinde', brindeItem: null, crop: info.overlay ? info.overlay.crop : 'C' }; out.push(nv); if (textosP) esperarTextos(nv, textosP);
      } catch (e) { ruins.push(`Não consegui ler ${f.name}: ${e && e.message || e}`); toast(ruins[ruins.length - 1], 'err'); }
      done++; prog('pBrinde', done / vids.length);
    }
    brLendo = null;
    // nenhum abriu: fica o que já estava e o motivo aparece no cartão (antes dizia "pronto" e apagava o vídeo anterior)
    if (!out.length) { brindeErro.set(dono || 'todos', ruins[0] || 'Não consegui ler este vídeo.'); status('stBrinde', ruins[0] || 'Não consegui ler este vídeo.', 'err'); prog('pBrinde', 0); brindeUi(); return; }
    // os vídeos dos outros brindes ficam; os deste são trocados pelos novos. Numeração B1, B2… de todos
    renumerarBrindes([...vidsBrinde().filter(v => v.brindeItem !== dono && !out.includes(v) && !(eraDele && !v.brindeItem)), ...out]);
    status('stBrinde', dono ? `Vídeo de ${it.nome || 'brinde'} pronto. Entra quando a fala disser “${palavraDoBrinde(it.nome) || 'o nome dele'}”.` : 'Vídeo dos brindes pronto.', 'ok');
    S.brinde.tem = true; segSet('temBrinde', 'sim'); aplicarBrinde();
    await dividirBrindes();
    S.brinde.usar = null; brindeUi(); renderVideos(); refreshButtons(); etapasPassos();
  }).finally(() => { if (brindeBusy === meu) brindeBusy = null; etapasPassos(); if (S.plan.length) replanejarPorBrinde(true); else encaixarAuto(); });
  return brindeBusy;
}
// mudou o nome, tirou ou acrescentou um brinde: procura de novo nos vídeos que já foram enviados
let brindeRefazT = 0;
function refazerDivisao() {
  clearTimeout(brindeRefazT); if (!vidsBrinde().length) return;
  brindeRefazT = setTimeout(() => {
    const antes = brindeBusy || Promise.resolve();
    const meu = brindeBusy = antes.catch(() => {}).then(async () => { renumerarBrindes(vidsBrinde()); await dividirBrindes(); brindeUi(); renderVideos(); }).finally(() => { if (brindeBusy === meu) brindeBusy = null; etapasPassos(); if (S.plan.length) replanejarPorBrinde(true); });
  }, 500);
}
// os brindes que a narração cita (dos roteiros e das legendas já prontas), na ordem da fala
function brindesCitados() {
  const T = [S.blocks.map(b => b.text).join(' '), S.transcript || '', $('roteiro').value || '', ...rotExtrasTexto(), ...S.fila.map(it => it.roteiro || (it.foto && it.foto.blocks || []).map(b => b.text).join(' '))];
  const out = []; for (const t of T) for (const b of brindesDaFala(t)) { const c = chaveDoNome(b.nome); if (c && !out.some(x => chaveDoNome(x.nome) === c)) out.push(b); }
  return out;
}
// v111: o que a lista de brindes faz, igual no passo a passo e no modo completo
const BR = {
  itensBrinde: () => S.brinde.itens, videosBrinde: () => vidsBrinde().length + (brindeBusy ? 1 : 0), lendoBrinde: () => !!brindeBusy,
  erroTodos: () => brindeErro.get('todos') || (brindeBusy && brLendo === 'todos' ? $('stBrinde').textContent : ''),
  videoComum: () => vidsBrinde().filter(v => !v.brindeItem).map(v => v.name).join(', '),
  nomesBrinde: () => { S.brinde.usar = null; aplicarBrinde(); brindeUi(); },
  nomeBrinde: (id, nome) => { const it = S.brinde.itens.find(i => i.id === id); if (!it || it.nome === nome) return; it.nome = nome; S.brinde.auto = false; aplicarBrinde(); brindeUi(); save(); refazerDivisao(); if (S.plan.length && S.brinde.tem) replanejarPorBrinde(true); },
  novoBrinde: () => { S.brinde.itens.push({ id: novoIdBrinde(), nome: '' }); S.brinde.auto = false; brindeUi(); },
  tirarBrinde: (id) => { S.brinde.itens = S.brinde.itens.filter(i => i.id !== id); S.videos = S.videos.filter(v => !(v.pool === 'brinde' && v.brindeItem === id)); S.brinde.usar = null; aplicarBrinde(); brindeUi(); renderVideos(); save(); refazerDivisao(); if (S.plan.length) replanejarPorBrinde(true); },
  receberBrindes,
  estadoBrinde: (id) => {
    const it = S.brinde.itens.find(i => i.id === id) || {}, vs = videosDoBrinde(id), v = vs[0], sh = v && v.shots.find(x => x.brindeItem === id);
    const espera = brindeBusy && brFila.has(id) ? `Recebi ${brFila.get(id)}. É o próximo a ser lido.` : brindeBusy && brLendo === id ? $('stBrinde').textContent : '';
    if (sh) return { ok: true, falta: !espera && brindeErro.has(id), img: thumbAt(v, sh.pico != null ? sh.pico : (sh.start + sh.end) / 2) || '', txt: espera || (brindeErro.has(id) ? brindeErro.get(id) : sh.dividido ? `Achei no vídeo, de ${num(sh.start, 1)} a ${num(sh.end, 1)} s${sh.recorte ? ', recortando só ele' : ''}.` : v.exato ? `${vs.length > 1 ? `${vs.length} vídeos` : v.name} · ${vs.length > 1 ? 'entram' : 'entra'} como você enviou` : v.name) };
    if (espera) return { txt: espera };
    if (brindeBusy && (!brLendo || brLendo === 'todos')) return { txt: $('stBrinde').textContent || 'Lendo o vídeo…' };
    if (brindeErro.has(id)) return { falta: true, txt: brindeErro.get(id) };
    if (vidsBrinde().some(v => !v.brindeItem) && (it.nome || '').trim()) return { txt: 'Não achei separado: nessa hora o vídeo dos brindes segue na tela.' };
    if ((BRINDE.semVideo || []).includes(id)) return { falta: true, txt: 'A fala cita este brinde e ainda falta o vídeo dele.' };
    const ch = palavraDoBrinde(it.nome); return { txt: ch ? `Aparece quando a voz disser “${ch}”.` : 'Escreva como a voz fala.' };
  },
  // os brindes que a narração cita entram sozinhos na lista. Nome digitado à mão ou vídeo já enviado: não mexe
  preencherCitados: () => {
    if (vidsBrinde().length || brindeBusy || !(S.brinde.auto || !S.brinde.itens.some(i => i.nome))) return false;
    const c = brindesCitados(), nomes = L => L.map(x => x.nome).join('|'); if (!c.length || nomes(c) === nomes(S.brinde.itens)) return false;
    S.brinde.itens = c.map((b, i) => ({ id: 'b' + (i + 1), nome: b.nome })); S.brinde.auto = true; BR.nomesBrinde(); return true;
  },
};
brLista = montarListaBrindes({ raiz: $('brindeSim'), ul: $('brindeItens'), mais: $('brindeMais'), todos: $('brindeTodos'), A: BR, depois: () => brindeTela() });
// modo completo aberto na tela dos brindes: a transcrição acabou ou o roteiro mudou → os nomes aparecem (no passo a passo quem confere é ele)
setInterval(() => {
  if (document.visibilityState !== 'visible' || (PASSOS && PASSOS.simples()) || brLista.digitando()) return;
  if (S.brinde.tem && $('brindeBox').offsetParent && BR.preencherCitados()) { save(); if (S.plan.length) replanejarPorBrinde(true); return; } brindeTela();
}, 1500);
// mudou a configuração do brinde com uma seleção feita: refaz a seleção mantendo o que foi travado à mão
function replanejarPorBrinde(cortes = false) {
  if (pipeRunning || S.levaRodando || alignBusy) return;
  try { if (VMS.rodando) { if (S.brinde.tem && vidsBrinde().length) { brTarde = true; brindeTela(); } return; } } catch {}
  aplicarBrinde();
  let L = {};
  if (cortes || S.brinde.frase) { // a frase do brinde muda onde caem os cortes: refaz os trechos e mantém os travados
    const antes = S.slots, plano = S.plan; ensureSlots();
    L = travadosPara(S.slots, antes, plano); for (const k of Object.keys(L)) if (L[k].brinde) delete L[k];
    for (const [k, l] of Object.entries(L)) if (S.slots[k] && S.slots[k].brindeFrase) delete L[k]; // o trecho da frase fica com o brinde
  } else S.plan.forEach((p, k) => { if (p && !p.faltou && (p.travado || p.fonte === 'manual') && !p.brinde) L[k] = { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: p.travado }; });
  S.plan = planDet(S.slots, S.videos, { locked: L });
  const nB = S.plan.filter(p => p && p.brinde).length;
  afterPlan(nB ? `Brinde em ${nB} trecho${nB > 1 ? 's' : ''} (marcados em roxo na Sincronia).` : S.brinde.tem && vidsBrinde().length ? 'Nenhum trecho ficou com o brinde.' : 'Seleção refeita.');
  const t = brindeOndeTxt(); if (t && !brindeBusy) status('stBrinde', t, /não aparece/.test(t) ? 'warn' : 'ok');
}
// ---------- Ritmo dos cortes (igual às referências; a pessoa pode pedir mais lento) ----------
const VEL_K = 'estudio-vel-cortes';
try { const v = localStorage.getItem(VEL_K); if (v) { $('velCortes').value = v; setVelocidade(+v); } } catch {}
$('velCortes').addEventListener('change', () => { setVelocidade(+$('velCortes').value); try { localStorage.setItem(VEL_K, $('velCortes').value); } catch {} if (S.slots.length && S.narration) { S.plan = []; S.slots = []; planBest().catch(() => {}); } });
function ritmoTxt() {
  if (!S.slots.length || !S.narration) { $('ritmoTxt').textContent = ''; return ''; }
  const d = S.slots.map(x => x.dur).sort((a, b) => a - b), med = d[d.length >> 1], ref = ritmoDaPeca(prodIA(), S.slots.map(x => x.fala).join(' '));
  const dif = med / ref - 1, vel = +$('velCortes').value || 1;
  const t = `${S.slots.length} takes · ${med.toFixed(2).replace('.', ',')} s por take (mediana) · referência da peça: ${(ref * vel).toFixed(2).replace('.', ',')} s${Math.abs(dif - (vel - 1)) <= 0.12 ? ' ✓' : ''}`;
  $('ritmoTxt').textContent = t; return t;
}
function receberSoltos(files) {
  const { aud, vid } = separarArquivos(files), rot = files.filter(f => ARQ_ROT.test(f.name)); // Word ou TXT solto aqui = roteiros
  if (rot.length) receberArquivosRoteiro(rot);
  if (vid.length) receberVideos(vid);
  if (aud.length) receberAudios(aud).catch(() => {});
  if (aud.length && vid.length) toast(`${aud.length} áudio${aud.length > 1 ? 's' : ''} na narração e ${vid.length} vídeo${vid.length > 1 ? 's' : ''} nos takes.`, 'ok');
  if (!aud.length && !vid.length && !rot.length) toast('Não reconheci esses arquivos como áudio, vídeo ou roteiro.', 'err');
}
dropZone('dropNarr', $('narrFiles'), todos => receberSoltos(todos));
async function receberAudios(todos) {
  // cada arquivo é um criativo (C1, C2, C3…), em ordem de nome; com "pedaços" marcado, todos formam uma narração só
  const ord = [...todos].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }));
  const juntos = $('pedacos').checked || ord.length === 1, files = juntos ? ord : [ord[0]];
  const resto = juntos ? [] : ord.slice(1).map(f => ({ files: [f], nome: f.name }));
  if (cortarSil()) { reiniciarCriativos(); S.narration = null; S.narrFiles = files; S.narrOrigem = files.length > 1 ? `${files.length} arquivos` : files[0].name; setFila(resto); if (!$('pedacos').checked) { mt.takes = []; mt.sel = null; } mt.adicionar(files).catch(e => toast('Não consegui recortar os silêncios: ' + e.message, 'err')); return; }
  // trocar a narração refaz a legenda e a seleção: confirma antes (não dá para desfazer)
  if ((S.plan.length || (S.blocks.length && S.blocksManual === false)) && !(await ui.confirmar({ titulo: 'Trocar a narração?', texto: `A legenda encaixada${S.plan.length ? ' e a seleção dos takes' : ''} deste áudio ${S.plan.length ? 'serão refeitas' : 'será refeita'} para o novo áudio. Os vídeos e os blocos colados ficam.`, ok: 'Trocar a narração' }))) return;
  reiniciarCriativos(); S.narrOrigem = files.length > 1 ? `${files.length} arquivos` : files[0].name; setFila(resto); S.narrFiles = files; etapasPassos();
  useNarrationFiles(files, S.narrOrigem, false).catch(() => {});
}
// ---------- dois criativos do mesmo produto (C1 e C2) ----------
// O 2º roteiro fica guardado; depois que o C1 é gravado, o estúdio guarda o vídeo dele, troca a narração pela do
// 2º roteiro, transcreve, escolhe os takes SEM os trechos que o C1 usou e grava o C2.
function reiniciarCriativos() { S.fotoC1 = null; if (!S.prontos.length && S.versao === 'C1') return; S.prontos = []; evitarTrechos(null); setVersao('C1'); renderProntos(); }
// A leva: o 1º áudio é a narração aberta (C1); os outros esperam na fila e viram C2, C3…
function setFila(itens) { S.fila = itens || []; renderFila(); renderProntos(); try { vmLevaMudou(); } catch {} if (S.fila.length && !cortarSil() && !pipeRunning) mostrarLeva(); } // (no começo, as variações ainda não existem)
function renderFila() {
  const box = $('filaBox'); if (!box) return; const n = 1 + S.fila.length;
  box.hidden = !S.fila.length; if (!S.fila.length) { status('stNarr2', ''); return; }
  $('filaTit').textContent = `${n} criativos nesta leva`;
  if (!S.narrGerada) $('narrDropTxt').textContent = `${n} áudios enviados · trocar`;
  $('filaLista').innerHTML = [`<li><b>C1</b><span>${esc(S.narrOrigem || 'narração aberta')}</span><em class="mute sm">aberta agora</em></li>`]
    .concat(S.fila.map((it, k) => `<li><b>C${k + 2}</b><span>${esc(it.nome)}${fotoValida(it.foto) ? ' <small class="mute">· transcrito e com os takes encaixados</small>' : it.transcrito ? ' <small class="mute">· transcrito</small>' : ''}</span><button class="btn sm" type="button" data-fila="${k}" aria-label="Tirar o C${k + 2} da leva">Tirar</button></li>`)).join('');
  status('stNarr2', `O C1 é transcrito agora; os outros ${n - 1 > 1 ? `${n - 1} áudios são transcritos` : 'áudio é transcrito'} na geração, um por um, depois que os vídeos do anterior ficam prontos (assim o navegador não pesa). "Gerar os vídeos" grava os ${n}.`, 'ok');
  levaCards();
}
$('filaLista').addEventListener('click', e => { const b = e.target.closest('[data-fila]'); if (!b || pipeRunning) return; S.fila.splice(+b.dataset.fila, 1); setFila(S.fila); });
$('pedacos').addEventListener('change', save);
function trechosDoPlano() {
  const porVideo = {}, shots = [];
  for (const p of S.plan) if (p && !p.faltou) { (porVideo[p.videoId] = porVideo[p.videoId] || []).push([p.in, p.out]); shots.push(p.shotId); }
  return { porVideo, shots };
}
async function guardarCriativo() {
  if (!S.render) throw new Error('grave o vídeo primeiro');
  const item = { versao: S.versao, nome: slug(), mp4: S.render.blob, pacote: await packFiles(), dur: S.narration.duration, takes: S.slots.length, origem: S.narrOrigem, vozId: S.vozId || '', voz: S.vozNome || '', roteiro: S.rotDoCriativo || $('roteiro').value.trim() || S.transcript || '', ...trechosDoPlano() };
  // o vídeo veio da timeline: os trechos usados lá também contam para os próximos não repetirem
  if (S.render.daTimeline && S.tlTrechos) { for (const [v, L] of Object.entries(S.tlTrechos.porVideo)) (item.porVideo[v] = item.porVideo[v] || []).push(...L); item.shots.push(...S.tlTrechos.shots); }
  try { item.tl = await montarProjeto(estadoParaTimeline()); } catch (e) { console.warn('timeline do criativo não foi montada', e); }
  S.prontos = S.prontos.filter(x => x.versao !== item.versao).concat([item]).sort((a, b) => (+a.versao.slice(1) || 0) - (+b.versao.slice(1) || 0)); renderProntos();
  return item;
}
// quantos takes deste plano encostam num trecho do outro criativo (o esperado é zero)
function repetidosEntreCriativos(outro) {
  let n = 0; for (const p of S.plan) if (p && !p.faltou && (outro.porVideo[p.videoId] || []).some(([a, b]) => p.in < b - 0.02 && p.out > a + 0.02)) n++; return n;
}
// tudo o que os criativos já gravados usaram (para o próximo não repetir)
function usadoAteAqui() {
  const porVideo = {}, shots = [];
  for (const c of S.prontos) { for (const [v, L] of Object.entries(c.porVideo || {})) (porVideo[v] = porVideo[v] || []).push(...L); shots.push(...(c.shots || [])); }
  return { porVideo, shots };
}
// Áudio ou roteiro novo: assim que a legenda e os takes estão prontos, a seleção dos takes é refeita sozinha para
// esta fala (as mesmas regras do botão "Selecionar os takes"). Não mexe quando a pessoa já tem uma seleção.
let encaixeT = 0, descrevendo = false;
function encaixarAuto() {
  clearTimeout(encaixeT);
  encaixeT = setTimeout(async () => {
    try { if (VMS.rodando) return; } catch {}
    levaCards();
    // v83: com vários áudios, nada de transcrever o C2, C3… antes de gerar (nem em segundo plano): o C1 fica pronto e
    // já vai para a Exportação; na geração, cada áudio é transcrito e montado na vez dele, um por um
    // v86: espera também a análise dos takes no navegador (sem ela o encaixe e a geração não sabem o que cada take mostra)
    if (pipeRunning || S.levaRodando || alignBusy || anaBusy || descrevendo || gravandoAgora || visaoBusy || (typeof qwenBusy !== 'undefined' && qwenBusy)) return;
    if (!S.narration || !S.blocks.length || S.plan.length || !S.videos.length || !S.videos.every(v => v.shots && v.shots.length)) return;
    try {
      await planBest();
      const n = S.plan.filter(p => p && !p.faltou).length;
      if (n && !S.prontos.length) autoExportar();
      else if (n) toast(`Takes encaixados nesta narração: ${n} cortes. Confira na Sincronia.`, 'ok');
    } catch (e) { console.warn('encaixe automático', e); }
  }, 350);
}
// (até a v82) os outros áudios da leva eram transcritos em segundo plano; desde a v83 isto não é mais chamado: cada
// áudio é transcrito na vez dele, durante a geração, para não pesar junto com a gravação ou a análise
let preT = null;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
let gravandoAgora = false;
const ocupadoAgora = () => !!(alignBusy || anaBusy || descrevendo);
function preTranscreverLeva() {
  if (preT || !S.fila.length || cortarSil()) return preT || Promise.resolve();
  preT = (async () => {
    for (let k = 0; k < S.fila.length; k++) {
      const it = S.fila[k]; if (!it || it.transcrito || !it.files) continue;
      while (ocupadoAgora()) await espera(1500);
      if (!S.fila.includes(it)) continue;
      try {
        const n = await buildNarration(it.files, opcoesNarracao(!!it.gerada, it.nome));
        if (!TRANSC.has(chaveNarr(n))) { status('stNarr2', `Transcrevendo o C${k + 2} (${it.nome}) em segundo plano…`); etapa(k + 1, 'tratada', 'done'); etapa(k + 1, 'legenda', 'work'); await transcreverNarr(n); }
        it.transcrito = true; renderFila();
      } catch (e) { console.warn('transcrição em segundo plano', e); }
    }
    const n = S.fila.filter(it => it.transcrito).length;
    if (n) status('stNarr2', `${n + 1} áudios da leva já transcritos: o criativo seguinte e as variações começam sem esperar a transcrição.`, 'ok');
  })().finally(() => { preT = null; encaixarAuto(); });
  return preT;
}
// ---------- A leva de áudios: cada um transcrito e com os próprios takes antes de gravar ----------
// Ao enviar X áudios, todos são transcritos (o C1 primeiro, os outros em segundo plano). Assim que os vídeos estão
// separados em takes, o estúdio passa por C1, C2, C3…: legenda + takes de cada um (sem repetir os trechos dos
// anteriores) e guarda a "foto" de cada criativo. "Gerar os criativos" depois só grava; clicar no cartão abre o criativo.
let prepLeva = null;
const vidSig = () => S.publico + '|' + S.videos.map(v => `${v.id}:${(v.shots || []).length}:${(v.shots || []).filter(x => x.claude || x.vis).length}`).join('|') + `|b${S.brinde && S.brinde.tem ? S.brinde.itens.map(i => i.nome).join(',') || 1 : 0}`;
const fotoValida = (f) => !!(f && f.sig === vidSig() && f.plan && f.plan.length);
const levaPronta = () => !!S.fila.length && fotoValida(S.fotoC1) && S.fila.every(it => fotoValida(it.foto));
function mostrarLeva() {
  if (pipeRunning) return;
  serieCards(1 + S.fila.length); $('serieCards').classList.add('leva'); $('pipeList').innerHTML = ''; $('pipeTit').textContent = 'Preparando sozinho: áudios e takes';
  $('pipeCancel').textContent = prepLeva ? 'Parar' : 'Fechar'; levaCards();
}
function levaCards() { // o estado de cada cartão a partir do que já existe (o que está rodando agora é marcado na hora)
  if (pipeRunning || !S.fila.length || $('pipe').hidden || SERIE.n !== 1 + S.fila.length) return;
  const c1 = S.versao === 'C1';
  const marca = (c, id, ok) => { if (ok) etapa(c, id, 'done'); else if (SERIE.est[c] && SERIE.est[c][id] === 'done') etapa(c, id, ''); };
  marca(0, 'voz', !!(S.fotoC1 || (c1 && S.narration))); marca(0, 'tratada', !!(S.fotoC1 || (c1 && S.narration)));
  marca(0, 'legenda', !!(S.fotoC1 || (c1 && S.blocks.length))); marca(0, 'takes', fotoValida(S.fotoC1) || (c1 && S.plan.some(p => p && !p.faltou)));
  S.fila.forEach((it, k) => { marca(k + 1, 'voz', true); marca(k + 1, 'tratada', !!(it.transcrito || it.foto)); marca(k + 1, 'legenda', !!(it.transcrito || it.foto)); marca(k + 1, 'takes', fotoValida(it.foto)); });
  const n = 1 + S.fila.length, prontos = [fotoValida(S.fotoC1), ...S.fila.map(it => fotoValida(it.foto))].filter(Boolean).length;
  { // os números de cada parte, para ver na hora se algum áudio ou take ficou de fora
    const transc = (S.words || S.fotoC1 ? 1 : 0) + S.fila.filter(it => it.transcrito || it.foto).length;
    const sh = S.videos.filter(v => v.pool !== 'brinde').flatMap(v => v.shots || []), ncl = sh.filter(x => x.claude).length;
    $('pipeResumo').hidden = false;
    $('pipeResumo').textContent = `Áudios transcritos: ${transc} de ${n} · ` + (S.videos.length ? `Takes: ${sh.length} separados${ncl ? `, ${ncl} conferidos por ${iaMin()}` : anaBusy ? ' (separando…)' : descrevendo ? ` (${iaMin()} está analisando…)` : ''}` : vidFilesSel.length ? 'Vídeos: separando os takes…' : 'Vídeos brutos: ainda não enviados') + ` · Takes encaixados: ${prontos} de ${n}`;
  }
  const c1ok = fotoValida(S.fotoC1) || (c1 && S.plan.some(p => p && !p.faltou));
  if (!prepLeva) status('stPipe', prontos === n ? `Os ${n} áudios estão transcritos e com os takes encaixados. Clique num criativo para conferir; "Gerar os criativos" grava todos.`
    : c1ok ? `C1 pronto. Na geração, os vídeos do C1 saem primeiro; depois cada áudio seguinte é transcrito e montado na vez dele, um por um, com os takes que ${iaMin()} já analisou.`
    : !S.videos.length ? 'Transcrevendo o C1. Os takes são encaixados assim que os vídeos forem separados.' : 'Transcrevendo o C1 e separando os takes…', prontos === n || c1ok ? 'ok' : '');
  $('serieCards').querySelectorAll('.sc').forEach((el2, i) => { const ok = i === 0 ? fotoValida(S.fotoC1) : fotoValida(S.fila[i - 1] && S.fila[i - 1].foto); el2.classList.toggle('abre', ok); el2.classList.toggle('atual', i === criativoAtual()); el2.title = ok ? 'Abrir este criativo para conferir os takes' : ''; });
}
function somarTrechos(acc, plan) { for (const p of plan || []) if (p && !p.faltou) { (acc.porVideo[p.videoId] = acc.porVideo[p.videoId] || []).push([p.in, p.out]); acc.shots.push(p.shotId); } return acc; }
function guardarFotoAtual() { // o criativo aberto guarda as mudanças feitas nele (trocas de take, legenda)
  if (!S.fila.length || S.prontos.length || !S.plan.length) return;
  const c = criativoAtual(), f = { ...vmFoto(), sig: vidSig() };
  if (c === 0) S.fotoC1 = f; else if (S.fila[c - 1]) S.fila[c - 1].foto = f;
}
async function prepararLeva() {
  if (prepLeva) return prepLeva;
  if (!S.fila.length || cortarSil() || S.versao !== 'C1' || S.prontos.length) return;
  try { if (VMS.rodando) return; } catch {}
  if (pipeRunning || alignBusy || anaBusy || descrevendo || gravandoAgora) return; // tenta de novo quando terminar
  if (!S.narration || !S.blocks.length || !S.videos.length || !S.videos.every(v => v.shots && v.shots.length)) return;
  if (levaPronta()) { mostrarLeva(); return; }
  prepLeva = (async () => {
    S.levaRodando = true; pipeStop = false; mostrarLeva(); $('pipeCancel').textContent = 'Parar';
    const sig = vidSig(), n = 1 + S.fila.length, usado = { porVideo: {}, shots: [] };
    const passo = (m) => { status('stPipe', m); };
    let falhou = '';
    try {
      // C1: a narração aberta
      if (!S.plan.some(p => p && !p.faltou)) { etapa(0, 'takes', 'work'); passo(`C1: encaixando os takes…`); evitarTrechos(null, null); await planBest(); }
      S.fotoC1 = { ...vmFoto(), sig }; somarTrechos(usado, S.plan); etapa(0, 'takes', 'done'); prog('pPipe', 1 / n);
      const ganchos = somarTrechos({ porVideo: {}, shots: [] }, S.plan.filter(p => p && !p.faltou && S.slots[p.slot] && S.slots[p.slot].t0 < GANCHO_S));
      for (let k = 0; k < S.fila.length; k++) {
        const it = S.fila[k], c = k + 1, v = 'C' + (k + 2);
        if (fotoValida(it.foto)) { somarTrechos(usado, it.foto.plan); somarTrechos(ganchos, it.foto.plan.filter(p => p && !p.faltou && it.foto.slots[p.slot] && it.foto.slots[p.slot].t0 < GANCHO_S)); continue; }
        if (pipeStop) throw new Error('parado');
        setVersao(v); etapa(c, 'tratada', 'work'); passo(`${v}: lendo e tratando o áudio…`);
        await carregarAudio(it.files, it.nome, it); etapa(c, 'tratada', 'done');
        etapa(c, 'legenda', 'work'); passo(`${v}: ${it.transcrito ? 'montando a legenda' : 'transcrevendo'}…`);
        await alignNow(); it.transcrito = true; etapa(c, 'legenda', 'done');
        if (pipeStop) throw new Error('parado');
        etapa(c, 'takes', 'work'); passo(`${v}: encaixando os takes (o corpo igual ao do C1 onde a fala se repete, o gancho com takes próprios)…`);
        await encaixarComoReferencia(S.fotoC1, ganchos);
        it.foto = { ...vmFoto(), sig }; somarTrechos(usado, S.plan); somarTrechos(ganchos, S.plan.filter(p => p && !p.faltou && S.slots[p.slot] && S.slots[p.slot].t0 < GANCHO_S)); etapa(c, 'takes', 'done'); prog('pPipe', (c + 1) / n); renderFila();
      }
    } catch (e) { falhou = e && e.message === 'parado' ? 'parado' : (e && e.message || String(e)); }
    finally {
      // volta para o C1, do jeito que estava
      try { if (S.versao !== 'C1' && S.fotoC1) { setVersao('C1'); vmVoltar(S.fotoC1, ''); } } catch (e) { console.warn('voltar ao C1', e); }
      S.levaRodando = false; prepLeva = null; $('pipeCancel').textContent = 'Fechar'; renderFila(); levaCards();
      if (falhou === 'parado') status('stPipe', 'Parei a preparação. O que já ficou pronto está guardado.', '');
      else if (falhou) status('stPipe', 'A preparação da leva parou: ' + falhou, 'err');
      else { const m = `Os ${n} áudios estão transcritos e com os takes encaixados (como nos seus criativos: mesmo corpo de imagens onde a fala se repete, gancho diferente em cada um). Indo para a Exportação.`; status('stPipe', m, 'ok'); setTimeout(autoExportar, 600); }
    }
  })();
  return prepLeva;
}
// clicar no cartão abre aquele criativo (C1, C2…) para conferir e trocar takes antes de gravar
async function abrirDaLeva(c) {
  if (prepLeva || pipeRunning || S.prontos.length || c === criativoAtual()) return;
  const f = c === 0 ? S.fotoC1 : S.fila[c - 1] && S.fila[c - 1].foto; if (!fotoValida(f)) return;
  guardarFotoAtual(); setVersao('C' + (c + 1)); S.levaRodando = true; try { vmVoltar(f, `Abri o C${c + 1}: ${f.plan.filter(p => p && !p.faltou).length} takes encaixados.`); } finally { S.levaRodando = false; }
  levaCards(); go('s5', true);
}
$('serieCards').addEventListener('click', e => { const sc = e.target.closest('.sc.abre'); if (sc) abrirDaLeva(+sc.dataset.c).catch(err => toast(err.message, 'err')); });
// ---------- Modelo da série ----------
// O 1º criativo feito define o padrão dos outros: onde o brinde entra (posição no vídeo) e o ritmo. Nos criativos
// seguintes (outro áudio, outra voz, outro roteiro) isso é aplicado sozinho, sem perguntar de novo.
function guardarModelo() {
  if (!S.plan.length || !S.narration) return;
  if (S.modelo && S.modelo.versao !== S.versao && S.modelo.versao === 'C1') return; // o C1 manda; os outros não mudam o modelo
  const dur = S.narration.duration;
  S.modelo = { versao: S.versao, brindeFrac: S.plan.filter(p => p && p.brinde).map(p => +(S.slots[p.slot].t0 / dur).toFixed(3)), velocidade: +$('velCortes').value || 1, feitoEm: Date.now() };
  aplicarBrinde();
}
function numVersao() { return +String(S.versao).slice(1) || 1; }
// abre o próximo criativo da leva: troca a narração pela do item k da fila (C2 = k 0)
async function abrirProximo(k) {
  const it = S.fila[k]; if (!it) throw new Error('não há mais áudio na leva');
  if (!S.prontos.length) throw new Error('grave o criativo anterior primeiro');
  const u = usadoAteAqui(); evitarTrechos(u.porVideo, u.shots); hist.limpar(); setVersao('C' + (k + 2));
  if (fotoValida(it.foto)) { vmVoltar(it.foto, ''); it.usouFoto = true; return; } // já transcrito e com os takes encaixados
  it.usouFoto = false;
  if (S.legModo === 'colar') setLegModo('transcrever'); $('blocos').value = ''; S.blocksManual = false;
  await carregarAudio(it.files, it.nome, it);
}
// troca a narração por estes arquivos (com "Recortar os silêncios", o mesmo tratamento da montagem)
async function carregarAudio(f, nome, it = {}) {
  S.vozId = it.vozId || ''; S.vozNome = it.voz || '';
  if (cortarSil()) { // mesmo tratamento da montagem (partes nas pausas + atropelamento escolhido), sem abrir a linha do tempo
    status('stNarr', `Recortando os silêncios de ${nome}…`);
    const partes = []; for (const arq of f) { const ab = await decodeFile(arq); let x = toMono(ab); if (ab.sampleRate !== PM.SR) x = await resample(x, ab.sampleRate, PM.SR); const ps = x.length / PM.SR >= 6 ? PM.dividirNasPausas(x) : [[0, x.length]]; for (const [a, b] of ps) partes.push({ p: PM.prepararTake(x.slice(a, b), mt.cfg), ativo: true, parteDe: ps.length > 2 ? arq.name : null }); }
    const mix = PM.mixar(partes, mt.cfg);
    await useNarrationMix({ samples: mix.y, sampleRate: PM.SR, words: null, takes: partes.length, lufs: mix.lufs }, { quieto: true }); S.narrOrigem = nome;
    S.rotDoCriativo = it.roteiro || null; if (it.gerada) S.narrGerada = true;
  } else await useNarrationFiles(f, nome, !!it.gerada, false, true, it.roteiro || null);
}
async function planProximo() {
  if (S.fotoC1 && S.fotoC1.plan && S.fotoC1.plan.length) { const u0 = usadoAteAqui(); evitarTrechos(null, null); await encaixarComoReferencia(S.fotoC1, null); S.repPor = S.repPor || {}; S.repPor[S.versao] = 0; return; }
  await planBest();
  const u = usadoAteAqui(); S.repPor = S.repPor || {}; S.repPor[S.versao] = 0; if (!S.prontos.length) return;
  const falt = S.plan.filter(p => !p || p.faltou).length;
  if (falt) { // faltou imagem sem os trechos já usados: libera os trechos (o take usado continua perdendo pontos)
    evitarTrechos(null, u.shots); await planBest(); S.repPor[S.versao] = repetidosEntreCriativos(u);
  }
}
function fraseDaLeva() {
  const n = S.prontos.length, rep = Object.values(S.repPor || {}).reduce((a, b) => a + b, 0);
  return `${n} criativos prontos (C1 a C${n}). ` + (rep ? `${rep} take${rep > 1 ? 's' : ''} ${rep > 1 ? 'usam' : 'usa'} um trecho que também está em outro criativo, porque faltou imagem diferente.` : 'Nenhum trecho de vídeo se repete entre eles.') + ' Baixe todos na etapa Exportar.';
}
function renderProntos() {
  const box = $('prontos'); if (!box) return;
  box.hidden = !S.prontos.length; if (S.prontos.length) $('dbUm').open = true;
  // painel final: os criativos agrupados por voz; em cada voz, quantos existem e um botão para gerar mais variações
  const grupos = new Map();
  S.prontos.forEach((x, i) => { const k = x.voz || x.vozId || x.origem || 'Voz do áudio enviado'; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push({ x, i }); });
  const item = ({ x, i }) => `<div class="pr"><b>${esc(x.versao)} · ${num(x.dur, 1)} s · ${x.takes} takes</b><small class="mute">${esc(x.voz ? x.origem || '' : x.origem || '')}</small><button class="btn sm pri" data-pr="${i}" data-q="mp4">Baixar MP4</button><button class="btn sm" data-pr="${i}" data-q="pacote">Pacote (.zip)</button>${x.tl ? `<button class="btn sm" data-pr="${i}" data-q="tl">Timeline</button>` : ''}</div>`;
  box.innerHTML = (S.prontos.length > 1 ? `<div class="pr todos"><b>${S.prontos.length} criativos prontos · ${grupos.size} voz${grupos.size > 1 ? 'es' : ''}</b><small class="mute">${S.prontos.map(x => x.versao).join(', ')}</small><button class="btn sm pri" data-pr="-1" data-q="zip">Baixar todos (.zip)</button></div>` : '')
    + [...grupos.entries()].map(([voz, L]) => `<div class="pv"><div class="pv-t"><b>Voz: ${esc(voz)}</b><span class="mute sm">${L.length} criativo${L.length > 1 ? 's' : ''} · ${num(L.reduce((a, y) => a + y.x.dur, 0), 0)} s</span>
      <label class="inl m0"><input type="number" min="1" max="${VM_MAX}" value="3" data-nv="${L[0].i}" aria-label="Quantas variações"> variações</label><button class="btn sm" data-mais="${L[0].i}">+ Gerar com esta voz</button></div>
      <div class="pv-l">${L.map(item).join('')}</div></div>`).join('');
  const faltam = S.fila.length - (numVersao() - 1);
  $('c2Box').hidden = !(faltam > 0 && S.render && !pipeRunning); if (faltam > 0) $('btnC2').textContent = faltam > 1 ? `Fazer os outros ${faltam} criativos` : `Fazer o C${numVersao() + 1}`;
}
// mais N variações com a voz de um criativo pronto: o mesmo áudio (sem gastar crédito), takes e visual diferentes
async function variarComVoz(i, n) {
  const x = S.prontos[i]; if (!x) return;
  if (pipeRunning || VMS.rodando) { toast('Espere terminar o que está rodando.', 'err'); return; }
  const k = (+x.versao.slice(1) || 1) - 1; // C1 → matriz; C2 → fila[0]…
  const alvo = k === 0 ? 'arq0' : 'arq' + k;
  if (k > 0 && !S.fila[k - 1]) { toast('Não achei o áudio deste criativo nesta sessão.', 'err'); return; }
  segSet('vmFonte', 'arq'); VMS.fonteManual = true; vmFonteUi();
  VMS.arqOff = new Set(vmArqs().map(a => a.voice_id).filter(id => id !== alvo)); vmRenderArqs();
  segSet('vmModoQtd', 'voz'); $('vmN').value = Math.max(1, Math.min(VM_MAX, n || 3)); vmRenderQtd(); vmTotal();
  go('s6', true); $('dbAjustes').open = true; setTimeout(() => { const el2 = $('vmCard'); el2 && el2.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 200);
  toast(`Gerando ${$('vmN').value} variações com a voz de ${x.versao} (${x.voz || x.origem || 'áudio enviado'})…`, 'ok');
  try { await vmRodar(); } finally { vmAplicarPadraoSalvo(); VMS.arqOff.clear(); try { vmRenderArqs(); vmModoUi(); vmRenderQtd(); vmTotal(); } catch {} }
}
// o .zip da leva: C1.mp4, C2.mp4… (os vídeos entram sem serem copiados na memória)
async function baixarLevaZip() {
  const L = S.prontos.filter(x => x.mp4); if (!L.length) return;
  const grupos = emPartes(L.map(x => ({ name: `${x.versao}.mp4`, data: x.mp4 }))), base = nomeProduto();
  for (let g = 0; g < grupos.length; g++) await saveFile(grupos.length > 1 ? `${base}_parte${g + 1}.zip` : `${base}.zip`, await makeZip(grupos[g]), 'stRender');
}
$('prontos').addEventListener('click', e => {
  const mais = e.target.closest('[data-mais]'); if (mais) { const i = +mais.dataset.mais; const inp = $('prontos').querySelector(`[data-nv="${i}"]`); variarComVoz(i, inp ? +inp.value : 3).catch(err => toast(err && err.message || String(err), 'err')); return; }
  const b = e.target.closest('[data-pr]'); if (!b) return;
  if (b.dataset.q === 'zip') { b.disabled = true; baixarLevaZip().finally(() => { b.disabled = false; }); return; }
  const x = S.prontos[+b.dataset.pr]; if (!x) return;
  if (b.dataset.q === 'tl') { abrirTimeline(x.tl, b); return; }
  saveFile(b.dataset.q === 'mp4' ? `${x.nome}.mp4` : `${x.nome}_pacote.zip`, b.dataset.q === 'mp4' ? x.mp4 : x.pacote, 'stRender'); });
// os criativos que faltam na leva, a partir do que já está gravado (botão da etapa Exportar)
async function fazerRestantes(passo = () => {}) {
  S.levaRodando = true; try {
  for (let k = numVersao() - 1; k < S.fila.length; k++) { const v = 'C' + (k + 2);
    passo(`Guardando o ${S.versao}…`); await guardarCriativo();
    passo(`${v}: lendo o áudio…`); await abrirProximo(k);
    passo(`${v}: transcrevendo…`); await alignNow();
    passo(`${v}: escolhendo os takes (sem os já usados)…`); await planProximo();
    passo(`${v}: gravando…`); await renderNow(); }
  await guardarCriativo();
  return fraseDaLeva();
  } finally { S.levaRodando = false; }
}
$('btnC2').addEventListener('click', async () => {
  if (pipeRunning) return; const b = $('btnC2'); b.disabled = true;
  try { const m = await fazerRestantes(t => status('stRender', t)); status('stRender', m, 'ok'); toast(m, 'ok'); go('s6', true); await baixarLevaZip(); }
  catch (e) { status('stRender', 'Não consegui fazer os outros criativos: ' + (e && e.message || e), 'err'); }
  finally { b.disabled = false; renderProntos(); }
});
$('tirarPausas').addEventListener('change', () => {
  $('compactar').checked = $('tirarPausas').checked; save();
  if (!S.narrFiles || pipeRunning) return;
  if (S.plan.length) toast('Vale para a próxima narração. Para aplicar nesta, clique em "Processar de novo" (a legenda e a seleção são refeitas).', '');
  else useNarrationFiles(S.narrFiles, S.narrOrigem, S.narrGerada, true).catch(() => {});
});
$('btnReprocess').addEventListener('click', () => S.narrFiles && useNarrationFiles(S.narrFiles, S.narrOrigem, S.narrGerada, true).catch(() => {}));

function opcoesNarracao(gerada, origem) {
  const daIA = gerada || /Gemini/.test(origem || '');
  // as pausas entre as frases saem sempre, em todo áudio (enviado, importado ou voz gerada, agora e nas próximas levas)
  // v102: por dentro da frase nada é cortado (as medidas estão em js/audio.js, acharPausas)
  return { compactar: true, atropeloMs: +$('atropeloFr').value || 0, velocidade: ritmoRef() ? 1 : +$('velocidade').value, tratar: $('tratarVoz').checked };
}
async function useNarrationFiles(files, origem, gerada, sameAudio = false, quieto = false, rotCriativo = null) {
  S.rotDoCriativo = rotCriativo; // roteiro deste criativo (C2, C3…); sem ele, vale o campo Roteiro 1
  if (!gerada) { S.vozId = ''; S.vozNome = ''; }
  BRINDE.marcados.clear(); BRINDE.desmarcados.clear(); // marcações à mão valem para a narração em que foram feitas
  S.narrFiles = files; S.narrOrigem = origem; S.narrGerada = gerada; stepState('s1', 'work'); prog('pNarr', 0.92);
  try {
    // voz gerada no Gemini sai sempre sem as pausas entre as partes; áudio enviado segue a caixinha
    S.narration = await buildNarration(files, opcoesNarracao(gerada, origem), m => status('stNarr', m));
    S.pausasTiradas = S.narration.pausas || null;
  } catch (e) { stepState('s1', 'err'); status('stNarr', 'Não consegui ler o áudio: ' + e.message, 'err'); throw e; }
  narracaoPronta(origem, gerada, sameAudio); updateProj();
  if (quieto) return;
  if (sameAudio || pipeRunning) { if (sameAudio && !pipeRunning) { go('s2', true); alignNow().catch(() => {}); } return; }
  S.words = null; S.blocks = S.legModo === 'colar' ? S.blocks : []; refreshButtons(); renderFila();
  // a transcrição já começa aqui, sem precisar abrir a etapa Legenda
  toast(`Narração pronta (${num(S.narration.duration, 1)} s). Já estou transcrevendo${S.fila.length ? ' o C1' : ''}.`, 'ok');
  if (S.legModo !== 'colar') alignNow().catch(() => {});
}
function narracaoPronta(origem, gerada, sameAudio, rotulo = '') {
  $('narrPlayer').src = URL.createObjectURL(encodeWav(S.narration.samples, S.narration.sampleRate)); $('narrPlayer').hidden = false;
  if (!rotulo) { $('narrDropTxt').textContent = gerada ? `Narração gerada · ${origem}` : `${origem} · trocar arquivo`; $('dropNarr').classList.add('has'); }
  const P = S.pausasTiradas;
  const pz = P && !rotulo ? (P.seg >= 0.05 ? ` Tirei ${num(P.seg, 1)} s de pausa entre as frases (${P.n})${P.ar ? `; em ${P.ar} a frase seguinte entra ${P.atropelo || 0} ms por cima` : ''}. Por dentro das frases não mexi.` : ' Não havia pausa entre frases para tirar.') : '';
  prog('pNarr', 1); status('stNarr', `Narração pronta: ${num(S.narration.duration)} s · ${rotulo || origem}.${pz}`, 'ok');
  fichaNarracao(origem, gerada);
  S.words = null; S.transcript = ''; S.transcriptFix = ''; S.blocks = []; fitCache = null; S.slots = []; S.plan = []; S.render = null;
  if (!sameAudio) S.blocksManual = S.legModo === 'colar' && blockLines().length > 0;
  $('btnReprocess').disabled = !S.narrFiles; drawWave(); stepState('s1', 'done'); ['s2', 's4', 's5', 's6'].forEach(s => stepState(s)); refreshButtons();
  try { if (!VMS.rodando && !pipeRunning && !S.levaRodando) vmLevaMudou(); } catch { /* variações ainda não montaram */ }
}
function fichaNarracao(origem, gerada) {
  const pk = picoDb(S.narration.samples); const regs = speechRegions(S.narration.samples, S.narration.sampleRate, { minSilMs: 150 }); const voz = regs.reduce((a, [x, y]) => a + y - x, 0);
  $('narrInfo').innerHTML = `<dt>Duração</dt><dd>${num(S.narration.duration, 2)} s</dd><dt>Fala</dt><dd>${num(voz, 1)} s de voz · ${regs.length} trechos</dd><dt>Pico</dt><dd>${num(pk, 1)} dBFS</dd><dt>Origem</dt><dd>${esc(gerada ? 'ElevenLabs' : origem)}</dd>${S.narrFiles ? `<dt>Arquivos</dt><dd>${S.narrFiles.length}</dd>` : ""}`;
  $('narrResumo').textContent = `${num(S.narration.duration, 2)} s · ${regs.length} trechos de fala`;
}
function drawWave() {
  const c = $('wave'), g = c.getContext('2d'); const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H); if (!S.narration) return;
  const css = getComputedStyle(document.documentElement);
  const acc = css.getPropertyValue('--acc-tx').trim() || '#c80f5c';
  const regs = speechRegions(S.narration.samples, S.narration.sampleRate), dur = S.narration.duration;
  g.fillStyle = temaEfetivo() === 'dark' ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'; for (const [a, b] of regs) g.fillRect(a / dur * W, 0, (b - a) / dur * W, H);
  const p = peaks(S.narration.samples, W); g.fillStyle = acc;
  for (let i = 0; i < W; i++) { const h = Math.max(1, p[i] * H * 0.95); g.fillRect(i, (H - h) / 2, 1, h); }
}

// ---------- 2) legenda (do roteiro, se a voz foi gerada dele; senão, da transcrição do áudio) ----------
const blockLines = () => $('blocos').value.split('\n').map(s => s.trim()).filter(Boolean);
// modo da legenda: transcrever do áudio, ou colar os blocos prontos (o app só encaixa na fala)
S.legModo = 'transcrever';
function setLegModo(v) {
  S.legModo = v; segSet('legModo', v);
  for (const e of document.querySelectorAll('.soTranscrever')) e.hidden = v === 'colar';
  $('btnAlign').textContent = v === 'colar' ? 'Encaixar na fala' : 'Transcrever e encaixar';
  $('legAjuda').textContent = v === 'colar' ? 'Cole o roteiro inteiro já dividido: uma linha = um bloco, exatamente como deve aparecer. Eu não mudo nenhuma palavra, só acho o tempo de cada uma na narração.' : 'Uma linha = um bloco. A ordem das palavras nunca muda.';
  $('blocos').placeholder = v === 'colar' ? 'Mulher!\nVocê\nvai arrasar\ncom esse kit\n…' : '';
  if (v === 'colar') { S.blocksManual = true; S.legSrc = 'manual'; } else { S.blocksManual = false; }
  save();
}
segInit('legModo', v => { setLegModo(v); if (v === 'transcrever' && S.narration) { S.blocksManual = false; alignNow().catch(() => {}); } });
const normW = t => stripAccents(String(t).toLowerCase()).replace(/[^a-z0-9]+/g, '');
function splitText(t) { return splitBlocks(t, { maxChars: +$('maxChars').value || 14, publico: 'M' }); }
$('btnSplit').addEventListener('click', () => {
  const base = blockLines().join(' ') || S.transcript; if (!base) return;
  $('blocos').value = splitText(base).join('\n'); save();
  if (S.words && S.narration) applyAlignment(true).then(() => status('stAlign', 'Blocos divididos de novo e encaixados na fala.', 'ok'));
});
asr.onProgress(p => {
  const baixando = () => p.modelo === 'turbo' ? `Baixando o Whisper large-v3 Turbo (só na 1ª vez${p.mb ? `, ${p.mb} MB` : ''})… ${Math.round(p.frac * 100)}%` : `Baixando o modelo de transcrição (só na 1ª vez)… ${Math.round(p.frac * 100)}%`;
  if (p.stage === 'aviso') { toast(p.msg, 'err'); status(S.asrDono === 'montagem' ? 'mtStatus' : 'stAlign', p.msg); return; }
  if (S.asrDono === 'montagem') { if (p.stage === 'modelo') status('mtStatus', p.cached ? 'Modelo de transcrição já estava guardado no navegador.' : baixando()); return; }
  if (p.stage === 'modelo') { prog('pAlign', p.frac * 0.6); status('stAlign', p.cached ? 'Modelo de transcrição já estava guardado no navegador.' : baixando()); }
  else if (p.stage === 'iniciando') {
    prog('pAlign', 0.62); status('stAlign', 'Iniciando a transcrição…');
    clearTimeout(window.__asrIni); window.__asrIni = setTimeout(() => { if (/^Iniciando a transcrição/.test($('stAlign').textContent)) status('stAlign', 'Iniciando a transcrição… está demorando mais que o normal. Se não andar em 1 minuto, recarregue a página (Ctrl+F5 ou Cmd+Shift+R) e use o Google Chrome.'); }, 60000);
  }
  else if (p.stage === 'transcrevendo') { clearTimeout(window.__asrIni); prog('pAlign', 0.66 + 0.24 * (p.frac || 0)); status('stAlign', p.recuperando ? `Conferindo trechos com voz que ficaram sem palavra (${p.recuperando})…` : p.partes > 1 ? `Transcrevendo a narração (parte ${p.parte} de ${p.partes})…` : 'Transcrevendo a narração…'); }
});
function calib() { return { advanceMs: +$('advMs').value, prerollMs: +$('preMs').value, postrollMs: +$('postMs').value, minDurMs: +$('minDurMs').value, quantizeMs: 10 }; }
// encaixe: cada palavra do texto ganha o tempo em que é falada (alinhamento forçado por trecho)
let fitCache = null;
let asrFilaP = Promise.resolve();
function transcreverEmFila(x, sr) { const p = asrFilaP.then(() => asr.transcribe(x, sr)); asrFilaP = p.catch(() => {}); return p; }
const TRANSC = new Map(), TRANSC_P = new Map(); // chave do áudio já tratado (+ modelo) → { words, text } / transcrição em andamento
const chaveNarr = (n) => VM.chaveDoAudio(n.samples, n.sampleRate) + '|' + ($('modeloAsr') ? $('modeloAsr').value : '');
// transcreve uma vez por áudio: se já saiu (ou está saindo em segundo plano), aproveita
function transcreverNarr(n) {
  const ch = chaveNarr(n);
  if (TRANSC.has(ch)) return Promise.resolve(TRANSC.get(ch));
  if (TRANSC_P.has(ch)) return TRANSC_P.get(ch);
  const p = transcreverEmFila(n.samples, n.sampleRate)
    .then(r => { const g = { words: r.words, text: String(r.text || '').replace(/\s+/g, ' ').trim() }; TRANSC.set(ch, g); return g; })
    .finally(() => TRANSC_P.delete(ch));
  TRANSC_P.set(ch, p); return p;
}
// v102: ritmo dos criativos de referência. Com a transcrição em mãos: a frase entra colada no "Mulher," do começo, o silêncio
// entre as frases quase some e a fala lenta acelera (sem mudar o tom) até o ritmo das referências. As palavras acompanham o tempo novo.
const ritmoRef = () => segVal('ritmoFala') !== 'gravado';
function acertarRitmo() {
  const n = S.narration; if (!n || n.ritmo || !S.words || !S.words.length) return;
  n.ritmo = { feito: false }; let x = n.samples, words = S.words, ab = null, r = null;
  try { ab = colarAbertura(x, n.sampleRate, words); if (ab) { x = ab.samples; words = ab.words; } } catch (e) { console.warn('chamada de abertura', e); }
  if (ritmoRef()) try { const v = +$('velocidade').value || 1; r = ritmoDeReferencia(x, n.sampleRate, words, { alvo: RITMO.alvo * v, maxVel: RITMO.maxVel * Math.max(1, v) }); if (r) { x = r.samples; words = r.words; } } catch (e) { console.warn('ritmo', e); }
  if (!ab && !r) return;
  const jaTirou = n.pausas ? n.pausas.seg : 0, antes = n.duration + jaTirou, dur = x.length / n.sampleRate; // conta desde o áudio enviado
  S.narration = { ...n, samples: x, duration: dur, ritmo: { feito: true, antes, vel: r ? r.vel : 1, de: r ? r.antes : 0, para: r ? r.depois : 0, tirado: (r ? r.tirado : 0) + jaTirou * 1000, chamada: ab ? ab.palavra : '', chamadaMs: ab ? ab.ms : 0 } };
  S.words = words; fitCache = null; TRANSC.set(chaveNarr(S.narration), { words: words.map(w => ({ ...w })), text: S.transcript });
  const v = $('narrPlayer').src; $('narrPlayer').src = URL.createObjectURL(encodeWav(x, n.sampleRate)); if (/^blob:/.test(v)) URL.revokeObjectURL(v);
  drawWave(); fichaNarracao(S.narrOrigem, S.narrGerada);
  const q = S.narration.ritmo, f = [`Narração pronta: ${num(dur)} s · ${S.narrOrigem}.`];
  if (r) f.push(q.vel > 1 ? `No ritmo das referências: de ${num(antes, 1)} s para ${num(dur, 1)} s, ${num(q.vel)}× mais rápida sem mudar o tom.` : `A fala já vinha no ritmo das referências; ficou com ${num(dur, 1)} s.`);
  if (q.tirado >= 50) f.push(`Tirei ${num(q.tirado / 1000, 1)} s de silêncio.`);
  if (ab) f.push(`Depois de "${q.chamada}" a frase entra direto.`);
  status('stNarr', f.join(' '), 'ok');
}
async function fitLines(lines) {
  const key = lines.join('\n') + '|' + S.narration.duration + '|' + (S.words ? S.words.length : 0);
  if (fitCache && fitCache.key === key) return fitCache;
  const r = await asr.encaixar(S.narration.samples, S.narration.sampleRate, lines, S.words, m => status('stAlign', m));
  fitCache = { key, ...r }; return fitCache;
}
async function applyAlignment(refresh = false) {
  const lines = blockLines(); const dur = S.narration.duration;
  const r = await fitLines(lines);
  const cal = calibrateCapcut(r.blocks, dur, calib());
  S.blocks = cal.map((b, i) => ({ ...b, words: r.blocks[i].words, matchedFrac: r.blocks[i].matchedFrac, cats: categoriasDaFala(b.text) }));
  try { marcarVersao('leg', 'Legenda gerada da fala'); } catch {}
  if (refresh) {
    renderSrtTable(); analyzeSpeech();
    if (S.plan.length) { S.slots = []; S.plan = []; S.sync = []; stepState('s4'); stepState('s5'); stepState('s6'); renderBoard(); toast('A legenda mudou: faça a seleção dos takes de novo.', ''); }
    refreshButtons(); schedulePreview();
  }
  return { ok: r.okFrac, asr: r.asrFrac };
}
let alignBusy = null;
async function alignNow() {
  if (alignBusy) return alignBusy;
  if (!S.narration) { status('stAlign', 'Envie a narração na etapa 1 primeiro.', 'err'); throw new Error('sem narração'); }
  if (S.legModo === 'colar' && !blockLines().length) { status('stAlign', 'Cole os blocos da legenda (uma linha por bloco) e clique em Encaixar na fala.', 'err'); stepState('s2'); throw new Error('sem blocos'); }
  if (S.legModo === 'colar') {
    S.blocksManual = true;
    // colou um parágrafo inteiro numa linha só? divide essas linhas longas no padrão (as outras ficam como estão)
    const ls = blockLines(), longas = ls.filter(l => l.length > 40).length;
    if (longas) { $('blocos').value = ls.flatMap(l => l.length > 40 ? splitText(l) : [l]).join('\n'); toast(`Dividi ${longas} linha${longas > 1 ? 's longas' : ' longa'} em blocos de legenda.`, ''); }
  }
  $('btnAlign').disabled = true; ui.ocupado($('btnAlign'), true); prog('pAlign', 0.02); stepState('s2', 'work');
  alignBusy = (async () => {
    try {
      if (!S.words) { const g = await transcreverNarr(S.narration); S.words = g.words.map(w => ({ ...w })); S.transcript = g.text; } // já transcrito em segundo plano: não espera de novo
      acertarRitmo();
      prog('pAlign', 0.95);
      const rot = String(S.rotDoCriativo != null ? S.rotDoCriativo : $('roteiro').value).trim();
      let cob;
      if (S.blocksManual && blockLines().length) { cob = (await applyAlignment()).asr; S.legSrc = S.legSrc || 'manual'; }
      else {
        // texto: o roteiro (se a voz foi gerada dele) ou a transcrição; o Claude revisa e divide no estilo do exemplo
        const usarRoteiro = S.narrGerada && rot;
        let texto = usarRoteiro ? rot : S.transcript; $('trocasNote').hidden = true; let viaClaude = false;
        if (aiOk && $('revisar').checked) {
          status('stAlign', `${quemIA()} está ${usarRoteiro ? '' : 'revisando e '}dividindo a legenda…`); prog('pAlign', 0.96);
          try {
            const r = await legendaComClaude(texto, { produto: prodIA(), publico: S.publico, revisar: !usarRoteiro });
            if (r.ok) {
              $('blocos').value = r.blocos.join('\n'); viaClaude = true; S.transcriptFix = !usarRoteiro;
              const n = r.trocas.length; $('trocasNote').hidden = !n;
              $('trocasNote').textContent = n ? `${quemIA()} corrigiu ${n} trecho${n > 1 ? 's' : ''} que o reconhecimento ouviu errado: ${r.trocas.slice(0, 12).map(([a, b]) => `"${a}" → "${b}"`).join(', ')}${n > 12 ? '…' : ''}.` : '';
            }
          } catch (e) {
            if (ehSemCreditos(e)) { if (motor() === 'claude') await semClaudeSegue(); else { marcarSemCreditos(e); toast('O Claude está sem créditos de API: fiz a legenda sem ele.', 'warn'); } }
            else toast('Não deu para usar o Claude na legenda: ' + errorText(e), 'err');
          }
        }
        if (!viaClaude) {
          // sem o Claude: conserta aqui os termos de moda que a transcrição costuma ouvir errado ("Leo céu" → lyocell)
          if (!usarRoteiro) { const c = consertarTermos(texto); if (c.trocas.length) { texto = c.texto; S.transcriptFix = true; const n = c.trocas.length; $('trocasNote').hidden = false;
            $('trocasNote').textContent = `Corrigi ${n} termo${n > 1 ? 's' : ''} que o reconhecimento ouviu errado: ${c.trocas.slice(0, 12).map(([x, y]) => `"${x}" → "${y}"`).join(', ')}${n > 12 ? '…' : ''}. Confira a legenda antes de gravar.`; } }
          $('blocos').value = splitText(texto).join('\n');
        }
        cob = (await applyAlignment()).asr; S.legSrc = usarRoteiro ? 'roteiro' : 'transcricao';
        if (cob < 0.6 && viaClaude) { $('blocos').value = splitText(texto).join('\n'); cob = (await applyAlignment()).asr; }
        if (usarRoteiro && cob < 0.6) { $('blocos').value = splitText(S.transcript).join('\n'); cob = (await applyAlignment()).asr; S.legSrc = 'transcricao'; }
      }
      $('legFonte').textContent = { roteiro: 'Texto: do roteiro', transcricao: S.transcriptFix ? 'Texto: transcrito do áudio e revisado' : 'Texto: transcrito do áudio', manual: 'Texto: o seu (só encaixo na fala)' }[S.legSrc] || '';
      const issues = validateCoverage(S.blocks, S.narration.duration);
      renderSrtTable(); analyzeSpeech(); prog('pAlign', 1); stepState('s2', 'done'); refreshButtons(); save();
      const fracas = S.blocks.filter(b => (b.matchedFrac ?? 1) < 0.5).length;
      status('stAlign', `${S.blocks.length} blocos encaixados na fala, palavra por palavra${fracas ? ` · confira os ${fracas} blocos marcados` : ' · todos com o tempo confirmado'}${issues.length ? ' · ' + issues.join(' ') : ''}`, issues.length ? 'err' : 'ok');
      toast(`Legenda pronta: ${S.blocks.length} blocos.`, 'ok');
      try { atividade('leg', `Legenda pronta${S.versao && S.versao !== 'C1' ? ' · ' + S.versao : ''}`, `${S.blocks.length} blocos · ${num(S.narration.duration, 1)} s de fala`); } catch {}
      schedulePreview();
      encaixarAuto();
    } catch (e) { stepState('s2', 'err'); status('stAlign', 'Falha na transcrição: ' + e.message, 'err'); prog('pAlign', 0); throw e; }
    finally { $('btnAlign').disabled = false; ui.ocupado($('btnAlign'), false); alignBusy = null; refreshButtons(); }
  })();
  return alignBusy;
}
$('modeloAsr').addEventListener('change', () => { asr.setModelo($('modeloAsr').value); if (S.legModo !== 'colar') S.words = null; fitCache = null; save(); toast({ 'large-v3': 'Transcrição com o Whisper large-v3 completo (no servidor).', turbo: 'Transcrição com o Whisper large-v3 Turbo (no navegador).' }[$('modeloAsr').value] || 'Transcrição com o Whisper base (leve).', 'ok'); });
$('btnAlign').addEventListener('click', () => { if (S.legModo !== 'colar') S.words = null; fitCache = null; alignNow().catch(() => {}); });
for (const id of ['advMs', 'preMs', 'postMs', 'minDurMs']) $(id).addEventListener('change', () => { if (S.words && S.narration) applyAlignment(true); });
$('blocos').addEventListener('change', () => {
  S.blocksManual = true; S.legSrc = 'manual'; $('legFonte').textContent = 'Texto: o seu (só encaixo na fala)';
  if (S.words && S.narration) { status('stAlign', 'Encaixando os seus blocos na fala…'); applyAlignment(true).then(() => status('stAlign', `Seus ${S.blocks.length} blocos foram encaixados na fala.`, 'ok')).catch(e => status('stAlign', 'Falha ao encaixar: ' + e.message, 'err')); }
  else if (S.narration) alignNow().catch(() => {});
});
$('btnImportSrt').addEventListener('click', () => $('srtFile').click());
$('srtFile').addEventListener('change', async () => {
  const f = $('srtFile').files[0]; if (!f) return;
  const bl = parseSrt(await f.text());
  if (!bl.length) { status('stAlign', 'Não achei blocos nesse SRT.', 'err'); return; }
  const dur = S.narration ? S.narration.duration : bl[bl.length - 1].end;
  S.blocks = bl.map(b => ({ ...b, words: null, cats: categoriasDaFala(b.text) }));
  if (Math.abs(S.blocks[S.blocks.length - 1].end - dur) > 0.05) S.blocks[S.blocks.length - 1].end = dur;
  $('blocos').value = bl.map(b => b.text).join('\n'); S.blocksManual = true; S.legSrc = 'manual'; $('legFonte').textContent = 'Texto: do SRT enviado';
  renderSrtTable(); analyzeSpeech(); stepState('s2', 'done'); refreshButtons(); try { marcarVersao('leg', 'SRT importado'); } catch {}
  status('stAlign', `SRT importado: ${bl.length} blocos.`, 'ok'); $('srtFile').value = '';
});
function renderSrtTable() {
  $('tblSrt').querySelector('tbody').innerHTML = S.blocks.map((b, i) => {
    const lv = b.matchedFrac === undefined ? '' : b.matchedFrac >= 0.8 ? 'alta' : b.matchedFrac >= 0.5 ? 'media' : 'baixa';
    const conf = lv ? `<span class="conf ${lv}"><svg aria-hidden="true"><use href="#${NIVEL_ICO[lv]}"/></svg>${NIVEL_TXT[lv]}</span>` : '—';
    const curto = b.end - b.start < 0.2 - 1e-3;
    return `<tr class="${lv === 'baixa' ? 'bad' : lv === 'media' || curto ? 'warn' : ''}"><td class="num">${i + 1}</td><td class="num">${fmtSrtTime(b.start)}</td><td class="num">${fmtSrtTime(b.end)}</td><td class="num">${num(b.end - b.start)} s</td><td>${esc(b.text)}</td><td>${conf}</td><td><button class="btn sm" data-play="${i}" aria-label="Ouvir bloco ${i + 1}">▶</button></td></tr>`;
  }).join('');
  const ws = S.blocks.flatMap(b => b.words || []), ok = ws.filter(w => w.ok !== false).length;
  $('srtResumo').textContent = S.blocks.length ? `${S.blocks.length} blocos · ${ws.length ? Math.round(100 * ok / ws.length) + '% das palavras confirmadas · ' : ''}${S.blocks.filter(b => (b.matchedFrac ?? 1) < 0.5).length} para conferir` : '';
}
let stopAt = null;
$('tblSrt').addEventListener('click', e => {
  const b = e.target.closest('[data-play]'); if (!b || !S.narration) return;
  const bl = S.blocks[+b.dataset.play]; const p = $('narrPlayer');
  p.currentTime = bl.start; stopAt = bl.end; p.play().catch(() => {});
});
$('narrPlayer').addEventListener('timeupdate', () => { if (stopAt !== null && $('narrPlayer').currentTime >= stopAt) { $('narrPlayer').pause(); stopAt = null; } });
$('btnCopySrt').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(toSrt(S.blocks)); status('stAlign', 'SRT copiado. Cole num arquivo .srt e importe no CapCut.', 'ok'); }
  catch { status('stAlign', 'O navegador não deixou copiar.', 'err'); }
});
$('btnZipSrt').addEventListener('click', async () => saveFile(`${slug()}_legenda.zip`, await makeZip([{ name: `${slug()}.srt`, data: toSrt(S.blocks) }]), 'stAlign'));

// o que a narração fala → selos (preço, desconto, oferta, CTA)
function analyzeSpeech() {
  const t = S.blocks.map(b => b.text).join(' ') || $('roteiro').value;
  const o = detectOffer(t); S.offer = o;
  const items = [];
  const li = (ok, title, detail) => items.push(`<li class="${ok ? 'yes' : 'no'}"><span class="ic" aria-hidden="true">${ok ? '✓' : '!'}</span><div><b>${esc(title)}</b><br><em>${detail}</em></div></li>`);
  if (!t.trim()) { $('found').innerHTML = '<li><span class="ic" aria-hidden="true">·</span><div><em>Aparece depois da transcrição.</em></div></li>'; return; }
  li(!!o.preco, o.preco ? 'Preço' : 'Preço exato não encontrado', o.preco ? `<span class="sel">R$ ${esc(o.preco)}</span>"${esc(o.precoTrecho)}"` : 'Sem selo de preço (dá para preencher à mão no vídeo final).');
  if (o.desconto) li(true, 'Desconto', `<span class="sel">${esc(o.desconto)}% OFF</span>"${esc(o.descontoTrecho)}"`);
  if (o.oferta) li(true, 'Oferta', `<span class="sel">${esc(o.oferta.top)} · ${esc(o.oferta.big)}</span>"${esc(o.ofertaTrecho)}"`);
  li(o.cta, o.cta ? 'Clique em Saiba Mais' : 'Sem "Clique em Saiba Mais" na fala', o.cta ? `<span class="sel">${esc(o.ctaTop || 'CLIQUE EM')} SAIBA MAIS</span>entra em "${esc(o.ctaTrecho)}"` : 'O selo entra nos últimos 2,6 s mesmo assim.');
  for (const a of o.avisos.filter(a => !/Saiba Mais/.test(a))) items.push(`<li class="no"><span class="ic" aria-hidden="true">!</span><div><em>${esc(a)}</em></div></li>`);
  $('found').innerHTML = items.join('');
  applyOffer();
}
function applyOffer(force = false) {
  const o = S.offer; if (!o) return;
  const set = (id, v) => { if (force || !manual.has(id)) $(id).value = v || ''; };
  set('preco', o.preco); set('desconto', o.desconto); set('porMenos', o.menosDe); set('ofTop', o.oferta?.top); set('ofBig', o.oferta?.big);
  // selo de desconto: liga sozinho quando a narração cita um desconto; você pode ligar/desligar quando quiser
  if (force || !manual.has('descOn')) $('descOn').checked = !!o.desconto;
  descTxt();
  const bits = [o.preco && `preço R$ ${o.preco}`, o.desconto && `${o.desconto}% OFF`, o.menosDe && `por menos de R$ ${o.menosDe}`, o.oferta && `${o.oferta.top} / ${o.oferta.big}`].filter(Boolean);
  $('autoNote').textContent = bits.length ? `Preenchido com o que a narração fala: ${bits.join(' · ')}.` : 'A narração não cita preço nem oferta: esses selos ficam de fora (ou preencha à mão).';
  if (['preco', 'desconto', 'porMenos', 'ofTop', 'ofBig', 'descOn'].some(x => manual.has(x))) { $('autoNote').append(' Você mudou à mão: '); const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = 'voltar para o que a narração fala'; b.onclick = () => { ['preco', 'desconto', 'porMenos', 'ofTop', 'ofBig', 'descOn'].forEach(x => manual.delete(x)); applyOffer(true); save(); schedulePreview(); }; $('autoNote').appendChild(b); }
  schedulePreview();
}
for (const id of ['preco', 'desconto', 'porMenos', 'ofTop', 'ofBig']) $(id).addEventListener('input', () => { manual.add(id); schedulePreview(); });
function descTxt() { $('descTxt').textContent = `${$('desconto').value.trim().replace(/\D/g, '') || '50'}% OFF`; }
$('desconto').addEventListener('input', () => { descTxt(); if ($('desconto').value.trim() && !$('descOn').checked) { $('descOn').checked = true; manual.add('descOn'); } });
$('descOn').addEventListener('change', () => { manual.add('descOn'); descTxt(); schedulePreview(); });
$('descQuando').addEventListener('change', () => schedulePreview());

// ---------- 3) vídeos e takes ----------
const CROPS = [['A', 'Automático'], ['C', 'Centro'], ['L', 'Cortar esquerda (texto)'], ['R', 'Cortar direita (texto)'], ['Z', 'Zoom no centro']];
// texto queimado (letreiro chinês, legenda): o detector roda em segundo plano, um vídeo por vez, enquanto o
// próximo vídeo é separado; a seleção e a gravação esperam ele terminar
const textosPend = new Set();
function esperarTextos(v, p) {
  const mostrar = () => { marcarTextos(v); if (S.videos.includes(v)) { renderVideos(); schedulePreview(); } };
  const job = p.then(async tx => {
    if (!Array.isArray(tx)) return;
    v.textos = tx; if (!v.cropManual) v.crop = 'A'; mostrar();
    // texto no meio da tela: legenda ou marca da roupa? a prova é tirada no próprio vídeo
    try { await provarTextos(v, provar); mostrar(); } catch (e) { console.warn('prova dos textos:', e && e.message || e); }
  }).finally(() => textosPend.delete(job));
  textosPend.add(job);
}
async function textosProntos(onde) {
  if (!textosPend.size || !tratarTexto()) return;
  if (onde) status(onde, 'Procurando legendas e letreiros escritos nos vídeos…');
  await Promise.allSettled([...textosPend]);
}
let vidFilesSel = [];
dropZone('dropVid', $('vidFiles'), files => receberSoltos(files));
dropZone('dropVid1', $('vidFiles1'), files => receberSoltos(files));
// vídeos crus: separa em takes e já manda analisar (com o Claude, se ele estiver ligado)
function receberVideos(files) {
  vidFilesSel = files.filter(f => /^video\//.test(f.type) || EXT_VID.test(f.name)); if (!vidFilesSel.length) return;
  for (const [t, d] of [['vidDropTxt', 'dropVid'], ['vidDropTxt1', 'dropVid1']]) { $(t).textContent = `${vidFilesSel.length} vídeo${vidFilesSel.length > 1 ? 's' : ''} · trocar`; $(d).classList.add('has'); }
  etapasPassos(); analyzeNow().then(() => { if (!$('autoTag').checked || pipeRunning) { encaixarAuto(); return; } descrever().catch(() => {}); }).catch(() => {});
}
$('btnAnalyze').addEventListener('click', () => analyzeNow().catch(() => {}));
let anaBusy = null;
async function analyzeNow() {
  if (anaBusy) return anaBusy;
  const files = vidFilesSel; if (!files.length) { status('stVid', 'Escolha os vídeos.', 'err'); throw new Error('sem vídeos'); }
  $('btnAnalyze').disabled = true; prog('pVid', 0); stepState('s3', 'work');
  anaBusy = (async () => {
    const keep = new Map(S.videos.map(v => [v.name + v.file.size, v]));
    const out = []; let done = 0; const queue = files.slice(), total = files.length; const fails = [];
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift(); const old = keep.get(f.name + f.size);
        if (old) { out.push(old); done++; continue; }
        try {
          if (vez.estado().dono === 'transcrição') status('stVid', 'A voz está sendo transcrita. Os takes começam a ser separados logo em seguida: um trabalho pesado por vez, para não travar o computador.');
          const a = await analyzeVideo(f, fr => { prog('pVid', (done + fr) / total); status('stVid', `Separando os takes de ${f.name} (${done + 1} de ${total})…`); });
          const { textosP, ...info } = a; const nv = { ...info, file: f, crop: info.overlay ? info.overlay.crop : 'C' };
          out.push(nv); if (textosP) esperarTextos(nv, textosP); // "Não mexer": nada a procurar
        } catch (e) { fails.push(`${f.name}: ${e.message}`); }
        done++; prog('pVid', done / total);
      }
    };
    try {
      // um vídeo por vez: com dois ao mesmo tempo o navegador pula quadros e efeitos curtos do Douyin (zoom, borrão)
      // passam entre duas amostras — a análise fica um pouco mais lenta, mas nenhum corte escapa
      await worker();
      out.sort((a, b) => files.indexOf(a.file) - files.indexOf(b.file));
      out.forEach((v, i) => { const id = 'V' + (i + 1); if (v.id !== id) { v.id = id; v.shots = v.shots.map((s, j) => ({ ...s, id: `${id}-S${j + 1}` })); } });
      if (S.prontos.length || S.versao !== 'C1') { S.prontos = []; evitarTrechos(null); setVersao('C1'); renderProntos(); }
      S.videos = [...out, ...S.videos.filter(v => v.pool === 'brinde')]; marcarParecidos(S.videos.filter(v => v.pool !== 'brinde')); S.plan = []; S.slots = []; S.render = null;
      renderVideos(); stepState('s3', out.length ? 'done' : 'err'); ['s4', 's5', 's6'].forEach(x => stepState(x)); S.sync = []; renderBoard(); refreshButtons();
      const nShots = out.reduce((n, v) => n + v.shots.length, 0), seg = out.reduce((n, v) => n + v.shots.reduce((m, s) => m + s.end - s.start, 0), 0);
      status('stVid', `${out.length} vídeos · ${nShots} takes limpos · ${num(seg, 0)} s de imagem aproveitável.${fails.length ? ' Não li: ' + fails.join('; ') : ''}`, fails.length ? 'err' : 'ok');
      try { atividade('takes', `${nShots} takes separados`, `${out.length} vídeo${out.length > 1 ? 's' : ''} cru${out.length > 1 ? 's' : ''} · ${num(seg, 0)} s de imagem aproveitável`); } catch {}
      toast(`${out.length} vídeos analisados: ${nShots} takes limpos.`, 'ok');
      if (!out.length) throw new Error('nenhum vídeo lido');
    } finally { $('btnAnalyze').disabled = false; anaBusy = null; }
  })();
  return anaBusy;
}
let vidFiltro = 'todos';
segInit('vidFiltro', v => { vidFiltro = v; $('vidList').dataset.filtro = v; });
function renderVideos() {
  $('vidList').className = 'vlist'; $('vidList').dataset.filtro = vidFiltro;
  $('vidBar').hidden = !S.videos.length;
  const ex = (s) => [s.sharp > 14 ? '<span class="tag ok">nítido</span>' : '', s.motion > 0.06 ? '<span class="tag">movimento</span>' : '', s.exposicao && s.exposicao !== 'ok' ? `<span class="tag warn">${esc(s.exposicao)}</span>` : '', (s.parecidos || []).length ? `<span class="tag" title="Quase igual a ${esc(s.parecidos.join(', '))}">parecido</span>` : ''].join('');
  $('vidList').innerHTML = S.videos.map(v => {
    const rej = v.rejeitados || []; const aprove = v.shots.reduce((m, s) => m + s.end - s.start, 0);
    const itens = [...v.shots.map(s => ({ t: s.start, html: `<div class="shot" title="${esc(s.desc || '')}"><img src="${thumbAt(v, (s.start + s.end) / 2) || ''}" alt="Take ${esc(s.id)}" loading="lazy"><b>${esc(s.id.split('-')[1])}</b> ${num(s.start, 1)}–${num(s.end, 1)} s<br>
      ${s.qtd > 1 ? `<span class="tag">${s.qtd} peças</span>` : ''}${(s.partes || []).slice(0, 2).map(q => `<span class="tag">${esc(PARTES[q] || q)}</span>`).join('')}${(s.tags || []).slice(0, 2).map(t => `<span class="tag">${esc(TAGS[t] || t)}</span>`).join('')}${s.letreiro && s.letreiro.tipo !== 'nenhum' ? `<span class="tag warn" title="${s.letreiro.tipo === 'todo' ? 'Tem legenda ou letreiro escrito na tela: só entra se nenhum take parecido estiver limpo, e a escrita é apagada' : 'Parte deste take tem escrita na tela: uso o pedaço limpo'}">${s.letreiro.tipo === 'todo' ? 'com escrita' : 'escrita em parte'}</span>` : ''}${(s.problemas || []).map(q => `<span class="tag bad">${esc(PROBLEMAS[q] || q)}</span>`).join('')}${ex(s)}</div>` })),
      ...rej.map(r => ({ t: r.start, html: `<div class="shot off"><img src="${thumbAt(v, (r.start + r.end) / 2) || ''}" alt="Trecho descartado" loading="lazy"><b>${num(r.start, 1)}–${num(r.end, 1)} s</b><br><span class="why">${esc(r.motivos.map(m => MOTIVOS[m] || m).join(', '))}</span></div>` }))].sort((a, b) => a.t - b.t);
    return `<div class="vcard${v.pool === 'brinde' ? ' vbrinde' : ''}"><div class="vhead"><div><b>${esc(v.id)}</b>${v.pool === 'brinde' ? ' <span class="tag" style="background:#c56bd6;color:#fff">brinde</span>' : ''} · ${esc(v.name)} <span class="meta">· ${num(v.duration, 1)} s · ${v.exato ? 'entra como você enviou' : `${v.shots.length} takes usáveis (${num(aprove, 1)} s) · ${rej.length} trechos descartados`}${v.exato ? '' : Array.isArray(v.textos) ? ((n) => n ? ` · escrita na tela em ${n} take${n > 1 ? 's' : ''}` : ' · sem escrita na tela')(v.shots.filter(s => s.letreiro && s.letreiro.tipo !== 'nenhum').length) : v.overlay && v.overlay.crop !== 'C' ? ' · letreiro na borda: enquadrei no lado limpo' : ''}</span></div>
    <label class="inl m0">Enquadramento <select data-crop="${esc(v.id)}" style="width:auto">${CROPS.map(([k, n]) => `<option value="${k}"${v.crop === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="shots">${itens.map(x => x.html).join('')}</div></div>`;
  }).join('');
  // resumo no inspetor
  const nS = S.videos.reduce((n, v) => n + v.shots.length, 0), seg = S.videos.reduce((n, v) => n + v.shots.reduce((m, s) => m + s.end - s.start, 0), 0);
  const mot = {}; for (const v of S.videos) for (const r of v.rejeitados || []) for (const m of r.motivos) mot[m] = (mot[m] || 0) + 1;
  const desc = S.videos.reduce((n, v) => n + v.shots.filter(s => s.desc).length, 0);
  const mx = Math.max(1, ...Object.values(mot));
  $('takesResumo').innerHTML = S.videos.length ? `<div class="kpis"><div class="kpi"><b>${nS}</b><span>takes usáveis</span></div><div class="kpi"><b>${num(seg, 0)} s</b><span>de imagem limpa</span></div><div class="kpi"><b>${desc}</b><span>${S.videos.some(v => v.shots.some(x => x.claude)) ? 'descritos pelo Claude' : 'analisados no navegador'}</span></div></div>
    <b class="sm">Descartados por motivo</b><div class="hbars">${Object.entries(mot).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="hbar"><span class="lab"><span>${esc(MOTIVOS[m] || m)}</span></span><span class="v">${n}</span><span class="tr"><i class="bad" style="width:${100 * n / mx}%"></i></span></div>`).join('') || '<p class="mute sm">Nenhum trecho descartado.</p>'}</div>` : '<p class="mute">Envie os vídeos para ver quantos takes servem.</p>';
  $('vidLegenda').textContent = S.videos.length ? `${nS} usáveis · ${Object.values(mot).reduce((a, b) => a + b, 0)} descartados` : '';
}
$('vidList').addEventListener('change', e => {
  const sel = e.target.closest('[data-crop]'); if (!sel) return;
  const v = S.videos.find(x => x.id === sel.dataset.crop); if (v) { v.crop = sel.value; v.cropManual = sel.value !== 'A'; schedulePreview(); }
});
// v104: os takes que disputam lugar no vídeo, pela leitura rápida: o escolhido e as 3 melhores opções de cada fala que pede algo
// que dá para ver, os 6 que mais mostram cada coisa citada (as outras versões da leva usam estes) e os melhores de abertura.
// Com poucos takes, ou sem a leitura rápida, vai tudo (null)
const DISPUTA = 42;
function takesEmDisputa() {
  const V = S.videos.filter(v => v.pool !== 'brinde'), T = V.flatMap(v => v.shots.map(s => ({ ...s, videoId: v.id })));
  if (T.length <= DISPUTA || !T.some(s => s.vis)) return null;
  const f = new Map(), add = (id, p) => { if (id) f.set(id, Math.max(f.get(id) || 0, p)); }, bom = s => !(s.problemas || []).includes('pessoa_oposta');
  try {
    if (S.narration && S.blocks.length) {
      const slots = slotsDaFala(), plano = planDet(slots, V), itens = new Set(); enrichPlan(plano, slots, V);
      slots.forEach((sl, k) => { const p = plano[k], pede = exigencia(falaVisual(sl)).itens; if (!p || p.faltou || !(pede.length || k === 0)) return; add(p.shotId, 10); (p.alts || []).slice(0, 3).forEach((o, i) => add(o.shotId, 6 - i));
        const ch = pede.map(i => i.tipo + i.chave).join(); if (itens.has(ch)) return; itens.add(ch);
        T.filter(bom).map(s => [literalScore(s, sl), s.id]).sort((a, b) => b[0] - a[0]).slice(0, 6).forEach(([n, id], i) => { if (n > 0) add(id, 5 - i * 0.6); }); });
    }
  } catch (e) { console.warn('takes em disputa', e); }
  // completa com um de cada cena diferente, os mais nítidos e com mais vida (sem fala ainda, é daqui que sai tudo)
  const vistos = new Set(f.keys()); for (const s of T.filter(bom).sort((a, b) => (b.motion || 0) * 60 + (b.sharp || 0) - (a.motion || 0) * 60 - (a.sharp || 0))) { if (f.size >= DISPUTA) break; if (f.has(s.id) || (s.parecidos || []).some(id => vistos.has(id))) continue; vistos.add(s.id); add(s.id, 0.1); }
  return new Set([...f].sort((a, b) => b[1] - a[1]).slice(0, DISPUTA).map(x => x[0]));
}
// v106: a leitura rápida e a descrição do Ollama viram uma coisa só. Etiquetas: valem as da leitura rápida (acertam mais) e, da descrição, só as
// de gesto em que o Qwen quase não se engana. A contagem de peças, as cores e os objetos são os da descrição
const GESTOS_IA = new Set(['esticando', 'amassando', 'cintura_cos', 'andando', 'movimento', 'dobrado_pilha', 'cabide', 'externo', 'forro']);
function somarLeituras(s, rapida, r) {
  s.leitura = rapida; s.ia = { tags: r.tags || [], partes: r.partes || [], qtd: r.qtd, desc: r.desc, genero: r.genero };
  s.tags = DE_VESTIR() ? [...new Set([...rapida.tags, ...(r.tags || []).filter(t => GESTOS_IA.has(t))])] : [...(r.tags || rapida.tags)]; // fora de roupa, as etiquetas são as da descrição s.partes = rapida.partes.length ? rapida.partes : r.partes || [];
  if ((r.qtd || 0) >= 2 && !s.tags.some(t => t === 'kit_varias' || t === 'segurando_peca' || t === 'dobrado_pilha')) s.tags.push('kit_varias'); // o Qwen conta bem as peças
  s.genero = !rapida.genero || rapida.genero === 'nenhum' ? r.genero : rapida.genero;
}
async function tagNow({ novo = false } = {}) { // novo = analisa tudo de novo, sem usar a memória dos takes
  $('btnTag').disabled = true; prog('pVid', 0.05); stepState('s3', 'work');
  try {
    // v104: na IA do computador a leitura rápida já disse o que há em cada take; ela só olha de perto os que disputam lugar no vídeo
    const foco = modoIA() === 'local' ? takesEmDisputa() : null, opts = { publico: S.publico, produto: prodIA(), onStep: m => status('stVid', m), foco, falas: S.blocks.map(b => b.text) };
    const res = await tagShots(S.videos.filter(v => v.pool !== 'brinde'), { ...opts, novo });
    // takes que ficaram sem descrição (lote que não voltou, ID pulado): mais uma rodada só com eles, depois de uma pausa
    const faltam = () => S.videos.filter(v => v.pool !== 'brinde').map(v => ({ ...v, shots: v.shots.filter(x => !res[x.id] && (!foco || foco.has(x.id))) })).filter(v => v.shots.length);
    if (Object.keys(res).length) for (let t = 0; t < 2 && faltam().length; t++) {
      const nf = faltam().reduce((a, v) => a + v.shots.length, 0);
      status('stVid', `${quemIA()} não descreveu ${nf} take${nf > 1 ? 's' : ''}; pedindo de novo só ${nf > 1 ? 'esses' : 'esse'}…`); await espera(2500 * (t + 1));
      try { Object.assign(res, await tagShots(faltam(), opts)); } catch (e) { if (e && e.code === 'cancelled') throw e; if (ehSemCreditos(e)) break; }
    }
    let n = 0;
    for (const v of S.videos) for (const s of v.shots) {
      if (v.pool === 'brinde') continue;
      const r = res[s.id]; delete s.semDesc; if (!r) continue; n++; const rapida = modoIA() === 'local' && s.vis ? s.leitura || { tags: s.tags || [], partes: s.partes || [], qtd: s.qtd, desc: s.desc, genero: s.genero } : null;
      Object.assign(s, r); s.claude = true; delete s.local; if (rapida) somarLeituras(s, rapida, r); else { delete s.leitura; delete s.ia; }
    }
    // o que ficou sem descrição (mesmo depois de pedir de novo) só entra se não houver outra opção
    if (n) for (const v of S.videos) if (v.pool !== 'brinde') for (const s of v.shots) if (!res[s.id] && !s.vis) s.semDesc = true;
    aplicarPublicoAuto(); marcarPessoaOposta();
    renderVideos(); prog('pVid', 1); stepState('s3', 'done');
    const tot = S.videos.reduce((k, v) => k + v.shots.length, 0), sem = n && !foco ? tot - n : 0;
    status('stVid', foco ? `Li os ${tot} takes de uma vez e ${quemIA().replace(/^A /, 'a ').replace(/^O /, 'o ')} conferiu de perto ${n} (os que disputam lugar no vídeo).` : `${quemIA()} descreveu ${n} takes (peças, cores, partes e ação).${sem ? ` ${sem} ${sem === 1 ? 'ficou' : 'ficaram'} sem descrição e só ${sem === 1 ? 'entra' : 'entram'} se faltar opção.` : ''}`, 'ok'); toast(foco ? `${tot} takes lidos, ${n} conferidos de perto.` : `${quemIA()} descreveu ${n} takes.`, 'ok');
  } catch (e) { stepState('s3', 'done'); status('stVid', errorText(e), 'err'); prog('pVid', 0); throw e; }
  finally { $('btnTag').disabled = !S.videos.length; }
}
// o que cada take mostra: o Claude descreve (acerta bem mais o tecido, o bolso, a fenda, o kit); sem a chave
// ou se ele falhar, a análise no navegador entra no lugar
// quem analisa os takes: no navegador (padrão, sem Claude) ou, se você ligar, o Claude
const comClaude = () => aiImages && segVal('quemAnalisa') === 'claude';
function quemAnalisaTxt() {
  const c = comClaude(); try { revUi(); } catch {}
  if ($('vidQuem1')) $('vidQuem1').textContent = `Quem analisa: ${motor() ? MOTOR_NOME[motor()] : c ? 'Claude' : 'o navegador'}.`;
  $('autoTagTxt').textContent = 'Analisar o que cada take mostra assim que a separação terminar';
  $('quemClaude').disabled = !aiImages;
  $('quemNota').textContent = !aiImages ? 'Sem IA disponível aqui: a análise é feita no navegador, pelas regras do estúdio.'
    : c ? 'A IA descreve cada take: mais precisa em bolso, cós, tecido de perto e quantas peças aparecem.'
    : 'Análise leve, feita aqui no computador (~100 MB na 1ª vez).';
  if ($('iaLocalBox')) $('iaLocalBox').hidden = motor() !== 'pc' || !(window.__estudioWeb && window.__estudioWeb.iaLocal);
}
segInit('quemAnalisa', () => {
  quemAnalisaTxt(); save();
  const feitoPor = S.videos.some(v => v.shots.some(x => x.claude)) ? 'claude' : S.videos.some(v => v.shots.some(x => x.vis)) ? 'local' : null;
  const quer = comClaude() ? 'claude' : 'local';
  if (feitoPor && feitoPor !== quer) toast(quer === 'claude' ? 'Para o Claude descrever os takes, clique em "Descrever os takes" (ou "Analisar de novo").' : 'Para analisar no navegador, clique em "Descrever os takes".', '');
});
async function descrever() {
  descrevendo = true;
  try { return await descreverAgora(); } finally { descrevendo = false; encaixarAuto(); }
}
async function descreverAgora() {
  let lido = false;
  for (let volta = 0; ; volta++) {
    if (motor() === 'logica' || (!motor() && !comClaude())) break;
    // v92: a IA local (Ollama) só descreve os takes depois que a transcrição termina: as duas juntas na placa de vídeo
    // passam da memória de um Mac de 16 GB e ele trava
    if (motor() === 'pc') lido = await leituraRapida(); // na fila das tarefas pesadas (js/vez.js): espera a transcrição acabar
    if (modoIA() === 'local' && alignBusy) {
      status('stVid', `${lido ? 'Takes lidos' : 'Takes separados'}. A IA do computador confere ${lido ? 'os que disputam lugar no vídeo' : 'cada um'} assim que a transcrição terminar (as duas juntas pesam demais)…`);
      await alignBusy.catch(() => {});
    }
    let falha = '';
    try {
      if (motor() === 'pc') await esperarIaPc();
      if (!aiImages) { await iaMudou(); if (!aiImages) throw new Error(motor() === 'claude' ? 'O Claude não está ligado aqui (sem chave, sem créditos ou sem acesso).' : 'Nenhuma IA respondeu neste computador.'); }
      await tagNow(); if (S.videos.some(v => v.shots.some(s => s.claude))) return; falha = 'não devolveu nenhuma descrição';
    } catch (e) { if (e && e.code === 'cancelled') throw e; if (ehSemCreditos(e)) { if (motor() === 'claude') { await semClaudeSegue(); break; } marcarSemCreditos(e); falha = 'sem créditos de API'; } else falha = String(e && e.message || errorText(e)); }
    // v99: nada entra no lugar sem perguntar
    const r = await perguntarMotor(falha.replace(/\.$/, ''), 'descrever os takes');
    if (r === 'tentar') { await iaMudou(); continue; }
    await definirMotor(r);
  }
  if (lido) { await qwenPasso(); renderVideos(); prog('pVid', 1); stepState('s3', 'done'); return; } // a leitura rápida desta mesma passada já serve
  await visaoNow();
}
// v104: a mesma lógica do Corte Seco: primeiro uma leitura rápida de TODOS os takes (o que aparece, onde, quais são a mesma cena),
// depois a IA do computador só confere os que importam. Se a leitura não rodar aqui, a IA descreve todos, como antes
async function leituraRapida() {
  if (S.videos.every(v => v.pool === 'brinde' || v.shots.every(s => s.vis))) return true;
  try { await visaoNow({ base: true }); return true; } catch (e) { if (e && e.name === 'AbortError') throw e; console.warn('leitura rápida', e); S.visaoFalhou = ''; return false; }
}
// a IA do computador ainda ligando ou baixando (app do Mac, só na 1ª vez): espera, mostrando o andamento
async function esperarIaPc() {
  const A = window.__estudioApp && window.__estudioApp.ollama; if (!A) return;
  for (let i = 0; i < 3600; i++) {
    let st = null; try { st = await A.estado(); } catch {}
    if (!st || st.fase === 'pronto') return; if (st.fase === 'erro') throw new Error(st.msg || 'a IA do computador não ligou');
    if (motor() !== 'pc') return;
    status('stVid', st.fase === 'baixando' ? `A IA do computador está baixando (${st.pct || 0}%, só na 1ª vez). A análise começa assim que terminar.` : 'Ligando a IA do computador…');
    await new Promise(r => setTimeout(r, 1500));
  }
}
// v114: Claude sem créditos (ou sem chave) não tem o que perguntar: o estúdio passa para "Só a lógica", avisa e segue até o fim, sem gastar nada
const AVISO_LOGICA = 'O Claude está sem créditos. Passei para "Só a lógica": não usa token nenhum, e o estúdio segue sozinho até o fim.';
async function semClaudeSegue() { await definirMotor('logica', { quieto: true }); $('quemNota').textContent = AVISO_LOGICA; toast(AVISO_LOGICA, 'warn'); }
// a IA escolhida não respondeu: pergunta, em vez de trocar escondido
function perguntarMotor(motivo, tarefa) {
  const m = motor() || 'claude', d = $('dlgMotor');
  $('dmTit').textContent = m === 'pc' ? 'A IA do computador não respondeu' : 'O Claude não respondeu';
  $('dmTxt').textContent = `Não deu para ${tarefa}: ${String(motivo || 'sem resposta').slice(0, 260)}. O que você quer fazer?`;
  const op = [['tentar', 'Tentar de novo', 'pri'], ...(m === 'claude' ? [['pc', 'Usar a IA do computador', '']] : [['claude', 'Usar o Claude', '']]), ['logica', 'Seguir só com a lógica', '']].filter(([v]) => v !== 'pc' || (window.__estudioWeb && window.__estudioWeb.iaLocal));
  $('dmOps').innerHTML = op.map(([v, t, c]) => `<button type="button" class="btn ${c}" data-m="${v}">${t}</button>`).join('');
  return new Promise(res => {
    const fim = v => { d.close(); d.removeEventListener('click', cl); d.removeEventListener('cancel', ca); res(v); };
    const cl = e => { const b = e.target.closest('[data-m]'); if (b) fim(b.dataset.m); }, ca = e => { e.preventDefault(); fim('tentar'); };
    d.addEventListener('click', cl); d.addEventListener('cancel', ca); d.showModal(); d.querySelector('[data-m]').focus();
    try { tocarAviso(); } catch {}
  });
}
async function definirMotor(v, { quieto = false } = {}) {
  if (!MOTOR_NOME[v]) return;
  const antes = motor(); try { localStorage.setItem(MOTOR_K, v); localStorage.setItem('estudio-ia-escolhida', '1'); localStorage.removeItem(GER_K); } catch {}
  segSet('quemAnalisa', v === 'logica' ? 'local' : 'claude'); segSet('motor', v); segSet('iaGerar', v);
  $('revisar').checked = v !== 'logica'; revSet(v !== 'logica'); S.ia = null; $('chipAi').classList.remove('reserva');
  if (window.__estudioWeb && window.__estudioWeb.iaLocal) window.__estudioWeb.iaLocal.definirModo('');
  await iaMudou(); motorUi(); save();
  document.dispatchEvent(new CustomEvent('motor', { detail: v }));
  if (antes && antes !== v) { try { vmTrocarIa(v); } catch {} if (!quieto) toast(v === 'claude' ? 'Agora é só o Claude, em tudo.' : v === 'pc' ? 'Agora é só a IA do computador, em tudo.' : 'Agora é só a lógica do estúdio, sem nenhuma IA.', 'ok'); }
}
function motorUi() {
  const m = motor(); if (!m) return;
  chip('chipAi', m === 'claude' ? (aiImages ? 'Só o Claude' : 'Claude sem resposta') : m === 'pc' ? 'Só a IA do computador' : 'Só a lógica', m === 'logica' || aiImages);
  $('chipAi').title = 'Quem analisa em tudo: ' + MOTOR_NOME[m]; try { chipsResumo(); renderPronto(); } catch {}
  $('motorNota').textContent = m === 'claude' ? 'Só o Claude revisa a legenda, descreve os takes e confere cada vídeo. Se ele não responder, o estúdio para e pergunta.'
    : m === 'pc' ? 'Só a IA deste computador (Ollama; sem ele, a do navegador). Nada vai para a internet. Se ela não responder, o estúdio para e pergunta.'
    : 'Nenhuma IA de texto: valem as regras medidas nos seus criativos e o leitor de imagem leve do navegador.';
}
// Claude sem créditos: marca uma vez e segue tudo sem ele. Antes cada etapa tentava de novo e repetia a
// explicação inteira (legenda, descrição dos takes…). A explicação completa fica no "Testar o Claude".
let semCreditos = null;
function marcarSemCreditos(e, { guardar = true } = {}) {
  semCreditos = { org: e && e.org || null, chave: e && e.chave || '', msg: String(e && e.message || '') };
  aiOk = false; aiImages = false;
  if (guardar) try { localStorage.setItem('estudio-sem-creditos', JSON.stringify({ ...semCreditos, t: Date.now() })); } catch {}
  chip('chipAi', 'Claude sem créditos', false); $('chipAi').title = 'A conta da API do Claude está sem créditos. Depois de resolver, clique em "Testar o Claude".';
  $('revisar').checked = false; quemAnalisaTxt(); refreshButtons();
  $('quemNota').textContent = 'O Claude está sem créditos de API, então tudo é feito no navegador. Depois de colocar créditos, clique em "Testar o Claude" para voltar a usar.';
}
const ehSemCreditos = e => !!e && (e.code === 'sem_creditos' || /sem cr[eé]ditos/i.test(String(e.message || '')));
// "Testar o Claude": senha → site → API → resposta, com uma imagem pequena (testa também o envio de imagens)
async function testarClaude() {
  const b = $('btnTestClaude'); b.disabled = true; const t0 = performance.now();
  $('quemNota').textContent = 'Testando o Claude…';
  try {
    const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.fillStyle = '#d00000'; g.fillRect(0, 0, 48, 48);
    const img = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    let r;
    if (window.__estudioWeb && window.__estudioWeb.testarClaude) r = await window.__estudioWeb.testarClaude(img);
    else {
      const sm = await getSample(); if (!sm) throw { code: 'not_granted' };
      const lim = await imageLimits();
      const x = await sm('Teste de conexão do Estúdio de Criativos. Responda só com a palavra ok e, se houver imagem, a cor dela.', lim ? { images: [img] } : {});
      r = { ok: true, text: x.text, ms: performance.now() - t0, semImagem: !lim };
    }
    if (!r || !r.ok) { const x = new Error(r && r.erro || 'sem resposta'); if (r && r.codigo) { x.code = r.codigo; x.org = r.org; x.chave = r.chave; } throw x; }
    semCreditos = null; try { localStorage.removeItem('estudio-sem-creditos'); } catch {} $('chipAi').title = '';
    const org = r.org ? ` Organização da chave: ${r.org.nome ? `«${r.org.nome}»` : `ID ${r.org.id}`}${r.chave ? ` (chave ${r.chave})` : ''} — é dela que os créditos saem.` : '';
    if (r.soReserva || r.reserva) { const m = `O site não tem o Claude, mas a IA reserva está respondendo (${r.modelo}, em ${num((r.ms || performance.now() - t0) / 1000, 1)} s): a análise segue com ela, com as mesmas regras.`; quemAnalisaTxt(); $('quemNota').textContent = m; toast(m, 'ok'); return; }
    const m = `Claude funcionando${r.modelo ? ` (${r.modelo})` : ''}: respondeu em ${num((r.ms || performance.now() - t0) / 1000, 1)} s${r.semImagem ? ', mas aqui ele não recebe imagens' : ' e leu a imagem de teste'}.${org}`;
    if (!aiImages) { aiOk = !!(await getSample()); aiImages = !!(await imageLimits()); chip('chipAi', aiImages ? 'Claude ok' : aiOk ? 'Claude: só texto' : 'Seleção local', true); }
    quemAnalisaTxt(); $('quemNota').textContent = m; toast(m, 'ok');
  } catch (e) {
    let rv = null;
    if (window.__estudioWeb && window.__estudioWeb.testarReserva) { try { const c = document.createElement('canvas'); c.width = c.height = 48; c.getContext('2d').fillRect(0, 0, 48, 48); rv = await window.__estudioWeb.testarReserva(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))); } catch {} }
    if (rv && rv.ok) { const m = `O Claude não respondeu (${(e && e.message ? e.message : errorText(e)).slice(0, 160)}), mas a IA reserva está funcionando (${rv.modelo}): a análise continua com ela, com as mesmas regras e o mesmo formato.`; $('quemNota').textContent = m; toast(m, 'warn'); return; }
    if (ehSemCreditos(e)) { await semClaudeSegue(); return; }
    const m = 'O Claude não respondeu: ' + (e && e.message ? e.message : errorText(e)); $('quemNota').textContent = m; toast(m, 'err');
  } finally { b.disabled = false; }
}
$('btnTestClaude').addEventListener('click', () => testarClaude());
// ---------- IA local (Ollama), grátis e sem chave: só no site e no app do Mac ----------
async function iaMudou() { // a IA disponível mudou: recalcula o que o estúdio pode pedir
  resetSample(); semCreditos = null; try { localStorage.removeItem('estudio-sem-creditos'); } catch {}
  aiOk = !!(await getSample()); aiImages = !!(await imageLimits());
  if (!$('chipAi').classList.contains('reserva')) chip('chipAi', aiImages ? 'Claude ok' : aiOk ? 'Claude: só texto' : 'Seleção local', true);
  $('revisar').disabled = !aiOk; quemAnalisaTxt(); refreshButtons();
}
if (window.__estudioWeb && window.__estudioWeb.iaLocal) {
  const L = window.__estudioWeb.iaLocal;
  const NOTAS = { claude: 'O Claude analisa; se ele acabar ou falhar, a reserva assume sozinha e os vídeos saem do mesmo jeito.', gratis: 'Sem o Claude: IAs grátis do site (Gemini), depois a IA do seu computador e, por último, a IA do navegador.', local: 'Sem chave e sem instalar nada: a IA roda no próprio navegador (baixa ~2,2 GB na 1ª vez). Com o Ollama aberto (opcional), ele é usado antes, por ser mais preciso.' };
  $('iaLocalCmd').textContent = `launchctl setenv OLLAMA_ORIGINS "${L.origem}"`;
  segSet('iaModo', L.modo()); $('iaModoNota').textContent = NOTAS[L.modo()];
  const testar = async () => {
    $('iaLocalTest').disabled = true; status('iaLocalSt', 'Procurando o Ollama neste computador… (se o navegador perguntar, permita o acesso à rede local)');
    try {
      const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.fillStyle = '#d00000'; g.fillRect(0, 0, 48, 48);
      const r = await L.testar(await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9)));
      if (r.ok) { status('iaLocalSt', `IA local funcionando: ${r.modelo.replace('Ollama · ', '')} respondeu em ${num(r.ms / 1000, 1)} s ("${String(r.text).slice(0, 60)}").`, 'ok'); return true; }
      const gpu = await temWebGPU();
      status('iaLocalSt', (r.motivo === 'fechado' ? 'Ollama não encontrado (é opcional). ' : r.erro + ' ') + (gpu ? 'Sem problema: a IA do próprio navegador faz a análise (baixa ~2,2 GB na primeira vez e fica guardada).' : 'Este navegador não tem WebGPU: a análise fica com as regras e a análise leve do navegador. Use o Chrome atualizado para a IA do navegador.'), gpu ? 'ok' : 'warn'); return gpu;
    } finally { $('iaLocalTest').disabled = false; }
  };
  $('iaLocalTest').addEventListener('click', async () => { await testar(); await iaMudou(); });
  segInit('iaModo', async (v) => {
    try { localStorage.setItem('estudio-ia-escolhida', '1'); } catch {} // a pessoa escolheu: o app do Mac não troca sozinho
    L.definirModo(v); $('iaModoNota').textContent = NOTAS[v]; $('chipAi').classList.remove('reserva'); try { iaGerarUi(); renderPronto(); } catch {}
    let okLocal = true;
    if (v === 'local') { okLocal = await testar(); }
    await iaMudou();
    if (v === 'local' && !okLocal) { chip('chipAi', 'Análise no navegador', true); chipsResumo(); }
    else if (v !== 'claude' && aiImages) { chip('chipAi', v === 'local' ? 'IA local (grátis)' : 'IAs grátis', true); $('chipAi').classList.add('reserva'); $('chipAi').title = NOTAS[v]; chipsResumo(); }
  });
  if (L.modo() === 'local') $('iaLocalBox').open = true;
  // app do Mac: a IA local vem dentro do app (Ollama + Qwen3-VL 8B). Na 1ª vez ele baixa o modelo (~6 GB) e, pronto,
  // passa a analisar os takes e conferir cada take pela fala no próprio Mac (a não ser que você tenha escolhido outra IA)
  const A = window.__estudioApp && window.__estudioApp.ollama;
  if (A) {
    let fase = '';
    const mostrar = async (st) => {
      if (!st) return;
      if (st.fase === 'baixando') { chip('chipAi', `IA local: baixando ${st.pct || 0}%`, true); status('iaLocalSt', st.msg); }
      else if (st.fase === 'pronto' && fase !== 'pronto') {
        let escolheu = !!motor(); try { escolheu = escolheu || localStorage.getItem('estudio-ia-escolhida') === '1'; } catch {}
        if (!escolheu && L.modo() !== 'local') { L.definirModo('local'); segSet('iaModo', 'local'); $('iaModoNota').textContent = NOTAS.local; }
        status('iaLocalSt', `${st.msg}. Ela analisa os takes e confere cada um pela fala aqui no Mac, sem chave e sem crédito.`, 'ok');
        await iaMudou();
        if (L.modo() === 'local') { chip('chipAi', 'IA local do Mac', true); $('chipAi').classList.add('reserva'); $('chipAi').title = st.msg; }
        try { iaGerarUi(); renderPronto(); } catch {}
      } else if (st.fase === 'erro') status('iaLocalSt', st.msg, 'warn');
      fase = st.fase;
    };
    A.aoMudar(st => { mostrar(st).catch(() => {}); });
    A.estado().then(mostrar).catch(() => {}); setTimeout(() => { A.estado().then(mostrar).catch(() => {}); }, 3000); // depois que o resto do topo se acerta
  }
}
// IA local (modelo pequeno): só troca o take das regras quando tem certeza; na dúvida, valem as regras calibradas nas referências
// v89: Qwen3-VL 8B (o que vem no app do Mac) e maiores conferem um take por vez e acertam bem: valem como a reserva
const iaLocalForte = () => /qwen3-vl:(8b|30b|32b|235b)|qwen2\.5vl:(7b|32b|72b)/i.test((S.ia && S.ia.reserva && S.ia.reserva.modelo) || '');
const iaFraca = () => !!(S.ia && S.ia.reserva && /^IA local/.test(S.ia.reserva.provedor || '')) && !iaLocalForte();
// IA que monta e revisa os vídeos gerados: segue a escolha da análise até a pessoa mudar aqui
function iaGerarUi() {
  if (!$('iaGerar')) return; segSet('iaGerar', motor() || (modoIA() === 'local' ? 'pc' : 'claude')); $('iaGerarBox').hidden = false;
  for (const id of ['iaGerar', 'motor']) { const b = $(id).querySelector('[data-v="pc"]'); if (b) b.hidden = !(window.__estudioWeb && window.__estudioWeb.iaLocal); }
}
// quem confere os takes nas variações: 'Ollama', 'O Claude' ou 'A IA grátis' (o que vai valer durante a geração)
function vmQuemRevisa() {
  if (motor()) return motor() === 'pc' ? 'Ollama' : 'O Claude';
  if (!(window.__estudioWeb && window.__estudioWeb.iaLocal)) return 'O Claude';
  const g = iaGerar(); return g === 'local' || (g === 'gratis' && modoIA() === 'local') ? 'Ollama' : g === 'claude' ? 'O Claude' : 'A IA grátis';
}
const vmRevisa = () => motor() !== 'logica' && (podeRevisar() || (revLigado() && vmQuemRevisa() === 'Ollama'));
async function iaParaGerar() {
  const L = window.__estudioWeb && window.__estudioWeb.iaLocal; if (!L || motor()) return null; // v99: a geração usa a mesma IA escolhida no começo
  const antes = L.modo(); let quer = iaGerar() === 'local' ? 'local' : iaGerar() === 'claude' ? 'claude' : antes === 'local' ? 'local' : 'gratis';
  if (quer === 'claude' && ollamaVisto()) { // sem a chave do Claude (nem reserva) no site, quem confere é o Ollama: melhor avisar do que ficar tentando
    let st = null; try { st = await window.__estudioWeb.status; } catch {}
    if (st && !st.claude && !(st.reserva || []).length) { let m = ''; try { m = await L.modelo(true); } catch {} if (m) { quer = 'local'; toast('O Claude não está ligado neste site (falta a chave na Vercel). O Ollama confere os takes.', 'warn'); } }
  }
  if (quer === 'local' && revLigado()) { // o Ollama precisa estar respondendo; senão, segue com a IA de antes
    let m = ''; try { m = await L.modelo(true); } catch {}
    if (!m) { quer = antes; const msg = `O Ollama não respondeu (está aberto? no app do Mac, ele pode estar baixando o modelo): ${quer === 'local' ? 'a IA do navegador' : quer === 'claude' ? 'o Claude' : 'a IA grátis'} confere os takes desta leva.`; status('vmSt', msg, 'warn'); toast(msg, 'warn'); }
    else status('vmSt', `O Ollama (${m}) vai conferir os takes de cada criativo.`, 'ok');
  }
  if (quer === antes) return null;
  L.definirModo(quer); await iaMudou(); return antes;
}
if ($('iaGerar')) {
  segInit('iaGerar', (v) => { definirMotor(v).catch(() => {}); });
  iaGerarUi();
}
// confiança mínima para a IA trocar o take escolhido pelas regras: o Claude troca como sempre; IA grátis maior
// (Gemini, Qwen do OpenRouter…) só com ≥55; IA pequena do computador/navegador só com ≥70
const confMinima = () => iaFraca() ? 70 : (S.ia && S.ia.reserva) || modoIA() !== 'claude' ? 55 : 0;
window.__qwenNavegador = { responder: responderNavegador, temWebGPU }; // a reserva sem chave do site (js/web.js) usa esta IA
$('btnTag').addEventListener('click', () => descrever().catch(() => {}));
$('btnTagClaude').addEventListener('click', () => tagNow({ novo: S.videos.some(v => v.shots.some(x => x.claude)) }).catch(() => {})); // já descritos: o botão refaz do zero
// Sem o Claude (site sem chave): os takes são analisados no próprio navegador, para a seleção saber o que
// cada um mostra (várias peças, de costas, close, cós/cordão, bolso, fenda, homem/mulher…)
var visaoBusy = null;
// Segunda opinião do Qwen (grátis, no navegador, por WebGPU). Se não der para rodar, a primeira análise segue valendo.
async function qwenPasso() {
  S.qwenInfo = '';
  if (!$('usarQwen').checked || motor() === 'logica' || motor() === 'claude') { status('stQwen', ''); return; } // v99: só a escolhida trabalha
  // o Qwen só serve para achar o take do kit: se a legenda já existe e não fala de kit nem de quantidade, não roda
  if (S.blocks.length && !S.blocks.some(b => pedidoDe(b.text).q)) { status('stQwen', 'O roteiro não fala de kit nem de quantidade de peças: o Qwen não é necessário neste criativo.'); return; }
  try {
    // v91: com o Ollama respondendo, quem confere é ele (mais preciso e sem os 2,2 GB do Qwen do navegador)
    const L = window.__estudioWeb && window.__estudioWeb.iaLocal; let responder = null, quem = 'O Qwen';
    if (L && L.responder) { let m = ''; try { m = await L.modelo(); } catch {} if (m) { responder = (p, url) => L.responder(p, url, 4); quem = 'O Ollama'; } }
    let r; try { r = await analisarComQwen(S.videos, { onStep: m => status('stQwen', m), onProgress: f => prog('pVid', f), responder }); }
    finally { if (!responder) soltarQwen(); } // o Qwen do navegador (2,2 GB) sai da memória assim que confere
    S.qwenInfo = r.total ? `${quem} conferiu os ${r.n} takes que podiam ser do kit${r.seg >= 1 ? ` em ${r.seg > 90 ? num(r.seg / 60, 1) + ' min' : Math.round(r.seg) + ' s'}` : ''}: ${r.kits} mostram várias peças juntas.` : `Nenhum take com peça na mão para ${quem.toLowerCase()} conferir.`;
    status('stQwen', S.qwenInfo, 'ok');
  } catch (e) {
    const m = String(e && e.message || e);
    status('stQwen', /IA local|Ollama/.test(m) ? `O Ollama não respondeu (${m.slice(0, 120)}). Segui só com a primeira análise.` : /sem_webgpu/.test(m) ? 'O Qwen precisa de WebGPU (Chrome ou Edge atualizados, no computador). Segui só com a primeira análise.' : /demorou_demais/.test(m) ? 'O Qwen demorou demais para responder neste aparelho e foi desligado. Segui só com a primeira análise.' : /failed to fetch|network|load failed/i.test(m) ? 'Não consegui baixar o Qwen (huggingface.co). Confira a internet e clique em "Descrever os takes". Segui só com a primeira análise.' : `O Qwen não rodou (${m.slice(0, 160)}). Segui só com a primeira análise.`, 'warn');
  }
}
function qwenOndeUi() { const e = $('qwenOnde'); if (e) e.textContent = ollamaVisto() ? '· grátis, pelo Ollama do seu computador' : '· grátis, roda no seu navegador'; }
qwenOndeUi();
let qwenBusy = false;
$('usarQwen').addEventListener('change', async () => {
  save(); if (!$('usarQwen').checked) { status('stQwen', ''); return; }
  if (qwenBusy || visaoBusy || pipeRunning || !S.videos.some(v => (v.shots || []).some(s => s.vis))) return; // sem takes analisados ainda: entra junto com a análise
  qwenBusy = true; $('btnTag').disabled = true;
  try { await qwenPasso(); renderVideos(); prog('pVid', 1); if (S.qwenInfo && S.plan.length) status('stQwen', S.qwenInfo + ' Clique em "Selecionar os takes" (etapa 4) para a seleção usar a conferência.', 'ok'); }
  finally { qwenBusy = false; $('btnTag').disabled = !S.videos.length; }
});
async function visaoNow({ base = false } = {}) { // base = a primeira passada da IA do computador (ela confere depois)
  if (visaoBusy) return visaoBusy;
  if (!S.videos.length) return;
  $('btnTag').disabled = true; prog('pVid', 0.02); stepState('s3', 'work');
  visaoBusy = (async () => {
    try {
      if (alignBusy) { status('stVid', 'Takes separados. Começo a olhar cada um assim que a transcrição terminar…'); await alignBusy.catch(() => {}); } // v105: a transcrição e a leitura dos takes nunca abertas juntas
      // v96: a peça é lida da fala no FIM da análise: a transcrição costuma terminar depois que ela começa, e a calça
      // era analisada como "shorts" (o padrão). Sem transcrição em andamento, vale o que já existe
      const peca = async () => { for (let i = 0; i < 360 && !falaTexto() && (alignBusy || preT); i++) await new Promise(ok => setTimeout(ok, 500)); produtoAtual(); S.peca = pecaDaFala(`${prodIA()} ${falaTexto() || $('roteiro').value}`); return S.peca; };
      S.visaoFalhou = '';
      const rodar = () => analisarNoNavegador(S.videos, { publico: S.publico, peca, onStep: m => status('stVid', m), onProgress: f => prog('pVid', f) });
      let r;
      try { r = await rodar(); }
      catch (e1) {
        // queda de rede no meio do download do modelo: espera um pouco e tenta mais uma vez
        if (!/failed to fetch|networkerror|load failed|network/i.test(String(e1 && e1.message || e1))) throw e1;
        status('stVid', 'A internet falhou ao baixar o modelo de visão. Tentando de novo…'); await new Promise(ok => setTimeout(ok, 3000)); r = await rodar();
      }
      soltarVisao(); // o modelo de visão sai da memória antes da conferência do kit
      if (!base) await qwenPasso();
      aplicarPublicoAuto(); marcarPessoaOposta(); renderVideos(); prog('pVid', 1); stepState('s3', 'done');
      if (base) { status('stVid', `Li os ${r.n} takes. Agora a IA do computador confere de perto os que disputam lugar no vídeo…`); return; }
      status('stVid', `Analisei ${r.n} takes no navegador: quantas peças, de costas, close do tecido, cós, cordão, bolso, fenda, quem aparece.${r.longos ? ` Nos ${r.longos} takes mais longos olhei ${r.momentos} momentos, para usar o segundo em que cada coisa aparece.` : ''}`, 'ok');
      toast(`${r.n} takes analisados no navegador.`, 'ok');
    } catch (e) {
      const rede = /failed to fetch|networkerror|load failed|network/i.test(String(e && e.message || e));
      S.visaoFalhou = rede ? 'o navegador não conseguiu baixar o modelo de visão (huggingface.co). Confira a internet, a VPN ou o bloqueador e clique em "Descrever os takes"' : 'a análise visual falhou (' + (e && e.message || e) + ')';
      stepState('s3', 'done'); status('stVid', `Os takes NÃO foram analisados: ${S.visaoFalhou}. Sem isso a seleção vai só por movimento e variedade, sem saber o que cada take mostra.`, 'err'); prog('pVid', 0); throw e; }
    finally {
      visaoBusy = null; $('btnTag').disabled = !S.videos.length;
      // v86: com a análise pronta, o encaixe usa o que cada take mostra (se já havia um encaixe feito antes dela, refaz)
      try { if (S.plan.length && !VMS.rodando && !S.visaoFalhou && !S.prontos.length) { const L = travadosPara(S.slots); S.plan = planDet(S.slots, S.videos, { locked: L }); afterPlan('Takes analisados: refiz o encaixe com o que cada take mostra.'); } } catch (e) { console.warn('reencaixe', e); }
      setTimeout(encaixarAuto, 200);
    }
  })();
  return visaoBusy;
}

// ---------- 4) edição ----------
$('ritmo').innerHTML = Object.entries(RITMOS).map(([k, r]) => `<option value="${k}">${esc(r.nome)}</option>`).join('');
$('ritmo').value = 'auto';
// ritmo em uso: no automático, o medido nos seus criativos para o tipo de peça (regata ~0,9 s, calça ~1,4 s…)
function ritmoAtual() { const k = $('ritmo').value || 'auto'; const R = RITMOS[k] || RITMOS.auto; return k === 'auto' ? { ...R, alvo: ritmoDaPeca(prodIA()) } : R; }
function canPlan(stId = 'stPlan') {
  if (!S.narration || !S.blocks.length) { status(stId, 'Faça a narração e a legenda (etapas 1 e 2) primeiro.', 'err'); return false; }
  if (!S.videos.length) { status(stId, 'Envie os vídeos crus na etapa 3 primeiro.', 'err'); return false; }
  return true;
}
// os cortes caem no começo da 1ª palavra de cada bloco (no máximo 90 ms antes, nunca depois de 1 quadro):
// assim cada take entra junto com a fala, mesmo quando a legenda precisou ficar um pouco mais na tela
function blocosDeCorte() {
  const fr = 1 / (+$('fps').value || 60);
  return S.blocks.map((b, i) => {
    const w0 = (b.words || []).find(w => w && w.start != null && w.ok !== false);
    if (!w0 || i === 0) return b;
    return { ...b, start: +Math.min(Math.max(b.start, w0.start - 0.09), w0.start + fr * 0.5).toFixed(3) };
  });
}
// v94: o tipo do produto (calçado, roupa íntima, roupa, acessório) muda o que cada palavra da fala pede na imagem
function nomeDoProdutoP() { const p = (($('produto') && $('produto').value) || '').trim(); return p || produtoLido().completo || (S.narrOrigem && !/^\d+ arquivos$|^montagem/.test(S.narrOrigem) ? S.narrOrigem.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ') : ''); }
// o que vai para a IA e para o ritmo: só o que foi digitado ou lido da fala (nunca o nome do arquivo de áudio)
const prodIA = () => (($('produto') && $('produto').value) || '').trim() || produtoLido().completo;
function produtoAtual() {
  const r = setProduto(nomeDoProdutoP(), falaTexto()), vi = r.nome + '|' + r.perfil + '|' + !!falaTexto();
  if (vi !== produtoAtual.vi) { produtoAtual.vi = vi; try { updateProj(); } catch {} }
  return r;
}
function planDet(...a) { produtoAtual(); for (const v of S.videos) marcarTextos(v); return planDeterministic(...a); }
const slotsDaFala = () => { produtoAtual(); return segmentSlots(blocosDeCorte(), S.narration.duration, $('ritmo').value || 'auto', S.videos, { produto: prodIA() }); };
const ensureSlots = () => { S.slots = slotsDaFala(); };
// takes travados pelo usuário continuam na nova seleção quando o trecho da fala é o mesmo
function travadosPara(slots, antes = S.slots, plano = S.plan) {
  const L = {};
  plano.forEach((p, k) => {
    if (!p || p.faltou || !p.travado || !antes[k]) return;
    const j = slots.findIndex(x => Math.abs(x.t0 - antes[k].t0) < 0.005 && Math.abs(x.t1 - antes[k].t1) < 0.005);
    if (j >= 0) L[j] = { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: true, confClaude: p.confClaude, rejeitados: p.rejeitados, preenchido: p.preenchido, repetido: p.repetido, deOutro: p.deOutro, brinde: p.brinde, brindeItem: p.brindeItem };
  });
  return L;
}
function lockedFromPlan(except = new Set()) {
  const L = {}; S.plan.forEach((p, k) => { if (p && !p.faltou && !except.has(k)) L[k] = { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: p.travado, confClaude: p.confClaude, rejeitados: p.rejeitados, motivoRegras: p.motivoRegras, preenchido: p.preenchido, repetido: p.repetido, deOutro: p.deOutro, brinde: p.brinde }; });
  return L;
}
// Quantos trechos que citam um item ficaram com um take que mostra exatamente isso — e, dos que não, se é porque
// nenhum vídeo tem essa imagem (regata, tênis… que não foram gravados) ou porque o take certo já foi usado.
// o take escolhido mostra o item que a fala cita? Descrição do Claude: nota ≥ 3; análise do navegador: ≥ 1,5
// (nos criativos de referência esse limite passa 48% dos takes reais e 17% de um take qualquer); sem análise, não dá para saber
function mostraOItem(k) {
  const sl = S.slots[k], p = S.plan[k]; const sv = p && !p.faltou ? shotById(p.shotId) : null; if (!sv) return false;
  if (sl.rajada) return true;                                 // sequência de variantes do kit: é assim que a quantidade aparece
  if (!sv.s.claude && !sv.s.vis) return false;
  // com a análise por momentos, conta o TRECHO que entrou no vídeo (não o melhor momento do take inteiro)
  const noTrecho = literalNoTrecho(sv.s, sl, p.in);
  return (noTrecho == null ? literalScore(sv.s, sl) : noTrecho) >= limiteItem(sv.s);
}
const limiteItem = s => (s.ia && s.leitura && s.vis ? 2.5 : s.claude ? 3 : 1.5); // v106: com as duas leituras somadas a nota é a média das duas
const semAnaliseVisual = () => S.videos.length > 0 && !S.videos.some(v => v.shots.some(x => x.vis || x.claude));
function resumoItens(porClaude) {
  const ks = S.slots.map((x, k) => [x, k]).filter(([x]) => exigencia(falaVisual(x)).itens.length && !(x.rajada && x.rajada.i > 0));
  const nRaj = S.slots.filter(x => x.rajada && x.rajada.i === 0).length;
  // brindes citados: qual tem take e qual não tem imagem nos vídeos
  const todosB = S.videos.flatMap(v => v.shots.map(x => ({ ...x, videoId: v.id })));
  const bCit = [...new Set(S.slots.flatMap(x => exigencia(falaVisual(x)).itens.filter(i => i.tipo === 'brinde').map(i => i.chave)))];
  const bSem = bCit.filter(ch => !todosB.some(x => mostraBrinde(x, ch)));
  const brTxt = bCit.length ? ` Brindes citados: ${bCit.map(ch => BRINDES[ch].nome).join(', ')}${bSem.length ? `; sem imagem nos vídeos: ${bSem.map(ch => BRINDES[ch].nome).join(', ')} (envie um vídeo do brinde)` : ', cada um com o seu take'}.` : '';
  const raj = nRaj ? ` ${nRaj === 1 ? 'Uma fala de kit virou' : nRaj + ' falas de kit viraram'} sequência rápida de variantes (nenhum take livre mostra as peças juntas).` : '';
  if (!porClaude) {
    if (semAnaliseVisual()) return `ATENÇÃO: os takes não foram analisados${S.visaoFalhou ? ' (' + S.visaoFalhou + ')' : ''}. Esta seleção foi só por movimento e variedade, sem saber o que cada take mostra. Analise os takes na etapa 3 e refaça a seleção.`;
    const okN = ks.filter(([, k]) => mostraOItem(k)).length, resto = ks.length - okN;
    return `${ks.length} trechos citam um item (material, detalhe, quantidade, prova, brinde); em ${okN} o take escolhido mostra isso pela análise do navegador${resto ? ` e ${resto} ${resto === 1 ? 'ficou' : 'ficaram'} com o take mais próximo (veja em "Para revisar")` : ''}.${raj}${brTxt} A análise no navegador é uma estimativa: com o Claude, a descrição de cada take fica mais exata.`;
  }
  const todos = S.videos.flatMap(v => v.shots.map(s => ({ ...s, videoId: v.id }))).filter(sh => !(sh.problemas || []).includes('pessoa_oposta'));
  const ruins = ks.filter(([x, k]) => { if (x.rajada) return false; const p = S.plan[k], sv = p && !p.faltou ? shotById(p.shotId) : null; return !sv || literalScore(sv.s, x) < limiteItem(sv.s); });
  const semImagem = ruins.filter(([x]) => !todos.some(sh => literalScore(sh, x) >= limiteItem(sh)));
  const nome = ([x]) => '“' + String(x.fala || '').replace(/[.,!?;:…]+$/, '').trim() + '”';
  let t = `${ks.length} trechos citam um item (material, detalhe, quantidade, prova, brinde); ${ks.length - ruins.length} mostram exatamente o que a fala diz.${raj}${brTxt}`;
  if (semImagem.length) t += ` ${semImagem.length} sem nenhuma imagem disso nos vídeos (${semImagem.slice(0, 4).map(nome).join(', ')}${semImagem.length > 4 ? '…' : ''}): entrou o take mais próximo.`;
  const resto = ruins.length - semImagem.length;
  if (resto) t += ` ${resto} com o take certo já usado num trecho mais importante (${ruins.filter(r => !semImagem.includes(r)).slice(0, 3).map(nome).join(', ')}).`;
  return t;
}
function planRules(marcar = true) {
  if (!canPlan()) throw new Error('faltam etapas');
  aplicarPublicoAuto();
  if (marcar) hist.marcar('Seleção pelas regras');
  const antes = S.slots, plano = S.plan; ensureSlots();
  S.plan = planDet(S.slots, S.videos, { locked: travadosPara(S.slots, antes, plano) });
  const porClaude = S.videos.some(v => v.shots.some(x => x.claude));
  afterPlan(!porClaude && semAnaliseVisual() ? resumoItens(false) : `Seleção pelas regras sobre ${porClaude ? 'a descrição que o Claude fez de cada take' : 'a análise de cada take no navegador'}: ${resumoItens(porClaude)}`);
}
async function planClaude() { // só texto (quando a conta não deixa mandar imagens)
  if (!canPlan()) throw new Error('faltam etapas');
  hist.marcar('Seleção com o Claude');
  const antes = S.slots, plano = S.plan; ensureSlots(); $('btnPlan').disabled = true; ui.ocupado($('btnPlan'), true); prog('pPlan', 0.1); stepState('s4', 'work');
  try {
    const ans = await planWithClaude(S.slots, S.blocks, S.videos, { publico: S.publico, produto: prodIA(), onStep: m => status('stPlan', m) });
    const { locked, rejeitados } = acceptClaudePlan(ans, S.slots, S.videos);
    S.plan = planDet(S.slots, S.videos, { locked: { ...locked, ...travadosPara(S.slots, antes, plano) } }); prog('pPlan', 1);
    afterPlan(`Seleção com o Claude: ${Object.keys(locked).length} de ${S.slots.length} takes escolhidos por ele${rejeitados.length ? `, ${rejeitados.length} corrigidos pelas regras (repetição, trecho curto ou imagem que não mostrava o que a fala cita)` : ''}.`);
  } catch (e) { stepState('s4', 'err'); status('stPlan', errorText(e), 'err'); prog('pPlan', 0); throw e; }
  finally { $('btnPlan').disabled = false; ui.ocupado($('btnPlan'), false); refreshButtons(); }
}
// O Claude escolhe OLHANDO: as regras montam uma seleção sem repetição e as 3 melhores alternativas de
// cada take; o Claude vê as 4 opções de cada take (de 5 em 5 blocos) e escolhe; o código garante que
// nenhum trecho se repete (quem tem mais confiança fica com o trecho disputado).
async function planVendo() {
  if (!canPlan()) throw new Error('faltam etapas');
  hist.marcar('Seleção com o Claude');
  const antes = S.slots, plano = S.plan; ensureSlots(); $('btnPlan').disabled = true; ui.ocupado($('btnPlan'), true); prog('pPlan', 0.06); stepState('s4', 'work');
  try {
    const L0 = travadosPara(S.slots, antes, plano);
    S.plan = planDet(S.slots, S.videos, { locked: L0 }); enrichPlan(S.plan, S.slots, S.videos);
    renderBoard(); prog('pPlan', 0.15);
    const res = await escolherVendo(S.slots, S.plan, S.videos, { publico: S.publico, produto: prodIA(), onStep: m => status('stPlan', m), onParcial: r => prog('pPlan', 0.15 + 0.8 * Object.keys(r).length / Math.max(1, S.slots.length)) });
    const L = { ...L0 }; const usado = {};
    for (const [k, l] of Object.entries(L)) { const sv = shotById(l.shotId); if (sv) (usado[sv.v.id] = usado[sv.v.id] || []).push([l.in, l.in + S.slots[k].dur]); }
    const ordem = Object.keys(res).map(Number).filter(k => !L[k] && S.slots[k]).sort((a, b) => res[b].confClaude - res[a].confClaude);
    let trocas = 0, vistos = 0;
    for (const k of ordem) {
      const r = res[k], dur = S.slots[k].dur, iv = usado[r.videoId] || (usado[r.videoId] = []);
      if (iv.some(([a, b]) => r.in < b + 0.25 && r.in + dur > a - 0.25) || Object.values(L).some(l => l.shotId === r.shotId)) continue; // nunca o mesmo take duas vezes
      if (iaFraca() && r.opcao !== 'A' && (r.confClaude || 0) < 70) continue;
      iv.push([r.in, r.in + dur]); vistos++; if (r.opcao !== 'A') trocas++;
      const p0 = S.plan[k], mesmo = p0 && p0.shotId === r.shotId && Math.abs(p0.in - r.in) < 0.05;
      L[k] = { shotId: r.shotId, in: r.in, fonte: 'Claude', motivo: r.motivo || 'Escolha do Claude olhando as opções', confClaude: r.confClaude, motivoRegras: p0 && p0.motivo, brinde: p0 && p0.brinde, ...(mesmo ? { preenchido: p0.preenchido, repetido: p0.repetido, deOutro: p0.deOutro } : {}) };
    }
    S.plan = planDet(S.slots, S.videos, { locked: L }); prog('pPlan', 1);
    marcarRevisados();
    const semOpcao = !Object.keys(res).length && !S.plan.some(p => p && (p.alts || []).length);
    afterPlan(semOpcao ? `O Claude não tinha outra opção de take para comparar: todo o vídeo bruto já está em uso neste criativo. Envie mais vídeos brutos para ele ter escolha.`
      : `${quemIA()} olhou as opções de ${vistos} de ${S.slots.length} takes e trocou ${trocas} por uma melhor; nenhum trecho se repete.${res.lotesFalharam ? ` (${res.lotesFalharam} lote${res.lotesFalharam > 1 ? 's' : ''} de imagens não voltou do Claude: esses takes ficaram com a escolha das regras.)` : ''}`);
    ui.anunciar(`Seleção pronta: ${S.slots.length} takes, ${vistos} escolhidos pelo Claude.`);
  } catch (e) { stepState('s4', 'err'); status('stPlan', errorText(e), 'err'); prog('pPlan', 0); throw e; }
  finally { $('btnPlan').disabled = false; ui.ocupado($('btnPlan'), false); refreshButtons(); }
}
// ---- O Claude revisa os takes antes de gravar ----
// Ele vê, para cada trecho, o take escolhido pelas regras e as 3 melhores alternativas (quadros reais da janela que
// entra no vídeo) e fica com a que mostra o que a fala diz. Trechos travados ou trocados à mão não mudam; nenhum
// take se repete; cada trecho é revisado uma vez só (gravar de novo não paga outra revisão).
const REV_K = 'estudio-revisar-takes';
const revLigado = () => $('revTakes').checked;
function revSet(v) { $('revTakes').checked = v; $('vmRevTakes').checked = v; try { localStorage.setItem(REV_K, v ? '1' : '0'); } catch {} }
try { const v = localStorage.getItem(REV_K); if (v !== null) { $('revTakes').checked = v === '1'; $('vmRevTakes').checked = v === '1'; } } catch {}
$('revTakes').addEventListener('change', e => revSet(e.target.checked));
$('vmRevTakes').addEventListener('change', e => { revSet(e.target.checked); try { vmTotal(); } catch {} });
const podeRevisar = () => motor() !== 'logica' && !!(aiImages && (!semCreditos || modoIA() !== 'claude' || (S.ia && S.ia.reserva)) && revLigado());
function revUi() {
  const ok = !!aiImages && !semCreditos;
  $('revTakes').disabled = !ok; $('vmRevTakes').disabled = !ok;
  $('revTakesNota').hidden = ok; $('revTakesNota').textContent = ok ? '' : semCreditos ? 'O Claude está sem créditos de API: os criativos saem com a seleção das regras.' : 'O Claude não está disponível aqui (falta a chave ANTHROPIC_API_KEY no site): os criativos saem com a seleção das regras.';
}
const revisados = new Set();
const sigRev = (k, p) => `${k}|${S.slots[k] ? S.slots[k].t0.toFixed(2) : ''}|${p.shotId}|${(+p.in).toFixed(2)}`;
const pendentesRev = () => S.plan.map((p, k) => (p && !p.faltou && !p.travado && p.fonte !== 'manual' && !(p.brinde && p.brindeItem) && !revisados.has(sigRev(k, p)) ? k : -1)).filter(k => k >= 0); // o brinde citado pelo nome já é o take certo
function marcarRevisados() { S.plan.forEach((p, k) => { if (p && !p.faltou) revisados.add(sigRev(k, p)); }); }
async function revisarTakesClaude({ stId = 'stPlan', excluir = {}, onStep = null, signal } = {}) {
  const pend = new Set(pendentesRev()); if (!pend.size) return { vistos: 0, trocas: 0 };
  enrichPlan(S.plan, S.slots, S.videos); // alternativas de cada trecho (respeitam os trechos evitados de outras versões)
  const envio = S.plan.map((p, k) => (p && pend.has(k) ? p : p ? { ...p, alts: [] } : p));
  const res = await escolherVendo(S.slots, envio, S.videos, { publico: S.publico, produto: prodIA(), signal, onStep: onStep || (m => status(stId, `${quemIA()} está revisando os takes: ` + m)) });
  const cur = S.plan.map(p => (p && !p.faltou ? { shotId: p.shotId, videoId: p.videoId, in: p.in, out: p.out } : null));
  const ordem = Object.keys(res).map(Number).filter(k => pend.has(k) && cur[k] && S.slots[k]).sort((a, b) => (res[b].confClaude || 0) - (res[a].confClaude || 0));
  const esc = {}; let trocas = 0;
  for (const k of ordem) {
    const r = res[k], dur = S.slots[k].dur;
    if (r.shotId === cur[k].shotId && Math.abs(r.in - cur[k].in) < 0.05) { esc[k] = r; continue; } // o Claude confirmou o das regras
    if ((r.confClaude || 0) < confMinima()) continue; // na dúvida, fica o take das regras (calibradas nos criativos de referência)
    if (excluir[k] && excluir[k].includes(r.shotId)) continue; // abertura já usada por outra versão
    if (cur.some((c, j) => c && j !== k && (c.shotId === r.shotId || (c.videoId === r.videoId && r.in < c.out + 0.25 && r.in + dur > c.in - 0.25)))) continue; // nunca o mesmo trecho duas vezes
    cur[k] = { shotId: r.shotId, videoId: r.videoId, in: r.in, out: r.in + dur }; esc[k] = r; trocas++;
  }
  const L = {};
  S.plan.forEach((p, k) => {
    if (!p || p.faltou) return; const r = esc[k];
    const mesmo = r && cur[k].shotId === p.shotId && Math.abs(cur[k].in - p.in) < 0.05;
    L[k] = r ? { shotId: cur[k].shotId, in: cur[k].in, fonte: 'Claude', motivo: r.motivo || 'Revisado pelo Claude', confClaude: r.confClaude, motivoRegras: p.motivo, travado: p.travado, brinde: p.brinde, ...(mesmo ? { preenchido: p.preenchido, repetido: p.repetido, deOutro: p.deOutro } : {}) }
      : { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: p.travado, confClaude: p.confClaude, rejeitados: p.rejeitados, preenchido: p.preenchido, repetido: p.repetido, deOutro: p.deOutro, brinde: p.brinde };
  });
  S.plan = planDet(S.slots, S.videos, { locked: L, excluir });
  S.plan.forEach((p, k) => { if (p && !p.faltou && (pend.has(k) || esc[k])) revisados.add(sigRev(k, p)); });
  const vistos = Object.keys(res).filter(k => pend.has(+k)).length;
  afterPlan(`${quemIA()} revisou ${vistos} take${vistos === 1 ? '' : 's'} antes de gravar e trocou ${trocas}${trocas ? ' por um que mostra melhor o que a fala diz' : ''}; nenhum trecho se repete.${res.lotesFalharam ? ` (${res.lotesFalharam} lote${res.lotesFalharam > 1 ? 's' : ''} de imagens não voltou: esses takes ficaram com a escolha das regras.)` : ''}`);
  return { vistos, trocas, lotesFalharam: res.lotesFalharam || 0 };
}
let revAvisado = false;
function revFalhou(e, stId) {
  if (ehSemCreditos(e)) { marcarSemCreditos(e); revUi(); }
  const m = `${quemRev()} não conseguiu revisar os takes (${ehSemCreditos(e) ? 'sem créditos de API' : errorText(e).replace(/\.$/, '')}), então segui com a seleção das regras.`;
  status(stId, m, 'warn'); if (!revAvisado) { toast(m, 'warn'); revAvisado = true; }
}
// antes de qualquer gravação (botão Gravar, leva, Fazer tudo): revisa o que ainda não foi revisado
async function revisarAntesDeGravar(stId) {
  let vm = false; try { vm = VMS.rodando; } catch {}
  if (vm || !podeRevisar() || !S.plan.length || !pendentesRev().length) { if (!vm && pipeRunning) etapa(criativoAtual(), 'revisao', podeRevisar() ? 'done' : 'skip'); return; } // nas variações a revisão é feita antes, com os trechos das outras versões evitados
  if (pipeRunning) etapa(criativoAtual(), 'revisao', 'work');
  try { await revisarTakesClaude({ stId }); if (pipeRunning) etapa(criativoAtual(), 'revisao', 'done'); }
  catch (e) { if (e && e.code === 'cancelled') throw e; revFalhou(e, stId); if (pipeRunning) etapa(criativoAtual(), 'revisao', 'err'); }
}
async function planBest() {
  await textosProntos('stPlan');
  const nManual = S.plan.filter(p => p && p.fonte === 'manual' && !p.travado).length;
  if (nManual && !(await ui.confirmar({ titulo: 'Selecionar de novo?', texto: `Você trocou ${nManual} take${nManual > 1 ? 's' : ''} à mão. Uma nova seleção substitui essas trocas (os travados ficam). Dá para voltar com Desfazer.`, ok: 'Selecionar de novo' }))) return;
  planRules(false);
}
$('btnPlan').addEventListener('click', () => planBest().catch(() => {}));
$('btnPlanRules').addEventListener('click', () => { try { planRules(); } catch {} });
$('btnPlanClaude').addEventListener('click', () => (aiImages ? planVendo() : planClaude()).catch(() => {}));
$('ritmo').addEventListener('change', () => { if (S.plan.length) { try { planRules(); } catch {} } });
let enrichTardio = 0;
// foco = takes mexidos à mão: só eles (e os vizinhos) são recalculados na hora; o resto vem logo depois
// trecho sem imagem (seleção antiga, vídeo tirado, material curto): tapa na hora, sem mexer no resto
function taparBuracos() {
  if (!S.plan.length || !S.slots.length || !S.videos.some(v => v.shots && v.shots.length)) return 0;
  const buracos = S.plan.map((p, k) => (!p || p.faltou || !shotById(p.shotId) ? k : -1)).filter(k => k >= 0);
  if (S.plan.length < S.slots.length) for (let k = S.plan.length; k < S.slots.length; k++) buracos.push(k);
  if (!buracos.length) return 0;
  const L = lockedFromPlan(new Set(buracos));
  for (const k of Object.keys(L)) if (!shotById(L[k].shotId)) delete L[k];
  S.plan = planDet(S.slots, S.videos, { locked: L });
  return buracos.length;
}
function afterPlan(msg, foco = null) {
  try { marcarVersao('sel', msg); } catch {}
  setTimeout(() => { try { levaCards(); } catch {} }, 0); // o cartão da leva deixa de dizer "transcrevendo" quando o C1 já tem os takes
  try { if (S.brinde && S.brinde.tem) { brindeUi(); const t = brindeOndeTxt(); if (t && !brindeBusy) status('stBrinde', t, /não aparece|falta o vídeo/.test(t) ? 'warn' : 'ok'); } } catch {}
  const tapados = taparBuracos(); if (tapados) { foco = null; msg = (msg ? msg + ' ' : '') + `${tapados} trecho${tapados > 1 ? 's' : ''} sem imagem ${tapados > 1 ? 'ganharam' : 'ganhou'} take.`; }
  const T = window.__perf ? {} : null, mark = (k, f) => { if (!T) return f(); const t0 = performance.now(); const r = f(); T[k] = Math.round(performance.now() - t0); return r; };
  clearTimeout(enrichTardio);
  if (foco && foco.length) {
    const so = new Set(); for (const k of foco) for (let d = -1; d <= 1; d++) if (k + d >= 0 && k + d < S.slots.length) so.add(k + d);
    mark('enrich', () => enrichPlan(S.plan, S.slots, S.videos, { so }));
    const plano = S.plan;
    enrichTardio = setTimeout(() => { if (S.plan !== plano) return; enrichPlan(S.plan, S.slots, S.videos); renderPlanTable(); renderBoard(); renderQA(); if (curStep === 's5') drawTimeline(); }, 60);
  } else mark('enrich', () => enrichPlan(S.plan, S.slots, S.videos));
  S.render = null; S.selK = Math.min(Math.max(S.selK, 0), S.slots.length - 1);
  mark('sync', () => computeSync());
  // gerando/preparando em segundo plano e com outra etapa na tela: não redesenha o que não está à vista (fica para
  // quando a etapa abrir). Deixa a página leve durante os 24 vídeos.
  let fundo = false; try { fundo = (VMS.rodando || S.levaRodando) && !['s4', 's5', 'sv'].includes(curStep); } catch {}
  if (fundo) { S.planSujo = true; mark('valid', () => renderValidation()); if (curStep === 's6') mark('qa', () => renderQA()); }
  else { S.planSujo = false; mark('tabela', () => renderPlanTable()); mark('board', () => renderBoard()); mark('timeline', () => drawTimeline()); mark('valid', () => renderValidation()); mark('rsync', () => renderSync()); mark('qa', () => renderQA()); } refreshButtons(); mark('sel', () => selectTake(S.selK, false));
  if (T) window.__perf = T;
  ritmoTxt(); guardarModelo();
  if (curStep === 'sv') renderVisao();
  const iss = validatePlan(S.plan, S.slots, S.videos, S.narration.duration);
  const bad = iss.some(i => i.tipo === 'erro');
  const baixos = S.plan.filter(p => p && !p.faltou && p.conf < 50).length;
  ui.setEstado('s4', { k: bad ? 'err' : baixos ? 'warn' : 'done', badge: bad ? 'Com erro' : baixos ? `${baixos} para revisar` : 'Pronta' });
  const sy = syncResumo(); ui.setEstado('s5', { k: sy.ba ? 'err' : sy.wa ? 'warn' : 'done', badge: sy.ba + sy.wa ? `${sy.ba + sy.wa} cortes fora` : 'Tudo no tempo' });
  stepState('s6');
  const nRep = S.plan.filter(p => p && !p.faltou && p.preenchido).length;
  const err1 = bad ? iss.find(i => i.tipo === 'erro') : null;
  const fim = bad ? ` Atenção: ${err1.msg.replace(/\.$/, '')}${iss.filter(i => i.tipo === 'erro').length > 1 ? ` (e mais ${iss.filter(i => i.tipo === 'erro').length - 1})` : ''}. Veja e troque na Sincronia.` : nRep ? ` Todos os trechos têm imagem, mas ${nRep} ${nRep === 1 ? 'repete' : 'repetem'} imagem porque faltou vídeo novo (marcados em amarelo na Sincronia). Envie mais vídeos brutos para variar.` : ' Sem repetição, tudo coberto.';
  status('stPlan', msg + fim, bad ? 'err' : /^ATENÇÃO/.test(msg) || nRep ? 'warn' : 'ok');
  schedulePreview(true); save();
}
// ---------- visão geral: o que é falado × o que é mostrado, corte a corte ----------
const fmtTc = t => { const m = Math.floor(t / 60), x = t - m * 60; return `${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0').replace('.', ',')}`; };
const SECOES = [['gancho', 'Gancho'], ['kit', 'Oferta / kit'], ['preco', 'Preço'], ['tecido', 'Material'], ['toque', 'Toque'], ['detalhe', 'Detalhes'], ['cintura', 'Cintura / ajuste'], ['caimento', 'Caimento'], ['look', 'Look'], ['urgencia', 'Urgência'], ['cta', 'Chamada final']];
function secaoDe(sl, k) { if (k === 0) return 'Gancho'; const c = sl.catsInicio && sl.catsInicio.length ? sl.catsInicio : sl.cats || []; for (const [id, nome] of SECOES) if (c.includes(id)) return nome; return 'Benefícios'; }
// cada corte: o que pede a fala, o que o take mostra e se bate
function cortesDoPlano() {
  return S.slots.map((sl, k) => {
    const p = S.plan[k], sv = p && !p.faltou ? shotById(p.shotId) : null, sh = sv ? sv.s : null, ex = exigencia(falaVisual(sl));
    const cat = (sl.catsInicio && sl.catsInicio[0]) || (sl.cats || [])[0];
    const mostrar = ex.itens.length ? ex.itens.map(i => i.rotulo).join(' + ') : ex.textura ? 'close no tecido (textura, mão tocando)' : (CATEGORIAS[cat] ? CATEGORIAS[cat].mostrar : 'produto vestido, nítido e com movimento');
    const ang = sh ? anguloDoTake(sh) : '—', faltas = [];
    if (!sh) faltas.push('sem take limpo que caiba aqui');
    if (sh && ex.close && ang !== 'close') faltas.push('a fala pede close e o take não é fechado');
    if (sh) for (const it of ex.itens) {
      if (it.tipo === 'qtd' && sh.qtd && sh.qtd < +it.chave.slice(3)) faltas.push(`a fala diz ${it.chave.slice(3)} peças e o take mostra ${sh.qtd}`);
      if (it.tipo === 'caimento' && ang === 'close') faltas.push('a fala fala do caimento e o take é um close (mostre a peça vestida, de lado/costas ou andando)');
      if (it.tipo === 'tamanho' && ang === 'close') faltas.push('a fala cita os tamanhos e o take é um close (mostre a peça vestida de corpo inteiro)');
      if (it.tipo === 'cor' && !((sh.cores || []).concat(sh.cor || []).join(' ').includes(it.chave))) faltas.push(`a fala cita ${it.chave} e o take não mostra`);
      if (it.tipo === 'parte' && !(sh.partes || []).includes(it.chave)) faltas.push(`a fala cita ${PARTES[it.chave] || it.chave} e o take não mostra isso em destaque`);
      if (it.tipo === 'brinde' && !mostraBrinde(sh, it.chave)) faltas.push(`a fala cita o brinde (${BRINDES[it.chave].nome}) e o take não mostra o brinde`);
      if (it.tipo === 'prova' && !(sh.tags || []).includes(it.chave === 'estica' ? 'esticando' : 'amassando')) faltas.push(it.chave === 'estica' ? 'a fala fala de resistência/elasticidade e o take não mostra as mãos puxando o tecido' : 'a fala diz que não amassa e o take não mostra a mão amassando/alisando');
    }
    if (ex.itens.length > 1 && ex.itens.every(i => i.tipo === ex.itens[0].tipo) && ex.itens[0].tipo !== 'qtd') faltas.push(`${ex.itens.length} itens no mesmo bloco de legenda: divida o bloco para cada um ganhar o seu take`);
    const corte = k === 0 ? 'abertura' : p && p.fluxo && p.fluxo.pose >= 0.26 ? 'casado (mesmo ângulo, troca de cor)' : 'seco';
    // o porquê em português claro: o motivo do Claude, ou o que a fala pede e o take entrega
    let porque = (p && p.motivo) || '';
    if (sh && (!porque || /mant[eé]m a escolha|pelas regras/i.test(porque))) {
      const bate = ex.itens.filter(i => (i.tipo === 'qtd' && sh.qtd === +i.chave.slice(3)) || (i.tipo === 'cor' && (sh.cores || []).concat(sh.cor || []).join(' ').includes(i.chave)) || (i.tipo === 'parte' && (sh.partes || []).includes(i.chave)) || ((i.tipo === 'material' || i.tipo === 'textura') && ang === 'close') || (i.tipo === 'caimento' && ang !== 'close') || (i.tipo === 'tamanho' && ang === 'aberto') || (i.tipo === 'prova' && (sh.tags || []).includes(i.chave === 'estica' ? 'esticando' : 'amassando')) || (i.tipo === 'brinde' && mostraBrinde(sh, i.chave)) || i.tipo === 'look');
      const r = [];
      if (bate.length) r.push('mostra o que a fala cita: ' + bate.map(i => i.rotulo).join(', '));
      else if (ex.textura && ang === 'close') r.push('a fala fala do tecido e o take é um close');
      if (k === 0) r.push('o plano mais forte para prender no 1º segundo');
      if (corte.startsWith('casado')) r.push('continua o movimento do take anterior com outra cor (corte casado)');
      if (!r.length) r.push(`melhor nota visual entre as opções livres (${sh.desc || 'take limpo'})`);
      porque = r.join('; ');
    }
    return { k, sl, p, sv, sh, ex, mostrar, ang, faltas, corte, porque, secao: secaoDe(sl, k) };
  });
}
// seções do índice: trechos de "benefícios" soltos entram na seção anterior
function secoesDe(C) {
  const sec = [];
  for (const c of C) {
    const u = sec[sec.length - 1], nome = c.secao === 'Benefícios' && u ? u.nome : c.secao;
    if (u && u.nome === nome) { u.fim = c.sl.t1; u.cortes.push(c); } else sec.push({ nome, ini: c.sl.t0, fim: c.sl.t1, k: c.k, cortes: [c] });
  }
  return sec;
}
function renderVisao() {
  const box = $('visao'); if (!box) return;
  const est = id => ui.estado(id) || { k: 'todo' };
  const passos = ui.ETAPAS.map(e => { const x = est(e.id); return `<button class="vg-step ${x.k}" data-go="${e.id}"><b>${e.n}</b><span>${esc(e.nome)}</span><small>${esc(x.sum || ({ done: 'Pronta', work: 'Trabalhando…', warn: 'Com avisos', err: 'Com erro' }[x.k] || 'A fazer'))}</small></button>`; }).join('');
  const temPlano = S.plan.length && S.slots.length;
  $('btnGuia').disabled = !temPlano;
  const R = ritmoAtual();
  const kpi = (n, l) => `<div class="vg-kpi"><b>${n}</b><span>${l}</span></div>`;
  let html = `<div class="vg-steps">${passos}</div>`;
  if (!temPlano) {
    html += `<div class="card vg-vazio"><h3>Ainda não tem corte para mostrar</h3><p class="mute">Faça a narração, a legenda e envie os vídeos crus. Na seleção, cada frase vira um take: o que a narradora fala aparece na tela — 3 peças citadas, 3 peças mostradas; material citado, close no tecido; e o ritmo é o dos seus criativos de referência (~1 s por take), igual para qualquer público.</p></div>`;
    box.innerHTML = html; return;
  }
  const C = cortesDoPlano(), durs = S.slots.map(s => s.dur), media = durs.reduce((a, b) => a + b, 0) / durs.length;
  const comFalta = C.filter(c => c.faltas.length).length, closes = C.filter(c => c.ex.close).length, closesOk = C.filter(c => c.ex.close && c.ang === 'close').length;
  html += `<div class="vg-kpis">${kpi(num(S.narration.duration, 1) + ' s', 'duração')}${kpi(C.length, 'cortes')}${kpi(num(media, 2) + ' s', 'corte médio')}${kpi('~' + num(R.alvo, 1) + ' s', 'ritmo das referências')}${kpi(`${closesOk}/${closes}`, 'closes pedidos')}${kpi(comFalta ? comFalta : '✓', comFalta ? 'cortes para revisar' : 'tudo casado')}</div>`;
  // índice por seção
  const sec = secoesDe(C);
  html += `<div class="vg-indice" role="navigation" aria-label="Seções do vídeo">${sec.map((x, i) => `<a href="#vg-c${x.k}">[${String(i).padStart(2, '0')}] ${esc(x.nome)} <small>${fmtTc(x.ini)}–${fmtTc(x.fim)}</small></a>`).join('')}</div>`;
  html += `<ol class="vg-lista">${C.map(c => {
    const img = c.sv ? thumbAt(c.sv.v, c.p.in + c.sl.dur / 2) : '';
    return `<li class="vg-corte${c.faltas.length ? ' falta' : ''}" id="vg-c${c.k}">
      <div class="vg-tc"><b>${c.k + 1}</b><span>${fmtTc(c.sl.t0)}</span><small>${num(c.sl.dur, 2)} s</small></div>
      <div class="vg-img">${img ? `<img src="${img}" alt="Take ${esc(c.p.shotId)}" loading="lazy">` : '<i>sem take</i>'}</div>
      <div class="vg-txt"><p class="vg-fala">“${esc(c.sl.fala)}”</p>
        <dl><dt>Mostrar</dt><dd>${esc(c.mostrar)}</dd><dt>Take</dt><dd>${c.sh ? `${esc(c.p.shotId)} · ${esc(c.sh.desc || c.sv.v.name)}` : '—'}</dd>
        <dt>Ângulo</dt><dd>${esc(c.ang)}${c.ex.angulo ? ` <span class="mute">(pede ${esc(c.ex.angulo)})</span>` : ''}</dd><dt>Corte</dt><dd>${esc(c.corte)}</dd>
        <dt>Por quê</dt><dd>${esc(c.porque || '—')}</dd></dl>
        ${c.faltas.length ? `<p class="vg-aviso">⚠ ${esc(c.faltas.join(' · '))} <button class="btn sm" data-vg-trocar="${c.k}">Ver opções</button></p>` : ''}</div></li>`;
  }).join('')}</ol>`;
  box.innerHTML = html;
}
$('visao').addEventListener('click', e => { const b = e.target.closest('[data-vg-trocar]'); if (!b) return; go('s4', true); selectTake(+b.dataset.vgTrocar, true); });
// guia de edição em texto (o formato do seu documento de referência), para o editor seguir sem dúvida
function guiaEdicao() {
  const C = cortesDoPlano(), R = ritmoAtual(), prod = $('produto').value.trim() || 'Criativo';
  const durs = S.slots.map(s => s.dur), media = durs.reduce((a, b) => a + b, 0) / durs.length;
  const L = [], linha = '═'.repeat(64), fina = '─'.repeat(64);
  L.push(linha, `GUIA DE EDIÇÃO — ${prod} · ${S.versao}`, linha, '', 'ÍNDICE DAS SEÇÕES', fina);
  const sec = secoesDe(C);
  sec.forEach((x, i) => L.push(`[${String(i).padStart(2, '0')}] ${x.nome.padEnd(28)} ${fmtTc(x.ini)} – ${fmtTc(x.fim)}`));
  L.push(fina, '', 'VISÃO GERAL', fina, `Duração total     : ${num(S.narration.duration, 2)} s`, `Cortes            : ${C.length}`, `Corte médio       : ${num(media, 2)} s`, `Ritmo             : ${R.nome} — igual para qualquer público`, `Plataforma        : Meta Ads (Reels/Stories, 9:16)`, `Narração          : ${S.narrOrigem || '—'}`, fina, '');
  sec.forEach((x, i) => {
    L.push('━'.repeat(64), `[SEÇÃO ${String(i).padStart(2, '0')} — ${x.nome.toUpperCase()}]`, '━'.repeat(64));
    for (const c of x.cortes) {
      L.push(`CORTE ${c.k + 1}`, `  TIMECODE      ${fmtTc(c.sl.t0)} – ${fmtTc(c.sl.t1)}`, `  FALA          “${c.sl.fala}”`, `  MOSTRAR       ${c.mostrar}`,
        `  TAKE          ${c.sh ? `${c.p.shotId} (${c.sv.v.name}, de ${num(c.p.in, 2)} s) · ${c.sh.desc || ''}` : 'FALTA TAKE'}`, `  CORTE         ${c.corte}`, `  DURAÇÃO       ${num(c.sl.dur, 2)} s`, `  ÂNGULO        ${c.ang}${c.ex.angulo ? ` (a fala pede ${c.ex.angulo})` : ''}`,
        `  POR QUÊ       ${c.porque || '—'}`);
      if (c.faltas.length) L.push(`  ⚠ ATENÇÃO     ${c.faltas.join('; ')}`);
      L.push('');
    }
  });
  const ok = (b, t) => `[${b ? 'x' : ' '}] ${t}`;
  const usados = S.plan.filter(p => p && !p.faltou && !p.outroTrecho).map(p => p.shotId);
  L.push(linha, 'CONFERÊNCIA', linha,
    ok(C.every(c => c.sh), 'Toda fala tem um take que mostra o que é dito'),
    ok(!C.some(c => c.faltas.some(f => /peças/.test(f))), 'Quantidade citada = quantidade mostrada'),
    ok(C.filter(c => c.ex.close).every(c => c.ang === 'close'), 'Material, textura e detalhe em close'),
    ok(new Set(usados).size === usados.length, 'Nenhum take repetido'),
    ok(media <= R.alvo * 1.35, `Ritmo do padrão das referências (~${num(R.alvo, 1)} s por take)`),
    ok(C.length && C[C.length - 1].sh, 'Chamada final com o produto de frente e estável'), linha, '');
  const gaps = C.filter(c => c.faltas.length);
  L.push('TAKES QUE FALTAM OU PEDEM REVISÃO', fina, ...(gaps.length ? gaps.map(c => `Corte ${c.k + 1} (${fmtTc(c.sl.t0)}) “${c.sl.fala}”: ${c.faltas.join('; ')}. Precisa de: ${c.mostrar}.`) : ['Nenhum: todo corte mostra o que a fala diz.']), linha);
  return L.join('\n');
}
window.__guia = () => guiaEdicao(); // ajuda a testar
$('btnPlanTxt').addEventListener('click', () => { if (S.plan.length) saveFile(`${slug()}_plano_de_takes.txt`, new Blob([planTxt()], { type: 'text/plain;charset=utf-8' }), 'stPlan'); });
$('btnPlanCsv').addEventListener('click', () => { if (S.plan.length) saveFile(`${slug()}_plano_de_takes.csv`, new Blob([planCsv()], { type: 'text/csv;charset=utf-8' }), 'stPlan'); });
$('btnGuia').addEventListener('click', () => { if (!S.plan.length) return; saveFile(`${slug()}_guia_de_edicao.txt`, new Blob([guiaEdicao()], { type: 'text/plain;charset=utf-8' }), 'stPlan'); });
function shotById(id) { for (const v of S.videos) for (const s of v.shots) if (s.id === id) return { s, v }; return null; }
function renderPlanTable() {
  const rows = []; let lastGroup = -1;
  S.slots.forEach((sl, k) => {
    const g = Math.floor(sl.b0 / 5);
    if (g !== lastGroup) { lastGroup = g; rows.push(`<tr class="grp"><td colspan="9">Blocos ${g * 5 + 1}–${Math.min(S.blocks.length, g * 5 + 5)} da legenda</td></tr>`); }
    const p = S.plan[k]; const sv = p && !p.faltou ? shotById(p.shotId) : null; const img = sv ? thumbAt(sv.v, p.in + sl.dur / 2) : '';
    rows.push(`<tr class="${!sv ? 'warn' : ''}${k === S.selK ? ' cur' : ''}" data-row="${k}"><td class="num">${k + 1}</td><td class="num">${num(sl.t0)}–${num(sl.t1)} s<br><small class="mute">${num(sl.dur)} s</small></td><td class="num">${sl.b0 + 1}${sl.b1 > sl.b0 ? '–' + (sl.b1 + 1) : ''}</td><td>${esc(sl.fala)}</td>
      <td>${sv ? esc(sv.v.name) + `<br><small class="mute">${esc(p.shotId)}</small>` : '<b>faltou</b>'}</td><td class="num">${sv ? `${num(p.in)}–${num(p.out)} s` : '—'}</td>
      <td>${img ? `<img class="thumb" src="${img}" alt="">` : ''}</td><td><small class="mute">${esc(parteDoTake(k))}</small><br>${p ? esc(p.motivo || '') : ''}${p && p.fonte ? `<br><small class="mute">${esc(p.fonte)}</small>` : ''}</td><td><button class="btn sm" data-swap="${k}" aria-label="Trocar o take ${k + 1}">Trocar</button></td></tr>`);
  });
  $('tblPlan').querySelector('tbody').innerHTML = rows.join('');
}
function renderValidation() {
  const iss = validatePlan(S.plan, S.slots, S.videos, S.narration.duration); $('validCard').hidden = false;
  const durs = S.slots.map(s => s.dur).sort((a, b) => a - b); const med = durs.length ? durs[durs.length >> 1] : 0;
  const vids = new Set(S.plan.filter(p => p && !p.faltou).map(p => p.videoId)).size;
  const lit = S.plan.filter(p => p && /A fala diz/.test(p.motivo || '')).length;
  const items = [`${S.slots.length} takes · take mediano ${num(med)} s (referências: 1,17 s) · ${vids} vídeos diferentes`];
  if (lit) items.push(`${lit} takes mostram exatamente o que a fala cita (quantidade, cor ou parte da peça).`);
  if (!iss.length) items.push('✔ Nenhum trecho repetido, nenhum buraco, nenhum take em transição.');
  for (const i of iss) items.push(`${i.tipo === 'erro' ? '✖' : '⚠'} ${i.msg}`);
  $('validList').innerHTML = items.map(t => `<li>${esc(t)}</li>`).join('');
}
function selectTake(k, seekTo = true) {
  S.selK = k; const info = $('takeInfo'); renderTrocaTl(k);
  for (const el of document.querySelectorAll('#selBoard .slot')) el.setAttribute('aria-selected', +el.dataset.k === k ? 'true' : 'false');
  for (const b of document.querySelectorAll('#trTk .tk')) b.setAttribute('aria-pressed', +b.dataset.k === k ? 'true' : 'false');
  // a alça ↔ (deslizar o trecho) acompanha o take selecionado
  for (const x of document.querySelectorAll('#trTk .slip')) if (+x.closest('.tk').dataset.k !== k) x.remove();
  const bk = document.querySelector(`#trTk .tk[data-k="${k}"]`);
  if (bk && !bk.querySelector('.slip') && S.plan[k] && !S.plan[k].faltou) bk.insertAdjacentHTML('beforeend', '<i class="slip" data-slip="1" title="Arraste para os lados: escolhe de que momento do vídeo sai a imagem" aria-hidden="true">↔</i>');
  for (const r of document.querySelectorAll('#tblPlan tr[data-row]')) r.classList.toggle('cur', +r.dataset.row === k);
  const sl = S.slots[k]; if (!sl) { info.innerHTML = '<h3>Take selecionado</h3><p class="mute">Clique num take da linha do tempo.</p>'; return; }
  const p = S.plan[k]; const sv = p && !p.faltou ? shotById(p.shotId) : null;
  info.innerHTML = `<h3>Take ${k + 1} de ${S.slots.length}</h3>
    ${sv ? `<div class="imgs"><img class="thumb" src="${thumbAt(sv.v, p.in) || ''}" alt="Primeiro quadro"><img class="thumb" src="${thumbAt(sv.v, p.out - 0.05) || ''}" alt="Último quadro"></div>` : ''}
    <dl><dt>No criativo</dt><dd>${num(sl.t0)} → ${num(sl.t1)} s (${num(sl.dur)} s)</dd><dt>Fala</dt><dd>bloco${sl.b1 > sl.b0 ? 's' : ''} ${sl.b0 + 1}${sl.b1 > sl.b0 ? '–' + (sl.b1 + 1) : ''}: "${esc(sl.fala)}"</dd>
    <dt>Vídeo</dt><dd>${sv ? `${esc(sv.v.name)} <span class="mute">(${esc(p.shotId)})</span>` : '<b>sem vídeo</b>'}</dd><dt>Trecho</dt><dd>${sv ? `${num(p.in, 3)} → ${num(p.out, 3)} s` : '—'}</dd>
    <dt>Por quê</dt><dd>${esc(p?.motivo || '—')}${p?.fonte ? ` <span class="mute">· ${esc(p.fonte)}</span>` : ''}</dd>
    ${S.sync && S.sync[k] ? `<dt>Corte</dt><dd>${num(S.sync[k].corte, 3)} s · fala em ${num(S.sync[k].fala, 3)} s · <span class="conf ${S.sync[k].st === 'ok' ? 'alta' : S.sync[k].st === 'wa' ? 'media' : 'baixa'}">${S.sync[k].d > 0 ? '+' : ''}${Math.round(S.sync[k].d * 1000)} ms</span></dd>` : ''}</dl>
    ${sv ? `<p class="mute xs mt10">Mover de onde sai a imagem (o corte continua preso na fala):</p><div class="duo"><button class="btn sm" id="tiMenos" aria-label="Começar o trecho 1 quadro antes">−1 quadro</button><button class="btn sm" id="tiMais" aria-label="Começar o trecho 1 quadro depois">+1 quadro</button></div>` : ''}
    <div class="duo mt8"><button class="btn sm" id="tiPlay">Ver este take</button><button class="btn sm pri" id="tiSwap">Trocar take</button></div><div class="duo mt8">
    <button class="btn sm" id="tiPrev" aria-label="Take anterior" ${k === 0 ? 'disabled' : ''}>← Anterior</button><button class="btn sm" id="tiNext" aria-label="Próximo take" ${k >= S.slots.length - 1 ? 'disabled' : ''}>Próximo →</button></div>`;
  $('tiPlay').onclick = () => { pv.seek(sl.t0 + 0.001).then(() => pv.play()); };
  $('tiSwap').onclick = () => openPicker(k);
  if ($('tiMenos')) { const fr = 1 / (+$('fps').value || 60); $('tiMenos').onclick = () => ajustarEntrada(k, -fr); $('tiMais').onclick = () => ajustarEntrada(k, fr); }
  $('tiPrev').onclick = () => selectTake(k - 1); $('tiNext').onclick = () => selectTake(k + 1);
  if (seekTo && pv) pv.seek(sl.t0 + 0.001);
}
$('tblPlan').addEventListener('click', e => { const b = e.target.closest('[data-swap]'); if (b) { openPicker(+b.dataset.swap); return; } const r = e.target.closest('tr[data-row]'); if (r) selectTake(+r.dataset.row); });

// ---------- quadro de seleção (etapa 4) ----------
const sa = t => stripAccents(String(t || '').toLowerCase());
const PISTA_RE = /^(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze|kit|calcas?|shorts?|bermudas?|pecas?|camisetas?|camisas?|blusas?|regatas?|cuecas?|calcinhas?|meias?|pijamas?|vestidos?|saias?|conjuntos?|pret[oa]s?|branc[oa]s?|azu(l|is)|jeans|verdes?|vermelh[oa]s?|rosas?|bege|nude|caqui|marrom|cinzas?|laranjas?|amarel[oa]s?|roxos?|lilas|vinho|bolsos?|cos|elastico|cintura|cordao|cordinha|fendas?|botao|botoes|costuras?|tecido|zipers?|ziper|forro|bojo|alcas?|renda|microfuros)$/;
const NUM_RE = /^(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze)$/;
function marcarPistas(fala) {
  const toks = String(fala).split(/(\s+)/), core = toks.map(t => sa(t).replace(/[^a-z0-9]/g, ''));
  return toks.map((tok, i) => {
    const c = core[i]; if (!c) return esc(tok);
    const prox = core.slice(i + 1).find(x => x); // próxima palavra
    const ehNum = NUM_RE.test(c), pista = PISTA_RE.test(c) && !ehNum;
    return pista || (ehNum && prox && PISTA_RE.test(prox) && !NUM_RE.test(prox)) ? `<mark>${esc(tok)}</mark>` : esc(tok);
  }).join('');
}
const FONTE = p => p.fonte === 'manual' ? ['manual', 'À mão'] : /claude/i.test(p.fonte || '') ? ['claude', 'Claude'] : ['regras', 'Regras'];
const NIVEL_TXT = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const NIVEL_ICO = { alta: 'i-ok', media: 'i-warn', baixa: 'i-x' };
let selFiltro = 'todos';
segInit('selFiltro', v => { selFiltro = v; renderBoard(); });
function renderBoard() {
  const box = $('selBoard'); if (!box) return;
  if (!S.plan.length || !S.slots.length) { box.innerHTML = ''; $('selKpis').hidden = true; $('selBar').hidden = true; return; }
  const ok = S.plan.filter(p => p && !p.faltou);
  const media = ok.length ? Math.round(ok.reduce((a, p) => a + (p.conf || 0), 0) / ok.length) : 0;
  const rev = S.plan.filter(p => !p || p.faltou || nivelConfianca(p.conf || 0) === 'baixa').length;
  const doClaude = ok.filter(p => /claude/i.test(p.fonte || '')).length, mao = ok.filter(p => p.fonte === 'manual').length;
  const vids = new Set(ok.map(p => p.videoId)).size, notaMed = ok.length ? Math.round(ok.reduce((a, p) => a + (p.nota || 0), 0) / ok.length) : 0;
  $('selKpis').hidden = false; $('selBar').hidden = false;
  $('selKpis').innerHTML = [[S.slots.length, 'takes no criativo', ''], [notaMed, 'nota média', ''], [media + '%', 'confiança média', media >= 75 ? 'ok' : 'warn'], [rev, 'para revisar', rev ? 'warn' : 'ok'], ...(doClaude ? [[doClaude, 'escolhidos pelo Claude', '']] : [(() => { const ks = S.slots.map((x, k) => k).filter(k => exigencia(falaVisual(S.slots[k])).itens.length && !(S.slots[k].rajada && S.slots[k].rajada.i > 0)); const okN = ks.filter(k => mostraOItem(k)).length; return [`${okN} de ${ks.length}`, 'falas de item com o take que mostra', okN < ks.length ? 'warn' : 'ok']; })()]), [mao, 'trocados à mão', ''], [vids, `de ${S.videos.length} vídeos usados`, '']]
    .map(([v, l, c]) => `<div class="kpi ${c}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  const out = []; let g = -1;
  S.slots.forEach((sl, k) => {
    const p = S.plan[k]; const nivel = p && !p.faltou ? nivelConfianca(p.conf || 0) : 'baixa';
    if (selFiltro === 'revisar' && nivel !== 'baixa' && p && !p.faltou) return;
    const gg = Math.floor(k / 5);
    if (gg !== g) { g = gg; const a = S.slots[gg * 5], b = S.slots[Math.min(S.slots.length - 1, gg * 5 + 4)]; out.push(`<div class="bgrp" role="presentation">Takes ${gg * 5 + 1}–${Math.min(S.slots.length, gg * 5 + 5)} · ${num(a.t0)}–${num(b.t1)} s</div>`); }
    const sv = p && !p.faltou ? shotById(p.shotId) : null;
    const cls = !sv ? 'low' : (p.fonte === 'manual' ? 'man' : nivel === 'baixa' ? 'low' : nivel === 'media' ? 'mid' : '');
    const [fk, fl] = sv ? FONTE(p) : ['regras', '—'];
    const alts = sv ? (p.alts || []).map((a, i) => { const x = shotById(a.shotId); return x ? `<button class="alt" data-alt="${k}:${i}" aria-label="Usar a alternativa ${esc(a.shotId)} no take ${k + 1}, nota ${a.nota}"><img src="${thumbAt(x.v, a.in + sl.dur / 2) || ''}" alt=""><span>${a.nota}</span></button>` : ''; }).join('') : '';
    out.push(`<div class="slot ${cls}" role="listitem" tabindex="0" data-k="${k}" aria-selected="${k === S.selK}" aria-label="${esc(`Take ${k + 1}: ${sl.fala}. ${sv ? `Nota ${p.nota}, confiança ${NIVEL_TXT[nivel].toLowerCase()} (${p.conf}%), escolha: ${fl}` : 'sem vídeo'}`)}">
      <div><span class="k">T${k + 1}</span><span class="t">${num(sl.t0)}–${num(sl.t1)} s</span><span class="t">${num(sl.dur)} s</span></div>
      <div><div class="fala">${marcarPistas(sl.fala)}${sl.rajada ? ` <span class="mute">· variante ${sl.rajada.i + 1} de ${sl.rajada.n}</span>` : ''}${sl.brindeItem ? ` <span class="mute">· brinde: ${esc(brindeNomeDe(sl.brindeItem))}${p && p.brinde && p.brindeItem === sl.brindeItem ? ', na palavra' : ' (falta o vídeo dele)'}</span>` : sl.brindeParte ? ` <span class="mute">· brinde: ${esc(BRINDES[sl.brindeParte] ? BRINDES[sl.brindeParte].nome : sl.brindeParte)}</span>` : ''}${sl.continua ? ' <span class="mute">· continuação</span>' : ''}</div><span class="why">${esc(sv ? (p.motivo || '') : (p && p.motivo) || 'Sem take limpo que caiba aqui.')}</span></div>
      <div class="pk">${sv ? `<img src="${thumbAt(sv.v, p.in + sl.dur / 2) || ''}" alt=""><div class="vid"><b>${esc(p.shotId)}</b>${esc(sv.v.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 22))} · ${num(p.in, 1)} s<br><span class="src ${fk}">${esc(fl)}</span>${p.travado ? ' <span class="src"><svg aria-hidden="true"><use href="#i-pin"/></svg>travado</span>' : ''}</div>` : '<b>faltou</b>'}</div>
      <div class="ringc">${sv ? `<div class="ring ${p.nota >= 75 ? '' : p.nota >= 50 ? 'mid' : 'low'}" style="--v:${p.nota}" title="Nota ${p.nota} de 100"><b>${p.nota}</b></div><span class="conf ${nivel}"><svg aria-hidden="true"><use href="#${NIVEL_ICO[nivel]}"/></svg>${p.conf}%</span>` : ''}</div>
      <div class="alts">${alts}</div></div>`);
  });
  box.innerHTML = out.join('') || '<p class="mute">Nenhum take para revisar: todos com confiança alta.</p>';
  renderSelInsp(S.selK);
}
function ptsHtml(parts) {
  const rows = [['fala', 'Fala'], ['visual', 'Visual'], ['vida', 'Vida'], ['variedade', 'Variedade'], ['fluxo', 'Corte']].map(([k, l]) => {
    const v = Math.round(PESO_NOTA * (parts[k] || 0)), w = Math.min(50, Math.abs(v));
    return `<div class="bd"><span>${l}</span><span class="bar" role="img" aria-label="${l}: ${v > 0 ? '+' : ''}${v} pontos"><i class="${v < 0 ? 'neg' : ''}" style="${v < 0 ? `right:50%;width:${w}%` : `left:50%;width:${w}%`}"></i></span><span class="v">${v > 0 ? '+' : ''}${v}</span></div>`;
  });
  return rows.join('');
}
function renderSelInsp(k) {
  const box = $('selInsp'); if (!box) return;
  const sl = S.slots[k], p = S.plan[k];
  if (!sl || !p) { box.innerHTML = '<h3>Take selecionado</h3><p class="mute">Clique num take da lista para ver a nota, o motivo e as alternativas.</p>'; return; }
  const sv = !p.faltou ? shotById(p.shotId) : null; const nivel = sv ? nivelConfianca(p.conf || 0) : 'baixa'; const [fk, fl] = sv ? FONTE(p) : ['', ''];
  const alts = sv ? (p.alts || []).map((a, i) => { const x = shotById(a.shotId); return x ? `<div class="altrow"><img src="${thumbAt(x.v, a.in + sl.dur / 2) || ''}" alt=""><div><b>${esc(a.shotId)}</b> · nota ${a.nota}<br><span class="mute">${esc((x.s.desc || (x.s.tags || []).map(t => TAGS[t] || t).join(', ') || x.v.name).slice(0, 70))}</span></div><button class="btn sm" data-alt="${k}:${i}">Usar</button></div>` : ''; }).join('') : '';
  box.innerHTML = `<h3>Take ${k + 1} de ${S.slots.length}</h3>
    ${sv ? `<div class="insp-imgs"><img src="${thumbAt(sv.v, p.in + 0.1) || ''}" alt="Começo do trecho"><img src="${thumbAt(sv.v, p.in + sl.dur / 2) || ''}" alt="Meio do trecho"></div>` : ''}
    <dl class="dl"><dt>Fala</dt><dd>"${esc(sl.fala)}"</dd><dt>No criativo</dt><dd>${num(sl.t0)} → ${num(sl.t1)} s (${num(sl.dur)} s)</dd>
    <dt>Vídeo</dt><dd>${sv ? `${esc(sv.v.name)} <span class="mute">(${esc(p.shotId)}, ${num(p.in, 2)}–${num(p.out, 2)} s)</span>` : '<b>sem vídeo</b>'}</dd>
    ${sv ? `<dt>Escolha</dt><dd><span class="src ${fk}">${esc(fl)}</span> · confiança <span class="conf ${nivel}">${NIVEL_TXT[nivel]} ${p.conf}%</span></dd>` : ''}
    ${sv && p.fluxo ? `<dt>Corte</dt><dd>${esc(p.fluxo.txt)} <span class="mute">(ângulo ${Math.round(Math.max(0, p.fluxo.pose) * 100)}%, cor ${p.fluxo.dc})</span></dd>` : ''}</dl>
    ${sv ? `<h3 class="mt14">Nota ${p.nota} de 100</h3><p class="mute xs">50 de base mais os pontos de cada critério:</p>${ptsHtml(p.parts || {})}
    <p class="note">${esc(p.motivo || '')}${p.motivoRegras && p.motivoRegras !== p.motivo ? `<br><span class="mute">Regras: ${esc(p.motivoRegras)}</span>` : ''}${p.pista && (p.lit || 0) < 1 ? '<br><b>A fala cita quantidade, cor ou parte e nenhum take mostra isso: vale gravar ou trocar.</b>' : ''}</p>
    <div class="row mt10"><button class="btn sm" data-act="pin" aria-pressed="${!!p.travado}"><svg aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:2"><use href="#i-pin"/></svg>${p.travado ? 'Destravar' : 'Travar'}</button><button class="btn sm" data-act="rej">Não usar este take aqui</button><button class="btn sm" data-act="pick">Escolher outro…</button>${S.brinde.tem && vidsBrinde().length ? `<button class="btn sm" data-act="brinde" aria-pressed="${!!p.brinde}">${p.brinde ? 'Tirar o brinde daqui' : 'É do brinde'}</button>` : ''}<button class="btn sm" data-act="ver">Ver na sincronia</button></div>
    ${alts ? `<h3 class="mt14">Alternativas</h3><div class="altlist">${alts}</div>` : ''}` : `<div class="row mt10"><button class="btn sm pri" data-act="pick">Escolher um take…</button></div>`}`;
}
// a pessoa decide à mão em que trecho o brinde entra (ou de onde sai)
function marcarBrinde(k) {
  const p = S.plan[k]; if (!p) return;
  if (p.brinde) { BRINDE.marcados.delete(k); BRINDE.desmarcados.add(k); } else { BRINDE.desmarcados.delete(k); BRINDE.marcados.add(k); }
  hist.marcar(p.brinde ? `Tirar o brinde do take ${k + 1}` : `Brinde no take ${k + 1}`);
  replanejarPorBrinde(); selecionarSlot(k);
}
function selecionarSlot(k, { rolar = false } = {}) {
  if (k < 0 || k >= S.slots.length) return; S.selK = k;
  for (const el of document.querySelectorAll('#selBoard .slot')) el.setAttribute('aria-selected', +el.dataset.k === k ? 'true' : 'false');
  renderSelInsp(k); selectTake(k, false);
  if (rolar) { const el = document.querySelector(`#selBoard .slot[data-k="${k}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }
}
function usarAlternativa(k, i) {
  const p = S.plan[k]; const a = p && p.alts && p.alts[i]; if (!a) return;
  trocarTake(k, a.shotId, a.in, `Trocado à mão pela alternativa (nota ${a.nota})`);
}
// TROCA DE TAKE. O take escolhido vai para o trecho k. Se ele já estava em outro trecho j, SAI de lá (nunca fica
// repetido) e o trecho j recebe o take que mais faz sentido ali: o que mostra o que a fala de j diz, com o ângulo
// certo e sem repetir os vizinhos. Os demais takes não mudam; os tempos e a legenda continuam iguais.
function janelasLivres(shotId, k, fora) {
  const x = shotById(shotId); if (!x) return [];
  const used = {}; S.plan.forEach((q, i) => { if (q && !q.faltou && i !== k && !fora.has(i)) (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); });
  return freeWindows({ ...x.s, videoId: x.v.id }, used, S.slots[k].dur);
}
function trocarTake(k, shotId, inHint, motivo = 'Escolhido à mão') {
  const sl = S.slots[k]; if (!sl || !shotById(shotId)) return;
  const j = S.plan.findIndex((q, i) => i !== k && q && !q.faltou && q.shotId === shotId);
  const fora = new Set(j >= 0 ? [j] : []);
  const wins = janelasLivres(shotId, k, fora);
  if (!wins.length) { toast(`${shotId} não cabe no take ${k + 1} (${num(sl.dur)} s): o trecho dele é curto ou já está em uso.`, 'warn'); return; }
  const x = Number.isFinite(inHint) && wins.some(w => Math.abs(w - inHint) < 0.051) ? inHint : wins[0];
  const tj = j >= 0 ? S.slots[j].t0 : null, saiu = S.plan[k] && !S.plan[k].faltou ? S.plan[k].shotId : null;
  hist.marcar(j >= 0 ? `Mover ${shotId} do take ${j + 1} para o take ${k + 1}` : `Trocar o take ${k + 1}`);
  const L = lockedFromPlan(new Set([k, ...fora]));
  L[k] = { shotId, in: +(+x).toFixed(3), fonte: 'manual', motivo: j >= 0 ? `${motivo} (veio do take ${j + 1})` : motivo, motivoRegras: S.plan[k] && (S.plan[k].motivoRegras || S.plan[k].motivo) };
  S.plan = planDet(S.slots, S.videos, { locked: L });
  const kNovo = S.plan.findIndex(q => q && q.fonte === 'manual' && q.shotId === shotId);
  S.selK = kNovo >= 0 ? kNovo : k;
  let msg = `Take ${S.selK + 1}: entrou ${shotId}.`;
  if (j >= 0) {
    const jNovo = S.slots.findIndex(s2 => Math.abs(s2.t0 - tj) < 1e-3), q = S.plan[jNovo];
    if (q && !q.faltou) {
      q.motivo = `Reencaixado depois da troca (${shotId} foi para o take ${S.selK + 1}) · ${q.motivo || ''}`;
      msg = `${shotId} saiu do take ${jNovo + 1} e foi para o take ${S.selK + 1}. No take ${jNovo + 1} entrou ${q.shotId}${q.shotId === saiu ? ' (o que estava no take ' + (S.selK + 1) + ')' : ''}, o que mais combina com "${String(S.slots[jNovo].fala).slice(0, 40)}".`;
    } else msg = `${shotId} foi para o take ${S.selK + 1}; o take ${jNovo + 1} ficou sem um take limpo que caiba.`;
  }
  afterPlan(msg, [S.selK, ...(j >= 0 ? [S.slots.findIndex(s2 => Math.abs(s2.t0 - tj) < 1e-3)] : [])].filter(x => x >= 0)); ui.anunciar(msg); toast(msg, 'ok');
}
function travar(k) {
  const p = S.plan[k]; if (!p || p.faltou) return; hist.marcar(p.travado ? `Destravar o take ${k + 1}` : `Travar o take ${k + 1}`);
  p.travado = !p.travado; renderBoard(); drawTimeline(); toast(p.travado ? `Take ${k + 1} travado: novas seleções mantêm este take.` : `Take ${k + 1} destravado.`, 'ok');
}
function rejeitar(k) {
  const p = S.plan[k]; if (!p || p.faltou) return; hist.marcar(`Tirar ${p.shotId} do take ${k + 1}`);
  const rej = [...new Set([...(p.rejeitados || []), p.shotId])];
  const L = lockedFromPlan(new Set([k]));
  S.plan = planDet(S.slots, S.videos, { locked: L, excluir: { [k]: rej } }); S.selK = k;
  afterPlan(`Take ${k + 1}: ${p.shotId} não entra mais aqui; usei o próximo melhor.`);
}
$('selBoard').addEventListener('click', e => {
  const a = e.target.closest('[data-alt]'); if (a) { const [k, i] = a.dataset.alt.split(':').map(Number); usarAlternativa(k, i); return; }
  const r = e.target.closest('.slot'); if (r) selecionarSlot(+r.dataset.k);
});
$('selBoard').addEventListener('keydown', e => {
  const r = e.target.closest('.slot'); if (!r) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selecionarSlot(+r.dataset.k); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const els = [...document.querySelectorAll('#selBoard .slot')]; const i = els.indexOf(r) + (e.key === 'ArrowDown' ? 1 : -1); if (els[i]) { els[i].focus(); selecionarSlot(+els[i].dataset.k); } }
});
$('selInsp').addEventListener('click', e => {
  const a = e.target.closest('[data-alt]'); if (a) { const [k, i] = a.dataset.alt.split(':').map(Number); usarAlternativa(k, i); return; }
  const b = e.target.closest('[data-act]'); if (!b) return; const k = S.selK;
  if (b.dataset.act === 'pin') travar(k); else if (b.dataset.act === 'rej') rejeitar(k); else if (b.dataset.act === 'pick') openPicker(k); else if (b.dataset.act === 'brinde') marcarBrinde(k);
  else if (b.dataset.act === 'ver') { go('s5', true); selectTake(k, true); }
});

// ---------- sincronia: cada corte contra o começo da fala (etapa 5) ----------
function computeSync() {
  const fps = +$('fps').value || 60, fr = 1 / fps;
  S.sync = S.slots.map((sl, k) => {
    const b = S.blocks[sl.b0]; const w0 = b && (b.words || []).find(w => w && w.start != null);
    const fala = sl.tFala != null ? sl.tFala : w0 ? w0.start : (b ? b.start : sl.t0);
    const corte = Math.round(sl.t0 * fps) / fps, d = corte - fala;
    // corte DENTRO do bloco (sequência de variantes do kit): não cai em palavra de propósito
    if (sl.interno) return { k, corte, fala: corte, d: 0, st: 'ok', interno: true };
    let st = 'ok';
    if (k > 0 && (d > fr + 0.002 || d < -0.12)) st = d > 3 * fr + 0.002 || d < -0.2 ? 'ba' : 'wa';
    return { k, corte, fala, d, st, semPalavra: !w0 };
  });
}
function syncResumo() { const r = { ok: 0, wa: 0, ba: 0, n: 0, max: 0 }; for (const x of S.sync || []) { if (x.k === 0 || x.interno) continue; r[x.st]++; r.n++; r.max = Math.max(r.max, Math.abs(x.d)); } return r; }
function renderSync() {
  const box = $('syncResumo'); if (!box) return;
  const fps = +$('fps').value || 60; $('syncFps').textContent = `${fps} fps · 1 quadro = ${num(1000 / fps, 1)} ms`;
  if (!S.sync || !S.sync.length) { box.innerHTML = '<p class="mute">Aparece quando a seleção estiver pronta.</p>'; $('btnSyncFix').disabled = true; $('btnSyncFix').hidden = true; return; }
  const r = syncResumo(), pct = r.n ? Math.round(100 * r.ok / r.n) : 100;
  const sem = S.sync.filter(x => x.semPalavra).length;
  box.innerHTML = `<div class="syncbig"><span class="big">${r.ok}/${r.n}</span><span>cortes no tempo da fala (${pct}%)</span></div>
    <div class="syncbar" role="img" aria-label="${r.ok} no tempo, ${r.wa} até 3 quadros fora, ${r.ba} fora do tempo"><i class="ok" style="width:${r.n ? 100 * r.ok / r.n : 100}%"></i><i class="wa" style="width:${r.n ? 100 * r.wa / r.n : 0}%"></i><i class="ba" style="width:${r.n ? 100 * r.ba / r.n : 0}%"></i></div>
    <dl class="dl"><dt>Regra</dt><dd>o take entra até 90 ms antes da 1ª palavra do bloco, nunca mais de 1 quadro depois</dd><dt>Maior desvio</dt><dd>${Math.round(r.max * 1000)} ms (${num(r.max * fps, 1)} quadros)</dd>${r.wa + r.ba ? `<dt>Fora</dt><dd>${S.sync.filter(x => x.st !== 'ok').map(x => 'T' + (x.k + 1)).join(', ')}</dd>` : ''}${sem ? `<dt>Atenção</dt><dd>${sem} cortes sem palavra encaixada (legenda importada de SRT): medidos pelo início do bloco</dd>` : ''}</dl>`;
  $('btnSyncFix').disabled = !(r.wa + r.ba); $('btnSyncFix').hidden = !(r.wa + r.ba);
  $('tblSync').querySelector('tbody').innerHTML = S.sync.map(x => `<tr class="${x.st === 'ok' ? '' : x.st === 'wa' ? 'warn' : 'bad'}"><td class="num">T${x.k + 1}</td><td class="num">${num(x.corte, 3)} s</td><td class="num">${num(x.fala, 3)} s</td><td class="num">${x.d > 0 ? '+' : ''}${Math.round(x.d * 1000)} ms</td><td>${x.k === 0 ? 'abertura' : x.st === 'ok' ? 'no tempo' : x.st === 'wa' ? 'até 3 quadros fora' : 'fora do tempo'}</td><td>${esc(S.slots[x.k].fala)}</td></tr>`).join('');
}
$('btnSyncFix').addEventListener('click', () => {
  if (!S.slots.length) return;
  hist.marcar('Corrigir cortes fora do tempo');
  const antes = S.slots, plano = S.plan; ensureSlots();
  const mesmo = S.slots.length === antes.length;
  const L = mesmo ? lockedFromPlan() : travadosPara(S.slots, antes, plano);
  // trecho que não cabe mais (o take ficou mais longo) volta para as regras
  for (const [k, l] of Object.entries(L)) { const sv = shotById(l.shotId); if (!sv || l.in + S.slots[k].dur > sv.s.end + 1e-3) delete L[k]; }
  S.plan = planDet(S.slots, S.videos, { locked: L });
  afterPlan('Cortes recolocados no começo da fala de cada bloco.');
});
$('fps').addEventListener('change', () => { if (S.plan.length) { computeSync(); renderSync(); drawTimeline(); renderQA(); } });

// ---------- conferência antes de gravar e relatório (etapa 6) ----------
function picoDb(x) { let m = 0; for (let i = 0; i < x.length; i += 3) { const v = Math.abs(x[i]); if (v > m) m = v; } return 20 * Math.log10(m + 1e-9); }
function qaItens() {
  const it = []; const add = (k, txt, det = '') => it.push({ k, txt, det });
  if (!S.narration) add('bad', 'Narração', 'Envie ou gere a narração na etapa 1.');
  else { const pk = picoDb(S.narration.samples); add(pk > -0.3 ? 'info' : 'ok', `Narração de ${num(S.narration.duration, 1)} s`, pk > -0.3 ? `Pico em ${num(pk, 1)} dBFS: pode distorcer no celular.` : `Pico em ${num(pk, 1)} dBFS, sem distorção.`); }
  if (!S.blocks.length) add('bad', 'Legenda', 'Falta encaixar a legenda (etapa 2).');
  else {
    const ws = S.blocks.flatMap(b => b.words || []); const conf = ws.length ? ws.filter(w => w.ok !== false).length / ws.length : 1;
    const curtos = S.blocks.filter(b => b.end - b.start < 0.2 - 1e-3).length;
    add(conf >= 0.9 && !curtos ? 'ok' : 'info', `Legenda: ${S.blocks.length} blocos, ${Math.round(conf * 100)}% das palavras confirmadas na fala`, curtos ? `${curtos} bloco${curtos > 1 ? 's ficam' : ' fica'} menos de 0,2 s na tela.` : 'Todo bloco fica pelo menos 0,2 s na tela.');
  }
  if (!S.plan.length) { add('bad', 'Seleção dos takes', 'Faça a seleção na etapa 4.'); }
  else {
    // Conferência sem alarme: nada aqui impede de gravar. O que estiver sem vídeo ou fora do vídeo é trocado sozinho
    // na hora de gravar pelo melhor take disponível; o resto é só informação.
    const iss = validatePlan(S.plan, S.slots, S.videos, S.narration ? S.narration.duration : 0); const err = iss.filter(i => i.tipo === 'erro' && !i.repetido);
    const auto = new Set([...err.filter(i => i.k >= 0 && /sem vídeo|inexistente|passa do trecho/.test(i.msg)).map(i => i.k), ...S.plan.map((p, k) => !p || p.faltou ? k : -1).filter(k => k >= 0)]).size;
    const rep = iss.filter(i => i.repetido).length;
    add('ok', `${S.slots.length} takes${rep ? '' : ', nenhum repetido'}`, auto ? `${auto} take${auto > 1 ? 's' : ''} sem vídeo ou fora do trecho: ao gravar, o estúdio coloca o melhor take disponível para a fala.` : 'Tudo coberto do início ao fim da narração.');
    if (rep) add('info', `${rep} trecho${rep > 1 ? 's' : ''} reaproveitado${rep > 1 ? 's' : ''}`, 'Não havia takes novos suficientes; com mais vídeos crus o estúdio usa só takes inéditos.');
    const r = syncResumo(); add(r.ba + r.wa ? 'info' : 'ok', `Sincronia: ${r.ok} de ${r.n} cortes no tempo da fala`, r.ba + r.wa ? 'Se quiser, "Corrigir cortes fora do tempo" (etapa 5) recoloca esses cortes.' : `Maior desvio ${Math.round(r.max * 1000)} ms.`);
    // escrita na tela (legenda chinesa, letreiro): os takes limpos passam na frente; o que sobrar é apagado pela IA
    const cfgQ = stickerCfg(), txE = S.plan.map((p, k) => { const x = p && !p.faltou && shotById(p.shotId); return x && framingFor(x.v, x.s, cfgQ, p).escrita ? k + 1 : 0; }).filter(Boolean);
    const comTx = S.videos.reduce((n, v) => n + v.shots.filter(s => s.letreiro && s.letreiro.tipo !== 'nenhum').length, 0);
    if (txE.length) add('ok', `Escrita apagada em ${txE.length} take${txE.length > 1 ? 's' : ''}`, `Take${txE.length > 1 ? 's' : ''} ${txE.join(', ')}: não havia outro parecido sem legenda. A IA apaga as letras e refaz o que está atrás, na prévia e na gravação.`);
    else if (comTx) add('ok', 'Só takes sem escrita na tela', `${comTx} take${comTx > 1 ? 's' : ''} dos vídeos brutos ${comTx > 1 ? 'têm' : 'tem'} legenda ou letreiro, e nenhum pedaço com escrita entrou.`);
    else if (tratarTexto() && S.videos.some(v => v.textos === undefined) && textosPend.size) add('info', 'Procurando escrita nos vídeos…', 'Ao gravar, o estúdio espera terminar e apaga o que achar.');
    const prob = S.plan.filter(p => p && !p.faltou && ((shotById(p.shotId)?.s.problemas) || []).filter(q => q !== 'texto_na_tela' && q !== 'marca_dagua').length).length;
    if (prob) add('info', `${prob} take${prob > 1 ? 's' : ''} com pessoa do outro público ou borrão`, 'Dá para trocar na faixa logo abaixo da linha do tempo.');
    // padrão do .mov: corte casado (mesmo ângulo, troca de cor) e cores alternando
    const cortes = S.plan.slice(1).filter(p => p && !p.faltou && p.fluxo);
    if (cortes.length) {
      const cas = cortes.filter(p => /casado/.test(p.fluxo.txt || '')).length;
      let seguidas = 0; for (let k = 2; k < S.plan.length; k++) { const c = [S.plan[k], S.plan[k - 1], S.plan[k - 2]].map(p => p && !p.faltou ? shotById(p.shotId)?.s.cor : null); if (c[0] && c[0] === c[1] && c[1] === c[2]) seguidas++; }
      add(cas / cortes.length >= 0.35 && !seguidas ? 'ok' : 'info', `${cas} de ${cortes.length} cortes casados (mesmo ângulo, troca de cor)`, seguidas ? `${seguidas} trecho${seguidas > 1 ? 's' : ''} com 3 takes seguidos da mesma cor.` : 'As cores alternam como no seu criativo de referência.');
    }
  }
  const o = S.offer || {};
  if (o.preco && !$('preco').value.trim()) add('info', 'A narração fala o preço', 'O campo de preço está vazio: o selo não vai aparecer.');
  if (o.cta && !$('cta').checked) add('info', 'A narração fala "Clique em Saiba Mais"', 'O selo está desligado.');
  if (o.desconto && !$('descOn').checked) add('info', `A narração fala de ${o.desconto}% de desconto`, 'O selo de desconto está desligado.');
  if (!encOk) add('bad', 'Gravação neste navegador', 'Use o Chrome ou o Edge no computador para gravar o MP4.');
  return it;
}
function renderQA() {
  const it = qaItens(); const ic = { ok: 'i-ok', info: 'i-info', warn: 'i-warn', bad: 'i-x' };
  $('qaList').innerHTML = it.map(x => `<li class="${x.k}"><span class="ic" aria-hidden="true"><svg><use href="#${ic[x.k]}"/></svg></span><div>${esc(x.txt)}<span class="sr"> (${x.k === 'ok' ? 'ok' : x.k === 'info' ? 'informação' : x.k === 'warn' ? 'atenção' : 'impede a gravação'})</span>${x.det ? `<small>${esc(x.det)}</small>` : ''}</div></li>`).join('');
  // só bloqueia o que impede fisicamente de gravar; o resto é conferência (o estúdio resolve sozinho ao gravar)
  S.qaBloqueia = !S.narration || !S.plan.length || !encOk;
  const dur = S.narration ? S.narration.duration : 0, mb = dur * (9e6 + 192e3) / 8 / 1048576;
  $('expResumo').innerHTML = S.plan.length ? `<dt>Duração</dt><dd>${num(dur, 2)} s</dd><dt>Takes</dt><dd>${S.slots.length}</dd><dt>Legenda</dt><dd>${esc(PR.NOMES_LEGENDA[document.querySelector('#legenda [aria-pressed=true]')?.dataset.v] || '')}</dd><dt>Selos</dt><dd>${esc([$('preco').value && 'R$ ' + $('preco').value, $('desconto').value && $('desconto').value + '% OFF', segVal('legenda') === 'mov' && valorPorMenos(stickerCfg()) && 'Por menos de R$ ' + valorPorMenos(stickerCfg()), segVal('legenda') !== 'mov' && $('ofTop').value && ($('ofTop').value + ' / ' + $('ofBig').value), $('cta').checked && 'Saiba Mais'].filter(Boolean).join(' · ') || 'nenhum')}</dd><dt>Quadros</dt><dd>${esc($('fps').value)} fps, 1080×1920</dd><dt>Tamanho</dt><dd>cerca de ${num(mb, 1)} MB</dd>` : '<dt>Duração</dt><dd>—</dd>';
  refreshButtons();
}
function renderReport() {
  if (!S.render) { $('qaReport').innerHTML = ''; return; }
  const ok = S.plan.filter(p => p && !p.faltou), r = syncResumo();
  const conf = ok.length ? Math.round(ok.reduce((a, p) => a + (p.conf || 0), 0) / ok.length) : 0;
  const porVideo = {}; ok.forEach(p => { porVideo[p.videoId] = (porVideo[p.videoId] || 0) + 1; });
  const mx = Math.max(1, ...Object.values(porVideo));
  const kp = [[num(S.narration.duration, 1) + ' s', 'duração'], [S.slots.length, 'cortes'], [(r.n ? Math.round(100 * r.ok / r.n) : 100) + '%', 'cortes no tempo'], [conf + '%', 'confiança média'], [num((S.render.blob?.size || 0) / 1048576, 1) + ' MB', 'arquivo MP4']];
  $('qaReport').innerHTML = `<div class="kpis">${kp.map(([v, l]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
    <div><b class="sm">Takes por vídeo</b><div class="hbars">${S.videos.map(v => `<div class="hbar"><span class="lab"><span>${esc(v.id)} · ${esc(v.name.slice(0, 28))}</span></span><span class="v">${porVideo[v.id] || 0}</span><span class="tr"><i style="width:${100 * (porVideo[v.id] || 0) / mx}%"></i></span></div>`).join('')}</div></div>`;
}

// ajusta só de onde sai a imagem (o corte continua preso na fala)
function ajustarEntrada(k, delta) {
  const p = S.plan[k], sl = S.slots[k]; if (!p || p.faltou) return; const sv = shotById(p.shotId); if (!sv) return;
  const x = +(p.in + delta).toFixed(3);
  if (x < sv.s.start - 1e-3 || x + sl.dur > sv.s.end + 1e-3) { toast('O trecho já está no limite do take limpo.', 'err'); return; }
  if (S.plan.some((q, j) => j !== k && q && !q.faltou && q.videoId === p.videoId && x < q.out + 0.25 && x + sl.dur > q.in - 0.25)) { toast('Encostaria num trecho já usado em outro take.', 'err'); return; }
  hist.marcar(`Ajustar o trecho do take ${k + 1}`);
  p.in = x; p.out = +(x + sl.dur).toFixed(3); p.travado = true;
  afterPlan(`Take ${k + 1}: a imagem começa em ${num(x, 3)} s do vídeo (travado).`); if (pv) pv.seek(sl.t0 + 0.001);
}
// atalhos de teclado (Alt+1…6, Ctrl+Z, J/K, ?)
ui.atalhos({
  ir: (id) => go(id, true),
  desfazer: () => { if (curStep === 's4' || curStep === 's5') { const r = hist.desfazer(); if (r) toast('Desfeito: ' + r, ''); } },
  refazer: () => { if (curStep === 's4' || curStep === 's5') { const r = hist.refazer(); if (r) toast('Refeito: ' + r, ''); } },
  anterior: () => { if ((curStep === 's4' || curStep === 's5') && S.selK > 0) { selecionarSlot(S.selK - 1, { rolar: true }); if (curStep === 's5') selectTake(S.selK, true); } },
  proximo: () => { if ((curStep === 's4' || curStep === 's5') && S.selK < S.slots.length - 1) { selecionarSlot(S.selK + 1, { rolar: true }); if (curStep === 's5') selectTake(S.selK, true); } },
});

// trocar take
let pickK = -1;
function candidatosPara(k) {
  const sl = S.slots[k];
  const used = {}; S.plan.forEach((p, j) => { if (p && !p.faltou && j !== k) (used[p.videoId] = used[p.videoId] || []).push([p.in, p.out]); });
  const prev = S.plan[k - 1] && shotById(S.plan[k - 1].shotId), next = S.plan[k + 1] && shotById(S.plan[k + 1].shotId);
  const cand = [];
  for (const v of S.videos) for (const s of v.shots) {
    const shot = { ...s, videoId: v.id }; const jUso = S.plan.findIndex((q, j) => j !== k && q && !q.faltou && q.shotId === s.id); const jaUsado = jUso >= 0;
    const wins = jaUsado ? janelasLivres(s.id, k, new Set([jUso])) : freeWindows(shot, used, sl.dur);
    const sc = scoreShot(shot, sl, { isFirst: k === 0, isLast: k === S.slots.length - 1, prev: prev && { ...prev.s, videoId: prev.v.id }, next: next && { ...next.s, videoId: next.v.id }, usedShots: new Set() });
    cand.push({ v, s, wins, sc, jUso });
  }
  cand.sort((a, b) => (b.wins.length > 0) - (a.wins.length > 0) || b.sc - a.sc);
  return cand;
}
// prévia em VÍDEO ao passar o mouse: um único <video> sem som que vai de card em card e toca, em loop, o trecho que
// entraria no take (assim dá para ver o movimento antes de trocar)
const urlsVideo = new WeakMap();
function urlDoVideo(v) { if (!v || !v.file) return ''; let u = urlsVideo.get(v.file); if (!u) { u = URL.createObjectURL(v.file); urlsVideo.set(v.file, u); } return u; }
let prevEl = null;
function previaHover(btn, on) {
  if (!on) { if (prevEl && btn.contains(prevEl)) { prevEl.pause(); prevEl.remove(); } return; }
  if (prevEl && btn.contains(prevEl)) return;
  const sh = shotById(btn.dataset.shot); const box = btn.querySelector('.tc-img'); if (!sh || !sh.v.file || !box) return;
  const a = btn.dataset.in !== '' && Number.isFinite(+btn.dataset.in) ? +btn.dataset.in : sh.s.start;
  const b = Math.min(sh.s.end, a + Math.max(0.6, +btn.dataset.dur || (sh.s.end - sh.s.start)));
  if (!prevEl) {
    prevEl = document.createElement('video'); prevEl.muted = true; prevEl.playsInline = true; prevEl.preload = 'auto'; prevEl.className = 'vprev'; prevEl.setAttribute('aria-hidden', 'true');
    prevEl.addEventListener('timeupdate', () => { const A = +prevEl.dataset.a, B = +prevEl.dataset.b; if (prevEl.currentTime >= B || prevEl.currentTime < A - 0.3) prevEl.currentTime = A; });
  }
  prevEl.dataset.a = a; prevEl.dataset.b = b;
  const u = urlDoVideo(sh.v); if (prevEl.getAttribute('src') !== u) prevEl.setAttribute('src', u);
  box.appendChild(prevEl);
  const go = () => { prevEl.currentTime = a; prevEl.play().catch(() => {}); };
  if (prevEl.readyState >= 1) go(); else prevEl.addEventListener('loadedmetadata', go, { once: true });
}
function ligarPrevias(el) {
  el.addEventListener('mouseover', e => { const b = e.target.closest('[data-shot]'); if (b && !b.disabled) previaHover(b, true); });
  el.addEventListener('focusin', e => { const b = e.target.closest('[data-shot]'); if (b && !b.disabled) previaHover(b, true); });
  el.addEventListener('mouseout', e => { const b = e.target.closest('[data-shot]'); if (b && !b.contains(e.relatedTarget)) previaHover(b, false); });
  el.addEventListener('focusout', e => { const b = e.target.closest('[data-shot]'); if (b && !b.contains(e.relatedTarget)) previaHover(b, false); });
}
// TROCA COLADA NA LINHA DO TEMPO: o take selecionado na linha do tempo mostra as opções logo embaixo dela
function renderTrocaTl(k) {
  const box = $('tkTroca'); if (!box) return; const sl = S.slots[k];
  if (!sl || !S.plan.length) { box.innerHTML = '<p class="mute sm m0">Clique num take da linha do tempo: as opções para trocar aparecem aqui, e o vídeo de cada uma toca quando você passa o mouse.</p>'; return; }
  const atual = S.plan[k] && !S.plan[k].faltou ? S.plan[k].shotId : null;
  const cand = candidatosPara(k).filter(c => c.wins.length || c.s.id === atual).slice(0, 18);
  box.innerHTML = `<div class="row between"><b>Trocar o take ${k + 1}</b><span class="mute sm">"${esc(sl.fala)}" · ${num(sl.dur)} s · passe o mouse para ver o vídeo · clique para trocar ou arraste para qualquer take da linha do tempo · ↑ ↓ na linha do tempo testam a próxima opção</span></div>
    <div class="tcands" role="list">${cand.map(c => `<button class="tcand${c.s.id === atual ? ' cur' : ''}" role="listitem" draggable="${c.s.id === atual ? 'false' : 'true'}" data-shot="${esc(c.s.id)}" data-in="${c.s.id === atual ? S.plan[k].in : (c.wins[0] ?? '')}" data-dur="${sl.dur}" title="${esc(c.s.desc || c.s.id)}" ${c.s.id === atual ? 'aria-current="true"' : ''}><span class="tc-img">${thumbAt(c.v, (c.s.start + c.s.end) / 2) ? `<img src="${thumbAt(c.v, (c.s.start + c.s.end) / 2)}" alt="">` : ''}</span><span class="tc-l"><b>${esc(c.s.id)}</b> ${num(c.s.end - c.s.start, 1)} s${c.s.id === atual ? ' <span class="usado">no take</span>' : c.jUso >= 0 ? ` <span class="usado">take ${c.jUso + 1} · troca</span>` : ''}</span><span class="tc-d">${esc((c.s.desc || '').replace(/ \(análise no navegador\)/, '').slice(0, 46))}</span></button>`).join('')}</div>`;
}
$('tkTroca').addEventListener('click', e => { const b = e.target.closest('.tcand'); if (!b || b.classList.contains('cur')) return; previaHover(b, false); trocarTake(S.selK, b.dataset.shot, +b.dataset.in, 'Escolhido à mão na linha do tempo'); });
ligarPrevias($('tkTroca'));
// ---- TROCA NA PRÓPRIA LINHA DO TEMPO ----
// · arrastar uma opção (faixa de troca) para qualquer bloco de take → ela entra ali
// · arrastar um bloco de take para outro → os dois trocam de lugar
// · ↑ ↓ com um take selecionado → testa a opção seguinte/anterior (a prévia mostra na hora)
// · alça ↔ no take selecionado → desliza o trecho do vídeo cru (o corte continua preso na fala)
const TIPO_TAKE = 'application/x-estudio-take', TIPO_SLOT = 'application/x-estudio-slot';
let arrastoTipo = null;
$('tkTroca').addEventListener('dragstart', e => {
  const b = e.target.closest('.tcand'); if (!b || b.classList.contains('cur')) { e.preventDefault(); return; }
  previaHover(b, false); arrastoTipo = TIPO_TAKE;
  e.dataTransfer.setData(TIPO_TAKE, JSON.stringify({ shot: b.dataset.shot, in: b.dataset.in }));
  e.dataTransfer.setData('text/plain', b.dataset.shot); e.dataTransfer.effectAllowed = 'copyMove';
  $('trTk').classList.add('soltando');
});
$('trTk').addEventListener('dragstart', e => {
  if (e.target.closest('.slip')) { e.preventDefault(); return; }
  const tk = e.target.closest('.tk'); if (!tk || tk.getAttribute('draggable') !== 'true') { e.preventDefault(); return; }
  arrastoTipo = TIPO_SLOT;
  e.dataTransfer.setData(TIPO_SLOT, tk.dataset.k); e.dataTransfer.setData('text/plain', 'take ' + (+tk.dataset.k + 1)); e.dataTransfer.effectAllowed = 'move';
  tk.classList.add('arrastando'); $('trTk').classList.add('soltando');
});
const limparArrasto = () => { arrastoTipo = null; $('trTk').classList.remove('soltando'); for (const x of document.querySelectorAll('#trTk .tk.alvo, #trTk .tk.arrastando')) x.classList.remove('alvo', 'arrastando'); };
document.addEventListener('dragend', limparArrasto);
$('trTk').addEventListener('dragover', e => {
  if (!arrastoTipo) return; const tk = e.target.closest('.tk'); if (!tk) return;
  e.preventDefault(); e.dataTransfer.dropEffect = arrastoTipo === TIPO_SLOT ? 'move' : 'copy';
  for (const x of document.querySelectorAll('#trTk .tk.alvo')) if (x !== tk) x.classList.remove('alvo');
  tk.classList.add('alvo');
});
$('trTk').addEventListener('dragleave', e => { const tk = e.target.closest('.tk'); if (tk && !tk.contains(e.relatedTarget)) tk.classList.remove('alvo'); });
$('trTk').addEventListener('drop', e => {
  const tk = e.target.closest('.tk'); const tipo = arrastoTipo; limparArrasto(); if (!tk || !tipo) return;
  e.preventDefault(); const k = +tk.dataset.k;
  if (tipo === TIPO_TAKE) { let d = null; try { d = JSON.parse(e.dataTransfer.getData(TIPO_TAKE)); } catch {} if (d) trocarTake(k, d.shot, d.in === '' ? NaN : +d.in, 'Arrastado para a linha do tempo'); }
  else { const j = +e.dataTransfer.getData(TIPO_SLOT); if (Number.isFinite(j) && j !== k) trocarEntre(j, k); }
});
// dois takes trocam de lugar; se um deles não couber no tempo do outro, ele vai para lá e o vazio ganha o melhor take
function trocarEntre(a, b) {
  const A = S.plan[a], B = S.plan[b]; if (!A || A.faltou) return;
  if (!B || B.faltou) { trocarTake(b, A.shotId, NaN, `Arrastado do take ${a + 1}`); return; }
  const fora = new Set([a, b]);
  const wA = janelasLivres(A.shotId, b, fora), wB = janelasLivres(B.shotId, a, fora);
  if (!wA.length || !wB.length) { trocarTake(b, A.shotId, NaN, `Arrastado do take ${a + 1}`); return; }
  const perto = (ws, x) => ws.reduce((m, w) => Math.abs(w - x) < Math.abs(m - x) ? w : m, ws[0]);
  hist.marcar(`Trocar os takes ${a + 1} e ${b + 1} de lugar`);
  const L = lockedFromPlan(fora);
  L[b] = { shotId: A.shotId, in: +perto(wA, A.in).toFixed(3), fonte: 'manual', motivo: `Arrastado do take ${a + 1}`, motivoRegras: A.motivoRegras || A.motivo };
  L[a] = { shotId: B.shotId, in: +perto(wB, B.in).toFixed(3), fonte: 'manual', motivo: `Arrastado do take ${b + 1}`, motivoRegras: B.motivoRegras || B.motivo };
  S.plan = planDet(S.slots, S.videos, { locked: L }); S.selK = b;
  const msg = `Takes ${a + 1} e ${b + 1} trocaram de lugar (${A.shotId} ↔ ${B.shotId}).`;
  afterPlan(msg, [a, b]); ui.anunciar(msg); toast(msg, 'ok');
}
// ↑ ↓: próxima/anterior opção para o take selecionado (pula as que já estão em outro take)
function ciclarTake(k, dir) {
  const p = S.plan[k], atual = p && !p.faltou ? p.shotId : null;
  const L = candidatosPara(k).filter(c => (c.wins.length && c.jUso < 0) || c.s.id === atual);
  if (L.length < 2) return;
  const i = Math.max(0, L.findIndex(c => c.s.id === atual)), c = L[(i + dir + L.length) % L.length];
  if (c.s.id === atual) return;
  trocarTake(k, c.s.id, c.wins[0], 'Escolhido pelas setas na linha do tempo');
}
// alça ↔: desliza o trecho do vídeo cru dentro do take limpo
let slip = null;
$('trTk').addEventListener('pointerdown', e => {
  const h = e.target.closest('.slip'); if (!h || e.button !== 0) return;
  const tk = h.closest('.tk'), k = +tk.dataset.k, p = S.plan[k], sl = S.slots[k]; if (!p || p.faltou) return;
  const sv = shotById(p.shotId); if (!sv) return;
  e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId);
  // limites: dentro do take limpo e sem encostar (0,25 s) num trecho do mesmo vídeo usado em outro take
  let lo = sv.s.start, hi = sv.s.end - sl.dur;
  for (const [j, q] of S.plan.entries()) {
    if (j === k || !q || q.faltou || q.videoId !== p.videoId) continue;
    if (q.out + 0.25 <= p.in) lo = Math.max(lo, q.out + 0.25); else if (q.in - 0.25 >= p.out) hi = Math.min(hi, q.in - 0.25 - sl.dur);
  }
  slip = { k, h, tk, x0: e.clientX, in0: p.in, lo, hi: Math.max(lo, hi), mudou: false, ult: 0 };
  tk.classList.add('deslizando');
});
$('trTk').addEventListener('pointermove', e => {
  if (!slip) return;
  const { k } = slip, p = S.plan[k], sl = S.slots[k];
  // arrastar para a direita = imagem de um momento ANTERIOR (como puxar o filme)
  const x = +Math.max(slip.lo, Math.min(slip.hi, slip.in0 - (e.clientX - slip.x0) / pps())).toFixed(3);
  if (Math.abs(x - p.in) < 1e-3) return;
  if (!slip.mudou) { hist.marcar(`Deslizar o trecho do take ${k + 1}`); slip.mudou = true; }
  p.in = x; p.out = +(x + sl.dur).toFixed(3);
  slip.h.title = `Imagem de ${num(x, 2)} a ${num(p.out, 2)} s do vídeo cru`;
  const sv = shotById(p.shotId), img = sv && thumbAt(sv.v, p.in + sl.dur / 2); if (img) slip.tk.style.backgroundImage = `url('${img}')`;
  const ag = performance.now(); if (pv && ag - slip.ult > 70) { slip.ult = ag; pv.seek(sl.t0 + Math.min(0.2, sl.dur / 2)); }
});
const fimSlip = () => {
  if (!slip) return; const { k, mudou, tk } = slip; slip = null; tk.classList.remove('deslizando');
  if (!mudou) return;
  const p = S.plan[k]; p.fonte = 'manual'; p.travado = true; p.motivo = `Trecho escolhido à mão na linha do tempo · ${p.motivoRegras || p.motivo || ''}`;
  afterPlan(`Take ${k + 1}: a imagem agora sai de ${num(p.in, 2)} a ${num(p.out, 2)} s do vídeo cru (travado).`, [k]);
  if (pv) pv.seek(S.slots[k].t0 + 0.001);
};
$('trTk').addEventListener('pointerup', fimSlip); $('trTk').addEventListener('pointercancel', fimSlip);
function openPicker(k) {
  pickK = k; const sl = S.slots[k];
  $('pickTitle').textContent = `Trocar o take ${k + 1}`;
  $('pickSub').textContent = `"${sl.fala}" · ${num(sl.dur)} s. Em ordem de encaixe com a fala. Se escolher um take que já está em outro trecho, ele vem para cá e aquele trecho ganha o take que mais combina com a fala dele. Os apagados são curtos demais.`;
  const cand = candidatosPara(k);
  $('pickGrid').innerHTML = cand.map(c => `<button class="pick" data-shot="${esc(c.s.id)}" data-in="${c.wins[0] ?? ''}" data-dur="${sl.dur}" ${c.wins.length ? '' : 'disabled'}><span class="tc-img"><img src="${thumbAt(c.v, (c.s.start + c.s.end) / 2) || ''}" alt=""></span><b>${esc(c.s.id)}</b> ${num(c.s.end - c.s.start, 1)} s${c.jUso >= 0 ? ` <span class="usado">no take ${c.jUso + 1} · troca</span>` : ''}<br>${esc(c.s.desc || (c.s.tags || []).map(t => TAGS[t] || t).join(', ') || c.v.name)}</button>`).join('');
  $('dlgPick').showModal();
}
$('pickClose').addEventListener('click', () => $('dlgPick').close());
ligarPrevias($('pickGrid'));
$('dlgPick').addEventListener('close', () => { if (prevEl) { prevEl.pause(); prevEl.remove(); } });
$('pickGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-shot]'); if (!b || b.disabled) return;
  $('dlgPick').close(); trocarTake(pickK, b.dataset.shot, +b.dataset.in, 'Escolhido à mão');
});

// reaproveitar o corpo de outra versão (C1 → C2)
$('btnReuse').addEventListener('click', () => $('reuseFile').click());
$('reuseFile').addEventListener('change', async () => {
  const f = $('reuseFile').files[0]; $('reuseFile').value = ''; if (!f || !canPlan()) return;
  try {
    const pj = JSON.parse(await f.text()); ensureSlots();
    const byName = new Map(S.videos.map(v => [v.name, v]));
    const norm = s => stripAccents(String(s).toLowerCase()).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    const L = {}; let n = 0;
    S.slots.forEach((sl, k) => {
      const prevK = (pj.takes || []).findIndex(t => similarity(norm(t.fala), norm(sl.fala)) >= 0.85);
      const pp = prevK >= 0 ? pj.plano[prevK] : null; if (!pp || pp.faltou) return;
      const pvd = (pj.videos || []).find(v => v.id === pp.videoId); const v = pvd && byName.get(pvd.nome); if (!v) return;
      const sh = v.shots.find(s => pp.in >= s.start - 0.05 && pp.in <= s.end); if (!sh) return;
      const x = Math.min(Math.max(pp.in, sh.start), sh.end - sl.dur); if (x < sh.start - 1e-3) return;
      L[k] = { shotId: sh.id, in: +x.toFixed(3), fonte: `igual à ${pj.versaoCriativo || 'outra versão'}`, motivo: pp.motivo || '' }; n++;
    });
    S.plan = planDet(S.slots, S.videos, { locked: L });
    afterPlan(`${n} takes reaproveitados da ${pj.versaoCriativo || 'outra versão'} (mesma fala); o resto saiu pelas regras.`);
  } catch (e) { status('stPlan', 'Projeto inválido: ' + e.message, 'err'); }
});

// prévia + linha do tempo
const pps = () => +$('zoom').value;
function stickerCfg() {
  const mov = segVal('legenda') === 'mov' || $('selosMov').checked; // v88: os selos do .mov valem com qualquer legenda
  const ct = PR.textosDoCta($('ctaTexto').value, { auto: S.offer?.ctaTop || 'CLIQUE EM', top: $('ctaTopTxt').value, big: $('ctaBigTxt').value });
  return { paleta: segVal('paleta'), corPers: $('corPers').value, preco: $('preco').value.trim(), desconto: $('descOn').checked ? ($('desconto').value.trim().replace(/\D/g, '') || '50') : '', descQuando: $('descQuando').value, porMenos: $('porMenos').value.trim().replace(/\D/g, ''), oferta: mov ? { top: '', big: '' } : { top: $('ofTop').value.trim(), big: $('ofBig').value.trim() }, cta: $('cta').checked, ctaTop: ct.top, ctaBig: ct.big, moldura: $('moldura').checked, enquadrar: segVal('enquadrar') || 'produto', variante: mov ? 'mov' : undefined,
    ctaEstilo: $('ctaEstilo').value || 'caixa', precoEstilo: $('precoEstilo').value || 'caixa', descEstilo: $('descEstilo').value || 'caixa', precoDe: $('precoDe').value.trim(), parcelas: $('parcelas').value.trim(), precoChamada: $('precoChamada').value.trim() };
}

// ---------- presets de acabamento: visuais prontos, cores, estilos dos selos e amostra ----------
const VIS_CAMPOS = ['ctaEstilo', 'ctaTexto', 'ctaTopTxt', 'ctaBigTxt', 'precoEstilo', 'descEstilo', 'precoChamada'];
function meusVisuais() { try { const a = JSON.parse(localStorage.getItem('estudio-visuais') || '[]'); return Array.isArray(a) ? a.filter(v => v && v.cfg).map((v, i) => ({ ...v, id: v.id || 'MV' + (i + 1) })) : []; } catch { return []; } }
function guardarVisuais(a) { try { localStorage.setItem('estudio-visuais', JSON.stringify(a)); } catch {} }
// o visual da tela agora (só o que um visual guarda)
function visualAtual() {
  const o = { legenda: segVal('legenda'), paleta: segVal('paleta') };
  if (o.paleta === 'pers') o.corPers = $('corPers').value;
  for (const k of VIS_CAMPOS) o[k] = $(k).value;
  return o;
}
function aplicarVisual(cfg, { avisar = true } = {}) {
  if (cfg.legenda) { segSet('legenda', cfg.legenda); segSet('legendaSync', cfg.legenda); manual.add('legenda'); }
  if (cfg.paleta) { segSet('paleta', cfg.paleta); manual.add('paleta'); }
  if (cfg.corPers) $('corPers').value = cfg.corPers;
  for (const k of VIS_CAMPOS) if (cfg[k] != null && $(k)) $(k).value = cfg[k];
  if (cfg.moldura != null) $('moldura').checked = !!cfg.moldura;
  if (cfg.enquadrar) segSet('enquadrar', cfg.enquadrar);
  acabamentoMudou(); save();
  if (avisar) toast('Visual aplicado: legenda, cor e selos trocados. O preço e os textos da oferta continuam os seus.', 'ok');
}
const corDoVisual = (c) => PR.paletaDe(c.paleta === 'pers' ? { paleta: 'pers', corPers: c.corPers } : c.paleta || 'rosa').cor;
function igualAoVisual(c, a) {
  for (const k of ['legenda', 'paleta', 'ctaEstilo', 'precoEstilo', 'descEstilo']) if (c[k] != null && c[k] !== a[k] && !(k.endsWith('Estilo') && (c[k] || 'caixa') === (a[k] || 'caixa'))) return false;
  if (c.paleta === 'pers' && c.corPers && c.corPers.toLowerCase() !== String(a.corPers || '').toLowerCase()) return false;
  for (const k of ['ctaTexto']) if (c[k] != null && c[k] !== a[k]) return false;
  return true;
}
function renderVisuais() {
  const a = visualAtual(), meus = meusVisuais();
  const pub = S.publico === 'H' ? 'M' : 'F', todos = $('visTodos').checked;
  $('visuais').innerHTML = PR.VISUAIS.filter(v => todos || !v.publico || v.publico === 'A' || v.publico === pub).map(v => `<button class="vis" type="button" data-vis="${esc(v.id)}" aria-pressed="${igualAoVisual(v.cfg, a)}" style="--c:${corDoVisual(v.cfg)}" title="${esc(PR.NOMES_LEGENDA[v.cfg.legenda] || '')} · CTA ${esc(PR.CTA_ESTILOS[v.cfg.ctaEstilo] || '')} · preço ${esc(PR.PRECO_ESTILOS[v.cfg.precoEstilo] || '')}"><i></i>${esc(v.nome)}</button>`).join('')
    + meus.map((v, i) => `<span class="vis meu" role="group" aria-label="${esc(v.nome)}"><button class="vis-ap" type="button" data-meu="${i}" aria-pressed="${igualAoVisual(v.cfg, a)}" style="border:0;background:none;padding:0;display:inline-flex;align-items:center;gap:7px;font:inherit;color:inherit;cursor:pointer;--c:${corDoVisual(v.cfg)}"><i style="width:18px;height:18px;border-radius:50%;background:${corDoVisual(v.cfg)};display:inline-block"></i>${esc(v.nome)}</button><button class="x" type="button" data-apagar="${i}" aria-label="Apagar o visual ${esc(v.nome)}" title="Apagar">×</button></span>`).join('');
  $('visuais').querySelectorAll('.vis.meu').forEach(el => el.classList.toggle('on', el.querySelector('[data-meu]').getAttribute('aria-pressed') === 'true'));
}
$('visuais').addEventListener('click', e => {
  const v = e.target.closest('[data-vis]'), m = e.target.closest('[data-meu]'), x = e.target.closest('[data-apagar]');
  if (x) { const a = meusVisuais(), i = +x.dataset.apagar, nome = a[i]?.nome; a.splice(i, 1); guardarVisuais(a); renderVisuais(); if (typeof vmRenderPerfis === 'function') vmRenderPerfis(); toast(`Apaguei o visual "${nome}".`, ''); return; }
  if (v) { const P = PR.VISUAIS.find(q => q.id === v.dataset.vis); if (P) aplicarVisual(P.cfg); return; }
  if (m) { const P = meusVisuais()[+m.dataset.meu]; if (P) aplicarVisual(P.cfg); }
});
$('visTodos').addEventListener('change', () => renderVisuais());
$('visSalvar').addEventListener('click', () => {
  const a = meusVisuais(), nome = $('visNome').value.trim().slice(0, 40) || `Meu visual ${a.length + 1}`;
  const i = a.findIndex(v => v.nome.toLowerCase() === nome.toLowerCase()), item = { id: i >= 0 ? a[i].id : 'MV' + Date.now().toString(36), nome, cfg: visualAtual() };
  if (i >= 0) a[i] = item; else a.push(item);
  guardarVisuais(a); $('visNome').value = ''; renderVisuais(); if (typeof vmRenderPerfis === 'function') vmRenderPerfis();
  toast(i >= 0 ? `Atualizei o visual "${nome}".` : `Visual "${nome}" salvo. Ele também entra nas variações em massa.`, 'ok');
});
// campos que mudam conforme o estilo escolhido
function acabamentoUi() {
  const pe = $('precoEstilo').value;
  $('ctaPersBox').hidden = $('ctaTexto').value !== 'pers';
  $('precoDeBox').hidden = pe !== 'de_por'; $('parcelasBox').hidden = pe !== 'parcelado'; $('chamadaBox').hidden = !['de_por', 'etiqueta', 'explosao', 'minimal', 'cupom'].includes(pe);
  $('precoChamada').placeholder = pe === 'etiqueta' ? 'SÓ HOJE' : pe === 'minimal' ? 'opcional' : 'POR APENAS';
  const p = segVal('paleta'); $('corNome').textContent = PR.paletaDe({ paleta: p, corPers: $('corPers').value }).nome; $('corPersDot').style.background = $('corPers').value;
}
// amostra: legenda, preço e CTA com as escolhas de agora, sobre um quadro do primeiro vídeo
let amT = 0, amFundo = { url: null, img: null };
async function fundoDaAmostra() {
  const v = S.videos.find(x => x.shots && x.shots.length); let url = null;
  if (v) { const sh = v.shots[Math.min(1, v.shots.length - 1)]; url = thumbAt(v, (sh.start + sh.end) / 2) || null; }
  if (url === amFundo.url) return amFundo.img;
  amFundo = { url, img: null }; if (!url) return null;
  amFundo.img = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
  return amFundo.img;
}
function desenharAmostra() {
  clearTimeout(amT);
  amT = setTimeout(async () => {
    try {
      const cfg = stickerCfg(), leg = segVal('legenda'), fundo = await fundoDaAmostra();
      [['am1', 'leg'], ['am2', 'preco'], ['am3', 'cta']].forEach(([id, painel]) => {
        const c = $(id), g = c.getContext('2d'), k = c.width / RW;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0);
        if (fundo) { const s = Math.max(RW / fundo.width, RH / fundo.height); g.drawImage(fundo, (RW - fundo.width * s) / 2, (RH - fundo.height * s) / 2, fundo.width * s, fundo.height * s); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, RW, RH); }
        else { const gr = g.createLinearGradient(0, 0, 0, RH); gr.addColorStop(0, '#5b5f6b'); gr.addColorStop(1, '#2a2c33'); g.fillStyle = gr; g.fillRect(0, 0, RW, RH); }
        if (painel === 'cta' && !cfg.cta) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '600 60px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('CTA desligado', RW / 2, RH / 2); return; }
        amostraPainel(g, painel, cfg, leg);
      });
    } catch (e) { console.warn('amostra', e); }
  }, 60);
}
function acabamentoMudou() { acabamentoUi(); renderVisuais(); desenharAmostra(); schedulePreview(); }
for (const id of ['ctaEstilo', 'ctaTexto', 'ctaTopTxt', 'ctaBigTxt', 'precoEstilo', 'descEstilo', 'precoDe', 'parcelas', 'precoChamada', 'preco', 'desconto', 'descOn', 'cta', 'moldura', 'ofTop', 'ofBig'])
  $(id).addEventListener(/^(ctaEstilo|ctaTexto|precoEstilo|descEstilo|descOn|cta|moldura)$/.test(id) ? 'change' : 'input', acabamentoMudou);
$('corPers').addEventListener('input', () => { segSet('paleta', 'pers'); manual.add('paleta'); acabamentoMudou(); save(); });
for (const id of ['legenda', 'legendaSync', 'paleta', 'enquadrar']) $(id).addEventListener('click', () => setTimeout(acabamentoMudou, 0));
function drawTimeline() {
  if (!S.narration || !S.slots.length) return;
  const cfg = stickerCfg(); const stl = stickerTimeline(S.blocks, cfg, S.narration.duration, segVal('legenda'));
  renderTimeline(S, { pps: pps(), selected: S.selK, stickers: cfg, stl });
  setPlayhead(S, pv ? pv.t : 0, pps(), false);
}
let pvT = 0;
function schedulePreview(now = false) {
  clearTimeout(pvT);
  pvT = setTimeout(async () => {
    if (!pv || !S.narration || !S.slots.length || !S.plan.length) return;
    await pv.setProject({ plan: S.plan, slots: S.slots, videos: S.videos, narration: S.narration, blocks: S.blocks, stickers: stickerCfg(), legenda: segVal('legenda'), music: S.music, musicaDb: +$('musVol').value, fade: $('fadeTakes').checked ? 0.2 : 0 });
    if (curStep === 's5') drawTimeline();
  }, now ? 0 : 200);
}
function onPvTime(t) {
  $('pvTime').innerHTML = `<b>${num(t)}</b> / ${num(pv.duration)} s`;
  if (curStep === 's5') setPlayhead(S, t, pps(), pv.playing);
  if (pararEm != null && t >= pararEm) { pararEm = null; pv.pause(); }
  const k = S.slots.length ? pv.slotAt(t) : -1; $('pvBadge').textContent = k >= 0 ? `Take ${k + 1}` : 'Prévia';
}
function onPvState(playing) {
  $('pvIcon').innerHTML = playing ? '<path d="M5 4h4v12H5zM11 4h4v12h-4z"/>' : '<path d="M6 4l10 6-10 6z"/>';
  $('pvPlay').setAttribute('aria-label', playing ? 'Pausar a prévia' : 'Tocar a prévia');
}
$('pvPlay').addEventListener('click', () => { if (!S.plan.length) { toast('Faça a seleção dos takes primeiro (etapa 4).', 'err'); return; } pv.toggle(); });
$('pvBack').addEventListener('click', () => pv.seek(pv.t - 0.5)); $('pvFwd').addEventListener('click', () => pv.seek(pv.t + 0.5));
$('zoom').addEventListener('input', drawTimeline);
$('tlScroll').addEventListener('click', e => {
  if (!pv || !S.narration) return;
  if (arrastouLeg) { arrastouLeg = false; return; }
  const tk = e.target.closest('.tk'); const r = $('tlInner').getBoundingClientRect();
  if (tk) selectTake(+tk.dataset.k, false);
  const bk = e.target.closest('.blk'); if (bk) selecionarBloco(+bk.dataset.b, false);
  pv.seek(Math.max(0, Math.min((e.clientX - r.left) / pps(), S.narration.duration)));
});
$('tlScroll').addEventListener('keydown', e => {
  if (!pv) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pv.seek(pv.t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 / 30 : 0.5)); }
  else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && S.plan.length && S.selK >= 0) { e.preventDefault(); ciclarTake(S.selK, e.key === 'ArrowDown' ? 1 : -1); }
  else if (e.key === 'Home') { e.preventDefault(); pv.seek(0); } else if (e.key === 'End') { e.preventDefault(); pv.seek(pv.duration); }
});
document.addEventListener('keydown', e => {
  if (document.body.classList.contains('tl-aberta')) return; // a timeline está por cima: as teclas são dela
  if (curStep !== 's5' || !pv || e.target.closest('input,textarea,select,dialog,[contenteditable]')) return;
  if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); if (S.plan.length) pv.toggle(); }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('#tlScroll')) { e.preventDefault(); pv.seek(pv.t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 / 30 : 0.5)); }
});
// ---------- legenda na Sincronia: modelo, texto, tempo e Whisper, sem mexer nos takes ----------
const QD = 1 / 30; // 1 quadro
let arrastouLeg = false, pararEm = null;
function legendaMudou(salvar = true) {
  try { marcarVersao('leg', 'Legenda editada'); } catch {}
  $('blocos').value = S.blocks.map(b => b.text).join('\n'); if (S.selB >= S.blocks.length) S.selB = S.blocks.length - 1;
  renderSrtTable(); analyzeSpeech(); schedulePreview(); if (curStep === 's5') drawTimeline(); preencherLeg(); if (salvar) save();
}
function preencherLeg() {
  const i = S.selB, b = S.blocks[i];
  $('legForm').hidden = !b; $('legVazio').hidden = !!b;
  if (!b) return;
  $('legTit').textContent = `Bloco ${i + 1} de ${S.blocks.length}`;
  if (document.activeElement !== $('legTxt')) $('legTxt').value = b.text;
  $('legIni').textContent = num(b.start, 2); $('legFim').textContent = num(b.end, 2);
  $('legTempo').textContent = `${num(b.end - b.start, 2)} s`;
  $('legAnt2').disabled = i <= 0; $('legProx2').disabled = i >= S.blocks.length - 1; $('legAnt').disabled = i <= 0; $('legProx').disabled = i >= S.blocks.length - 1; $('legJuntar').disabled = i >= S.blocks.length - 1;
}
function selecionarBloco(i, irPara = true) {
  if (!S.blocks.length) return;
  S.selB = Math.max(0, Math.min(S.blocks.length - 1, i)); preencherLeg(); drawTimeline();
  if (irPara && pv) pv.seek(S.blocks[S.selB].start + 0.01);
}
// as palavras acompanham o bloco: mantém os tempos que cabem, espalha o resto pelo tamanho de cada palavra
function respalhar(b, palavras) {
  const ws = palavras.filter(Boolean), tot = ws.reduce((a, w) => a + w.length + 1, 0) || 1; let c = 0;
  b.words = ws.map(w => { const a = b.start + (b.end - b.start) * c / tot; c += w.length + 1; return { w, start: +a.toFixed(3), end: +(b.start + (b.end - b.start) * c / tot - 0.02).toFixed(3), ok: false }; });
}
function encaixarPalavras(b) {
  const ws = (b.words || []).filter(w => w && w.start != null);
  const dentro = ws.length && ws.every(w => w.start >= b.start - 0.02 && w.end <= b.end + 0.02);
  if (dentro && ws.map(w => w.w).join(' ') === b.text) return;
  respalhar(b, b.text.split(/\s+/));
}
async function encaixarNaFala(b) {
  // o texto corrigido é encaixado na voz do próprio trecho (mesma técnica da etapa Legenda)
  try {
    const sr = S.narration.sampleRate, a = Math.max(0, b.start - 0.15), z = Math.min(S.narration.duration, b.end + 0.15);
    const seg = S.narration.samples.subarray(Math.round(a * sr), Math.round(z * sr));
    const asrW = (S.words || []).filter(w => w.start >= a && w.end <= z).map(w => ({ ...w, start: w.start - a, end: w.end - a }));
    const r = await asr.encaixar(seg, sr, [b.text], asrW);
    const ws = (r.blocks[0] && r.blocks[0].words || []).filter(w => w.start != null);
    const novas = ws.map(w => ({ ...w, start: +Math.min(b.end, Math.max(b.start, w.start + a)).toFixed(3), end: +Math.min(b.end, Math.max(b.start, (w.end ?? w.start) + a)).toFixed(3) }));
    // texto que a voz não confirma (palavras espremidas na ponta do bloco): espalha pelo bloco em vez de empilhar
    if (novas.length && novas.filter(w => w.end - w.start < 0.04).length <= novas.length / 3) b.words = novas;
    else respalhar(b, b.text.split(/\s+/));
  } catch { respalhar(b, b.text.split(/\s+/)); }
}
$('legTxt').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('legTxt').blur(); } });
$('legTxt').addEventListener('change', async () => {
  const b = S.blocks[S.selB]; const t = $('legTxt').value.replace(/\s+/g, ' ').trim(); if (!b || !t || t === b.text) return;
  hist.marcar(`Legenda: texto do bloco ${S.selB + 1}`);
  b.text = t; b.cats = categoriasDaFala(t); b.editado = true; respalhar(b, t.split(/\s+/)); legendaMudou();
  status('stLeg', 'Encaixando o texto novo na voz…'); await encaixarNaFala(b); legendaMudou();
  status('stLeg', `Bloco ${S.selB + 1} corrigido. Os takes continuam os mesmos.`, 'ok');
});
function moverBorda(i, lado, t) {
  const b = S.blocks[i]; if (!b) return;
  const ant = S.blocks[i - 1], prx = S.blocks[i + 1];
  if (lado === 'ini') b.start = +Math.max(ant ? ant.end : 0, Math.min(t, b.end - 0.12)).toFixed(3);
  else b.end = +Math.min(prx ? prx.start : S.narration.duration, Math.max(t, b.start + 0.12)).toFixed(3);
  for (const w of b.words || []) { if (w.start < b.start) w.start = b.start; if (w.end > b.end) w.end = b.end; if (w.end < w.start) w.end = w.start; }
}
document.querySelectorAll('[data-nudge]').forEach(bt => bt.addEventListener('click', e => {
  const b = S.blocks[S.selB]; if (!b) return; const [lado, d] = bt.dataset.nudge.split(':');
  hist.marcar(`Legenda: tempo do bloco ${S.selB + 1}`);
  moverBorda(S.selB, lado, (lado === 'ini' ? b.start : b.end) + (+d) * (e.shiftKey ? 0.1 : QD)); b.editado = true; legendaMudou();
}));
// arrastar as pontas do bloco selecionado na linha do tempo
$('trBlk').addEventListener('pointerdown', e => {
  const h = e.target.closest('[data-alca]'); if (!h || !S.narration) return;
  e.preventDefault(); e.stopPropagation();
  const i = +h.closest('.blk').dataset.b, lado = h.dataset.alca, r0 = $('tlInner').getBoundingClientRect();
  hist.marcar(`Legenda: tempo do bloco ${i + 1}`); h.setPointerCapture(e.pointerId);
  const mv = ev => { moverBorda(i, lado, Math.round(((ev.clientX - r0.left) / pps()) / QD) * QD); arrastouLeg = true; drawTimeline(); preencherLeg(); };
  const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); S.blocks[i].editado = true; legendaMudou(); setTimeout(() => { arrastouLeg = false; }, 0); };
  h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
});
$('legOuvir').addEventListener('click', () => { const b = S.blocks[S.selB]; if (!b || !pv || !S.plan.length) return; pv.seek(b.start); pararEm = b.end; pv.play(); });
$('legAnt').addEventListener('click', () => selecionarBloco(S.selB - 1));
$('legAnt2').addEventListener('click', () => selecionarBloco(S.selB - 1)); $('legProx2').addEventListener('click', () => selecionarBloco(S.selB + 1));
$('legProx').addEventListener('click', () => selecionarBloco(S.selB + 1));
$('legCursor').addEventListener('click', () => { if (!pv || !S.blocks.length) return; const t = pv.t; let i = S.blocks.findIndex(b => t < b.end); if (i < 0) i = S.blocks.length - 1; selecionarBloco(i, false); });
$('legJuntar').addEventListener('click', () => {
  const i = S.selB, a = S.blocks[i], b = S.blocks[i + 1]; if (!a || !b) return;
  hist.marcar(`Legenda: juntar blocos ${i + 1} e ${i + 2}`);
  S.blocks.splice(i, 2, { ...a, text: a.text + ' ' + b.text, end: b.end, words: [...(a.words || []), ...(b.words || [])], cats: categoriasDaFala(a.text + ' ' + b.text), editado: true });
  legendaMudou(); status('stLeg', `Blocos ${i + 1} e ${i + 2} viraram um só.`, 'ok');
});
$('legDividir').addEventListener('click', () => {
  const i = S.selB, b = S.blocks[i]; if (!b || !pv) return;
  const ws = (b.words || []).filter(w => w && w.start != null); const t = pv.t;
  let k = ws.findIndex(w => (w.start + (w.end ?? w.start)) / 2 >= t);
  if (t <= b.start || t >= b.end || k <= 0 || ws.length < 2) { status('stLeg', 'Ponha o cursor da prévia no meio do bloco, entre duas palavras, e divida de novo.', 'err'); return; }
  hist.marcar(`Legenda: dividir o bloco ${i + 1}`);
  const corte = +Math.max(ws[k - 1].end ?? ws[k - 1].start, Math.min(ws[k].start, t)).toFixed(3);
  const A = { ...b, text: ws.slice(0, k).map(w => w.w).join(' '), end: corte, words: ws.slice(0, k), editado: true };
  const B = { ...b, text: ws.slice(k).map(w => w.w).join(' '), start: corte, words: ws.slice(k), editado: true };
  A.cats = categoriasDaFala(A.text); B.cats = categoriasDaFala(B.text);
  S.blocks.splice(i, 1, A, B); legendaMudou(); status('stLeg', `Bloco ${i + 1} dividido em dois.`, 'ok');
});
// Whisper só neste trecho: ouve de novo a voz do bloco e troca o texto (e o tempo de cada palavra)
$('legWhisper').addEventListener('click', async () => {
  const i = S.selB, b = S.blocks[i]; if (!b || !S.narration) return;
  const bt = $('legWhisper'); bt.disabled = true; ui.ocupado(bt, true);
  status('stLeg', `O Whisper (${asr.nomeModelo()}) está ouvindo o bloco ${i + 1}…`);
  try {
    const sr = S.narration.sampleRate, ant = S.blocks[i - 1], prx = S.blocks[i + 1];
    // contexto dos dois lados (o Whisper erra menos ouvindo a frase inteira); depois fico só com as palavras do bloco
    const a = Math.max(0, b.start - 1.6), z = Math.min(S.narration.duration, b.end + 1.6);
    const seg = S.narration.samples.slice(Math.round(a * sr), Math.round(z * sr));
    const r = await asr.transcribe(seg, sr);
    const ws = (r.words || []).map(w => ({ ...w, start: w.start + a, end: (w.end ?? w.start) + a })).filter(w => { const m = (w.start + w.end) / 2; return m >= b.start - 0.04 && m <= b.end + 0.04; });
    if (!ws.length) throw new Error('não ouvi nenhuma palavra nesse trecho');
    const pal = (w) => String(w.word ?? w.w ?? '').trim();
    const txt = ws.map(pal).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!txt) throw new Error('não ouvi nenhuma palavra nesse trecho');
    hist.marcar(`Legenda: Whisper no bloco ${i + 1}`);
    const antes = b.text;
    b.text = txt; b.cats = categoriasDaFala(txt); b.editado = true; b.matchedFrac = 1;
    b.words = ws.filter(w => pal(w)).map(w => ({ w: pal(w), start: +Math.max(b.start, w.start).toFixed(3), end: +Math.max(Math.max(b.start, w.start) + 0.03, Math.min(b.end, w.end)).toFixed(3), ok: true }));
    legendaMudou();
    status('stLeg', antes === txt ? `O Whisper ouviu o mesmo texto no bloco ${i + 1}; atualizei o tempo de cada palavra.` : `Bloco ${i + 1}: "${antes}" → "${txt}".`, 'ok');
  } catch (e) { status('stLeg', 'Não deu para transcrever o bloco: ' + (e.message || e), 'err'); }
  finally { bt.disabled = false; ui.ocupado(bt, false); }
});
// a legenda inteira de novo, sem perder a seleção dos takes
$('btnRetrans').addEventListener('click', async () => {
  if (!S.narration) return;
  if (!(await ui.confirmar({ titulo: 'Transcrever a legenda de novo?', texto: `O Whisper (${asr.nomeModelo()}) ouve a narração inteira de novo e refaz os blocos. As correções feitas à mão na legenda se perdem; os takes escolhidos continuam. Dá para voltar com Desfazer.`, ok: 'Transcrever de novo' }))) return;
  hist.marcar('Legenda: transcrever de novo');
  const bt = $('btnRetrans'); bt.disabled = true; ui.ocupado(bt, true); status('stLeg', 'Transcrevendo a narração de novo com o Whisper…');
  try {
    S.words = null; fitCache = null; S.blocksManual = false; if (S.legModo === 'colar') { S.legModo = 'transcrever'; segSet('legModo', 'transcrever'); }
    await alignNow(); S.selB = -1; legendaMudou(); status('stLeg', `Legenda refeita: ${S.blocks.length} blocos. Os takes continuam os mesmos.`, 'ok');
  } catch (e) { status('stLeg', 'Falha ao transcrever: ' + (e.message || e), 'err'); }
  finally { bt.disabled = false; ui.ocupado(bt, false); }
});
$('cta').addEventListener('change', () => schedulePreview());
$('moldura').addEventListener('change', () => schedulePreview());
$('selosMov').addEventListener('change', () => { acabamentoMudou(); save(); });
dropZone('dropMus', $('musica'), async files => {
  try { S.music = await decodeFile(files[0]); S.musicFile = files[0]; $('musName').textContent = files[0].name; $('dropMus').classList.add('has'); schedulePreview(); toast('Música carregada.', 'ok'); }
  catch { toast('Não consegui ler essa música.', 'err'); }
});

// ---------- 5) vídeo final ----------
let abort = null;
// Antes de gravar: take sem vídeo, que sumiu, ou com janela fora do vídeo cru é trocado pelo melhor take disponível
// para aquela fala (os outros não mudam). Nada disso para a gravação nem vira aviso.
// abre só os metadados do arquivo (o arquivo pode ter sido movido/alterado no disco depois de enviado)
function abreVideo(file, ms = 10000) {
  return new Promise(res => {
    let u = null, t = 0; const v = document.createElement('video');
    const fim = ok => { clearTimeout(t); v.onloadedmetadata = v.onerror = null; v.removeAttribute('src'); v.load(); if (u) URL.revokeObjectURL(u); res(ok); };
    try { u = URL.createObjectURL(file); } catch { res(false); return; }
    v.muted = true; v.preload = 'metadata';
    v.onloadedmetadata = () => fim(v.duration > 0 && v.videoWidth > 0);
    v.onerror = () => fim(false);
    t = setTimeout(() => fim(false), ms);
    v.src = u;
  });
}
async function checarVideosDoPlano() {
  const ids = [...new Set(S.plan.filter(p => p && !p.faltou).map(p => p.videoId))];
  const vs = ids.map(id => S.videos.find(v => v.id === id)).filter(v => v && v.file && !v.abreOk);
  const oks = await Promise.all(vs.map(v => abreVideo(v.file)));
  vs.forEach((v, i) => { if (oks[i]) { v.abreOk = true; v.quebrado = false; } else v.quebrado = true; });
}
function consertarParaGravar() {
  const ruins = new Set();
  if (S.plan.length > S.slots.length) S.plan.length = S.slots.length;
  S.plan.forEach((p, k) => {
    const x = p && !p.faltou ? shotById(p.shotId) : null;
    if (!x || !x.v.file || x.v.quebrado || !Number.isFinite(p.in) || !Number.isFinite(p.out)) { ruins.add(k); return; }
    // janela fora do take: puxa para dentro (se o take for curto, o gravador segura o último quadro)
    const d = S.slots[k].dur, a = Math.max(x.s.start, Math.min(p.in, x.s.end - d));
    if (Math.abs(a - p.in) > 1e-3) { p.in = +Math.max(x.s.start, a).toFixed(3); p.out = +(p.in + d).toFixed(3); }
  });
  if (S.plan.length < S.slots.length) for (let k = S.plan.length; k < S.slots.length; k++) ruins.add(k);
  if (!ruins.size) return 0;
  const L = lockedFromPlan(ruins);
  S.plan = planDet(S.slots, S.videos.filter(v => v.file && !v.quebrado), { locked: L });
  return ruins.size;
}
async function renderNow() {
  if (!S.plan.length) { status('stRender', 'Faça a seleção dos takes primeiro (etapa 4).', 'err'); throw new Error('sem edição'); }
  await textosProntos('stRender');
  await revisarAntesDeGravar('stRender');
  status('stRender', 'Conferindo os vídeos dos takes…');
  await checarVideosDoPlano().catch(() => {});
  const trocados = consertarParaGravar();
  if (trocados) { computeSync(); drawTimeline(); }
  pv && pv.pause();
  $('dbUm').open = true; $('btnRender').disabled = true; $('btnCancel').hidden = false; abort = new AbortController(); stepState('s6', 'work'); gravandoAgora = true;
  try {
    const t0 = performance.now(); const fps = +$('fps').value || 30;
    const r = await renderVideo({
      plan: S.plan, slots: S.slots, videos: S.videos, narration: S.narration, music: S.music, blocks: S.blocks, fps,
      legenda: segVal('legenda'), musicaDb: +$('musVol').value, stickers: stickerCfg(), fade: $('fadeTakes').checked ? 0.2 : 0,
      canvas: $('renderCanvas'), signal: abort.signal,
      onProgress: (f, m) => { prog('pRender', f); status('stRender', m); if (VMS.rodando && VMS.gravando) status('vmSt', `${VMS.gravando}: ${/^Apagando/.test(m) ? m[0].toLowerCase() + m.slice(1) : 'gravando…'}`); if (pipeRunning) prog('pPipe', 5 / 6 + f / 6); },
    });
    if (S.render) URL.revokeObjectURL(S.render.url);
    S.render = { blob: r.blob, url: URL.createObjectURL(r.blob) }; setTimeout(renderProntos, 0);
    $('outVideo').src = S.render.url;
    $('outInfo').textContent = `${num(S.narration.duration)} s · 1080×1920 · ${fps} fps · H.264 + ${r.audioCodec === 'aac' ? 'AAC' : 'Opus'} · ${num(r.blob.size / 1048576, 1)} MB · gravado em ${num((performance.now() - t0) / 1000, 0)} s${trocados ? ` · ${trocados} take${trocados > 1 ? 's' : ''} sem vídeo trocado${trocados > 1 ? 's' : ''} pelo melhor disponível` : ''}${r.falhas && r.falhas.length ? ` · ${r.falhas.length} take${r.falhas.length > 1 ? 's' : ''} que não abriu ficou com o quadro anterior` : ''}${r.escritaFicou && r.escritaFicou.length ? ` · a escrita ficou no take ${r.escritaFicou.join(', ')} (não consegui apagar)` : ''}`;
    status('stRender', 'Vídeo pronto.', 'ok'); stepState('s6', 'done'); refreshButtons(); toast('Vídeo final pronto.', 'ok'); renderReport(); cmpPronto();
  } catch (e) { stepState('s6', 'err'); status('stRender', 'Falha ao gravar: ' + e.message, 'err'); throw e; }
  finally { $('btnRender').disabled = !S.plan.length || !encOk; $('btnCancel').hidden = true; abort = null; gravandoAgora = false; }
}
$('btnRender').addEventListener('click', () => renderNow().catch(() => {}));

// ---------- timeline: o criativo aberto num editor com trilhas, cada corte no mesmo quadro do vídeo final ----------
// A ponte (ponte.js) descreve a edição; a timeline (pasta timeline/) abre numa tela por cima do estúdio e usa os
// mesmos arquivos que já estão abertos aqui. O vídeo exportado lá volta para a etapa Exportar.
const TL = { viva: false, historia: false, foco: null, relogio: 0, item: null };
function estadoParaTimeline() {
  computeSync();
  return { nome: slug(), versao: S.versao, produto: $('produto').value.trim(), fps: +$('fps').value || 30, slots: S.slots, plan: S.plan, videos: S.videos, narration: S.narration, blocks: S.blocks,
    legenda: segVal('legenda'), stickers: stickerCfg(), music: S.music, musicFile: S.musicFile || null, musicaDb: +$('musVol').value, fade: $('fadeTakes').checked ? 0.2 : 0, partes: S.slots.map((_, k) => parteDoTake(k)), sync: S.sync };
}
async function montarTimeline() {
  await textosProntos();
  await checarVideosDoPlano().catch(() => {});
  const trocados = consertarParaGravar(); if (trocados) { computeSync(); drawTimeline(); }
  return montarProjeto(estadoParaTimeline());
}
function fraseDaTimeline(r) {
  const p = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  return `${p(r.takes, 'take', 'takes')}, ${p(r.legendas, 'legenda', 'legendas')}, ${p(r.selos, 'selo', 'selos')} · ${num(r.dur, 2)} s a ${r.fps} quadros por segundo`
    + (r.cortes ? ` · ${r.noTempo} de ${r.cortes} cortes no tempo da fala (maior desvio ${r.maiorDesvioMs} ms)` : '')
    + (r.semTake ? ` · ${p(r.semTake, 'take ficou', 'takes ficaram')} sem vídeo (marcado em vermelho)` : '');
}
// com a timeline por cima, o estúdio atrás não recebe foco nem clique
function estudioAtras(sim) { for (const e of document.body.children) if (e.id !== 'tlTela' && e.id !== 'toasts' && e.tagName !== 'DIALOG' && e.tagName !== 'SCRIPT') e.inert = sim; }
function fecharTimeline() {
  const t = $('tlTela'); if (t.hidden) return;
  clearTimeout(TL.relogio); t.hidden = true; document.body.classList.remove('tl-aberta'); estudioAtras(false);
  try { const f = $('tlFrame').contentWindow; f && f.__fluxcut && f.__fluxcut.salvar(); } catch {}
  try { (TL.foco && TL.foco.isConnected ? TL.foco : $('btnTl6')).focus(); } catch {}
}
// "voltar": desfaz a entrada do histórico (o botão Voltar do navegador também fecha a timeline)
function sairDaTimeline() { if (TL.historia) history.back(); else fecharTimeline(); }
window.addEventListener('popstate', () => { if (TL.historia) { TL.historia = false; fecharTimeline(); } });
// vídeo exportado na timeline → vira o vídeo final deste criativo (entra na leva e no "Baixar MP4")
function videoDaTimeline(blob, nome, projeto, soUmTrecho) {
  if (!(blob && blob.size)) return;
  // exportou só um pedaço (da entrada à saída): o arquivo já foi baixado lá; o vídeo final do criativo não muda
  if (soUmTrecho) { toast('Trecho exportado na timeline. O vídeo final do criativo continua o mesmo.', ''); return; }
  const b = new Blob([blob], { type: blob.type || 'video/mp4' });
  // timeline de um criativo já guardado na leva: o vídeo novo troca o dele
  if (TL.item) {
    TL.item.mp4 = b; const u = trechosDaTimeline(projeto); if (u) { TL.item.porVideo = u.porVideo; TL.item.shots = u.shots; }
    renderProntos(); toast(`O ${TL.item.versao} da leva agora é o vídeo exportado na timeline.`, 'ok');
    if (TL.item.versao !== S.versao) return; // é também o criativo aberto agora: o vídeo final da tela acompanha
  }
  if (S.render) URL.revokeObjectURL(S.render.url);
  S.render = { blob: b, url: URL.createObjectURL(b), daTimeline: true }; S.tlTrechos = trechosDaTimeline(projeto); setTimeout(renderProntos, 0);
  $('outVideo').src = S.render.url;
  $('outInfo').textContent = `Exportado na timeline · ${num(b.size / 1048576, 1)} MB · com o que você mudou lá.`;
  status('stRender', 'Vídeo exportado na timeline.', 'ok'); stepState('s6', 'done'); refreshButtons(); cmpPronto();
  toast('O vídeo exportado na timeline já está na etapa Exportar.', 'ok');
}
// trechos de vídeo cru usados na timeline (para os próximos criativos da leva não repetirem o que foi trocado lá)
function trechosDaTimeline(p) {
  const porVideo = {}, shots = []; if (!p || !p.clips) return null;
  const idDe = new Map(S.videos.filter(v => v.file).map(v => [`${v.file.name}|${v.file.size}`, v.id]));
  for (const c of Object.values(p.clips)) {
    if (c.type !== 'video' || c.enabled === false) continue;
    const a = p.assets[c.assetId], vid = a && idDe.get(`${a.name}|${a.size}`); if (!vid) continue;
    const v = (c.props && c.props.speed && c.props.speed.v) || 1;
    (porVideo[vid] = porVideo[vid] || []).push([+c.in.toFixed(3), +(c.in + c.duration * v).toFixed(3)]);
    if (c.estudio && c.estudio.shot) shots.push(c.estudio.shot);
  }
  return { porVideo, shots };
}
// a pasta da timeline acompanha o estúdio no site; uma cópia sem ela avisa em vez de abrir uma tela vazia
let tlInstalada = null;
async function timelineInstalada() {
  if (tlInstalada === null) { try { tlInstalada = (await fetch('timeline/index.html', { cache: 'no-store' })).ok; } catch { tlInstalada = false; } }
  return tlInstalada;
}
async function abrirTimeline(pronto, origem) {
  if (!pronto && (!S.plan.length || !S.narration)) { toast('Faça a seleção dos takes antes de abrir a timeline.', ''); return; }
  if (!(await timelineInstalada())) { toast('Nesta cópia do estúdio a timeline não está instalada. Abra o estúdio pelo site para usar a timeline.', 'err'); return; }
  const tela = $('tlTela'), fr = $('tlFrame');
  TL.foco = origem || document.activeElement; TL.item = pronto ? S.prontos.find(x => x.tl === pronto) || null : null;
  try { pv && pv.pause(); } catch {}
  $('tlEspera').hidden = false; $('tlMsg').textContent = 'Montando a timeline…'; $('tlSub').textContent = 'Takes, narração, legenda e selos entram nos mesmos quadros do vídeo final.';
  tela.hidden = false; document.body.classList.add('tl-aberta'); estudioAtras(true); $('tlVoltar').focus();
  if (!TL.historia) { try { history.pushState({ timeline: true }, ''); TL.historia = true; } catch {} }
  try {
    const r = pronto || await montarTimeline();
    if (tela.hidden) return; // voltou antes de terminar
    const aberto = () => { clearTimeout(TL.relogio); $('tlEspera').hidden = true; try { fr.focus(); } catch {} };
    window.__estudioTimeline = { projeto: r.project, midia: r.media, resumo: r.resumo, voltar: sairDaTimeline, exportado: videoDaTimeline, aberto };
    $('tlMsg').textContent = 'Abrindo a timeline…'; $('tlSub').textContent = fraseDaTimeline(r.resumo);
    clearTimeout(TL.relogio); TL.relogio = setTimeout(() => { if (!$('tlEspera').hidden) { $('tlMsg').textContent = 'A timeline está demorando para abrir.'; $('tlSub').textContent = 'Se não abrir, volte ao estúdio e tente de novo. O criativo continua pronto para gravar.'; } }, 25000);
    const cw = fr.contentWindow;
    if (TL.viva && cw && cw.__fluxcut) await cw.__fluxcut.receber();
    else { TL.viva = true; fr.src = 'timeline/index.html?v=86'; }
  } catch (e) { console.error(e); $('tlMsg').textContent = 'Não consegui montar a timeline.'; $('tlSub').textContent = (e && e.message) || String(e); }
}
$('btnTl5').addEventListener('click', e => abrirTimeline(null, e.currentTarget));
$('btnTl6').addEventListener('click', e => abrirTimeline(null, e.currentTarget));
$('tlVoltar').addEventListener('click', sairDaTimeline);
window.__tl = { montar: montarTimeline, abrir: abrirTimeline, estado: TL, guardar: guardarCriativo, prontos: renderProntos }; window.__tlEstado = estadoParaTimeline; // ajuda a testar
// comparar lado a lado: o vídeo gerado e o criativo de referência do usuário, tocando juntos
const cmp = { ref: null };
function cmpPronto() {
  const ok = !!(S.render && cmp.ref); $('cmpVids').hidden = !cmp.ref; $('cmpCtl').hidden = !ok;
  if (S.render && $('cmpOut').src !== S.render.url) $('cmpOut').src = S.render.url;
}
dropZone('dropRef', $('refFile'), files => {
  if (cmp.ref) URL.revokeObjectURL(cmp.ref); cmp.ref = URL.createObjectURL(files[0]); $('cmpRef').src = cmp.ref;
  $('refName').textContent = files[0].name; $('dropRef').classList.add('has'); cmpPronto();
  if (!S.render) toast('Grave o vídeo final para comparar lado a lado.', '');
});
$('cmpPlay').addEventListener('click', async () => {
  const a = $('cmpOut'), b = $('cmpRef');
  if (!a.paused) { a.pause(); b.pause(); $('cmpPlay').textContent = 'Tocar os dois juntos'; return; }
  if (a.ended || a.currentTime >= a.duration - 0.05) { a.currentTime = 0; b.currentTime = 0; }
  b.currentTime = a.currentTime; await Promise.all([a.play().catch(() => {}), b.play().catch(() => {})]); $('cmpPlay').textContent = 'Pausar';
});
$('cmpSom').addEventListener('click', () => { const ref = $('cmpSom').getAttribute('aria-pressed') !== 'true'; $('cmpSom').setAttribute('aria-pressed', ref); $('cmpOut').muted = ref; $('cmpRef').muted = !ref; $('cmpSom').textContent = ref ? 'Som: do seu criativo' : 'Som: do gerado'; });
$('cmpOut').addEventListener('timeupdate', () => { const a = $('cmpOut'), b = $('cmpRef'); if (!a.paused && Math.abs(b.currentTime - a.currentTime) > 0.12 && a.currentTime < b.duration) b.currentTime = a.currentTime; if (a.duration) $('cmpPos').value = Math.round(1000 * a.currentTime / a.duration); });
$('cmpOut').addEventListener('ended', () => { $('cmpRef').pause(); $('cmpPlay').textContent = 'Tocar os dois juntos'; });
$('cmpPos').addEventListener('input', () => { const a = $('cmpOut'), b = $('cmpRef'); if (!a.duration) return; const t = +$('cmpPos').value / 1000 * a.duration; a.currentTime = t; b.currentTime = Math.min(t, (b.duration || t) - 0.01); });
$('btnCancel').addEventListener('click', () => abort && abort.abort());
$('btnDlMp4').addEventListener('click', () => S.render && saveFile(`${slug()}.mp4`, S.render.blob, 'stRender'));
$('btnDlPack').addEventListener('click', async () => saveFile(`${slug()}_pacote.zip`, await packFiles(), 'stRender'));

// parte do roteiro em que o take está: é ela que decide o que a imagem precisa mostrar
function parteDoTake(k) {
  const sl = S.slots[k]; if (!sl) return '';
  const cs = (sl.catsInicio && sl.catsInicio.length ? sl.catsInicio : sl.cats || []).filter(c => CATEGORIAS[c]).map(c => CATEGORIAS[c].nome);
  if (k === 0 && !cs.some(n => /Gancho/.test(n))) cs.unshift('Abertura');
  if (k === S.slots.length - 1 && !cs.some(n => /CTA/.test(n))) cs.push('Fechamento');
  return cs.length ? cs.join(' + ') : 'Passagem (variação de plano)';
}
// plano em texto: grupos de 5 blocos, vídeo + segundos exatos por bloco
function planRows() {
  // um bloco pode ser dividido entre dois takes (ex.: "algodão e lycra"): uma linha por pedaço
  return S.blocks.flatMap((b, i) => {
    const ks = S.slots.map((s, k) => k).filter(k => S.slots[k].b0 <= i && S.slots[k].b1 >= i && S.slots[k].t1 > b.start + 0.01 && S.slots[k].t0 < b.end - 0.01);
    if (!ks.length) ks.push(S.slots.findIndex(s => i >= s.b0 && i <= s.b1));
    return ks.map(k => {
      const sl = S.slots[k], p = S.plan[k]; const ok = p && !p.faltou;
      const a = Math.max(b.start, sl.t0), z = ks.length > 1 ? Math.min(b.end, sl.t1) : b.end, off = a - sl.t0;
      const fala = ks.length > 1 ? (b.words || []).filter(w => w && w.start != null && w.start >= a - 0.1 && w.start < z - 0.02).map(w => w.w).join(' ') || b.text : b.text;
      return { bloco: i + 1, inicio: a, fim: z, fala, parte: parteDoTake(k), take: k + 1, video: ok ? p.videoName : '', vIn: ok ? p.in + off : null, vOut: ok ? p.in + off + (z - a) : null, motivo: p ? p.motivo || '' : '', fonte: p ? p.fonte || '' : '' };
    });
  });
}
function planTxt() {
  const r = planRows(); const L = [`PLANO DE TAKES · ${$('produto').value || ''} ${S.versao}`.trim(), `Narração: ${num(S.narration.duration)} s · ${S.blocks.length} blocos · ${S.slots.length} takes`, ''];
  for (let i = 0; i < r.length; i += 5) {
    L.push(`=== BLOCOS ${i + 1}–${Math.min(r.length, i + 5)} ===`);
    for (const x of r.slice(i, i + 5)) {
      L.push(`[${x.bloco}] ${fmtSrtTime(x.inicio)} --> ${fmtSrtTime(x.fim)}  "${x.fala}"`);
      L.push(x.video ? `     Take ${x.take} · ${x.video} · ${num(x.vIn)}s → ${num(x.vOut)}s` : `     Take ${x.take} · (sem vídeo)`);
      L.push(`     Parte do roteiro: ${x.parte}`);
      if (x.motivo) L.push(`     Motivo: ${x.motivo}`);
    }
    L.push('');
  }
  return L.join('\n');
}
function planCsv() {
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  const head = ['bloco', 'inicio_srt', 'fim_srt', 'fala', 'parte_do_roteiro', 'take', 'video', 'video_inicio_s', 'video_fim_s', 'motivo', 'fonte'];
  return '﻿' + [head.join(';')].concat(planRows().map(x => [x.bloco, fmtSrtTime(x.inicio), fmtSrtTime(x.fim), q(x.fala), q(x.parte), x.take, q(x.video), x.vIn === null ? '' : x.vIn.toFixed(3).replace('.', ','), x.vOut === null ? '' : x.vOut.toFixed(3).replace('.', ','), q(x.motivo), q(x.fonte)].join(';'))).join('\r\n');
}
function projectJson() {
  return JSON.stringify({ app: 'estudio-de-criativos', versao: 3, produto: $('produto').value, versaoCriativo: S.versao, publico: S.publico, roteiro: $('roteiro').value, transcricao: S.transcript, narracao: S.narrOrigem, selos: stickerCfg(), legenda: segVal('legenda'),
    blocos: S.blocks.map(b => ({ text: b.text, start: b.start, end: b.end })), takes: S.slots, plano: S.plan,
    videos: S.videos.map(v => ({ id: v.id, nome: v.name, duracao: v.duration, enquadramento: v.crop, planos: v.shots.map(({ id, start, end, tags, desc, cor, cores, qtd, partes, nota, problemas }) => ({ id, start, end, tags, desc, cor, cores, qtd, partes, nota, problemas })) })) }, null, 1);
}
async function packFiles() {
  const files = [{ name: `${slug()}.srt`, data: toSrt(S.blocks) }, { name: `${slug()}_legenda.txt`, data: S.blocks.map(b => b.text).join('\n') }];
  if ($('roteiro').value.trim()) files.push({ name: `${slug()}_roteiro.txt`, data: $('roteiro').value });
  if (S.plan.length) files.push({ name: `${slug()}_plano_de_takes.txt`, data: planTxt() }, { name: `${slug()}_plano_de_takes.csv`, data: planCsv() });
  if (S.narration) files.push({ name: `${slug()}_narracao.wav`, data: encodeWav(S.narration.samples, S.narration.sampleRate) });
  files.push({ name: `${slug()}_projeto.json`, data: projectJson() });
  return await makeZip(files);
}

// ---------- andamento de cada criativo (série) ----------
// Um cartão por criativo: Voz → Tratada → Transcrita → Takes → Revisão → Vídeo. Alimentado pela geração das vozes
// e pelo "fazer tudo" (cada etapa marca o cartão do criativo que está sendo feito).
const ETAPAS = [['voz', 'Voz'], ['tratada', 'Tratada'], ['legenda', 'Transcrita'], ['takes', 'Takes'], ['revisao', 'Revisão'], ['video', 'Vídeo']];
const SERIE = { n: 0, est: [] };
function serieCards(n, nomes = null) {
  SERIE.n = n; SERIE.est = Array.from({ length: n }, (_, i) => ({ ...(SERIE.est[i] || {}) }));
  const box = $('serieCards'); box.hidden = n < 1; $('pipe').hidden = false;
  box.innerHTML = Array.from({ length: n }, (_, i) => { const nome = nomes && nomes[i] ? nomes[i] : i === 0 ? (S.vozNome ? `voz: ${S.vozNome}` : S.narrOrigem || '') : (S.fila[i - 1] && (S.fila[i - 1].voz ? `voz: ${S.fila[i - 1].voz}` : S.fila[i - 1].nome)) || '';
    return `<div class="sc" data-c="${i}"><b>C${i + 1}</b><small>${esc(nome)}</small><div class="et">${ETAPAS.map(([id, t]) => `<span data-e="${id}" class="${SERIE.est[i][id] || ''}">${t}</span>`).join('')}</div><div class="bar"><i></i></div></div>`; }).join('');
}
function etapa(c, id, estado) {
  if (!SERIE.est[c]) return; SERIE.est[c][id] = estado;
  const card = $('serieCards').querySelector(`[data-c="${c}"]`); if (!card) return;
  const sp = card.querySelector(`[data-e="${id}"]`); if (sp) sp.className = estado;
  const et = $('serieCards').classList.contains('leva') ? ETAPAS.filter(([k]) => k !== 'revisao' && k !== 'video') : ETAPAS;
  const feitas = et.filter(([k]) => SERIE.est[c][k] === 'done' || SERIE.est[c][k] === 'skip').length;
  card.querySelector('.bar i').style.width = `${Math.round(100 * feitas / et.length)}%`;
}
const criativoAtual = () => Math.max(0, numVersao() - 1);
$('btnSerie').addEventListener('click', async () => {
  if (pipeRunning || genBusy) return;
  try { await generateNarration(); } catch { return; }
  const n = 1 + S.fila.length;
  toast(S.videos.length || vidFilesSel.length ? `${n} voz${n > 1 ? 'es' : ''} gerada${n > 1 ? 's' : ''}. Agora transcrevo e encaixo os takes de cada uma; a Exportação abre sozinha com os vídeos prontos para gerar.`
    : `${n} voz${n > 1 ? 'es' : ''} gerada${n > 1 ? 's' : ''}. Solte os vídeos brutos: o resto é feito sozinho.`, 'ok');
});
$('btnTudoUp').addEventListener('click', () => { if ($('btnTudoUp').dataset.modo === 'exp') { go('s6', true); setTimeout(() => $('prontoBox').scrollIntoView({ behavior: 'smooth', block: 'start' }), 200); } else fazerTudo(); });
// ---------- fazer tudo ----------
let pipeRunning = false, pipeStop = false;
const PIPE = [['voz', 'Narração'], ['srt', 'Legenda'], ['vid', 'Takes separados'], ['desc', 'Takes descritos'], ['plano', 'Takes selecionados'], ['grav', 'Vídeo final']];
function pipeSet(id, cls, txt) {
  const li = $('pipeList').querySelector(`[data-p=${id}]`); if (li) { li.className = cls; if (txt) li.textContent = txt; }
  // reflete no cartão do criativo
  const est = /err/.test(cls) ? 'err' : /pulou/.test(cls) ? 'skip' : /done/.test(cls) ? 'done' : 'work';
  const m = /^x(\d+)(voz|srt|plano|grav)$/.exec(id);
  if (m) { const c = +m[1] + 1, e = { voz: 'tratada', srt: 'legenda', plano: 'takes', grav: 'video' }[m[2]]; if (m[2] === 'voz' && est === 'done') etapa(c, 'voz', 'done'); etapa(c, e, est); }
  else if (id === 'voz') { etapa(0, 'voz', est); etapa(0, 'tratada', est); } else if (id === 'srt') etapa(0, 'legenda', est); else if (id === 'plano') etapa(0, 'takes', est); else if (id === 'grav') etapa(0, 'video', est);
}

// ---------- botão principal do topo: a ação que vale agora ----------
function topoBotao() {
  const b = $('btnAll'), l = b && b.querySelector('.lbl'); if (!l) return;
  let rod = false; try { rod = !!VMS.rodando; } catch {}
  const N = (() => { try { return vmFontes().reduce((a, v) => a + vmQtdDe(v.voice_id), 0); } catch { return 0; } })();
  const ocupado = !!(prepLeva || alignBusy || anaBusy || descrevendo || pipeRunning);
  const pronto = !!(S.narration && S.plan.length && S.videos.length) && !ocupado;
  const m = rod ? ['ver', 'Gerando os vídeos…'] : pronto && N ? ['gerar', `Gerar os ${N} vídeos`]
    : ocupado ? ['ver', 'Processando…'] : !S.narration && !S.narrFiles ? ['s1', 'Enviar os áudios'] : !S.videos.length && !vidFilesSel.length ? ['s3', 'Enviar os vídeos brutos'] : S.plan.length ? ['s6', 'Ir para a Exportação'] : ['ver', 'Processando…'];
  b.dataset.modo = m[0]; l.textContent = m[1]; b.title = m[1]; b.setAttribute('aria-label', m[1]);
  // na Narração: com o fluxo automático, o botão só leva para a Exportação; recortando silêncios, continua o "fazer tudo"
  const tu = $('btnTudoUp'), cs = cortarSil(); if (tu) { tu.dataset.modo = cs ? 'tudo' : 'exp'; tu.textContent = cs ? 'Gerar os criativos' : 'Ir para a Exportação'; tu.hidden = !cs && !pronto;
    if (tu.nextElementSibling) tu.nextElementSibling.textContent = cs ? 'Um clique: legenda, takes, revisão do Claude, vídeo e o .zip. Com vários áudios, um criativo por áudio.' : pronto ? 'Tudo transcrito e com os takes encaixados.' : 'Depois de enviar os áudios e os vídeos brutos, tudo é feito sozinho e a Exportação abre quando estiver pronto.'; }
}
$('btnAll').addEventListener('click', () => {
  const m = $('btnAll').dataset.modo;
  if (m === 'gerar') { go('s6', true); setTimeout(() => $('pbGerar').click(), 150); return; }
  if (m === 's1' || m === 's3') { go(m, true); return; }
  if (m === 's6') { go('s6', true); setTimeout(() => $('prontoBox').scrollIntoView({ behavior: 'smooth', block: 'start' }), 200); return; }
  if (!$('pipe').hidden) { $('pipe').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  try { if (VMS.rodando) { go('s6', true); setTimeout(() => $('prontoBox').scrollIntoView({ behavior: 'smooth' }), 200); return; } } catch {}
  go(!S.narration ? 's1' : !S.videos.length ? 's3' : 's4', true);
});
async function fazerTudo() {
  if (pipeRunning) return;
  const needGen = !S.narration && !S.narrFiles;
  if (needGen) { toast('Envie o áudio da narração na etapa 1.', 'err'); go('s1', true); return; }
  if (!S.videos.length && !vidFilesSel.length) { toast('Envie os vídeos crus na etapa 3.', 'err'); go('s3', true); return; }
  if (prepLeva) { status('stPipe', 'Terminando de encaixar os takes dos áudios…'); await prepLeva; }
  if (S.fila.length && !S.prontos.length && S.versao !== 'C1' && S.fotoC1) { guardarFotoAtual(); setVersao('C1'); vmVoltar(S.fotoC1, ''); }
  pipeRunning = true; pipeStop = false; $('btnAll').disabled = true; $('btnSerie').disabled = true; $('btnTudoUp').disabled = true; $('pipeCancel').textContent = 'Parar';
  $('pipeTit').textContent = 'Fazendo tudo de uma vez'; $('serieCards').classList.remove('leva'); $('pipeResumo').hidden = true; serieCards(1 + S.fila.length);
  if (S.narration) { etapa(0, 'voz', 'done'); etapa(0, 'tratada', 'done'); if (S.words) etapa(0, 'legenda', 'done'); }
  S.fila.forEach((it, k) => { if (it.transcrito || it.foto) { etapa(k + 1, 'voz', 'done'); etapa(k + 1, 'tratada', 'done'); etapa(k + 1, 'legenda', 'done'); } if (fotoValida(it.foto)) etapa(k + 1, 'takes', 'done'); });
  const dois = S.fila.length > 0 && S.versao === 'C1';
  const C2P = S.fila.flatMap((it, k) => { const v = 'C' + (k + 2); return [[`x${k}voz`, `${v} · Narração`], [`x${k}srt`, `${v} · Legenda`], [`x${k}plano`, `${v} · Takes selecionados (sem os já usados)`], [`x${k}grav`, `${v} · Vídeo final`]]; });
  const LISTA = dois ? PIPE.map(([id, n]) => [id, ['srt', 'plano', 'grav'].includes(id) ? 'C1 · ' + n : n]).concat(C2P) : PIPE;
  $('pipe').hidden = false; $('pipeList').innerHTML = LISTA.map(([id, n]) => `<li data-p="${id}">${esc(n)}</li>`).join('');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const stages = {
    voz: async () => { if (S.narration) return 'skip'; if (cortarSil() && mt.mix && mt.takes.length) { await useNarrationMix({ samples: mt.mix.y, sampleRate: PM.SR, words: null, takes: mt.takes.filter(t => t.ativo).length, lufs: mt.mix.lufs }, { quieto: true }); return; } if (S.narrFiles) await useNarrationFiles(S.narrFiles, S.narrOrigem, S.narrGerada); else { pipeSet('voz', 'work', `Narração no ElevenLabs (≈ ${el.estimateCredits($('roteiro').value)} créditos)`); await generateNarration(); } },
    srt: async () => { if (S.blocks.length && S.words) return 'skip'; await alignNow(); },
    vid: async () => { if (S.videos.length && !vidFilesSel.some(f => !S.videos.some(v => v.file === f))) return 'skip'; await analyzeNow(); },
    desc: async () => {
      if (S.videos.every(v => v.pool === 'brinde' || v.shots.every(s => comClaude() && motor() !== 'pc' ? s.claude : (s.vis || s.claude))) && (motor() !== 'pc' || S.videos.some(v => v.shots.some(s => s.claude)))) return 'skip';
      try { await descrever(); } catch (e) { if (e && e.code === 'cancelled') throw e; }
      if (!S.videos.some(v => v.shots.some(s => s.vis || s.claude))) return 'falhou';
    },
    plano: async () => { if (S.fila.length && S.plan.some(p => p && !p.faltou) && (fotoValida(S.fotoC1) || S.plan.every(p => p && !p.faltou))) return 'skip'; await planBest(); },
    grav: async () => { if (!encOk) throw new Error('este navegador não grava vídeo'); await renderNow(); },
  };
  if (dois) { S.repPor = {}; S.fila.forEach((it, k) => {
    stages[`x${k}voz`] = async () => { await guardarCriativo(); await abrirProximo(k); };
    stages[`x${k}srt`] = async () => { if (it.usouFoto && S.blocks.length && S.words) return 'skip'; await alignNow(); };
    stages[`x${k}plano`] = async () => { if (it.usouFoto && S.plan.some(p => p && !p.faltou)) return 'skip'; await planProximo(); };
    stages[`x${k}grav`] = async () => { await renderNow(); await guardarCriativo(); }; }); }
  let i = 0, semAnalise = false;
  try {
    for (const [id, nome] of LISTA) {
      if (pipeStop) throw new Error('parado');
      pipeSet(id, 'work'); status('stPipe', `${nome}…`); prog('pPipe', i / LISTA.length);
      const r = await stages[id]();
      if (r === 'falhou') { semAnalise = true; pipeSet(id, 'err', `${nome}: não deu (segui sem)`); }
      else pipeSet(id, r === 'skip' ? 'done pulou' : 'done', r === 'skip' ? `${nome} (já estava pronto)` : nome);
      i++;
    }
    prog('pPipe', 1);
    $('btnSerie').disabled = false; $('btnTudoUp').disabled = false;
    if (semAnalise) { const m = `O vídeo saiu, mas os takes não foram analisados: ${S.visaoFalhou || 'a análise visual falhou'}. A escolha foi só por movimento e variedade.`; status('stPipe', m, 'warn'); toast(m, 'warn'); }
    else if (dois) { const m = fraseDaLeva(); status('stPipe', m, 'ok'); toast(m, 'ok'); baixarLevaZip().catch(e => toast('Não consegui montar o .zip: ' + e.message, 'err')); }
    else { status('stPipe', 'Tudo pronto: confira o vídeo final.', 'ok'); toast('Criativo pronto!', 'ok'); }
    go('s6', true);
  } catch (e) {
    const id = LISTA[i] && LISTA[i][0]; if (id) pipeSet(id, 'err');
    status('stPipe', e.message === 'parado' ? 'Parado.' : `Parou em "${LISTA[i] ? LISTA[i][1] : ''}": ${e.message}`, 'err');
    const map = { voz: 's1', srt: 's2', vid: 's3', desc: 's3', plano: 's4', grav: 's6' }; const et = id && (map[id] || map[id.replace(/^x\d+/, '')]); if (et && e.message !== 'parado') go(et, false);
  } finally { pipeRunning = false; $('btnAll').disabled = false; $('btnSerie').disabled = false; $('btnTudoUp').disabled = false; $('pipeCancel').textContent = 'Fechar'; renderProntos(); }
}
$('pipeCancel').addEventListener('click', () => { pipeStop = true; if (prepLeva) return; abort && abort.abort(); if (!pipeRunning) $('pipe').hidden = true; });

// ---------- padrão ----------
let padraoDone = false;
async function renderPadrao() {
  if (padraoDone) return; padraoDone = true;
  let P; try { P = await (await fetch('data/padrao.json')).json(); } catch { $('padrao').textContent = 'Não consegui carregar o padrão.'; return; }
  const cats = Object.values(CATEGORIAS).map(c => `<tr><td>${esc(c.nome)}</td><td>${esc(c.mostrar)}</td></tr>`).join('');
  const M = P.medicao;
  const med = M ? `<div class="card"><h3>Como os seus criativos dividem os takes pela fala</h3><ul class="list">${M.resumo.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    <div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Criativo</th><th>Peça</th><th>Versão</th><th>Duração</th><th>Takes</th><th>Segundos por take</th><th>Palavras por take</th></tr></thead><tbody>${M.criativos.map(c => `<tr><td>${esc(c.arquivo)}</td><td>${esc(c.peca)}</td><td>${esc(c.versao)}</td><td class="num">${num(c.dur, 1)} s</td><td class="num">${c.takes}</td><td class="num">${num(c.segTake, 2)}</td><td class="num">${num(c.palTake, 1)}</td></tr>`).join('')}</tbody></table></div></div>` : '';
  const mos = M && M.mostrado ? `<div class="card"><h3>O que a narração diz e o que os seus criativos mostram</h3><ul class="list">${M.mostrado.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : '';
  $('padrao').innerHTML = `${med}${mos}
  <div class="card"><h3>O que eles têm em comum</h3><ul class="list">${P.resumo.map(r => `<li>${esc(r)}</li>`).join('')}</ul><p class="mute">${esc(P.anteriores)}</p></div>
  <div class="grid"><div class="card c6"><h3>Estrutura da fala</h3><table class="stack"><thead><tr><th>Quando</th><th>Bloco</th><th>Como é</th></tr></thead><tbody>${P.roteiro.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>
  <div class="card c6"><h3>Fala → o que mostrar</h3><table class="stack"><thead><tr><th>Quando a fala é sobre</th><th>Mostrar</th></tr></thead><tbody>${cats}</tbody></table></div></div>
  ${P.criativos.map(c => `<details class="card"><summary>${esc(c.arquivo)} · ${esc(c.versao)} · ${esc(c.duracao)} · ${c.takes} takes (mediano ${num(c.takeMediano)} s)</summary>
    <div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Tempo</th><th>A narração diz</th><th>O que aparece</th></tr></thead><tbody>${c.beats.map(b => `<tr><td class="num">${num(b.de, 1)}–${num(b.ate, 1)} s</td><td>${esc(b.fala)}</td><td>${esc(b.imagem)}</td></tr>`).join('')}</tbody></table></div></details>`).join('')}`;
}

// ---------- estado geral ----------
let aiOk = false, aiImages = false, encOk = false;
function refreshButtons() {
  try { vmTotal(); } catch { /* a seção de variações ainda não montou */ }
  const hasSrt = S.blocks.length > 0;
  $('btnCopySrt').disabled = !hasSrt; $('btnZipSrt').disabled = !hasSrt;
  $('btnRender').disabled = !S.plan.length || !encOk || !!S.qaBloqueia;
  $('btnTl5').disabled = $('btnTl6').disabled = !S.plan.length || !S.narration;
  const podeSel = !!S.narration && hasSrt && S.videos.length > 0;
  if (!$('btnPlan').hasAttribute('aria-busy')) $('btnPlan').disabled = !podeSel; $('btnPlanRules').disabled = !podeSel; $('btnPlanClaude').disabled = !podeSel || !aiOk; $('btnPlanClaude').hidden = !aiOk; $('btnTagClaude').hidden = true; $('btnTagClaude').disabled = !S.videos.length;
  if (!alignBusy) $('btnAlign').disabled = !S.narration;
  refreshUI();
  $('btnDlMp4').disabled = !S.render; $('btnDlPack').disabled = !hasSrt;
  $('btnTag').disabled = !S.videos.length || !!visaoBusy;
  $('btnAnalyze').disabled = !vidFilesSel.length; etapasPassos();
  try { topoBotao(); } catch {}
}
// resumo de cada etapa no trilho e o que falta para liberar cada uma
function refreshUI() {
  const n = S.narration, hasSrt = S.blocks.length > 0, nV = S.videos.length, hasPlan = S.plan.length > 0;
  const falta = { narr: { msg: 'Envie o áudio da narração.', curto: 'narração', go: 's1' }, leg: { msg: 'Encaixar a legenda na fala.', curto: 'legenda', go: n ? 's2' : 's1' }, vid: { msg: 'Enviar os vídeos crus e separar os takes.', curto: 'takes', go: 's3' }, sel: { msg: 'Fazer a seleção dos takes.', curto: 'seleção', go: 's4' } };
  ui.setEstado('s1', { sum: n ? `${num(n.duration, 1)} s · ${S.narrGerada ? 'gerada no ElevenLabs' : 'áudio enviado'}` : 'Envie o áudio' });
  const ws = S.blocks.flatMap(b => b.words || []), conf = ws.length ? Math.round(100 * ws.filter(w => w.ok !== false).length / ws.length) : null;
  ui.setEstado('s2', { gate: n ? [] : [falta.narr], sum: hasSrt ? `${S.blocks.length} blocos${conf != null ? ` · ${conf}% confirmados` : ''}` : (n ? 'Transcrever ou colar os blocos' : '') });
  const nS = S.videos.reduce((a, v) => a + v.shots.length, 0), desc = S.videos.some(v => v.shots.some(x => x.desc));
  ui.setEstado('s3', { sum: nV ? `${nV} vídeos · ${nS} takes${desc ? ' · descritos' : ''}` : 'Envie os vídeos crus' });
  const g4 = []; if (!hasSrt) g4.push(falta.leg); if (!nV) g4.push(falta.vid);
  const okp = S.plan.filter(p => p && !p.faltou), cm = okp.length ? Math.round(okp.reduce((a, p) => a + (p.conf || 0), 0) / okp.length) : 0;
  ui.setEstado('s4', { gate: g4, sum: hasPlan ? `${S.slots.length} takes · confiança ${cm}%` : (g4.length ? '' : 'Pronta para selecionar') });
  const r = syncResumo();
  ui.setEstado('s5', { gate: hasPlan ? [] : [falta.sel], sum: hasPlan ? `${r.ok}/${r.n} cortes no tempo` : '' });
  ui.setEstado('s6', { gate: hasPlan ? [] : [falta.sel], sum: S.render ? `MP4 pronto · ${num((S.render.blob?.size || 0) / 1048576, 1)} MB` : (hasPlan ? (S.qaBloqueia ? 'Veja a conferência' : 'Pronto para gravar') : '') });
}
function iaReservaUi(rv) {
  if (!rv) return;
  chip('chipAi', /^IA local/.test(rv.provedor) ? 'IA local (grátis)' : `IA reserva: ${rv.provedor}`, true); $('chipAi').classList.add('reserva');
  $('chipAi').title = rv.motivo === 'escolha' ? `Você escolheu não usar o Claude: a análise é feita por ${rv.provedor} · ${rv.modelo}, com as mesmas regras dos criativos de referência.` : `O Claude ${rv.motivo === 'sem_creditos' ? 'está sem créditos de API' : rv.motivo === 'limite' ? 'chegou no limite de uso' : rv.motivo === 'sem_chave' ? 'não tem chave no site' : 'não respondeu'}: a mesma análise (as mesmas regras dos criativos de referência e o mesmo formato) segue com ${rv.provedor} · ${rv.modelo}.`;
  chipsResumo();
}
window.addEventListener('estudio-ia', (e) => {
  const d = e.detail || {}; S.ia = d;
  if (d.reserva) { const k = `${d.reserva.provedor} · ${d.reserva.modelo}`; IA_USO.reserva[k] = (IA_USO.reserva[k] || 0) + 1; iaReservaUi(d.reserva); }
  else { IA_USO.claude++; if ($('chipAi').classList.contains('reserva')) { $('chipAi').classList.remove('reserva'); chip('chipAi', 'Claude ok', true); } }
  try { renderPronto(); } catch {}
});
function chip(id, txt, on) { $(id).textContent = txt; $(id).dataset.orig = txt; $(id).className = 'chip ' + (on === true ? 'on' : on === false ? 'off' : ''); chipsResumo(); }
function chipsResumo() {
  const ids = ['chipEl', 'chipAi', 'chipEnc'], on = ids.filter(i => $(i).classList.contains('on')), res = $('chipAi').classList.contains('reserva'), ok = on.length === ids.length && !res;
  for (const i of ids) $(i).hidden = ok ? i !== 'chipAi' : $(i).classList.contains('on') && !(i === 'chipAi' && res);
  const box = $('chipEl').parentElement; box.title = ids.map(i => $(i).dataset.orig || $(i).textContent).join(' · ');
  if (ok) $('chipAi').textContent = 'Tudo conectado';
}
(async () => {
  const o = load();
  pv = new Preview($('pv'), { onTime: onPvTime, onState: onPvState }); pv.drawBlank('A prévia aparece quando a seleção estiver pronta'); window.__pv = pv; // ajuda a testar
  S.publicoManual = !!o?.publicoManual; setPublico(o?.publico === 'H' ? 'H' : 'M'); setVersao('C1'); setLegModo(o?.legModo || 'transcrever');
  if (o?.legenda && manual.has('legenda')) segSet('legenda', o.legenda); if (o?.paleta) segSet('paleta', o.paleta); if (o?.quemAnalisa) segSet('quemAnalisa', o.migr57 ? o.quemAnalisa : 'claude'); // o Claude analisa os takes por padrão
  segSet('enquadrar', o?.migr70 && o.enquadrar ? o.enquadrar : 'inteiro'); // padrão: imagem inteira 
  segSet('ritmoFala', o?.migr102 && o.ritmoFala === 'gravado' ? 'gravado' : 'ref'); if (!o?.migr102) { $('velocidade').value = 1; $('velVal').textContent = num(1) + '×'; } // v102: por padrão a fala segue o ritmo das referências
  segSet('tirarLeg', o?.migr101 && o.tirarLeg === 'nada' ? 'nada' : 'ia'); tirarLegAplicar(); // v101: por padrão a IA apaga a escrita do vídeo cru
  setModoAudio(o?.cortarSil ? 'takes' : 'pronto');
  // dentro do Claude a página não baixa modelos de fora: o Turbo só roda no site (Vercel)
  if (!window.__estudioWeb) { for (const v of ['turbo', 'large-v3']) { const op = $('modeloAsr').querySelector(`option[value="${v}"]`); op.disabled = true; op.textContent += ' · só no site (Vercel)'; } }
  $('modeloAsr').value = !window.__estudioWeb ? 'base' : o?.migr73 && ['base', 'turbo', 'large-v3'].includes(o?.modeloAsr) ? o.modeloAsr : 'turbo'; // padrão: Whisper large-v3 Turbo (sem chave, o mais preciso no navegador)
  if (motor() && motor() !== 'claude' && $('modeloAsr').value === 'large-v3') $('modeloAsr').value = 'turbo'; // só o computador: nada de transcrição no servidor
  asr.setModelo($('modeloAsr').value);
  // large-v3 precisa da chave da Groq no site: sem ela, avisa na opção e usa o Turbo
  if (window.__estudioWeb) window.__estudioWeb.status.then(st => {
    const op = $('modeloAsr').querySelector('option[value="large-v3"]');
    if (st && st.whisper) return;
    op.textContent = 'Whisper large-v3 · falta a chave GROQ_API_KEY na Vercel (console.groq.com/keys)'; op.disabled = true;
    if ($('modeloAsr').value === 'large-v3') { $('modeloAsr').value = 'turbo'; asr.setModelo('turbo'); }
  }).catch(() => {});
  fillVoices(o?.voz); if (o?.modelo) $('modelo').value = o.modelo; rotStats();
  try { acabamentoUi(); renderVisuais(); desenharAmostra(); } catch (e) { console.warn(e); }
  $('velVal').textContent = num(+$('velocidade').value) + '×'; $('atropeloVal').textContent = $('atropeloFr').value + ' ms'; $('musVolVal').textContent = $('musVol').value + ' dB';
  if (S.lastGen && S.lastGen.flow_id) { $('btnGenLast').hidden = false; $('btnGenLast').title = `Última: ${S.lastGen.voz}`; }
  updateProj();
  { const id = ui.idDoHash(location.hash); go(id || 'home'); } // a página inicial é o Início (no passo a passo, a 1ª pergunta: passosLigar, no fim deste arquivo)
  try { encOk = typeof VideoEncoder !== 'undefined' && (await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 1e7, framerate: 30 })).supported; } catch { encOk = false; }
  chip('chipEnc', encOk ? 'Gravação ok' : 'Gravação: use Chrome/Edge no PC', encOk);
  refreshButtons();
  const [s, mcp] = await Promise.all([getSample(), el.getMcp()]);
  aiOk = !!s; aiImages = !!(await imageLimits());
  chip('chipAi', aiImages ? 'Claude ok' : aiOk ? 'Claude: só texto' : 'Seleção local', true);
  if (window.__estudioWeb) window.__estudioWeb.status.then(st => { if (st && !st.claude && (st.reserva || []).length) iaReservaUi({ provedor: st.reserva[0], modelo: 'a melhor disponível', motivo: 'sem_chave' }); }).catch(() => {});
  quemAnalisaTxt();
  if (motor()) { segSet('motor', motor()); segSet('quemAnalisa', motor() === 'logica' ? 'local' : 'claude'); revSet(motor() !== 'logica'); $('revisar').checked = motor() !== 'logica'; }
  if (!aiOk) { $('revisar').checked = false; $('revisar').disabled = true; }
  else { let sc = null; try { sc = JSON.parse(localStorage.getItem('estudio-sem-creditos') || 'null'); } catch {}
    if (sc && Date.now() - sc.t < 30 * 60e3) marcarSemCreditos(sc, { guardar: false }); }
  geminiOk = await gem.disponivel(); elevenOk = !!mcp;
  vox.onde().then(v => { voxOnde = v; genEstado(); }).catch(() => {}); // VoxCPM: no app do Mac (local) ou no site (VOXCPM_URL)
  $('chipEl').hidden = true; // a voz agora só é enviada (sem gerar aqui)
  setMotor(o?.motorVoz || (geminiOk || !mcp ? 'gemini' : 'eleven'));
  if (o?.gVoz) fillGVoz(o.gVoz); if (o?.gModelo && gem.MODELOS.some(m => m.id === o.gModelo)) $('gModelo').value = o.gModelo; if (o?.gEstilo) $('gEstilo').value = String(o.gEstilo).replace('- Pacing: Energetic and punchy, with short dramatic pauses to build suspense before the price and the offer.', gem.ESTILO_PADRAO.match(/- Pacing:.*/)[0]); // a direção antiga pedia pausas
  if (mcp) {
    let st = 'unknown';
    try { const r = await mcp.listTools(el.SERVER); const sv = (r.servers || []).find(x => x.server === el.SERVER); st = sv ? sv.authStatus : 'none'; } catch { st = 'unknown'; }
    if (!geminiOk) {
      if (st === 'none') chip('chipEl', 'ElevenLabs: não conectado', false);
      else if (st === 'needs_reauth') chip('chipEl', 'ElevenLabs: reconectar', false);
      else chip('chipEl', 'ElevenLabs ok', true);
    }
    elevenOk = st !== 'none' && st !== 'needs_reauth';
    setTab(o?.tab || 'up');
  } else {
    if (!geminiOk) chip('chipEl', window.__estudioWeb ? 'Voz: sem chave' : 'ElevenLabs: só no Claude', false);
    setTab(o?.tab || 'up');
  }
  genEstado();
  try { vmFonteUi(); } catch {} // vozes do ElevenLabs nas variações, se for o caso
  motorUi(); etapasPassos();
  refreshButtons();
})();

// ---------- variações em massa (motor de regras: vozes × perfis, sem IA decidindo a edição) ----------
// A matriz é o criativo aberto. Para cada voz: o Voice Changer converte a narração matriz uma única vez (fica
// guardada neste navegador), a legenda da matriz é encaixada na fala nova (mesmo texto, tempos novos) e saem
// até 12 versões. Cada versão aplica um perfil e uma seleção de takes que evita os trechos e as aberturas das
// anteriores; a conferência rejeita e refaz a composição antes de gravar.
const VMS = { saidos: new Map(), dir: null, prodSaida: '', arqOff: new Set(), fonteManual: false, nomeMatriz: '', vozes: [], escolhidas: new Map(), qtd: new Map(), medido: null, perfis: new Set(VM.PERFIS.filter(p => p.publico !== 'M').map(p => p.id)), vistos: new Set(), autoSel: false, rotEditado: false, travas: new Set(['enquadrar']), musicas: [], pasta: null,
  rodando: false, pausado: false, cancelado: false, itens: [], ultimoGravarS: 0, gemSel: new Map(), gemAuto: true, anteriores: [], antProd: '', off: 0 };
// v91: as 30 vozes do Gemini (as mesmas do AI Studio) também leem o roteiro nas variações, como as do ElevenLabs
const VM_GEM = gem.VOZES.map(v => ({ voice_id: 'gem:' + v.id, name: v.id, desc: v.desc.replace(/ · (feminina|masculina)$/, ''), gender: v.sexo === 'F' ? 'female' : 'male', pt: true, gem: true, gvoz: v.id }));
function vmEhGem() { return segVal('vmFonte') === 'gem'; }
function vmLista() { return vmEhGem() ? VM_GEM : VMS.vozes; }
function vmSel() { return vmEhGem() ? VMS.gemSel : VMS.escolhidas; }
// a cada leva as vozes são geradas de novo (leituras novas); desligado, a mesma voz com o mesmo texto vem da memória
const VM_NOVA_K = 'estudio-vm-voznova';
function vmVozNova() { return !!($('vmVozNova') && $('vmVozNova').checked); }
// biblioteca no navegador: músicas e vozes já convertidas
function vmDb() {
  return new Promise((ok, erro) => { const r = indexedDB.open('estudio-biblioteca', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('musicas')) d.createObjectStore('musicas', { keyPath: 'id' }); if (!d.objectStoreNames.contains('vozes')) d.createObjectStore('vozes', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
}
async function vmIdb(store, modo, f) {
  const d = await vmDb(); return new Promise((ok, erro) => { const t = d.transaction(store, modo), st = t.objectStore(store); const r = f(st); t.oncomplete = () => ok(r && 'result' in r ? r.result : undefined); t.onerror = () => erro(t.error); });
}
// v99: cada música guarda o público dela ('H' masculino, 'M' feminino, '' os dois). O criativo só usa as do público do produto.
const musicasDoPublico = (p = S.publico) => VMS.musicas.filter(m => !m.publico || m.publico === p);
const pubMusica = p => p === 'H' ? 'masculino' : 'feminino';
async function vmCarregarMusicas() { try { VMS.musicas = (await vmIdb('musicas', 'readonly', st => st.getAll())) || []; } catch { VMS.musicas = []; } vmRenderMusicas(); }
function vmRenderMusicas() {
  const L = musicasDoPublico(), fem = VMS.musicas.filter(m => m.publico === 'M').length, mas = VMS.musicas.filter(m => m.publico === 'H').length;
  $('vmMusLista').innerHTML = L.map(m => `<span>${esc(m.nome)}<button type="button" data-tira="${esc(m.id)}" aria-label="Tirar ${esc(m.nome)}">×</button></span>`).join('');
  $('vmMusPub').textContent = VMS.musicas.length ? `· ${mas} do masculino, ${fem} do feminino${VMS.musicas.length - mas - fem ? `, ${VMS.musicas.length - mas - fem} dos dois` : ''} guardadas` : '';
  try { renderPronto(); } catch {} etapasPassos();
  $('vmMusTxt').textContent = VMS.musicas.length ? 'Guardar mais músicas (arquivos ou .zip)' : 'Guardar músicas (arquivos ou um .zip com as pastas Masculino e Feminino)';
}
// v100: guardar de novo a mesma música troca a antiga (as guardadas antes da v99 não tinham público e tocavam nos dois)
async function tirarRepetida(nome, publico, id) {
  const k = chaveMusica(nome); if (!k) return;
  for (const m of VMS.musicas.filter(m => m.id !== id && chaveMusica(m.nome) === k && (!m.publico || m.publico === publico))) await vmIdb('musicas', 'readwrite', st => st.delete(m.id)).catch(() => {});
}
async function guardarMusicas(files) {
  let n = 0, erros = 0;
  try {
    for await (const m of lerMusicas(files, S.publico)) {
      const id = VM.chave(`${m.publico}|${m.nome}`);
      try { await vmIdb('musicas', 'readwrite', st => st.put({ id, nome: m.nome, publico: m.publico, blob: m.blob, tipo: m.blob.type })); await tirarRepetida(m.nome, m.publico, id); n++; if (n % 4 === 0) status('vmSt', `Guardando as músicas… ${n}`); } catch { erros++; }
    }
  } catch (e) { toast('Não consegui ler as músicas: ' + (e && e.message || e), 'err'); }
  await vmCarregarMusicas(); vmTotal();
  if (n) { status('vmSt', ''); toast(`${n} música${n > 1 ? 's guardadas' : ' guardada'}. Cada vídeo usa só as do público do produto.${erros ? ` ${erros} não couberam neste navegador.` : ''}`, 'ok'); try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {} }
  return n;
}
$('vmMus').addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) await guardarMusicas(fs); });
// app do Mac: as músicas vêm dentro do app; entram na biblioteca na 1ª vez que ele abre
(async () => {
  const A = window.__estudioApp && window.__estudioApp.musicas; if (!A) return;
  try {
    const L = await A.lista(); if (!L || !L.length) return; const ch = L.map(x => x.caminho).join('|'); if (localStorage.getItem('estudio-mus-app') === ch) return;
    await vmCarregarMusicas(); const ja = new Set(VMS.musicas.map(m => String(m.id)));
    for (const x of L) { const pub = publicoDoCaminho(x.caminho), nome = nomeLimpo(x.caminho), id = VM.chave(`${pub}|${nome}`); if (ja.has(String(id))) continue; const b = await A.ler(x.caminho); if (b) await vmIdb('musicas', 'readwrite', st => st.put({ id, nome, publico: pub, blob: new Blob([b], { type: 'audio/mpeg' }), tipo: 'audio/mpeg' })); await tirarRepetida(nome, pub, id); }
    localStorage.setItem('estudio-mus-app', ch); await vmCarregarMusicas(); vmTotal();
  } catch (e) { console.warn('músicas do app', e); }
})();
$('vmMusLista').addEventListener('click', async e => { const b = e.target.closest('[data-tira]'); if (!b) return; await vmIdb('musicas', 'readwrite', st => st.delete(b.dataset.tira)).catch(() => {}); vmCarregarMusicas(); });

// vozes do ElevenLabs
// vozes: as do público do criativo (femininas para o feminino, masculinas para o masculino), em português
const vmGenero = () => S.publico === 'H' ? 'male' : 'female';
const vmSoPt = () => !$('vmOutrasLinguas').checked && VMS.vozes.some(v => v.pt);
const vmDoPublico = (v) => v.gender === vmGenero() && (!vmSoPt() || v.pt);
function vmRenderVozes() {
  const sx = vmGenero(), q = stripAccents($('vmBusca').value.trim().toLowerCase()), gm = vmEhGem(), lista = vmLista(), sel = vmSel();
  const L = lista.filter(v => v.gender === sx && (gm || !vmSoPt() || v.pt || sel.has(v.voice_id)) && (!q || stripAccents((v.name + ' ' + v.desc).toLowerCase()).includes(q)))
    .sort((a, b) => (b.pt - a.pt) || a.name.localeCompare(b.name));
  $('vmVozes').innerHTML = L.length ? L.map(v => `<label class="vm-voz"><input type="checkbox" data-voz="${esc(v.voice_id)}" ${sel.has(v.voice_id) ? 'checked' : ''}><span>${esc(v.name)}${v.pt ? '' : '<i class="pt">outro idioma</i>'}<small>${esc([v.gender === 'female' ? 'Feminina' : v.gender === 'male' ? 'Masculina' : '', v.desc].filter(Boolean).join(' · ').slice(0, 70))}</small></span></label>`).join('')
    : `<p class="mute sm">${lista.length ? 'Nenhuma voz com esse filtro.' : 'As vozes da sua conta do ElevenLabs aparecem aqui.'}</p>`;
  const n = lista.filter(vmDoPublico).length, g = vmGenero() === 'male' ? 'masculinas' : 'femininas';
  $('vmTodas').hidden = !lista.length; $('vmNenhuma').hidden = !sel.size;
  $('vmTodas').textContent = `Marcar todas as ${n} vozes ${g}`; $('vmTodas').disabled = !n;
  $('vmVozesTit').textContent = gm ? 'Vozes do Gemini (AI Studio)' : 'Vozes do ElevenLabs';
  $('vmCarregar').hidden = gm; $('vmOutrasBox').hidden = gm;
}
function vmMarcar(gm = vmEhGem()) { // todas as vozes do público na lista (do Gemini ou do ElevenLabs)
  const sel = gm ? VMS.gemSel : VMS.escolhidas;
  for (const id of sel.keys()) VMS.qtd.delete(id); sel.clear();
  for (const v of (gm ? VM_GEM : VMS.vozes)) if (vmDoPublico(v)) sel.set(v.voice_id, v);
  if (gm) VMS.gemAuto = true; else VMS.autoSel = true;
}
function vmMarcarPublico() { vmMarcar(); vmRenderVozes(); vmRenderQtd(); vmTotal(); }
$('vmCarregar').addEventListener('click', async () => {
  const b = $('vmCarregar'); b.disabled = true; status('vmSt', 'Buscando as vozes da sua conta do ElevenLabs…');
  try {
    VMS.vozes = await el.listVoices({}).catch(e => { if (!voxOnde) throw e; return []; });
    // com o VoxCPM disponível, a voz clonada do áudio enviado também lê o roteiro (sem créditos)
    if (voxOnde && voxReferencia()) VMS.vozes.unshift({ voice_id: 'vox:ref', name: 'Voz clonada do áudio enviado (VoxCPM)', desc: 'clone da narração enviada, grátis', gender: vmGenero(), pt: true, vox: true });
    if (!VMS.escolhidas.size || VMS.autoSel) vmMarcarPublico(); else vmRenderVozes();
    const n = VMS.vozes.filter(vmDoPublico).length, g = vmGenero() === 'male' ? 'masculinas' : 'femininas';
    status('vmSt', `${VMS.vozes.length} vozes na sua conta; ${n} ${g}${vmSoPt() ? ' em português' : ''}. ${VMS.escolhidas.size} marcada${VMS.escolhidas.size === 1 ? '' : 's'}: ${vmModoQtd() === 'total' ? `${vmTotPedido()} vídeos no total, uma voz em cada` : `cada uma vai ler o roteiro e ganhar ${vmPadrao()} variante${vmPadrao() > 1 ? 's' : ''}`}.`, 'ok'); b.textContent = 'Atualizar as vozes';
  }
  catch (e) { status('vmSt', /ELEVENLABS_API_KEY/.test(e && e.message || '') ? 'Falta a chave do ElevenLabs no site: coloque ELEVENLABS_API_KEY nas variáveis do projeto na Vercel e publique de novo.' : 'Não consegui buscar as vozes: ' + el.errorText(e), 'err'); }
  finally { b.disabled = false; }
});
$('vmTodas').addEventListener('click', () => vmMarcarPublico());
$('vmNenhuma').addEventListener('click', () => { const sel = vmSel(); for (const id of sel.keys()) VMS.qtd.delete(id); sel.clear(); if (vmEhGem()) VMS.gemAuto = false; else VMS.autoSel = false; vmRenderVozes(); vmRenderQtd(); vmTotal(); });
$('vmOutrasLinguas').addEventListener('change', () => { if (VMS.autoSel) vmMarcarPublico(); else vmRenderVozes(); });
// o público mudou: vozes do outro sexo e perfis do outro público
function vmPublicoMudou() {
  segSet('vmSexo', vmGenero());
  for (const v of VMS.vozes) if (v.vox) v.gender = vmGenero(); // o clone do áudio enviado acompanha o produto
  for (const sel of [VMS.escolhidas, VMS.gemSel]) for (const [id, v] of [...sel]) if (v.gender !== vmGenero()) { sel.delete(id); VMS.qtd.delete(id); } // voz do outro sexo sai da leva
  const pub = S.publico === 'H' ? 'M' : 'F';
  for (const p of VM.PERFIS) { if (p.publico === 'A' || p.publico === pub) VMS.perfis.add(p.id); else VMS.perfis.delete(p.id); }
  if (VMS.gemAuto) vmMarcar(true);
  if (VMS.autoSel && VMS.vozes.length) vmMarcar(false);
  vmRenderVozes(); try { vmRenderQtd(); } catch {}
  vmRenderPerfis();
}
// de onde vem a voz de cada variante: lida do roteiro (texto para fala) ou trocada da narração (Voice Changer)
const vmFonte = () => segVal('vmFonte') || 'tts';
// os áudios desta leva (o 1º é o criativo matriz, já transcrito; os outros são transcritos na vez deles)
function vmArqs() {
  if (!S.narration) return [];
  const L = [{ voice_id: 'arq0', name: VMS.nomeMatriz || S.narrOrigem || 'Áudio 1', matriz: true }, ...S.fila.map((it, k) => ({ voice_id: 'arq' + (k + 1), name: it.nome, files: it.files, roteiro: it.roteiro, gerada: it.gerada }))];
  return L.map((a, i) => ({ ...a, n: i + 1 }));
}
// de onde saem as variações agora: vozes marcadas do ElevenLabs, ou os áudios marcados da leva
const vmFontes = () => vmFonte() === 'arq' ? vmArqs().filter(a => !VMS.arqOff.has(a.voice_id)) : [...vmSel().values()];
function vmRenderArqs() {
  const L = vmArqs();
  $('vmArqs').innerHTML = L.length ? L.map(a => `<label class="vm-voz"><input type="checkbox" data-arq="${a.voice_id}" ${VMS.arqOff.has(a.voice_id) ? '' : 'checked'}><span>${a.n}. ${esc(a.name)}<small>${a.matriz ? 'o criativo matriz · já transcrito' : 'transcrito na vez dele'}</small></span></label>`).join('')
    : '<p class="mute sm">Envie os áudios na etapa Narração ou importe aqui embaixo: cada arquivo vira um áudio da leva.</p>';
  $('vmAudTxt').textContent = L.length > 1 ? `Importar mais áudios (${L.length} na leva)` : 'Importar áudios (gravados ou baixados do AI Studio): cada um é transcrito e ganha os criativos dele';
}
// importar áudios aqui (gravados, ou baixados do AI Studio): cada um entra na leva, é transcrito na vez dele e ganha
// os criativos dele. Se esta leva já gerou vídeos, os áudios antigos ficam desmarcados (para sair só dos novos).
async function vmImportar(files) {
  const aud = [...files].filter(f => /^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|ogg|opus|flac|webm)$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }));
  if (!aud.length) { toast('Não reconheci esses arquivos como áudio (MP3, WAV, M4A…).', 'err'); return; }
  if (VMS.rodando) { toast('Espere a geração terminar para importar mais áudios.', ''); return; }
  if (!S.narration) { await receberAudios(aud); return; } // ainda sem criativo aberto: os áudios entram pela Narração
  const velhos = vmArqs().map(a => a.voice_id), jaGerou = VMS.itens.some(i => i.estado === 'ok' || i.estado === 'aviso');
  VMS.fonteManual = true; segSet('vmFonte', 'arq');
  setFila([...S.fila, ...aud.map(f => ({ files: [f], nome: f.name }))]);
  if (jaGerou) for (const id of velhos) VMS.arqOff.add(id);
  vmFonteUi(); vmRenderArqs(); vmRenderQtd(); vmTotal();
  const m = `${aud.length} áudio${aud.length > 1 ? 's' : ''} importado${aud.length > 1 ? 's' : ''}: cada um tem os silêncios tirados, é transcrito na vez dele e ganha os criativos dele${jaGerou ? '. Os áudios que já geraram vídeos ficaram desmarcados (marque de novo se quiser)' : ''}.`;
  status('vmSt', m, 'ok'); toast(m, 'ok');
}
dropZone('vmDropAud', $('vmAud'), f => { vmImportar(f).catch(e => toast('Não consegui importar: ' + (e && e.message || e), 'err')); });
$('vmArqs').addEventListener('change', e => { const c = e.target.closest('[data-arq]'); if (!c) return; if (c.checked) VMS.arqOff.delete(c.dataset.arq); else VMS.arqOff.add(c.dataset.arq); vmRenderQtd(); vmTotal(); });
// mais de um áudio enviado: as variações passam a sair dos áudios (até a pessoa escolher outra fonte)
const vmFontePadrao = () => (S.fila.length || S.narration ? 'arq' : 'tts');
function vmLevaMudou() {
  if (!VMS.rodando) VMS.nomeMatriz = S.narrOrigem || '';
  if (!VMS.fonteManual && !VMS.rodando) segSet('vmFonte', vmFontePadrao());
  VMS.arqOff.clear(); vmFonteUi(); vmRenderArqs(); vmRenderQtd(); vmTotal();
}
const vmModeloTts = () => ($('modelo') && $('modelo').value) || 'eleven_v4';
function vmRoteiroBase() { return (S.blocks.length ? S.blocks.map(b => b.text).join(' ') : S.transcript || '').replace(/\s+/g, ' ').trim(); }
function vmRoteiroTexto() {
  if (!VMS.rotEditado || !$('vmRoteiro').value.trim()) $('vmRoteiro').value = vmRoteiroBase();
  let t = $('vmRoteiro').value.replace(/\s+/g, ' ').trim();
  if (vmEhGem() || !/^eleven_v[34]/.test(vmModeloTts())) t = t.replace(/\[[^\]]{1,40}\]\s*/g, ''); // só v3/v4 entendem [marcações]
  return t;
}
function vmFonteUi() {
  const tts = vmFonte() === 'tts', arq = vmFonte() === 'arq', gm = vmFonte() === 'gem', ch = vmRoteiroTexto().length;
  if ((tts || vmFonte() === 'vc') && !VMS.vozes.length && !VMS.rodando && !VMS.autoVozes && (elevenOk || voxOnde)) { VMS.autoVozes = true; setTimeout(() => { if (!$('vmCarregar').disabled) $('vmCarregar').click(); }, 0); }
  if (gm && VMS.gemAuto && !VMS.gemSel.size) vmMarcar(true); // todas as vozes do Gemini do público, marcadas
  $('vmRotBox').hidden = !(tts || gm); $('vmVozesBox').hidden = arq; $('vmArqBox').hidden = !arq;
  $('vmVozNovaTxt').textContent = vmFonte() === 'vc' ? 'Converter todas as vozes de novo a cada leva (desligado: a conversão já feita é reaproveitada, sem gastar de novo)'
    : `Gerar todas as vozes de novo a cada leva: leituras novas, com outro ritmo e outra entonação${gm ? '' : ' (gasta os créditos de novo)'}. Desligado, a mesma voz com o mesmo texto é reaproveitada.`;
  if (arq) { const n = vmArqs().length; $('vmFonteNota').textContent = n > 1
      ? `A mesma voz dos áudios que você enviou, sem gerar voz nova: cada um dos ${n} áudios gera os criativos dele, um depois do outro: o C1 primeiro; o áudio seguinte só é transcrito quando os vídeos do anterior ficam prontos, com os takes que ${iaMin()} já analisou. Não gasta crédito do ElevenLabs.`
      : `Todos os criativos usam a voz do áudio que você enviou (a mesma narração e a mesma legenda); muda só a seleção dos takes e o visual de cada um. Não gasta crédito do ElevenLabs.`;
    vmRenderArqs(); vmModoUi(); return; }
  $('vmFonteNota').textContent = gm
    ? `Cada voz do Gemini lê o mesmo roteiro do zero, com a mesma direção de voz da Narração (${($('gModelo') && $('gModelo').selectedOptions[0] ? $('gModelo').selectedOptions[0].textContent : 'Gemini TTS')}). Depois, o processo inteiro roda de novo para cada voz: silêncios tirados, transcrição, legenda encaixada na fala, takes escolhidos e conferidos. ${geminiOk ? 'Cobrado na sua chave do Gemini (Google), sem crédito do ElevenLabs.' : window.__estudioWeb ? 'Falta a chave GEMINI_API_KEY nas variáveis do projeto na Vercel.' : 'Funciona no site e no app do Mac.'}`
    : tts
    ? `Cada voz lê o mesmo roteiro do zero, no jeito dela de falar, e a legenda se encaixa na fala de cada uma. Gasta ~1 crédito do ElevenLabs por caractere, por voz (${ch.toLocaleString('pt-BR')} caracteres).`
    : 'A narração deste criativo passa para cada voz com o mesmo ritmo e as mesmas pausas (Voice Changer). Só no site; ~1.000 créditos por minuto, por voz.';
  $('vmRotInfo').textContent = VMS.rotEditado ? 'Texto editado: a legenda de cada voz segue este texto.' : 'Igual à legenda do criativo.';
  vmRenderVozes();
}
segInit('vmFonte', (v, user) => { if (user) { VMS.fonteManual = true; if (!VMS.rodando) status('vmSt', ''); } vmFonteUi(); vmRenderArqs(); vmRenderQtd(); vmTotal(); });
$('vmRoteiro').addEventListener('input', () => { VMS.rotEditado = true; vmFonteUi(); vmTotal(); });
$('vmRotRestaurar').addEventListener('click', () => { VMS.rotEditado = false; $('vmRoteiro').value = vmRoteiroBase(); vmFonteUi(); vmTotal(); });
$('vmRotBox').addEventListener('toggle', () => { if ($('vmRotBox').open) vmFonteUi(); });
segInit('vmSexo', () => vmRenderVozes());
segSet('vmFonte', 'tts');
$('vmBusca').addEventListener('input', () => vmRenderVozes());
$('vmVozes').addEventListener('change', e => { const c = e.target.closest('[data-voz]'); if (!c) return; const v = vmLista().find(x => x.voice_id === c.dataset.voz), sel = vmSel(); if (c.checked && v) sel.set(v.voice_id, v); else { sel.delete(c.dataset.voz); VMS.qtd.delete(c.dataset.voz); } if (vmEhGem()) VMS.gemAuto = false; vmRenderQtd(); vmTotal(); });
try { const v = localStorage.getItem(VM_NOVA_K); if (v !== null) $('vmVozNova').checked = v === '1'; } catch {}
$('vmVozNova').addEventListener('change', () => { try { localStorage.setItem(VM_NOVA_K, $('vmVozNova').checked ? '1' : '0'); } catch {} vmTotal(); });
// perfis e travas
// perfis: os 24 fixos + os visuais que a pessoa salvou no Exportar (entram marcados)
function vmTodosPerfis() {
  return [...VM.PERFIS, ...meusVisuais().map(v => ({ id: v.id, nome: v.nome, desc: 'Seu visual salvo', cfg: v.cfg, meu: true }))];
}
function vmRenderPerfis() {
  const L = vmTodosPerfis();
  for (const p of L) if (p.meu && !VMS.vistos.has(p.id)) { VMS.vistos.add(p.id); VMS.perfis.add(p.id); }
  for (const id of [...VMS.perfis]) if (!L.some(p => p.id === id)) VMS.perfis.delete(id);
  $('vmPerfis').innerHTML = L.map(p => `<label${p.meu ? ' class="meu"' : ''}><input type="checkbox" data-perfil="${esc(p.id)}"${VMS.perfis.has(p.id) ? ' checked' : ''}><span>${p.meu ? '★' : esc(p.id)} · ${esc(p.nome)}<small>${p.publico === 'F' ? 'Feminino · ' : p.publico === 'M' ? 'Masculino · ' : ''}${esc(p.desc)}</small></span></label>`).join('');
  VMS.medido = null; try { vmTotal(); } catch {}
}
vmRenderPerfis();
$('vmPerfis').addEventListener('change', e => { const c = e.target.closest('[data-perfil]'); if (!c) return; if (c.checked) VMS.perfis.add(c.dataset.perfil); else VMS.perfis.delete(c.dataset.perfil); VMS.medido = null; vmTotal(); });
$('vmTravas').innerHTML = Object.entries(VM.TRAVAS).map(([k, n]) => `<label><input type="checkbox" data-trava="${k}"${VMS.travas.has(k) ? ' checked' : ''}> ${esc(n)}</label>`).join('');
$('vmTravas').addEventListener('change', e => { const c = e.target.closest('[data-trava]'); if (!c) return; if (c.checked) VMS.travas.add(c.dataset.trava); else VMS.travas.delete(c.dataset.trava); });
$('vmN').addEventListener('input', () => { VMS.medido = null; vmRenderQtd(); vmTotal(); });
$('vmMeta').addEventListener('change', () => { VMS.medido = null; vmTotal(); });
// quantos vídeos: um número padrão para todas as vozes, que dá para trocar voz a voz (sem limite de 12: passando
// dos perfis marcados, eles se repetem com outros takes e outra abertura)
var VM_MAX = 60;
const vmPadrao = () => Math.max(1, Math.min(VM_MAX, Math.round(+$('vmN').value) || 16));
// dois jeitos de contar: X variantes para cada voz, ou um total de vídeos repartido entre as vozes marcadas
// (cada vídeo com uma voz; na ordem da lista, uma de cada, e a volta recomeça quando o total passa do número de vozes)
const vmModoQtd = () => (vmFonte() === 'arq' && vmArqs().length <= 1) ? 'voz' : (segVal('vmModoQtd') || 'total'); // um áudio só: "quantos criativos"
const vmTotPedido = () => Math.max(1, Math.min(VM_MAX * Math.max(1, vmFontes().length), Math.round(+$('vmTotN').value) || 16));
function vmRepartir() {
  const ids = vmFontes().map(v => v.voice_id), N = vmTotPedido(), m = new Map();
  ids.forEach((id, i) => m.set(id, ids.length ? Math.floor(N / ids.length) + (i < N % ids.length ? 1 : 0) : 0));
  return m;
}
const vmQtdDe = (id) => vmModoQtd() === 'total' ? (vmRepartir().get(id) || 0) : VMS.qtd.has(id) ? VMS.qtd.get(id) : vmPadrao();
function vmModoUi() {
  const nv = vmFontes().length, arq = vmFonte() === 'arq', um = arq && vmArqs().length <= 1;
  // um áudio só: "por áudio" e "total" dão no mesmo, então fica só "quantos criativos"
  $('vmModoQtd').hidden = um; $('lblVmModo').textContent = um ? 'Quantos criativos' : 'Quantidade de vídeos';
  const bt = $('vmModoQtd').querySelectorAll('button'); bt[0].textContent = arq ? 'X criativos por áudio' : 'X variantes por voz'; bt[1].textContent = arq ? 'Total, um áudio em cada' : 'Total, uma voz em cada';
  $('vmNBox').querySelector('label').textContent = um ? 'Criativos (X)' : arq ? 'Criativos por áudio (X)' : 'Variantes por voz (X)';
  const tot = vmModoQtd() === 'total';
  $('vmNBox').hidden = tot; $('vmTotBox').hidden = !tot;
  $('vmTotN').max = String(VM_MAX * Math.max(1, nv));
  const N = vmTotPedido();
  $('vmModoNota').textContent = tot
    ? (nv ? (N < nv ? `${N} vídeo${N > 1 ? 's' : ''}, cada um com ${arq ? 'um áudio' : 'uma voz'} diferente: só ${arq ? `os ${N} primeiros áudios entram` : `as ${N} primeiras vozes marcadas entram (as outras não gastam crédito)`}.` : `${N} vídeos repartidos entre ${arq ? `os ${nv} áudios` : `as ${nv} vozes`}: ${N % nv ? `${N % nv} com ${Math.ceil(N / nv)} e ${nv - N % nv === 1 ? (arq ? 'o outro' : 'a outra') : (arq ? 'os outros' : 'as outras')} com ${Math.floor(N / nv)}` : `${N / nv} para cada ${arq ? 'áudio' : 'voz'}`}.`) : arq ? 'Envie os áudios na Narração: o total se reparte entre eles.' : 'Marque as vozes: o total se reparte entre elas, uma voz em cada vídeo.')
    : um ? `Os X criativos saem com a voz do áudio enviado, cada um com takes e visual diferentes.`
    : arq ? 'Cada áudio ganha X variantes, um áudio depois do outro (dá para mudar áudio a áudio na lista).' : 'Cada voz marcada ganha X variantes (dá para mudar voz a voz na lista).';
}
segInit('vmModoQtd', () => { VMS.medido = null; vmModoUi(); vmRenderQtd(); vmTotal(); vmGuardarPadrao(); });
$('vmTotN').addEventListener('input', () => { VMS.medido = null; vmModoUi(); vmRenderQtd(); vmTotal(); vmGuardarPadrao(); });
const VM_PAD_K = 'estudio-vm-padrao16'; // v99: o padrão passou de 24 para 16 (chave nova: quem tinha 24 guardado passa a 16)
function vmGuardarPadrao() { try { localStorage.setItem(VM_PAD_K, JSON.stringify({ modo: segVal('vmModoQtd') || 'total', total: Math.round(+$('vmTotN').value) || 16, n: Math.round(+$('vmN').value) || 16, meta: $('vmMeta').value })); } catch {} }
function vmAplicarPadraoSalvo() {
  let p = {}; try { p = JSON.parse(localStorage.getItem(VM_PAD_K) || 'null') || {}; } catch {}
  segSet('vmModoQtd', p.modo === 'voz' ? 'voz' : 'total'); $('vmTotN').value = p.total || 16; $('vmN').value = p.n || 16; if (p.meta) $('vmMeta').value = p.meta;
}
vmAplicarPadraoSalvo();
$('vmN').addEventListener('change', vmGuardarPadrao); $('vmMeta').addEventListener('change', vmGuardarPadrao);
function vmVersoes(n, desde = 0) { // desde = posição do 1º vídeo desta voz na leva: o rodízio segue de voz em voz, não recomeça
  const at = vmTodosPerfis().filter(p => VMS.perfis.has(p.id)); if (!at.length) return [];
  return Array.from({ length: n }, (_, j) => { const p = at[(desde + j) % at.length], r = Math.floor((desde + j) / at.length) + 1, nm = p.meu ? p.nome : `${p.id} · ${p.nome}`; return { ...p, rotulo: r > 1 ? `${nm} (${r}ª vez)` : nm, rodada: r }; });
}
const vmPerfisUsados = () => vmVersoes(vmPadrao());
function vmRenderQtd() {
  const L = vmFontes();
  $('vmQtd').hidden = !L.length;
  if (!L.length) return;
  const tot = L.reduce((a, v) => a + vmQtdDe(v.voice_id), 0), modoTot = vmModoQtd() === 'total';
  $('vmQtd').innerHTML = L.map(v => { const q = vmQtdDe(v.voice_id); return `<div class="q${q ? '' : ' zero'}"><b title="${esc(v.name)}">${v.n ? v.n + '. ' : ''}${esc(v.name)}</b>${modoTot
      ? `<span class="n" aria-label="Vídeos com a voz ${esc(v.name)}">${q || '—'}</span>`
      : `<input type="number" min="1" max="${VM_MAX}" value="${q}" data-qtd="${esc(v.voice_id)}" aria-label="Vídeos com a voz ${esc(v.name)}" inputmode="numeric">`}<button type="button" data-solta="${esc(v.voice_id)}" aria-label="Tirar a voz ${esc(v.name)}">×</button></div>`; }).join('')
    + `<div class="tot">Total: ${tot} vídeo${tot > 1 ? 's' : ''}${modoTot ? ' · uma voz em cada vídeo' : ''}</div>`;
}
$('vmQtd').addEventListener('input', e => { const i = e.target.closest('[data-qtd]'); if (!i) return; const n = Math.round(+i.value); if (n >= 1) { VMS.qtd.set(i.dataset.qtd, Math.min(VM_MAX, n)); vmTotal(); const t = $('vmQtd').querySelector('.tot'); if (t) { const tot = [...vmSel().keys()].reduce((a, id) => a + vmQtdDe(id), 0); t.textContent = `Total: ${tot} vídeo${tot > 1 ? 's' : ''}`; } } });
$('vmQtd').addEventListener('click', e => { const b = e.target.closest('[data-solta]'); if (!b) return; if (/^arq/.test(b.dataset.solta)) { VMS.arqOff.add(b.dataset.solta); vmRenderArqs(); vmRenderQtd(); vmTotal(); return; } vmSel().delete(b.dataset.solta); VMS.qtd.delete(b.dataset.solta); vmRenderVozes(); vmRenderQtd(); vmTotal(); });
// estimativa: quantos vídeos por voz cabem no material sem passar da meta de trechos em comum.
// Rápida (conta de imagem disponível) até a conferência medir de verdade.
function vmEstimativa() {
  if (!S.narration || !S.videos.length) return null;
  const meta = +$('vmMeta').value || 0.3, D = S.narration.duration;
  if (VMS.medido && VMS.medido.meta === meta && Math.abs(VMS.medido.dur - D) < 0.05) return { ...VMS.medido, medido: true };
  const usavel = S.videos.reduce((a, v) => a + v.shots.reduce((b, sh) => b + Math.max(0, sh.end - sh.start), 0), 0);
  // nem toda imagem serve para cada fala (a peça certa, o detalhe certo): conta só ~2/3 dos takes como livres para
  // qualquer fala (ajustado pela medição nos 22 vídeos de teste; a conferência mede o seu material de verdade)
  const k = Math.max(1, 1 + Math.floor((usavel / 1.5 - D) / (D * (1 - meta))));
  return { porVoz: k, meta, medido: false };
}
function vmTotal() {
  try { vmModoUi(); } catch {}
  const F = vmFontes().map(v => v.voice_id), arq = vmFonte() === 'arq', uni = arq ? ['áudio', 'áudios'] : ['voz', 'vozes'];
  const modoTot = vmModoQtd() === 'total', np = vmPadrao(), tot = F.reduce((a, id) => a + vmQtdDe(id), 0);
  const nv = F.filter(id => vmQtdDe(id) > 0).length; // vozes/áudios que entram de fato (no total, pode sobrar)
  const iguais = F.every(id => vmQtdDe(id) === np);
  $('vmTotal').textContent = modoTot ? (nv ? `${tot} vídeo${tot > 1 ? 's' : ''} · ${nv} ${uni[nv > 1 ? 1 : 0]}, ${arq ? 'um' : 'uma'} em cada` : `${vmTotPedido()} vídeos no total`)
    : nv ? (iguais ? `${nv} ${uni[nv > 1 ? 1 : 0]} × ${np} variante${np > 1 ? 's' : ''} = ${tot} vídeos` : `${nv} ${uni[1]} · ${tot} vídeos`) : `${np} variante${np > 1 ? 's' : ''} por ${uni[0]}`;
  const est = vmEstimativa(), maxPedido = nv ? Math.max(...F.map(vmQtdDe)) : np;
  $('vmEst').innerHTML = !est ? '' : est.medido
    ? `Medido no seu material: até <b>${est.porVoz}</b> vídeo${est.porVoz > 1 ? 's' : ''} por voz ficam dentro da meta de ${Math.round(100 * est.meta)}% de trechos em comum (conferi ${est.n}).` + (maxPedido > est.porVoz ? ` <span class="ruim">Você pediu ${maxPedido}: do ${est.porVoz + 1}º em diante os vídeos repetem mais imagem.</span>` : '')
    : `Estimativa: cerca de <b>${est.porVoz}</b> vídeo${est.porVoz > 1 ? 's' : ''} por voz dentro da meta de ${Math.round(100 * est.meta)}% de trechos em comum. "Conferir o material" mede de verdade.` + (maxPedido > est.porVoz ? ` <span class="ruim">Você pediu ${maxPedido}.</span>` : '');
  const montavel = !!(S.narration && S.blocks.length && S.videos.length && S.videos.every(v => v.shots && v.shots.length));
  const pronto = !!(S.narration && (S.plan.length || montavel));
  $('vmSimular').disabled = !pronto || VMS.rodando || !VMS.perfis.size; $('vmIr').disabled = !pronto || !nv || !tot || !VMS.perfis.size || VMS.rodando;
  // por que o botão está parado: dito com todas as letras, com o atalho para resolver
  const porque = VMS.rodando ? ''
    : !S.narration ? 'Para gerar, falta a narração do criativo matriz: <button type="button" data-ir="s1">ir para a Narração</button>.'
    : !S.videos.length ? 'Para gerar, faltam os vídeos (takes) do criativo matriz: <button type="button" data-ir="s3">ir para Vídeos e takes</button>.'
    : !S.blocks.length ? 'Para gerar, espere a transcrição do 1º áudio terminar (etapa <button type="button" data-ir="s2">Legenda</button>).'
    : !S.plan.length && !montavel ? 'Para gerar, espere a análise dos vídeos terminar (etapa <button type="button" data-ir="s3">Vídeos e takes</button>).'
    : vmFonte() === 'arq' ? (!vmFontes().length ? 'Para gerar, deixe marcado pelo menos um áudio (ou importe áudios acima).' : !tot ? 'Para gerar, ponha uma quantidade de vídeos maior que zero.' : !VMS.perfis.size ? 'Para gerar, marque pelo menos um perfil de edição.' : '')
    : vmFonte() === 'gem' ? (!geminiOk ? (window.__estudioWeb ? 'Para gerar as vozes no Gemini, falta a chave GEMINI_API_KEY nas variáveis do projeto na Vercel (depois, publique de novo).' : 'As vozes do Gemini funcionam no site e no app do Mac.') : !VMS.gemSel.size ? 'Para gerar, marque pelo menos uma voz do Gemini na lista (ou "Marcar todas as vozes").' : !tot ? 'Para gerar, ponha uma quantidade de vídeos maior que zero.' : !VMS.perfis.size ? 'Para gerar, marque pelo menos um perfil de edição.' : '')
    : !VMS.vozes.length && !VMS.escolhidas.size ? 'Para gerar, clique em "Carregar as vozes da conta" (acima) e deixe marcadas as vozes que vão ler o roteiro.'
    : !VMS.escolhidas.size ? 'Para gerar, marque pelo menos uma voz na lista (ou "Marcar todas as vozes do público").'
    : !tot ? 'Para gerar, ponha uma quantidade de vídeos maior que zero.'
    : !VMS.perfis.size ? 'Para gerar, marque pelo menos um perfil de edição.'
    : vmFonte() === 'vc' && !window.__estudioWeb ? 'Trocar a voz da narração (Voice Changer) só funciona no site. Aqui, escolha "Cada voz lê o roteiro".' : '';
  $('vmPorque').hidden = !porque; $('vmPorque').innerHTML = porque;
  if (porque && ((vmFonte() === 'vc' && !window.__estudioWeb) || (vmFonte() === 'gem' && !geminiOk))) $('vmIr').disabled = true;
  // mais criativos do mesmo produto: a numeração continua (C25, C26…) e as aberturas da leva anterior ficam de fora
  const ult = vmUltimoDe(); $('vmContBox').hidden = !ult || !!VMS.rodando;
  $('vmContTxt').textContent = `Continuar a numeração: os novos saem do C${ult + 1} em diante (desmarcado, recomeça no C1)`;
  $('vmIr').textContent = tot ? `Gerar ${tot} vídeo${tot > 1 ? 's' : ''}` : 'Gerar';
  // a linha da pasta vale sempre (antes só aparecia com vozes marcadas e o criativo pronto, e ficava o aviso antigo)
  const pastaTxt = VMS.pasta ? `Pasta: ${VMS.pasta.name}. Os criativos (C1, C2…) vão para uma subpasta com o nome do produto e, no fim, sai o .zip com todos ao lado dela.`
    : baixarCada() ? `Cada criativo desce para Downloads assim que fica pronto (${nomeProduto()}_C1.mp4, _C2…) e sai da memória. Se o navegador perguntar, permita vários downloads.`
    : `No fim, sai um .zip só com todos os criativos, nomeados C1, C2, C3…${tot > 15 ? ' Para muitos vídeos, escolha uma pasta: assim eles não ficam guardados na memória do navegador até o fim.' : ''}`;
  $('vmCadaBox').hidden = !!VMS.pasta;
  if (pronto && nv) {
    const rev = vmRevisa(), ol = vmQuemRevisa() === 'Ollama', tts = vmFonte() === 'tts', gm = vmFonte() === 'gem', cred = nv * (tts ? vmRoteiroTexto().length : VM.creditosDaVoz(S.narration.duration)), tempo = tot * ((VMS.ultimoGravarS || S.narration.duration * 1.6) + (rev ? (ol ? Math.max(40, S.slots.length * 6) : 40) : 0));
    const claudeTxt = !rev ? ' · nenhuma IA revisa os takes' : ol ? ' · o Ollama confere os takes de cada um, um por um pela fala, no seu computador (grátis)' : ` · ${vmQuemRevisa().toLowerCase()} revisa os takes de cada um (cerca de ${Math.max(1, Math.ceil(S.slots.length / 16))} consulta${S.slots.length > 16 ? 's' : ''} por vídeo)`;
    const novaTxt = vmVozNova() ? 'geradas de novo nesta leva' : 'vozes já geradas antes não são geradas de novo';
    if (arq) $('vmPastaTxt').textContent = `${nv} áudio${nv > 1 ? 's' : ''} seu${nv > 1 ? 's' : ''}${nv > 1 ? ' (do 2º em diante, cada um é transcrito antes de gerar)' : ''} · nenhum crédito do ElevenLabs${claudeTxt} · gravação estimada: ~${Math.max(1, Math.round(tempo / 60))} min. ` + pastaTxt;
    else if (gm) $('vmPastaTxt').textContent = `${nv} voz${nv > 1 ? 'es' : ''} do Gemini lendo o roteiro (cobrado na sua chave do Google, sem crédito do ElevenLabs; ${novaTxt})${claudeTxt} · gravação estimada: ~${Math.max(1, Math.round(tempo / 60))} min. ` + pastaTxt;
    else $('vmPastaTxt').textContent = `${nv} ${tts ? (nv > 1 ? 'vozes lendo o roteiro' : 'voz lendo o roteiro') : nv > 1 ? 'conversões no Voice Changer' : 'conversão no Voice Changer'} (~${cred.toLocaleString('pt-BR')} créditos do ElevenLabs; ${novaTxt})${claudeTxt} · gravação estimada: ~${Math.max(1, Math.round(tempo / 60))} min. ` + pastaTxt;
  } else $('vmPastaTxt').textContent = pastaTxt;
  $('vmPasta').textContent = VMS.pasta ? `Pasta: ${VMS.pasta.name}` : 'Escolher a pasta de saída';
  $('vmRevTxt').textContent = vmQuemRevisa() === 'Ollama' ? 'O Ollama (o Qwen3-VL do seu computador) confere os takes de cada criativo antes de gravar: um por um, olhando as opções de cada trecho pela fala, sozinho e sem custo'
    : `${vmQuemRevisa()} revisa os takes de cada criativo antes de gravar (olha as opções de cada trecho e troca as que não combinam com a fala)`;
  try { renderPronto(); } catch (e) { console.warn('painel pronto', e); }
  try { topoBotao(); } catch {}
}
// pasta de saída (Chrome/Edge no computador): os vídeos vão direto para lá, sem ocupar a memória
$('vmPasta').addEventListener('click', async () => {
  if (!window.showDirectoryPicker) { toast('Este navegador não deixa escolher uma pasta. Cada vídeo será baixado quando ficar pronto.', ''); return; }
  try { VMS.pasta = await window.showDirectoryPicker({ mode: 'readwrite', id: 'variacoes' }); vmTotal(); }
  catch (e) { if (e && e.name !== 'AbortError') toast('Não consegui abrir a pasta: ' + e.message, 'err'); }
});
// com pasta: cada vídeo vai para a subpasta do produto (C1.mp4, C2.mp4…) e o .zip fica ao lado dela.
// Sem pasta: os vídeos ficam guardados aqui e, no fim, sai um .zip só com todos (sem um download por vídeo).
// v86: sem pasta, cada vídeo desce na hora (e sai da memória) — com 24 vídeos o navegador não fica pesado até o fim
const baixarCada = () => { try { return localStorage.getItem('estudio-baixar-cada') !== '0'; } catch { return true; } };
async function vmGravar(nome, blob) {
  if (VMS.dir) { const h = await VMS.dir.getFileHandle(nome, { create: true }); const w = await h.createWritable(); await w.write(blob); await w.close(); return 'pasta'; }
  if (baixarCada() && /\.mp4$/.test(nome)) { await saveFile(`${VMS.prodSaida || nomeProduto()}_${nome}`, blob, 'vmSt'); return 'baixado'; }
  return 'memoria';
}
$('vmCada').checked = baixarCada();
$('vmCada').addEventListener('change', () => { try { localStorage.setItem('estudio-baixar-cada', $('vmCada').checked ? '1' : '0'); } catch {} vmTotal(); });
async function vmLerJson(nome) {
  if (!VMS.dir) return null;
  try { const h = await VMS.dir.getFileHandle(nome); const f = await h.getFile(); return JSON.parse(await f.text()); } catch { return null; }
}
async function vmExiste(nome) { if (!VMS.dir) return false; try { await VMS.dir.getFileHandle(nome); return true; } catch { return false; } }
const nomeProduto = () => ($('produto').value || '').trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'criativos';
// o maior C já gerado de cada produto (neste navegador): "mais criativos" continua dali, sem repetir nome de arquivo
const VM_ULT_K = 'estudio-vm-ultimo';
function vmUltimoDe(prod = nomeProduto()) { try { return +(JSON.parse(localStorage.getItem(VM_ULT_K) || '{}')[prod] || 0); } catch { return 0; } }
function vmGuardarUltimo(n, prod = nomeProduto()) { try { const o = JSON.parse(localStorage.getItem(VM_ULT_K) || '{}'); if (n > (o[prod] || 0)) { o[prod] = n; localStorage.setItem(VM_ULT_K, JSON.stringify(o)); } } catch {} }
// subpasta do produto: reaproveita a mesma (retomada) se for desta narração; senão abre PRODUTO_2, PRODUTO_3…
async function vmSubpasta(chaveMatriz) {
  const base = nomeProduto();
  for (let k = 1; k < 50; k++) {
    const nome = k === 1 ? base : `${base}_${k}`;
    let d = null; try { d = await VMS.pasta.getDirectoryHandle(nome); } catch {}
    if (!d) return VMS.pasta.getDirectoryHandle(nome, { create: true });
    let js = null; try { js = JSON.parse(await (await (await d.getFileHandle('C1.json')).getFile()).text()); } catch {}
    let vazio = true; for await (const _ of d.keys()) { vazio = false; break; }
    if (vazio || (js && js.narracaoMatriz === chaveMatriz)) return d;
  }
  return VMS.pasta.getDirectoryHandle(`${base}_${Date.now() % 100000}`, { create: true });
}
// junta os criativos prontos (na ordem C1, C2…) num .zip; acima de ~3,9 GB, em partes
async function vmBaixarZip() {
  const nomes = VMS.itens.filter(it => VMS.saidos.has(it.nome) && VMS.saidos.get(it.nome) !== 'baixado').map(it => it.nome);
  if (!nomes.length) { toast('Ainda não há criativo pronto para o .zip.', ''); return; }
  const files = [];
  for (const n of nomes) {
    const b = VMS.saidos.get(n);
    if (b instanceof Blob) files.push({ name: `${n}.mp4`, data: b });
    else if (VMS.dir) { try { files.push({ name: `${n}.mp4`, data: await (await VMS.dir.getFileHandle(`${n}.mp4`)).getFile() }); } catch {} }
  }
  if (!files.length) { toast('Não achei os vídeos para o .zip (a pasta mudou?).', 'err'); return; }
  const grupos = emPartes(files), base = VMS.prodSaida || nomeProduto();
  $('vmZip').disabled = true;
  try {
    for (let g = 0; g < grupos.length; g++) {
      const nome = grupos.length > 1 ? `${base}_parte${g + 1}.zip` : `${base}.zip`;
      status('vmSt', `Montando o ${nome} (${grupos[g].length} criativo${grupos[g].length > 1 ? 's' : ''})…`);
      const zip = await makeZip(grupos[g], f => prog('vmPA', f));
      if (VMS.dir && VMS.pasta) { const h = await VMS.pasta.getFileHandle(nome, { create: true }); const w = await h.createWritable(); await w.write(zip); await w.close(); }
      else await saveFile(nome, zip, 'vmSt');
    }
    const m = `${files.length} criativo${files.length > 1 ? 's' : ''} no .zip (${files[0].name.replace('.mp4', '')}${files.length > 1 ? `${files.length === 2 ? ' e ' : ' a '}${files[files.length - 1].name.replace('.mp4', '')}` : ''})${VMS.dir ? `, salvo na pasta ${VMS.pasta.name}` : ', baixado pelo navegador'}.${VMS.revTent ? ` ${quemRev()} revisou os takes de ${VMS.revOk} de ${VMS.revTent}${VMS.revOk < VMS.revTent ? ' (os outros saíram com a seleção das regras; veja na lista)' : ''}.` : ''}`;
    const parcial = VMS.revTent && VMS.revOk < VMS.revTent; status('vmSt', m, parcial ? 'warn' : 'ok'); toast(m, parcial ? 'warn' : 'ok');
    try { atividade('zip', `${base}.zip exportado`, `${files.length} criativo${files.length > 1 ? 's' : ''}${VMS.dir ? ' · na pasta ' + VMS.pasta.name : ' · em Downloads'}`); } catch {}
  } catch (e) { status('vmSt', 'Não consegui montar o .zip: ' + (e && e.message || e), 'err'); }
  finally { $('vmZip').disabled = false; }
}
$('vmZip').addEventListener('click', () => { if (!VMS.rodando) vmBaixarZip(); });

// estado da matriz (para voltar a ele no fim)
function vmFoto() {
  return { vozId: S.vozId, vozNome: S.vozNome, rotDoCriativo: S.rotDoCriativo, narration: S.narration, narrFiles: S.narrFiles, narrOrigem: S.narrOrigem, narrGerada: S.narrGerada, words: S.words, transcript: S.transcript, transcriptFix: S.transcriptFix, blocks: S.blocks, blocksManual: S.blocksManual, legSrc: S.legSrc,
    legModo: S.legModo, blocosTxt: $('blocos').value, slots: S.slots, plan: S.plan, render: S.render, music: S.music, musicFile: S.musicFile, pausas: S.pausasTiradas,
    ui: { legenda: segVal('legenda'), paleta: segVal('paleta'), enquadrar: segVal('enquadrar'), moldura: $('moldura').checked, selosMov: $('selosMov').checked, ritmo: $('ritmo').value, descQuando: $('descQuando').value, corPers: $('corPers').value, ...Object.fromEntries(VIS_CAMPOS.map(k => [k, $(k).value])) } };
}
function vmAplicarUi(u) {
  if (u.legenda) { segSet('legenda', u.legenda); segSet('legendaSync', u.legenda); }
  if (u.paleta) segSet('paleta', u.paleta); if (u.enquadrar) segSet('enquadrar', u.enquadrar);
  if (u.moldura != null) $('moldura').checked = u.moldura; if (u.selosMov != null) $('selosMov').checked = !!u.selosMov; if (u.ritmo) $('ritmo').value = u.ritmo; if (u.descQuando) $('descQuando').value = u.descQuando;
  if (u.corPers) $('corPers').value = u.corPers; for (const k of VIS_CAMPOS) if (u[k] != null) $(k).value = u[k];
  try { acabamentoUi(); } catch {}
}
function vmVoltar(f, msg = 'Voltei para o criativo matriz.') {
  let vs = null; try { vs = vers; clearTimeout(vs.t.sel); clearTimeout(vs.t.leg); vs.motivo.sel = vs.motivo.leg = ''; vs.restaurando = true; } catch {} // trocar de criativo não é uma versão nova
  try { vmVoltarJa(f, msg); } finally { if (vs) setTimeout(() => { vs.restaurando = false; try { versBase(); } catch {} }, 0); }
}
function vmVoltarJa(f, msg) {
  if (f.vozId !== undefined) { S.vozId = f.vozId; S.vozNome = f.vozNome; }
  Object.assign(S, { rotDoCriativo: f.rotDoCriativo, narration: f.narration, narrFiles: f.narrFiles, narrOrigem: f.narrOrigem, narrGerada: f.narrGerada, words: f.words, transcript: f.transcript, transcriptFix: f.transcriptFix, blocks: f.blocks, blocksManual: f.blocksManual, legSrc: f.legSrc,
    slots: f.slots, plan: f.plan, music: f.music, musicFile: f.musicFile, pausasTiradas: f.pausas });
  setLegModo(f.legModo); $('blocos').value = f.blocosTxt; vmAplicarUi(f.ui); evitarTrechos(null, null);
  narracaoPronta(S.narrOrigem, S.narrGerada, true); S.words = f.words; S.transcript = f.transcript; S.blocks = f.blocks; S.slots = f.slots; S.plan = f.plan;
  try { renderSrtTable(); } catch {}
  stepState('s2', 'done');
  afterPlan(msg);
  S.render = f.render; if (S.render) $('outVideo').src = S.render.url;
  refreshButtons(); drawTimeline();
}

// perfil → ajustes da tela (o que não está no perfil, ou está travado, fica como na matriz)
// visuais prontos do público (+ os que a pessoa salvou), na ordem da tela; o rodízio começa no seguinte ao da matriz
const vmVisuaisDoPublico = () => { const pub = S.publico === 'H' ? 'M' : 'F'; return [...PR.VISUAIS.filter(v => !v.publico || v.publico === 'A' || v.publico === pub), ...meusVisuais()]; };
function vmVisualDe(g, matriz, semCasa = false) {
  let L = vmVisuaisDoPublico(); if (semCasa) L = L.filter(v => !['mov', 'italico'].includes(v.cfg && v.cfg.legenda)); // a outra metade foge do estilo da casa
  if (!L.length) return null;
  const u = (matriz && matriz.ui) || {}, a = { legenda: u.legenda, paleta: u.paleta, corPers: u.corPers, ...Object.fromEntries(VIS_CAMPOS.map(k => [k, u[k]])) };
  const i0 = L.findIndex(v => igualAoVisual(v.cfg, a));
  return L[((i0 >= 0 ? i0 + 1 : 0) + g) % L.length];
}
// g = posição do criativo na leva (C1 = 0): perfil, visual pronto e música mudam a cada criativo
// v88: metade da leva no estilo da casa (os criativos de referência): legenda do .mov e C1 · Itálico se revezando,
// selos do .mov na cor do público com preto. A outra metade roda os visuais prontos que não são esses dois, com os
// selos na cor do público ou em preto. "Metade da leva no estilo dos seus criativos" desligado = rodízio antigo.
const VM_CASA_K = 'estudio-vm-casa';
const vmCasa = () => { try { return localStorage.getItem(VM_CASA_K) !== '0'; } catch { return true; } };
$('vmCasa').checked = vmCasa();
$('vmCasa').addEventListener('change', () => { try { localStorage.setItem(VM_CASA_K, $('vmCasa').checked ? '1' : '0'); } catch {} });
const vmCoresDoPublico = () => S.publico === 'H' ? ['verde', 'preto'] : ['rosa', 'preto']; // feminino: magenta e preto · masculino: verde e preto
function vmVisualDaLeva(g, matriz, trv) {
  const casa = vmCasa(), k = casa ? Math.floor(g / 2) : g, visCfg = {};
  if (casa && g % 2 === 0) { // estilo da casa
    const c = { legenda: k % 2 ? 'italico' : 'mov', paleta: vmCoresDoPublico()[0], selosMov: true, ctaEstilo: 'caixa', precoEstilo: 'caixa', descEstilo: 'caixa', moldura: false };
    for (const [x, v] of Object.entries(c)) if (!trv[x === 'selosMov' ? 'ctaEstilo' : x]) visCfg[x] = v;
    return { visCfg, nome: `Seus criativos · ${c.legenda === 'mov' ? 'legenda do .mov' : 'C1 · Itálico'}` };
  }
  const vis = vmVisualDe(k, matriz, casa);
  if (vis) for (const [x, v] of Object.entries(vis.cfg)) if (!trv[x === 'corPers' ? 'paleta' : x]) visCfg[x] = v;
  if (casa) { if (!trv.paleta) { visCfg.paleta = vmCoresDoPublico()[k % 2]; delete visCfg.corPers; } if (!trv.ctaEstilo) visCfg.selosMov = false; }
  return { visCfg, nome: vis && Object.keys(visCfg).length ? vis.nome : '' };
}
async function vmAplicarPerfil(perfil, g, matriz) {
  const trv = Object.fromEntries([...VMS.travas].map(k => [k, true]));
  const { visCfg, nome } = vmVisualDaLeva(g, matriz, trv);
  VMS.ultimoVisual = nome;
  vmAplicarUi({ ...matriz.ui, ...VM.ajustesDoPerfil(perfil, trv), ...visCfg });
  let musica = matriz.musicFile ? matriz.musicFile.name : '';
  S.music = matriz.music; S.musicFile = matriz.musicFile;
  const doPub = musicasDoPublico();
  if (!VMS.travas.has('musica') && doPub.length) {
    const m = doPub[g % doPub.length];
    try { S.music = await decodeFile(m.blob); S.musicFile = new File([m.blob], m.nome, { type: m.tipo || 'audio/mpeg' }); musica = m.nome; } catch { /* fica a da matriz */ }
  }
  return musica;
}

// impressão do primeiro quadro da abertura (miniatura do take naquele instante)
const vmImg = (url) => new Promise(ok => { if (!url) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
async function vmHashAbertura() {
  const p = S.plan[0]; if (!p || p.faltou) return null; const v = S.videos.find(x => x.id === p.videoId); if (!v) return null;
  const im = await vmImg(thumbAt(v, p.in + 0.05)); return im ? VM.dHash(im) : null;
}

// uma seleção de takes para esta versão: evita os trechos das versões anteriores e as aberturas já usadas
function vmPlanejar(grupo, extra, excluir, meta = 0.3) {
  aplicarPublicoAuto(); ensureSlots();
  const ev = vmUniao(grupo); ev.shots.push(...extra);
  evitarTrechos(ev.porVideo, ev.shots);
  let plano = planDet(S.slots, S.videos, { excluir, semBuraco: false });
  // faltou imagem nova para algum take: só esse take pode reusar trecho de outra versão, e a reutilização é
  // espalhada: cada versão anterior cede trechos só até a meta (ex.: 30% do criativo), a mais antiga primeiro.
  // O resto do criativo fica como no primeiro passo.
  const D = S.narration.duration, comum = (p, g) => g.trechos.reduce((a, t) => a + (t.v === p.videoId ? Math.max(0, Math.min(t.b, p.out) - Math.max(t.a, p.in)) : 0), 0);
  const gasto = grupo.map(g => plano.reduce((a, p) => a + (p && !p.faltou ? comum(p, g) : 0), 0));
  const proprios = () => { const o = {}; for (const p of plano) if (p && !p.faltou) (o[p.videoId] = o[p.videoId] || []).push([p.in, p.out]); return o; };
  const preencher = (fechados, exc, limite) => {
    const faltam = plano.map((p, k) => (!p || p.faltou ? k : -1)).filter(k => k >= 0); if (!faltam.length) return;
    const o = proprios(), f = vmUniao(fechados); for (const [v, L] of Object.entries(f.porVideo)) (o[v] = o[v] || []).push(...L);
    evitarTrechos(o, ev.shots);
    const p2 = planDet(S.slots, S.videos, { excluir: exc, semBuraco: false });
    for (const k of faltam) {
      const c = p2[k]; if (!c || c.faltou) continue;
      const custo = grupo.map(g => comum(c, g));
      if (limite && custo.some((x, i) => x > 0 && gasto[i] + x > limite)) continue; // passaria da meta com alguma versão: fica para a próxima rodada
      const proprio = proprios()[c.videoId] || []; if (proprio.some(([a, b]) => Math.min(b, c.out) - Math.max(a, c.in) > 0.02)) continue; // nunca o mesmo trecho duas vezes no criativo
      custo.forEach((x, i) => { gasto[i] += x; }); plano[k] = { ...c, slot: k };
    }
  };
  for (let i = 0; i < grupo.length; i++) preencher(grupo.filter((_, n) => n !== i), excluir, meta * D);
  preencher([], {}, 0); // o que ainda faltar: a melhor imagem, mesmo passando da meta
  if (plano.some(p => !p || p.faltou)) { // ainda sem imagem: nunca fica buraco (repete o que menos se repete)
    evitarTrechos(ev.porVideo, ev.shots);
    const L = {}; plano.forEach((p, k) => { if (p && !p.faltou) L[k] = { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: p.travado, confClaude: p.confClaude, rejeitados: p.rejeitados, preenchido: p.preenchido, repetido: p.repetido, deOutro: p.deOutro, brinde: p.brinde }; });
    plano = planDet(S.slots, S.videos, { locked: L, excluir });
  }
  evitarTrechos(null, null);
  S.plan = plano;
  afterPlan('');
}
const vmCurto = (n) => { n = String(n || ''); const v = /VAR\d+/.exec(n); return v ? v[0] + (/anterior/.test(n) ? ' anterior' : '') : n.replace(/^Simulação /, 'versão '); };
const vmProblema = (p) => p.tipo === 'abertura' ? `abertura parecida com a ${vmCurto(p.com)} (${p.motivo})` : p.tipo === 'sequencia' ? `mesma sequência de takes da ${vmCurto(p.com)}` : `mais trechos em comum com a ${vmCurto(p.com)} do que a meta`;
const vmUniao = (lista) => { const porVideo = {}, shots = []; for (const x of lista) for (const t of x.trechos) { (porVideo[t.v] = porVideo[t.v] || []).push([t.a, t.b]); shots.push(t.shot); } return { porVideo, shots }; };
// o Claude revisa a seleção desta versão: as alternativas já evitam os trechos das outras versões desta voz e
// as aberturas já usadas, então a revisão não aumenta o que as versões têm em comum
// v97: dá para trocar a IA com a leva andando: a conferência do vídeo atual recomeça com a escolhida (o que já foi
// gravado fica) e os próximos seguem com ela
function vmTrocarIa(v) {
  if (!VMS.rodando) return;
  VMS.trocaIa = true; const agora = !!VMS.abRev; if (agora) VMS.abRev.abort();
  if (v !== 'logica') toast(`${v === 'pc' || v === 'local' ? 'A IA do computador' : 'O Claude'} confere os takes ${agora ? 'deste vídeo em diante' : 'a partir do próximo vídeo'}. Não precisa parar a leva.`, 'ok');
}
async function vmIaAtual() {
  if (!VMS.trocaIa) return; VMS.trocaIa = false;
  const antes = await iaParaGerar(); if (antes && !VMS.modoAntes) VMS.modoAntes = antes; // no fim da leva volta a IA que analisa os takes
  VMS.revisar = podeRevisar(); VMS.revFalhas = 0;
  if (!motor() && iaGerar() === 'claude') { let st = null; try { st = await window.__estudioWeb.status; } catch {} if (st && !st.claude && (st.reserva || []).length) toast('O Claude não está ligado neste site (falta a chave na Vercel): quem confere é a IA reserva.', 'warn'); }
}
async function vmRevisar(nome, comp, grupo, outros, it) {
  const ev = vmUniao(grupo); ev.shots.push(...outros.slice(-12).flatMap(o => o.trechos.map(t => t.shot)));
  evitarTrechos(ev.porVideo, ev.shots);
  try {
    it.txt = `${quemia()} está revisando os takes`; vmRenderRes(); prog('vmPA', 0.3);
    let r = null;
    while (!r) {
      const ab = VMS.abRev = new AbortController();
      try { r = await revisarTakesClaude({ excluir: comp.excluir || {}, signal: ab.signal, onStep: m => status('vmSt', `${nome}: ${m}`) }); }
      catch (e) {
        if (VMS.cancelado || !VMS.trocaIa) throw e;
        await vmIaAtual(); if (!VMS.revisar) return comp; // trocou de IA no meio: confere de novo com a escolhida
        it.txt = `${quemia()} está revisando os takes`; vmRenderRes();
      } finally { if (VMS.abRev === ab) VMS.abRev = null; }
    }
    VMS.revFalhas = 0; it.rev = r; VMS.revOk = (VMS.revOk || 0) + 1;
    if (!r.trocas) return comp;
    const metas = { ...VM.METAS, sobreposicaoMax: +$('vmMeta').value || 0.3 };
    const novo = { ...comp, plan: S.plan, slots: S.slots, trechos: VM.trechos(S.plan), abertura: VM.abertura(S.plan, S.slots, metas.abertura), hash: await vmHashAbertura() };
    novo.conf = VM.conferir(novo, grupo, outros, metas);
    return novo;
  } catch (e) {
    if (VMS.cancelado || (e && e.code === 'cancelled')) throw e;
    revFalhou(e, 'vmSt'); VMS.revFalhas = (VMS.revFalhas || 0) + 1; it.revFalhou = ehSemCreditos(e) ? 'sem créditos' : errorText(e).replace(/\.$/, '').slice(0, 80);
    // só para de revisar quando não tem como (sem créditos, sem permissão); falha passageira: o próximo criativo tenta de novo
    if (ehSemCreditos(e) || (e && ['not_granted', 'images_unavailable', 'needs_reauth'].includes(e.code))) { VMS.revisar = false; toast('O Claude não está disponível (sem créditos ou sem acesso): os outros criativos saem com a seleção das regras.', 'warn'); }
    return comp;
  } finally { evitarTrechos(null, null); }
}
async function vmCompor(nome, grupo, outros) {
  const metas = { ...VM.METAS, sobreposicaoMax: +$('vmMeta').value || 0.3 };
  const excluir = {}, extra = new Set(); let melhor = null;
  // aberturas já usadas por esta voz ficam fora dos primeiros segundos (e as de outras vozes, quando der)
  const fechar = (lista) => { for (const x of lista) for (const a of x.abertura || []) { const k = a.k; (excluir[k] = excluir[k] || []).push(a.shot); } };
  fechar(grupo);
  // áudios diferentes (C1, C2… do mesmo produto) seguem o padrão das referências: o gancho muda (as aberturas dos
  // outros áudios ficam fora desde o início), o corpo pode repetir os trechos do C1. Vozes do mesmo roteiro, não.
  const comoRef = vmFonte() === 'arq';
  if (comoRef && outros.length) fechar(outros.slice(-24));
  for (let t = 0; t < metas.tentativas; t++) {
    vmPlanejar(grupo, [...extra, ...(comoRef ? [] : outros.slice(-12).flatMap(o => o.trechos.map(t => t.shot)))], excluir, metas.sobreposicaoMax);
    const comp = { nome, plan: S.plan, slots: S.slots, trechos: VM.trechos(S.plan), abertura: VM.abertura(S.plan, S.slots, metas.abertura), hash: await vmHashAbertura() };
    const conf = VM.conferir(comp, grupo, outros, metas);
    const nota = conf.problemas.length * 10 + conf.maiorSobreposicao;
    if (!melhor || nota < melhor.nota) melhor = { comp, conf, nota, plan: S.plan, slots: S.slots, tentativa: t + 1 };
    if (conf.ok) break;
    // refaz: tira a abertura repetida e pesa contra os takes que mais se repetiram
    for (const pb of conf.problemas) {
      if (pb.tipo === 'abertura') for (const a of comp.abertura) (excluir[a.k] = excluir[a.k] || []).push(a.shot);
      else for (const tr of comp.trechos) extra.add(tr.shot);
    }
    if (t === 0 && outros.length && !comoRef) fechar(outros.slice(-24));
  }
  if (S.plan !== melhor.plan) { S.plan = melhor.plan; S.slots = melhor.slots; afterPlan(''); }
  return { ...melhor.comp, conf: melhor.conf, tentativas: melhor.tentativa, excluir };
}

// voz convertida (uma vez por voz e por narração matriz; fica guardada neste navegador)
async function vmVozConvertida(voz, matriz, chaveMatriz) {
  const id = VM.chave(`${chaveMatriz}|${voz.voice_id}|eleven_multilingual_sts_v2`);
  const guardada = vmVozNova() ? null : await vmIdb('vozes', 'readonly', st => st.get(id)).catch(() => null);
  if (guardada && guardada.bytes) return { arquivo: new File([guardada.bytes], `${voz.name}.mp3`, { type: 'audio/mpeg' }), cache: true };
  const dur = matriz.narration.duration, sr = dur <= 62 ? 24000 : dur <= 95 ? 16000 : 0;
  if (!sr) throw new Error('a narração passa de 95 s; o Voice Changer daqui aceita até 95 s por vez');
  const x = matriz.narration.sampleRate === sr ? matriz.narration.samples : await resample(matriz.narration.samples, matriz.narration.sampleRate, sr);
  const bytes = await el.trocarVoz(VM.base64(VM.wavMono16(x, sr)), voz.voice_id);
  await vmIdb('vozes', 'readwrite', st => st.put({ id, bytes, voz: voz.name, voice_id: voz.voice_id, em: Date.now() })).catch(() => {});
  return { arquivo: new File([bytes], `${voz.name}.mp3`, { type: 'audio/mpeg' }), cache: false };
}
// a voz lê o roteiro do zero (texto para fala); guardada neste navegador: a mesma voz com o mesmo texto não gasta de novo
async function vmVozLida(voz, texto) {
  const modelo = vmModeloTts(), id = VM.chave(`tts|${texto}|${voz.voice_id}|${modelo}`);
  const guardada = vmVozNova() ? null : await vmIdb('vozes', 'readonly', st => st.get(id)).catch(() => null);
  if (guardada && guardada.bytes) return { arquivo: new File([guardada.bytes], `${voz.name}.mp3`, { type: guardada.type || 'audio/mpeg' }), cache: true };
  const r = voz.vox ? await voxGerar(texto, (m) => status('vmSt', `Voz ${voz.name}: ${m}`)) : await el.generate({ text: texto, voice_id: voz.voice_id, model_id: modelo }, (m) => status('vmSt', `Voz ${voz.name}: ${m}`));
  await vmIdb('vozes', 'readwrite', st => st.put({ id, bytes: r.bytes, type: r.type, voz: voz.name, voice_id: voz.voice_id, em: Date.now() })).catch(() => {});
  return { arquivo: new File([r.bytes], `${voz.name}.${r.ext || 'mp3'}`, { type: r.type || 'audio/mpeg' }), cache: false };
}
// voz do Gemini lendo o roteiro, com a mesma direção da Narração (modelo, estilo e marcação de energia)
async function vmVozGemini(voz, texto) {
  const cfg = { voz: voz.gvoz, modelo: $('gModelo').value, estilo: $('gEstilo').value, tag: $('gTag').value };
  const id = VM.chave(`gem|${texto}|${cfg.voz}|${cfg.modelo}|${cfg.estilo}|${cfg.tag}`);
  const guardada = vmVozNova() ? null : await vmIdb('vozes', 'readonly', st => st.get(id)).catch(() => null);
  if (guardada && guardada.bytes) return { arquivo: new File([guardada.bytes], `${voz.name}.wav`, { type: guardada.type || 'audio/wav' }), cache: true };
  const r = await gem.generate({ texto, ...cfg }, (m) => status('vmSt', `Voz ${voz.name} (Gemini): ${m}`));
  await vmIdb('vozes', 'readwrite', st => st.put({ id, bytes: r.bytes, type: r.type, voz: voz.name, voice_id: voz.voice_id, em: Date.now() })).catch(() => {}); // a mesma voz e o mesmo texto ocupam um lugar só
  return { arquivo: new File([r.bytes], `gemini_${voz.name}.wav`, { type: r.type || 'audio/wav' }), cache: false };
}
// a voz nova entra no lugar da narração; a legenda é a da matriz (mesmo texto), encaixada nos tempos da voz nova
async function vmPrepararVoz(voz, matriz, chaveMatriz) {
  if (voz.matriz) { vmVoltar(matriz); return { cache: true, dur: S.narration.duration, fracas: 0, blocos: S.blocks.length }; } // o 1º áudio já está pronto
  if (voz.files) { // áudio enviado: carrega e transcreve (a legenda sai da fala dele)
    const it = S.fila.find(x => x.files === voz.files);
    if (it && fotoValida(it.foto)) { S.levaRodando = true; try { vmVoltar(it.foto, ''); } finally { S.levaRodando = false; } return { cache: true, transcrito: true, dur: S.narration.duration, fracas: 0, blocos: S.blocks.length }; } // já preparado
    if (S.legModo === 'colar') setLegModo('transcrever'); $('blocos').value = ''; S.blocksManual = false;
    await carregarAudio(voz.files, voz.name, voz); await alignNow();
    if (!S.blocks.length) throw new Error('a transcrição não achou fala neste áudio');
    return { cache: false, transcrito: true, dur: S.narration.duration, fracas: 0, blocos: S.blocks.length };
  }
  const f = vmFonte(), tts = f === 'tts' || f === 'gem', texto = tts ? vmRoteiroTexto() : '';
  const r = f === 'gem' ? await vmVozGemini(voz, texto) : f === 'tts' ? await vmVozLida(voz, texto) : await vmVozConvertida(voz, matriz, chaveMatriz);
  setLegModo('colar'); $('blocos').value = tts && VMS.rotEditado ? splitText(texto.replace(/\[[^\]]{1,40}\]\s*/g, '')).map(b => b.text).join('\n') : matriz.blocks.map(b => b.text).join('\n');
  await useNarrationFiles([r.arquivo], f === 'gem' ? `Gemini TTS · ${voz.name}` : `Voz ${voz.name}`, true, false, true); // voz gerada: todos os silêncios saem, com o atropelamento escolhido
  S.blocksManual = true; await alignNow();
  const fracas = S.blocks.filter(b => (b.matchedFrac ?? 1) < 0.5).length;
  return { cache: r.cache, dur: S.narration.duration, fracas, blocos: S.blocks.length };
}

function vmLinha(it) {
  const cls = it.estado === 'ok' ? 'ok' : it.estado === 'aviso' ? 'av' : it.estado === 'erro' ? 'er' : 'mute';
  return `<div class="it"><b title="${esc(it.nome)}">${esc(it.nome)}</b><span class="tx ${cls}">${esc(it.txt || '')}</span><small class="mute">${esc(it.perfil || '')}</small>${!/^Simulação/.test(it.nome) && (it.estado === 'ok' || it.estado === 'aviso' || it.estado === 'erro') ? `<button class="btn sm" type="button" data-refaz="${esc(it.nome)}" ${VMS.rodando ? 'disabled' : ''}>Refazer</button>` : '<span></span>'}</div>`;
}
const vmRenderRes = () => { $('vmRes').innerHTML = VMS.itens.map(vmLinha).join(''); };
async function vmEsperar() { while (VMS.pausado && !VMS.cancelado) await new Promise(r => setTimeout(r, 300)); if (VMS.cancelado) throw new Error('cancelado'); }

// grava uma versão e o JSON da composição (dá para recriar ou editar depois)
async function vmGravarVersao(it, voz, perfil, musica, comp, chaveMatriz) {
  const t0 = performance.now();
  await renderNow();
  VMS.ultimoGravarS = (performance.now() - t0) / 1000;
  const sy = syncResumo(), iss = validatePlan(S.plan, S.slots, S.videos, S.narration.duration);
  const json = { nome: it.nome, motor: 'variacoes-1', estudio: 'v47', criadoEm: new Date().toISOString(), produto: $('produto').value.trim(),
    voz: { nome: voz.name, voice_id: voz.voice_id, modelo: vmFonte() === 'gem' ? $('gModelo').value : vmFonte() === 'tts' ? vmModeloTts() : vmFonte() === 'vc' ? 'eleven_multilingual_sts_v2' : 'áudio enviado' }, narracaoMatriz: chaveMatriz, perfil: { id: perfil.id, nome: perfil.nome },
    ajustes: { legenda: segVal('legenda'), paleta: segVal('paleta'), enquadrar: segVal('enquadrar'), moldura: $('moldura').checked, ritmo: $('ritmo').value, descQuando: $('descQuando').value, musica, musicaDb: +$('musVol').value, fps: +$('fps').value },
    travas: [...VMS.travas], conferencia: { sobreposicaoMaxima: +comp.conf.maiorSobreposicao.toFixed(3), problemas: comp.conf.problemas.map(vmProblema), tentativas: comp.tentativas, cortesForaDoTempo: sy.ba + sy.wa, errosNaSelecao: iss.filter(i => i.tipo === 'erro').length },
    duracao: +S.narration.duration.toFixed(3), abertura: comp.abertura, primeiroQuadro: comp.hash,
    takes: S.plan.map((p, k) => p && !p.faltou ? { k, t0: S.slots[k].t0, t1: S.slots[k].t1, video: p.videoName, shot: p.shotId, in: p.in, out: p.out } : { k, faltou: true }),
    legenda: S.blocks.map(b => ({ texto: b.text, inicio: +b.start.toFixed(3), fim: +b.end.toFixed(3) })) };
  const onde = await vmGravar(`${it.nome}.mp4`, S.render.blob);
  { const n = +String(it.nome).replace(/^C/, ''); if (n > 0) vmGuardarUltimo(n); }
  VMS.saidos.set(it.nome, onde === 'memoria' ? S.render.blob : onde); if (onde !== 'baixado') $('vmZip').hidden = false;
  try { atividade('video', `${it.nome} gerado`, `${($('produto').value || '').trim() || 'Criativo'} · ${onde === 'baixado' ? 'baixado em Downloads' : onde === 'pasta' ? 'salvo na pasta' : 'vai no .zip'}`); } catch {}
  if (VMS.dir) await vmGravar(`${it.nome}.json`, new Blob([JSON.stringify(json, null, 1)], { type: 'application/json' })); // o JSON serve para retomar; sem pasta, baixa só o vídeo
  URL.revokeObjectURL(S.render.url); S.render = null; // libera a memória: o vídeo já está salvo
  const prob = json.conferencia.problemas.length, fora = json.conferencia.cortesForaDoTempo + json.conferencia.errosNaSelecao;
  it.estado = prob || fora ? 'aviso' : 'ok'; { const p0 = S.plan.find(p => p && !p.faltou), sv = p0 && shotById(p0.shotId); it.capa = sv && thumbAt(sv.v, p0.in + 0.3) || ''; }
  const rv = it.rev ? ` · ${quemRev()} revisou (trocou ${it.rev.trocas})` : it.revFalhou ? ` · sem revisão da IA (${it.revFalhou})` : '';
  it.txt = `${Math.round(100 * comp.conf.maiorSobreposicao)}% em comum no máximo${prob ? ' · ' + json.conferencia.problemas[0] : ''}${fora ? ` · ${fora} corte(s) a conferir` : ''}${rv}${onde === 'memoria' ? ' · vai no .zip' : onde === 'baixado' ? ' · baixado' : ' · na pasta'}`;
  it.comp = { nome: it.nome, voz: voz.voice_id, trechos: comp.trechos, abertura: comp.abertura, hash: comp.hash, plan: S.plan };
  return json;
}

async function vmRodar({ simular = false, so = null } = {}) {
  if (VMS.rodando) return;
  if (brindeBusy) { status('vmSt', 'Terminando de separar os vídeos dos brindes…'); await brindeBusy.catch(() => {}); }
  if (!simular && !so) { brEspera = false; if (brTarde) { brTarde = false; if (S.plan.length) replanejarPorBrinde(true); } }
  if (S.narration && !S.plan.length && S.blocks.length && S.videos.length) { // monta o criativo matriz na hora (a mesma seleção do botão "Selecionar os takes")
    status('vmSt', 'Montando o criativo matriz (seleção dos takes)…'); await planBest();
  }
  if (!S.narration || !S.plan.length) { toast('Monte o criativo matriz primeiro (até a seleção dos takes).', 'err'); status('vmSt', 'Não deu para montar o criativo matriz: confira a etapa Seleção.', 'err'); return; }
  const vozes = simular ? [{ voice_id: 'matriz', name: 'Matriz' }] : vmFontes().filter(v => vmQtdDe(v.voice_id) > 0); // no total, voz/áudio sem vídeo não gasta nada
  const nSim = Math.max(vmModoQtd() === 'total' ? 1 : vmPadrao(), ...vmFontes().map(v => vmQtdDe(v.voice_id)));
  const nDe = (voz) => simular ? nSim : vmQtdDe(voz.voice_id), lenDe = (voz) => vmVersoes(nDe(voz)).length;
  // nomes: C1, C2, C3… na ordem em que saem (todas as vozes/áudios em sequência); o perfil, o visual e a música
  // seguem essa mesma ordem: cada criativo sai diferente do anterior, inclusive o 1º de cada voz
  // mais criativos do mesmo produto: continua do último C (refazer um usa a numeração da leva dele)
  const off = so ? (VMS.off || 0) : simular ? 0 : ($('vmCont').checked && !$('vmContBox').hidden ? vmUltimoDe() : 0);
  if (!so && !simular) VMS.off = off;
  const base = []; vozes.reduce((a, v, i) => { base[i] = a; return a + lenDe(v); }, off);
  const versoesDe = (voz) => vmVersoes(nDe(voz), simular ? 0 : base[vozes.indexOf(voz)] || 0);
  const nTotal = vozes.reduce((a, v) => a + lenDe(v), 0);
  if (!vozes.length || !nTotal) { status('vmSt', !vozes.length ? 'Nenhuma voz com vídeo para gerar: marque vozes ou aumente a quantidade.' : 'Nenhum perfil de edição marcado: marque pelo menos um.', 'err'); return; }
  pv && pv.pause();
  const matriz = vmFoto(), chaveMatriz = VM.chaveDoAudio(matriz.narration.samples, matriz.narration.sampleRate);
  const nomeC = (iv, j) => `C${base[iv] + j + 1}`;
  if (!simular && !so) {
    VMS.saidos = new Map(); VMS.prodSaida = nomeProduto(); $('vmZip').hidden = true;
    VMS.dir = VMS.pasta ? await vmSubpasta(chaveMatriz).catch(e => { toast('Não consegui criar a subpasta: ' + e.message, 'err'); return null; }) : null;
    if (VMS.dir) VMS.prodSaida = VMS.dir.name;
    const faixa = `C${off + 1} a C${off + nTotal}`;
    toast(VMS.dir ? `Os ${nTotal} criativos (${faixa}) vão para ${VMS.pasta.name}/${VMS.dir.name}; no fim sai o .zip com todos.` : baixarCada() ? `Cada um dos ${nTotal} criativos desce para Downloads assim que fica pronto (${faixa}).` : `No fim, baixo um .zip só com os ${nTotal} criativos (${faixa}).`, '');
  }
  const modoAntes = await iaParaGerar(); // a IA escolhida para gerar (Claude ou grátis) vale durante a geração
  VMS.modoAntes = modoAntes;
  VMS.rodando = true; VMS.pausado = false; VMS.cancelado = false; VMS.trocaIa = false; VMS.abRev = null; VMS.revisar = podeRevisar(); VMS.revFalhas = 0; VMS.revOk = 0; VMS.revTent = 0; vmTotal();
  // v83: o próximo áudio NÃO é transcrito enquanto este grava (os dois juntos travavam a página); ele é transcrito
  // na vez dele, depois que os vídeos do áudio anterior ficam prontos
  $('vmPausa').hidden = simular; $('vmParar').hidden = false; $('vmPausa').textContent = 'Pausar';
  if (!so) VMS.itens = [];
  // continuando a numeração, os criativos da leva anterior entram como "outros": as aberturas deles ficam de fora
  const antes = !so && off && VMS.antProd === nomeProduto() ? VMS.anteriores.slice(-48) : [];
  const todos = so ? VMS.itens.filter(x => x.comp && x !== so).map(x => x.comp) : [...antes], total = so ? 1 : nTotal; let feitos = 0;
  const resumo = { aberturas: new Set(), sobre: [], ok: [], faltou: 0, aviso: 0 };
  try {
    for (let iv = 0; iv < vozes.length; iv++) {
      const voz = vozes[iv];
      if (so && so.voice_id !== voz.voice_id) continue;
      await vmEsperar();
      if (!simular) {
        const tts = vmFonte() === 'tts' || vmFonte() === 'gem', gm = vmFonte() === 'gem';
        status('vmSt', voz.files ? `Áudio ${iv + 1} de ${vozes.length} (${voz.name}): ${(S.fila.find(x => x.files === voz.files) || {}).transcrito ? 'já transcrito, montando' : 'tirando os silêncios e transcrevendo (agora que os vídeos do anterior estão prontos)'}…` : voz.matriz ? `Áudio ${iv + 1} de ${vozes.length} (${voz.name}): já transcrito.` : `Voz ${iv + 1} de ${vozes.length} (${voz.name}): ${gm ? 'lendo o roteiro no Gemini' : tts ? 'lendo o roteiro no ElevenLabs' : 'convertendo no Voice Changer'}…`); prog('vmPA', 0.05);
        let pr;
        try { pr = await vmPrepararVoz(voz, matriz, chaveMatriz); }
        catch (e) {
          if (VMS.cancelado || (e && ['sem_creditos', 'not_granted', 'needs_reauth', 'server_not_connected'].includes(e.code))) throw e;
          // esta voz não saiu (voz recusada, falha passageira): marca as variantes dela e segue para a próxima
          const txt = (voz.files ? 'o áudio não deu: ' : 'a voz não saiu: ') + (voz.gem ? gem.errorText(e) : el.errorText ? el.errorText(e) : (e && e.message || e));
          versoesDe(voz).forEach((perfil, j) => { const nome = nomeC(iv, j); let it = VMS.itens.find(x => x.nome === nome); if (!it) { it = { nome, perfil: `${perfil.rotulo} · ${voz.name}`, voice_id: voz.voice_id }; VMS.itens.push(it); } it.estado = 'erro'; it.txt = txt.slice(0, 160); });
          resumo.vozesFalharam = (resumo.vozesFalharam || 0) + 1; feitos += versoesDe(voz).length; vmRenderRes(); prog('vmPG', feitos / total);
          try { vmVoltar(matriz); } catch {}
          continue;
        }
        const pz = S.pausasTiradas && S.pausasTiradas.seg >= 0.05 ? ` · ${num(S.pausasTiradas.seg, 1)} s de silêncio tirados` : '';
        status('vmSt', voz.files || voz.matriz ? `Áudio ${voz.name}: ${pr.transcrito ? 'transcrito' : 'pronto'} (${num(pr.dur, 1)} s${pr.transcrito ? pz : ''}, ${pr.blocos} blocos de legenda). Gerando as variantes dele…` : `Voz ${voz.name}: ${pr.cache ? (tts ? 'já estava gerada' : 'já estava convertida') : (tts ? 'roteiro lido' : 'convertida')} (${num(pr.dur, 1)} s${pz}) · legenda encaixada${pr.fracas ? `, ${pr.fracas} blocos a conferir` : ''}.`);
      }
      const grupo = so ? todos.filter(c => c.voz === voz.voice_id) : [], outros = todos.filter(c => c.voz !== voz.voice_id);
      if (so && so.comp) grupo.push({ ...so.comp, nome: so.nome + ' (anterior)' }); // refazer = outra versão: evita a abertura e os trechos da anterior
      const perfis = versoesDe(voz);
      for (let j = 0; j < perfis.length; j++) {
        const perfil = perfis[j], nome = simular ? `Simulação ${String(j + 1).padStart(2, '0')}` : nomeC(iv, j);
        if (so && so.nome !== nome) continue;
        await vmEsperar();
        let it = VMS.itens.find(x => x.nome === nome);
        if (!it) { it = { nome, perfil: `${perfil.rotulo} · ${voz.name}`, voice_id: voz.voice_id, estado: 'fila', txt: 'na fila' }; VMS.itens.push(it); }
        vmRenderRes(); prog('vmPG', feitos / total);
        // retomada: já está na pasta → lê a composição para as próximas não repetirem e segue
        if (!simular && !so && await vmExiste(`${nome}.mp4`)) {
          const js = await vmLerJson(`${nome}.json`);
          if (js) { const comp = { nome, voz: voz.voice_id, trechos: (js.takes || []).filter(t => !t.faltou).map(t => ({ v: (S.videos.find(v => v.name === t.video) || {}).id, a: t.in, b: t.out, shot: t.shot })), abertura: js.abertura || [], hash: js.primeiroQuadro || null };
            grupo.push(comp); it.comp = comp; it.estado = 'ok'; it.txt = 'já estava na pasta'; VMS.saidos.set(nome, 'pasta'); feitos++; vmRenderRes(); continue; }
        }
        it.estado = 'fazendo'; it.txt = 'montando'; it.rev = null; it.revFalhou = ''; vmRenderRes();
        status('vmSt', `${nome}: montando a seleção (${perfil.nome})…`); prog('vmPA', 0.1);
        const musica = await vmAplicarPerfil(perfil, simular ? j : base[iv] + j, matriz);
        if (VMS.ultimoVisual) it.perfil = `${VMS.ultimoVisual}${musica ? ' · ♪ ' + musica.replace(/\.[a-z0-9]+$/i, '') : ''} · ${perfil.nome} · ${voz.name}`;
        let comp = await vmCompor(nome, grupo, outros); comp.voz = voz.voice_id;
        if (!simular) await vmIaAtual();
        if (!simular && VMS.revisar) { VMS.revTent++; comp = await vmRevisar(nome, comp, grupo, outros, it); }
        resumo.aberturas.add(comp.abertura.map(a => a.shot).join('|')); resumo.sobre.push(comp.conf.maiorSobreposicao); resumo.ok.push(comp.conf.ok); resumo.faltou += S.plan.filter(p => !p || p.faltou).length;
        if (simular) {
          it.estado = comp.conf.ok ? 'ok' : 'aviso'; it.comp = { ...comp, nome };
          it.txt = `${Math.round(100 * comp.conf.maiorSobreposicao)}% em comum no máximo · abre com ${comp.abertura.length} take${comp.abertura.length > 1 ? 's' : ''}${comp.conf.ok ? '' : ' · ' + vmProblema(comp.conf.problemas[0])}`;
          if (!comp.conf.ok) resumo.aviso++;
        } else {
          it.txt = 'gravando'; VMS.gravando = nome; vmRenderRes(); status('vmSt', `${nome}: gravando…`);
          await vmGravarVersao(it, voz, perfil, musica, comp, chaveMatriz);
          if (it.estado === 'aviso') resumo.aviso++;
        }
        grupo.push({ ...comp, nome }); feitos++; prog('vmPG', feitos / total); prog('vmPA', 1); vmRenderRes();
      }
      for (const c of grupo) if (!todos.includes(c)) todos.push(c);
    }
    const media = resumo.sobre.length ? resumo.sobre.reduce((a, b) => a + b, 0) / resumo.sobre.length : 0, maior = resumo.sobre.length ? Math.max(...resumo.sobre) : 0;
    if (simular) {
      // até onde dá: o número de vídeos seguidos, desde o primeiro, que ficaram dentro da meta
      let ate = 0; while (ate < resumo.ok.length && resumo.ok[ate]) ate++;
      VMS.medido = { porVoz: Math.max(1, ate), n: resumo.ok.length, meta: +$('vmMeta').value || 0.3, dur: S.narration.duration };
      vmMostrarMaterial(resumo.ok.length, resumo, media, maior);
    }
    const msg = simular ? `Conferência pronta: ${VMS.medido.porVoz} de ${resumo.ok.length} vídeos por voz dentro da meta, ${resumo.aberturas.size} aberturas diferentes.` : so ? `${so.nome} refeito.` : `${feitos - (resumo.vozesFalharam ? VMS.itens.filter(i => i.estado === 'erro').length : 0)} criativos prontos${VMS.pasta ? ` na pasta ${VMS.pasta.name}` : ''}. ${resumo.vozesFalharam ? `${resumo.vozesFalharam} voz(es) não saíram (veja a lista). ` : ''}${resumo.aviso ? `${resumo.aviso} com aviso (veja a lista).` : 'Todos passaram na conferência.'}${!simular && VMS.revTent ? ` ${quemRev()} revisou os takes de ${VMS.revOk} de ${VMS.revTent} criativos${VMS.revOk < VMS.revTent ? ' (os outros saíram com a seleção das regras; veja na lista)' : ''}.` : ''}`;
    status('vmSt', msg, !simular && VMS.revTent && VMS.revOk < VMS.revTent ? 'warn' : 'ok'); if (!simular) toast(msg, 'ok');
  } catch (e) {
    for (const i of VMS.itens) if (i.estado === 'fazendo' || i.estado === 'fila') { i.estado = i.estado === 'fazendo' ? 'erro' : 'fila'; i.txt = VMS.cancelado ? (i.estado === 'erro' ? 'interrompido' : 'não feito') : 'não feito'; }
    if (VMS.cancelado) status('vmSt', `Cancelado. ${feitos} criativo(s) ficaram prontos${VMS.pasta ? ' na pasta (dá para retomar: escolha a mesma pasta e clique em Gerar)' : ''}.`, 'warn');
    else { console.error(e); status('vmSt', 'Parei: ' + (e && e.code === 'sem_creditos' ? e.message : el.errorText ? el.errorText(e) : (e && e.message || e)), 'err'); }
  } finally {
    if (!simular && !so) { // a próxima leva ("mais criativos") evita as aberturas desta
      VMS.anteriores = [...antes, ...VMS.itens.filter(i => i.comp).map(i => ({ ...i.comp, voz: 'ant:' + i.comp.voz }))].slice(-48); VMS.antProd = nomeProduto();
    }
    VMS.rodando = false; $('vmPausa').hidden = true; $('vmParar').hidden = true;
    if (VMS.modoAntes) { const m = VMS.modoAntes; VMS.modoAntes = null; try { window.__estudioWeb.iaLocal.definirModo(m); await iaMudou(); } catch {} }
    try { vmVoltar(matriz); } catch (e) { console.warn('não voltei para a matriz', e); }
    vmTotal(); vmRenderRes();
    if (!simular && !so && [...VMS.saidos.values()].some(v => v instanceof Blob || v === 'pasta')) { $('vmZip').hidden = false; await vmBaixarZip(); } // o .zip final (mesmo se parou no meio: vai o que ficou pronto)
  }
}
function vmMostrarMaterial(n, resumo, media, maior) {
  const shots = S.videos.reduce((a, v) => a + v.shots.length, 0), dur = S.videos.reduce((a, v) => a + (v.duration || 0), 0);
  const nv = Math.max(1, vmFontes().length), precisa = n * nv * S.narration.duration;
  const linhas = [
    `${S.videos.length} vídeos crus, ${shots} takes, ${num(dur / 60, 1)} min de imagem.`,
    `<b>Até ${VMS.medido.porVoz} vídeo${VMS.medido.porVoz > 1 ? 's' : ''} por voz ficam dentro da meta</b> de ${Math.round(100 * VMS.medido.meta)}% de trechos em comum (simulei ${n}).`,
    `Aberturas diferentes nos ${n} vídeos: ${resumo.aberturas.size}${resumo.aberturas.size < n ? ' <span class="ruim">(faltam takes bons para abrir)</span>' : ''}.`,
    `Trechos em comum entre versões da mesma voz: média ${Math.round(100 * media)}%, maior ${Math.round(100 * maior)}%${maior > (+$('vmMeta').value || 0.3) ? ' <span class="ruim">(acima da meta: há pouca imagem para tantas versões)</span>' : ''}.`,
    resumo.faltou ? `<span class="ruim">${resumo.faltou} take(s) ficaram sem imagem em alguma versão.</span>` : 'Nenhum take ficou sem imagem.',
    `Para ${n * nv} criativos sem repetir trecho seriam precisos ~${num(precisa / 60, 1)} min de imagem; há ${num(dur / 60, 1)} min. ${precisa > dur ? 'Os trechos vão se repetir entre vozes diferentes (dentro de cada voz, o limite acima vale).' : 'Dá para não repetir.'}`,
    vmFonte() === 'gem' ? `${VMS.gemSel.size} voz(es) do Gemini lendo o roteiro (cobrado na sua chave do Google).` : VMS.escolhidas.size ? (vmFonte() === 'tts' ? `${VMS.escolhidas.size} voz(es) lendo o roteiro (~${(VMS.escolhidas.size * vmRoteiroTexto().length).toLocaleString('pt-BR')} créditos).` : `${VMS.escolhidas.size} ${VMS.escolhidas.size > 1 ? 'conversões' : 'conversão'} no Voice Changer (~${(VMS.escolhidas.size * VM.creditosDaVoz(S.narration.duration)).toLocaleString('pt-BR')} créditos).`) : 'Marque as vozes para ver os créditos.',
  ];
  $('vmConf').innerHTML = `<b>Conferência do material</b><ul>${linhas.map(l => `<li>${l}</li>`).join('')}</ul>`; $('vmConf').hidden = false;
}
$('vmSimular').addEventListener('click', () => vmRodar({ simular: true }).catch(vmFalhou));
// erro antes de começar não some calado: aparece na linha de status
const vmFalhou = (e) => { VMS.rodando = false; try { vmTotal(); } catch {} status('vmSt', 'Não consegui começar: ' + (el.errorText ? el.errorText(e) : (e && e.message) || e), 'err'); console.error('variações', e); };
$('vmIr').addEventListener('click', () => vmRodar().catch(vmFalhou));
// ---------- Exportar: "Pronto para gerar" ----------
// Depois de enviar os áudios e os vídeos brutos, tudo roda sozinho (transcrição, takes, descrição do Claude, encaixe)
// e a tela vem para cá: o que vai ser gerado, em números conferíveis, e um botão só.
function renderPronto() {
  const box = $('prontoBox'); if (!box) return;
  const montavel = !!(S.narration && S.blocks.length && S.videos.length && S.videos.every(v => v.shots && v.shots.length));
  const pronto = !!(S.narration && (S.plan.length || montavel));
  box.hidden = !pronto && !VMS.rodando && !VMS.itens?.length;
  if (box.hidden) return;
  const F = vmFontes(), N = F.reduce((a, v) => a + vmQtdDe(v.voice_id), 0), arq = vmFonte() === 'arq';
  const nAud = arq ? vmArqs().length : F.length, levaN = 1 + S.fila.length;
  const prep = S.fila.length ? [fotoValida(S.fotoC1) || (S.versao === 'C1' && S.plan.length), ...S.fila.map(it => fotoValida(it.foto))].filter(Boolean).length : (S.plan.length ? 1 : 0);
  const shots = S.videos.filter(v => v.pool !== 'brinde').flatMap(v => v.shots || []), nCl = shots.filter(x => x.claude).length, nVis = shots.filter(x => x.vis && !x.claude).length;
  const nVids = S.videos.filter(v => v.pool !== 'brinde').length, nVisu = vmVisuaisDoPublico().length, travaVis = VMS.travas.has('legenda') && VMS.travas.has('paleta');
  const ok = (b) => `<span class="pb-i ${b === true ? 'ok' : b === false ? 'av' : ''}" aria-hidden="true">${b === true ? '✓' : b === false ? '!' : '•'}</span>`;
  $('pbTit').textContent = VMS.rodando ? 'Gerando os vídeos' : $('vmZip').hidden ? 'Pronto para gerar' : 'Vídeos prontos';
  $('pbResumo').textContent = !N ? 'Escolha quantos vídeos gerar em "Mudar a quantidade e os ajustes".' : arq && nAud > 1 && vmModoQtd() === 'total' ? $('vmModoNota').textContent
    : `${N} vídeo${N > 1 ? 's' : ''}${arq ? (nAud > 1 ? ` · ${nAud} áudios` : ' com a voz do áudio enviado') : ` · ${F.length} voz${F.length > 1 ? 'es' : ''} do ${vmFonte() === 'gem' ? 'Gemini' : 'ElevenLabs'}`}.`;
  // só o que importa: o material está pronto? quem analisa? tem música? (o resto fica em "Ajustes")
  const procTx = tratarTexto() && textosPend.size > 0;
  const iaNome = vmQuemRevisa() === 'Ollama' ? 'O Ollama (IA do seu computador)' : iaGerar() === 'claude' && modoIA() === 'claude' ? 'Claude' : iaGerar() === 'claude' ? 'Claude (só na geração)' : 'IA grátis';
  const linhas = [
    arq ? (levaN > 1 ? `${ok(prep >= 1 ? true : null)} ${prep >= 1 ? `C1 pronto · ${levaN > 2 ? `os outros ${levaN - 1} áudios são transcritos na vez deles` : 'o outro áudio é transcrito na vez dele'}, um por um` : 'Preparando o C1…'}` : `${ok(prep >= 1)} ${prep ? 'Áudio pronto' : 'Preparando o áudio…'}`) : `${ok(true)} ${F.length} voz${F.length > 1 ? 'es' : ''} do ${vmFonte() === 'gem' ? 'Gemini' : 'ElevenLabs'}${vmVozNova() ? ', geradas de novo nesta leva' : ''}`,
    `${ok(shots.length ? (procTx ? null : true) : false)} ${nVids} vídeo${nVids > 1 ? 's' : ''} brutos · ${shots.length} takes${procTx ? ' · procurando legendas escritas nos vídeos…' : ''}`,
    `${ok(vmRevisa() ? true : revLigado() ? false : null)} ${vmRevisa() ? `${iaNome} confere os takes de cada vídeo` : revLigado() ? 'Sem IA agora: os vídeos saem pela seleção das regras' : 'Revisão por IA desligada'}`,
    VMS.travas.has('musica') || musicasDoPublico().length ? `${ok(true)} ${VMS.travas.has('musica') ? 'Música travada na do criativo' : `${musicasDoPublico().length} música${musicasDoPublico().length > 1 ? 's' : ''} do ${pubMusica(S.publico)}`}` : `${ok(false)} <span>Sem música do ${pubMusica(S.publico)}. <label for="vmMus" class="btn ghost sm lnk">Guardar músicas</label></span>`,
  ];
  $('pbChecks').innerHTML = linhas.map(l => `<li>${l}</li>`).join('');
  $('pbGerar').textContent = VMS.rodando ? 'Gerando…' : N ? `Gerar os ${N} vídeo${N > 1 ? 's' : ''}` : 'Gerar os vídeos';
  $('pbGerar').disabled = $('vmIr').disabled;
  $('pbZip').hidden = $('vmZip').hidden || VMS.rodando;
  $('pbProg').hidden = !VMS.rodando && !$('vmSt').textContent;
  $('pbCtl').hidden = !VMS.rodando; $('pbGerar').hidden = !!VMS.rodando; $('pbPausa').textContent = VMS.pausado ? 'Continuar' : 'Pausar';
  const tot = vmModoQtd() === 'total', q = $(tot ? 'vmTotN' : 'vmN');
  if (document.activeElement !== $('pbQtd')) { $('pbQtd').value = q.value; $('pbQtd').max = q.max || 300; }
  $('pbQtd').previousElementSibling.textContent = tot ? 'Vídeos' : 'Vídeos por voz'; $('pbQtd').disabled = !!VMS.rodando;
  iaGerarUi(); // v97: dá para trocar com a leva andando (vmTrocarIa)
}
$('pbQtd').addEventListener('input', () => { const q = $(vmModoQtd() === 'total' ? 'vmTotN' : 'vmN'); q.value = $('pbQtd').value; q.dispatchEvent(new Event('input')); q.dispatchEvent(new Event('change')); });
$('pbPausa').addEventListener('click', () => { $('vmPausa').click(); setTimeout(renderPronto, 30); });
$('pbParar').addEventListener('click', () => $('vmParar').click());
$('pbGerar').addEventListener('click', () => { $('pbProg').hidden = false; vmRodar().catch(vmFalhou).finally(() => renderPronto()); setTimeout(renderPronto, 50); });
$('pbZip').addEventListener('click', () => $('vmZip').click());
$('pbAjustes').addEventListener('click', () => { $('dbAjustes').open = true; const c = $('dbAjustes'); c.scrollIntoView({ behavior: 'smooth', block: 'start' }); const f = c.querySelector('button:not([disabled]), input, select'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 400); });
// tudo pronto depois do envio: vem para a Exportação uma vez por leva (áudios + vídeos)
function autoExportar() {
  if (pipeRunning || S.prontos.length) return; try { if (VMS.rodando) return; } catch {}
  if (PASSOS && PASSOS.simples()) { // espera a pessoa passar pelos brindes; aí começa sozinho
    try { if (!VMS.fonteManual) segSet('vmFonte', vmFontePadrao()); VMS.arqOff.clear(); vmFonteUi(); vmRenderArqs(); vmRenderQtd(); vmTotal(); } catch {}
    if (PASSOS.liberado()) PASSOS.pronto(); return;
  }
  const base = baseDaLeva(), ch = base + '#' + vidSig(); if (S.autoFeito === ch) return;
  if (brDispensa === '*') brDispensa = base; // disse "Não" antes de enviar o áudio
  if ($('pbAuto').checked && brDispensa !== base && brindesPendentes().length) { if (!brEspera) { brEspera = true; go('sb', true); ui.anunciar && ui.anunciar('Sua narração cita brindes. Mande os vídeos deles antes de gerar.'); } brindeTela(); return; }
  const soPublico = (S.autoBase === base && S.autoFeito) || Date.now() - (S.publicoMudouEm || 0) < 120e3; S.autoFeito = ch; S.autoBase = base;
  try { if (!VMS.fonteManual) segSet('vmFonte', vmFontePadrao()); VMS.arqOff.clear(); vmFonteUi(); vmRenderArqs(); vmRenderQtd(); vmTotal(); } catch {}
  // só o público (ou os vídeos) mudou depois de pronto: refaz em silêncio, sem tirar a pessoa da tela em que está
  if (soPublico && curStep !== 's6') { toast(`Encaixe refeito para o público ${S.publico === 'H' ? 'masculino' : 'feminino'}. A Exportação continua pronta.`, 'ok'); return; }
  go('s6', true); setTimeout(() => { $('prontoBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('pbGerar').focus({ preventScroll: true }); }, 300);
  const N = vmFontes().reduce((a, v) => a + vmQtdDe(v.voice_id), 0);
  if ($('pbAuto').checked) { toast(`Tudo pronto. Os ${N} vídeos começam a sair sozinhos, áudio por áudio (C1, C2…).`, 'ok'); gerarSozinho(); }
  else toast(`Tudo pronto. Confira e clique em "Gerar os ${N} vídeos".`, 'ok');
  ui.anunciar && ui.anunciar('Tudo pronto para gerar os vídeos.');
}

$('vmPorque').addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (b) go(b.dataset.ir); });
$('vmPausa').addEventListener('click', () => { VMS.pausado = !VMS.pausado; $('vmPausa').textContent = VMS.pausado ? 'Continuar' : 'Pausar'; $('vmPausa').setAttribute('aria-pressed', VMS.pausado ? 'true' : 'false'); if (VMS.pausado) status('vmSt', 'Pausado: termino o vídeo atual e paro.', ''); });
$('vmParar').addEventListener('click', () => { VMS.cancelado = true; VMS.pausado = false; if (abort) abort.abort(); if (VMS.abRev) VMS.abRev.abort(); });
$('vmRes').addEventListener('click', e => { const b = e.target.closest('[data-refaz]'); if (!b || VMS.rodando) return; const it = VMS.itens.find(x => x.nome === b.dataset.refaz); if (!it || /^Simulação/.test(it.nome)) return; vmRodar({ so: it }).catch(() => {}); });
document.addEventListener('etapas', () => { vmTotal(); try { vmFonteUi(); } catch {} });
vmCarregarMusicas(); vmTotal(); vmFonteUi();
window.__vm = { VMS, rodar: vmRodar, renderProntos, revisar: revisarTakesClaude }; // ajuda a testar

// ---------- v77: casca mais enxuta ----------
// Inspetor em gaveta: com tela estreita (ou nas etapas em que ele só resume), o palco fica com a largura toda
// e os detalhes abrem pelo botão "Detalhes". Na Seleção e na Sincronia ele continua ao lado a partir de 1280 px.
const COM_INSP = new Set(['s1', 's2', 's3', 's4', 's5', 's6']);
function gavetaUi() {
  const v = document.body.dataset.view, w = innerWidth;
  const gav = COM_INSP.has(v) && (w < 1280 || (w < 1600 && !['s4', 's5'].includes(v)));
  document.body.classList.toggle('gaveta', gav);
  if (!gav) fecharDetalhes();
}
function abrirDetalhes() { if (!document.body.classList.contains('gaveta')) return; document.body.classList.add('insp-aberto'); $('btnDetalhes').setAttribute('aria-expanded', 'true'); setTimeout(() => { try { $('inspFecha').focus({ preventScroll: true }); } catch {} }, 30); }
function fecharDetalhes(volta) { const ab = document.body.classList.contains('insp-aberto'); document.body.classList.remove('insp-aberto'); $('btnDetalhes').setAttribute('aria-expanded', 'false'); if (ab && volta) try { $('btnDetalhes').focus(); } catch {} }
$('btnDetalhes').addEventListener('click', () => { document.body.classList.contains('insp-aberto') ? fecharDetalhes(true) : abrirDetalhes(); });
$('inspFecha').addEventListener('click', () => fecharDetalhes(true));
$('inspVeu').addEventListener('click', () => fecharDetalhes(true));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('insp-aberto')) { e.stopPropagation(); fecharDetalhes(true); } }, true);
addEventListener('resize', () => { clearTimeout(gavetaUi.t); gavetaUi.t = setTimeout(gavetaUi, 120); });
new MutationObserver(() => { gavetaUi(); fecharDetalhes(); recolherTextos(); }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
// escolher um take com o clique (Seleção/Sincronia) abre os detalhes dele quando estão na gaveta
document.addEventListener('click', e => {
  if (!document.body.classList.contains('gaveta') || !['s4', 's5'].includes(curStep)) return;
  if (e.target.closest('#selBoard .slot, #tblPlan tr[data-row], #s5 [data-k]')) setTimeout(abrirDetalhes, 0);
});
gavetaUi();

// Textos longos (notas e explicações) mostram 2 linhas e um "mais"; só os que têm texto corrido, sem controles dentro.
const SEL_TXT = 'main .panel p.note, main .panel p.mute, main .panel .card > p.sm, .insp p.note, .insp p.mute';
function recolherTextos() {
  for (const el of document.querySelectorAll(SEL_TXT)) {
    if (el.closest('.sh, .pronto, .gate, #pipe, .hm-hero, dialog') || el.querySelector('button, input, select, textarea, label, ol, ul, a.btn')) continue;
    if (!el.classList.contains('recolhe')) {
      if ((el.textContent || '').trim().length < 150) continue;
      el.classList.add('recolhe');
      { const cs = getComputedStyle(el); if (parseFloat(cs.paddingBottom) > 0 && parseFloat(cs.borderBottomWidth) === 0) { el.style.setProperty('--pb', cs.paddingBottom); el.classList.add('pb'); } } // a 3ª linha não aparece no respiro de baixo
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mais'; b.textContent = 'mais';
      b.addEventListener('click', () => { const solto = el.classList.toggle('solto'); b.textContent = solto ? 'menos' : 'mais'; });
      el.after(b); el._mais = b;
      new MutationObserver(() => requestAnimationFrame(() => medirTexto(el))).observe(el, { childList: true, characterData: true, subtree: true });
    }
    medirTexto(el);
  }
}
function medirTexto(el) {
  const b = el._mais; if (!b) return;
  if (el.classList.contains('solto')) { b.hidden = false; return; }
  b.hidden = !(el.offsetParent && el.scrollHeight > el.clientHeight + 2);
}
requestAnimationFrame(recolherTextos);
addEventListener('resize', () => { clearTimeout(recolherTextos.t); recolherTextos.t = setTimeout(recolherTextos, 200); });

// Cartão "preparando": uma linha com o andamento; os cartões de cada áudio só com "Detalhes".
{
  const tit = $('pipeTit'), linha = tit.parentElement, acoes = document.createElement('div');
  acoes.className = 'pipe-acoes'; linha.appendChild(acoes);
  const ver = document.createElement('button'); ver.type = 'button'; ver.className = 'btn sm ghost'; ver.id = 'pipeVer'; ver.textContent = 'Detalhes'; ver.setAttribute('aria-expanded', 'false');
  acoes.appendChild(ver); acoes.appendChild($('pipeCancel'));
  ver.addEventListener('click', () => { const ab = $('pipe').classList.toggle('aberto'); ver.textContent = ab ? 'Recolher' : 'Detalhes'; ver.setAttribute('aria-expanded', String(ab)); });
  new MutationObserver(() => { const t = $('stPipe').textContent || '', ok = $('stPipe').classList.contains('ok') || /^Os \d+ áudios estão transcritos/.test(t); $('pipe').classList.toggle('pronto', ok && $('pipeCancel').textContent !== 'Parar'); })
    .observe($('pipe'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
}

// Doca de cada etapa: ← anterior · como está esta etapa · próxima →
function docaStatus() {
  for (const sec of document.querySelectorAll('main > section.panel')) {
    const sf = sec.querySelector(':scope > .sf'); if (!sf) continue;
    let st = sf.querySelector('.sf-st');
    if (!st) { st = document.createElement('span'); st.className = 'sf-st'; st.setAttribute('aria-hidden', 'true'); const nx = sf.querySelector('[data-next]'); if (nx) sf.insertBefore(st, nx); else sf.appendChild(st); }
    const b = document.querySelector(`.step[data-s=${sec.id}]`); if (!b) { st.textContent = ''; continue; }
    st.textContent = (b.querySelector('.sum') || {}).textContent || '';
    st.classList.toggle('av', b.dataset.state === 'warn' || b.dataset.state === 'err' || b.dataset.locked === 'true');
  }
}
document.addEventListener('etapas', docaStatus); docaStatus();

// ---------- v78: versões anteriores da seleção e da legenda ----------
// Cada criativo (C1, C2…) guarda as últimas versões da seleção dos takes e da legenda: a automática, a revisada
// pela IA, cada troca à mão, a legenda gerada, o SRT importado… "Restaurar a anterior" volta um passo; a setinha
// mostra a lista para escolher qualquer uma. Ficam enquanto a página está aberta.
const VERS = new Map(), VERS_MAX = 12;
const vers = { t: { sel: 0, leg: 0 }, motivo: { sel: '', leg: '' }, restaurando: false };
const chaveVers = () => { try { return S.narration ? chaveNarr(S.narration) : ''; } catch { return ''; } };
function versDe(tipo) {
  const ch = chaveVers(); if (!ch) return null;
  if (!VERS.has(ch)) VERS.set(ch, { sel: { lista: [], atual: -1 }, leg: { lista: [], atual: -1 } });
  return VERS.get(ch)[tipo];
}
const fotoSel = () => JSON.stringify({ slots: S.slots, plan: S.plan, ritmo: $('ritmo').value, selK: S.selK, blocks: S.blocks });
const fotoLeg = () => JSON.stringify({ blocks: S.blocks, words: S.words, transcript: S.transcript, transcriptFix: S.transcriptFix, legSrc: S.legSrc, blocksManual: S.blocksManual });
const sigBlocos = (bl) => JSON.stringify((bl || []).map(b => [b.text, +(+b.start).toFixed(3), +(+b.end).toFixed(3)]));
function motivoSel(msg) {
  const m = String(msg || '');
  if (/revisou|Seleção com o|com o Claude|IA/.test(m)) return 'Revisada pela IA';
  if (/^Seleção pelas regras|regras sobre/.test(m)) return 'Seleção automática';
  const t = m.match(/^Take (\d+)/); if (t) return `Troca à mão no take ${t[1]}`;
  if (/reaproveitados/.test(m)) return 'Takes reaproveitados de outra versão';
  if (/Brinde/.test(m)) return 'Brinde encaixado';
  if (/Cortes recolocados/.test(m)) return 'Cortes ajustados à fala';
  return m ? m.replace(/\s+/g, ' ').slice(0, 60) : 'Ajuste na seleção';
}
function marcarVersao(tipo, motivo) {
  if (vers.restaurando) return; try { if (VMS.rodando) return; } catch {}
  const m = tipo === 'sel' ? motivoSel(motivo) : motivo;
  if (!vers.motivo[tipo] || !/editada|Ajuste/.test(m)) vers.motivo[tipo] = m; // o motivo mais específico vence
  clearTimeout(vers.t[tipo]); vers.t[tipo] = setTimeout(() => gravarVersao(tipo), 700);
}
function gravarVersao(tipo, motivo) {
  if (vers.restaurando) return; try { if (VMS.rodando) return; } catch {}
  if (tipo === 'sel' ? !S.plan.some(p => p && !p.faltou) : !S.blocks.length) return;
  const V = versDe(tipo); if (!V) return;
  const mot = motivo || vers.motivo[tipo] || (tipo === 'sel' ? 'Ajuste na seleção' : 'Legenda ajustada'); vers.motivo[tipo] = '';
  const snap = tipo === 'sel' ? fotoSel() : fotoLeg(), sig = tipo === 'sel' ? snap : sigBlocos(S.blocks); // a legenda conta pelo texto e tempos dos blocos
  const ig = V.lista.findIndex(x => x.sig === sig);
  if (ig >= 0) { V.atual = ig; versUi(); return; } // igual a uma que já existe (desfez ou voltou): só marca qual é a atual
  V.lista.push({ quando: Date.now(), motivo: mot, snap, sig, n: tipo === 'sel' ? S.plan.filter(p => p && !p.faltou).length : S.blocks.length });
  if (V.lista.length > VERS_MAX) V.lista.shift();
  V.atual = V.lista.length - 1; versUi();
}
const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
async function restaurarVersao(tipo, i) {
  const V = versDe(tipo); if (!V || !V.lista[i] || i === V.atual) return;
  const it = V.lista[i], o = JSON.parse(it.snap);
  vers.restaurando = true;
  try {
    hist.marcar(tipo === 'sel' ? 'restaurar a seleção anterior' : 'restaurar a legenda anterior');
    if (tipo === 'sel') {
      const legMudou = sigBlocos(o.blocks) !== sigBlocos(S.blocks);
      S.slots = o.slots; S.plan = o.plan; $('ritmo').value = o.ritmo; S.selK = o.selK;
      if (legMudou && o.blocks) { S.blocks = o.blocks; legendaMudou(false); }
      V.atual = i;
      afterPlan(`Voltei a seleção das ${hora(it.quando)} (${it.motivo.toLowerCase()}).${legMudou ? ' A legenda daquela versão voltou junto.' : ''}`);
      toast(`Seleção das ${hora(it.quando)} restaurada.`, 'ok');
    } else {
      S.blocks = o.blocks; S.words = o.words; S.transcript = o.transcript || ''; S.transcriptFix = o.transcriptFix || ''; S.legSrc = o.legSrc; S.blocksManual = !!o.blocksManual;
      V.atual = i; fitCache = null; legendaMudou(true); refreshButtons(); stepState('s2', 'done');
      // a seleção dos takes depende dos blocos: volta a versão da seleção feita para esta legenda, ou refaz sozinha
      if (S.plan.length || S.slots.length) {
        const VS = versDe('sel'), alvo = sigBlocos(S.blocks);
        let j = -1; if (VS) for (let k = VS.lista.length - 1; k >= 0; k--) if (sigBlocos(JSON.parse(VS.lista[k].snap).blocks) === alvo) { j = k; break; }
        if (j >= 0) { const os = JSON.parse(VS.lista[j].snap); S.slots = os.slots; S.plan = os.plan; $('ritmo').value = os.ritmo; S.selK = os.selK; VS.atual = j; afterPlan('A seleção feita para esta legenda voltou junto.'); toast(`Legenda das ${hora(it.quando)} restaurada, com a seleção dos takes dela.`, 'ok'); }
        else {
          S.slots = []; S.plan = []; S.sync = []; stepState('s4'); stepState('s5'); stepState('s6'); renderBoard();
          toast(`Legenda das ${hora(it.quando)} restaurada. Refazendo a seleção dos takes para ela…`, 'ok');
          vers.restaurando = false; planBest().catch(e => console.warn('seleção depois de restaurar a legenda', e));
        }
      } else toast(`Legenda das ${hora(it.quando)} restaurada.`, 'ok');
    }
    save();
  } finally { setTimeout(() => { vers.restaurando = false; versUi(); }, 800); }
}
function versUi() {
  for (const box of document.querySelectorAll('.vers[data-vers]')) {
    const tipo = box.dataset.vers, V = versDe(tipo), ant = box.querySelector('[data-vers-ant]'), lst = box.querySelector('[data-vers-lista]');
    const n = V ? V.lista.length : 0, pode = !!V && V.atual > 0;
    ant.disabled = !pode; lst.disabled = n < 2;
    ant.title = pode ? `Voltar para: ${V.lista[V.atual - 1].motivo}, às ${hora(V.lista[V.atual - 1].quando)}` : (tipo === 'sel' ? 'Ainda não há uma seleção anterior deste criativo' : 'Ainda não há uma legenda anterior deste criativo');
  }
}
function versMenu(box) {
  const tipo = box.dataset.vers, V = versDe(tipo), menu = box.querySelector('.vers-menu'), lst = box.querySelector('[data-vers-lista]');
  if (!V) return;
  const nome = tipo === 'sel' ? 'takes' : 'blocos';
  menu.innerHTML = `<p>${tipo === 'sel' ? 'Versões da seleção' : 'Versões da legenda'} deste criativo, da mais nova para a mais antiga</p>` +
    V.lista.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => `<button type="button" role="menuitem" data-i="${i}"${i === V.atual ? ' aria-current="true"' : ''}><b>${hora(x.quando)}</b><span>${esc(x.motivo)}${i === V.atual ? ' (atual)' : ''}</span><small>${x.n} ${nome}</small></button>`).join('');
  menu.hidden = false; lst.setAttribute('aria-expanded', 'true');
  const b = menu.querySelector('[aria-current=true]') || menu.querySelector('button'); if (b) b.focus();
}
function fecharVersMenus() { document.querySelectorAll('.vers-menu').forEach(m => { if (!m.hidden) { m.hidden = true; m.parentElement.querySelector('[data-vers-lista]').setAttribute('aria-expanded', 'false'); } }); }
document.addEventListener('click', e => {
  const box = e.target.closest('.vers[data-vers]');
  if (!box) { fecharVersMenus(); return; }
  const tipo = box.dataset.vers;
  if (e.target.closest('[data-vers-ant]')) { const V = versDe(tipo); fecharVersMenus(); if (V && V.atual > 0) restaurarVersao(tipo, V.atual - 1); return; }
  if (e.target.closest('[data-vers-lista]')) { const m = box.querySelector('.vers-menu'); if (m.hidden) { fecharVersMenus(); versMenu(box); } else fecharVersMenus(); return; }
  const it = e.target.closest('.vers-menu [data-i]'); if (it) { fecharVersMenus(); restaurarVersao(tipo, +it.dataset.i); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.vers-menu:not([hidden])')) { fecharVersMenus(); } });
// a 1ª versão de cada criativo (a que já existe quando ele abre) entra sozinha na lista
function versBase() {
  for (const tipo of ['leg', 'sel']) { const V = versDe(tipo); if (V && !V.lista.length && (tipo === 'sel' ? S.plan.some(p => p && !p.faltou) : S.blocks.length)) gravarVersao(tipo, tipo === 'sel' ? 'Seleção automática' : 'Legenda gerada da fala'); }
  versUi();
}
document.addEventListener('etapas', versBase);
versUi();

// ---------- v78: gerar sozinho quando tudo fica pronto ----------
const AUTO_K = 'estudio-auto-gerar';
try { if (localStorage.getItem('estudio-auto-v86') !== '1') { localStorage.setItem(AUTO_K, '1'); localStorage.setItem('estudio-auto-v86', '1'); } const v = localStorage.getItem(AUTO_K); if (v !== null) $('pbAuto').checked = v === '1'; } catch {}
$('pbAuto').addEventListener('change', () => { try { localStorage.setItem(AUTO_K, $('pbAuto').checked ? '1' : '0'); } catch {} if (!$('pbAuto').checked) pararContagem('Geração automática desligada: clique em "Gerar os vídeos" quando quiser.'); });
let contagem = null;
function pararContagem(msg) { if (contagem) { clearInterval(contagem); contagem = null; } $('pbAutoSt').hidden = !msg; $('pbAutoSt').textContent = msg || ''; }
function gerarSozinho() {
  if (!$('pbAuto').checked || contagem) return; try { if (VMS.rodando) return; } catch {}
  let s = 3; const tick = () => { // v86: 3 s (o pedido é que siga sozinho até o fim)
    if (VMS.rodando) { pararContagem(''); return; }
    if (s <= 0) { pararContagem(''); vmRodar().catch(e => console.warn('gerar sozinho', e)); return; }
    $('pbAutoSt').hidden = false; $('pbAutoSt').innerHTML = `Começando a gerar em ${s} s… <button type="button" class="btn sm ghost" id="pbAutoNao">Agora não</button>`; s--;
  };
  tick(); contagem = setInterval(tick, 1000);
}
$('pbAutoSt').addEventListener('click', e => { if (e.target.closest('#pbAutoNao')) pararContagem('Tudo bem: clique em "Gerar os vídeos" quando quiser.'); });
window.__vers = { versDe, restaurar: restaurarVersao, rejeitar, legendaMudou }; // ajuda a testar

// ---------- v78: registro de travadas ----------
// Se a página ficar parada (2 s ou mais sem responder), fica anotado em que fase estava. Em "Como usar" aparece
// o registro, com um botão para copiar e mandar: assim dá para achar a causa no computador de quem usa.
const TRAV_K = 'estudio-travadas';
const travadas = () => { try { return JSON.parse(localStorage.getItem(TRAV_K) || '[]'); } catch { return []; } };
function faseAgora() {
  const t = ['vmSt', 'stPipe', 'stVid', 'stAlign', 'stNarr2', 'pbSt'].map(i => { const e = $(i); return e && e.textContent.trim() ? e.textContent.trim().slice(0, 110) : ''; }).find(Boolean) || '';
  let g = ''; try { g = VMS.rodando ? 'gerando' : S.levaRodando ? 'preparando a leva' : ''; } catch {}
  return `${curStep}${g ? ' · ' + g : ''}${t ? ' · ' + t : ''}`;
}
let travUlt = 0;
function registrarTravada(ms, origem) {
  const agora = Date.now(); if (agora - travUlt < 1500) return; travUlt = agora;
  const L = travadas(); L.push({ quando: new Date().toISOString().slice(0, 19), s: +(ms / 1000).toFixed(1), origem, fase: faseAgora(), mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '' });
  try { localStorage.setItem(TRAV_K, JSON.stringify(L.slice(-25))); } catch {}
  if (ms >= 5000) toast(`A página ficou parada ${num(ms / 1000, 0)} s (${faseAgora().split(' · ').slice(1, 2).join('') || 'nesta etapa'}). Registrei em "Como usar" para corrigir.`, 'warn');
}
try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration >= 2000) registrarTravada(e.duration, 'tarefa longa'); }).observe({ type: 'longtask', buffered: false }); } catch {}
{ // relógio: pega também as paradas que o navegador não reporta como "tarefa longa" (coleta de memória, Safari)
  let ult = performance.now(), vis = document.visibilityState === 'visible';
  setInterval(() => { const t = performance.now(), d = t - ult - 1000; const v = document.visibilityState === 'visible'; if (d >= 3000 && v && vis) registrarTravada(d, 'relógio'); ult = t; vis = v; }, 1000);
}
function travUi() {
  const L = travadas(); $('modoLeve').checked = vez.modoLeve();
  if (vez.caiuEm) { $('caiuTxt').hidden = false; $('caiuTxt').textContent = `Da última vez, o computador ou o navegador parou durante: ${vez.caiuEm.etapa} (${new Date(vez.caiuEm.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}).`; }
  $('travLinha').hidden = !L.length && !vez.caiuEm; if (!L.length) { $('travTxt').textContent = ''; return; }
  const pior = L.reduce((a, x) => x.s > a.s ? x : a, L[0]);
  $('travTxt').textContent = `${L.length} parada${L.length > 1 ? 's' : ''} registrada${L.length > 1 ? 's' : ''} neste navegador; a maior foi de ${num(pior.s, 1)} s (${pior.fase}). Copie o registro e me mande para eu corrigir.`;
}
$('travCopiar').addEventListener('click', async () => { const txt = JSON.stringify({ versao: 'v105', navegador: navigator.userAgent, nucleos: navigator.hardwareConcurrency, memoria: navigator.deviceMemory, paradas: travadas(), queda: vez.caiuEm, caixaPreta: vez.caixaPreta() }, null, 1); try { await navigator.clipboard.writeText(txt); toast('Registro copiado.', 'ok'); } catch { toast('Não consegui copiar: selecione o texto e copie.', 'err'); } });
$('modoLeve').addEventListener('change', () => { vez.definirModoLeve($('modoLeve').checked); toast($('modoLeve').checked ? 'Modo leve ligado: mesmo resultado, com mais pausas entre uma conta e outra.' : 'Modo leve desligado.', 'ok'); });
if (vez.caiuEm) setTimeout(() => toast(`Da última vez o computador parou durante: ${vez.caiuEm.etapa}. Liguei o modo leve: mesmo resultado, com mais pausas. O que já foi lido não é lido de novo.`, 'warn'), 1500);
$('travLimpar').addEventListener('click', () => { try { localStorage.removeItem(TRAV_K); } catch {} travUi(); });
new MutationObserver(() => { if ($('dlgAtalhos').open) travUi(); }).observe($('dlgAtalhos'), { attributes: true, attributeFilter: ['open'] });

// ---------- v81: C1, C2, C3… do mesmo produto como nos seus criativos ----------
// Nos criativos de referência, o C1 e o C2 usam o mesmo corpo de imagens (do "feita em…" até o fim), take por take;
// só o gancho (primeiros 5–8 s) muda de fala e de takes. Aqui: o trecho da fala que se repete do C1 ganha o mesmo
// take do C1 (continuando o mesmo trecho quando a fala do C1 foi cortada em dois); o gancho evita os takes dos
// ganchos anteriores; o que não se repete escolhe livre, podendo usar trechos do C1.
const GANCHO_S = 5;
const palavrasDe = (t) => String(t || '').split(/\s+/).map(w => stripAccents(w.toLowerCase()).replace(/[^a-z0-9]+/g, '')).filter(Boolean);
function casarFalas(slotsA, slotsB) { // para cada take de B, o take de A com a mesma fala (ou -1)
  const A = [], B = [];
  slotsA.forEach((sl, j) => palavrasDe(sl.fala).forEach(w => A.push({ w, j })));
  slotsB.forEach((sl, k) => palavrasDe(sl.fala).forEach(w => B.push({ w, k })));
  const n = A.length, m = B.length; if (!n || !m) return slotsB.map(() => -1);
  const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); // LCS palavra a palavra
  for (let i = n - 1; i >= 0; i--) for (let k = m - 1; k >= 0; k--) D[i][k] = A[i].w === B[k].w ? D[i + 1][k + 1] + 1 : Math.max(D[i + 1][k], D[i][k + 1]);
  const par = new Int32Array(m).fill(-1); let i = 0, k = 0;
  while (i < n && k < m) { if (A[i].w === B[k].w) { par[k] = i; i++; k++; } else if (D[i + 1][k] >= D[i][k + 1]) i++; else k++; }
  return slotsB.map((sl, kk) => {
    const idx = B.map((b, q) => b.k === kk ? q : -1).filter(q => q >= 0); if (!idx.length) return -1;
    const casadas = idx.filter(q => par[q] >= 0); if (casadas.length / idx.length < 0.7 || casadas.length < 2) return -1;
    const conta = {}; casadas.forEach(q => { const j = A[par[q]].j; conta[j] = (conta[j] || 0) + 1; });
    const [j, c] = Object.entries(conta).sort((a, b) => b[1] - a[1])[0]; return c / casadas.length >= 0.6 ? +j : -1;
  });
}
async function encaixarComoReferencia(foto, ganchos) {
  // 1) a seleção normal, com o gancho longe dos takes dos ganchos anteriores
  evitarTrechos(ganchos ? ganchos.porVideo : null, ganchos ? ganchos.shots : null); S.plan = []; S.slots = []; await planBest();
  if (S.plan.some(p => !p || p.faltou)) { evitarTrechos(null, null); S.plan = []; S.slots = []; await planBest(); }
  evitarTrechos(null, null);
  if (!foto || !foto.plan || !foto.slots || !S.slots.length) return 0;
  // 2) onde a fala se repete do C1 (fora do gancho), o mesmo take do C1
  const par = casarFalas(foto.slots, S.slots), L = {}, presos = []; let n = 0, ultJ = -1, fimAnt = null;
  S.slots.forEach((sl, k) => {
    const j = par[k]; if (j < 0 || sl.t0 < GANCHO_S - 0.05 || foto.slots[j].t0 < GANCHO_S - 0.05) { ultJ = -1; return; }
    const pp = foto.plan[j]; if (!pp || pp.faltou || pp.brinde) { ultJ = -1; return; }
    const sv = shotById(pp.shotId); if (!sv) { ultJ = -1; return; }
    let x = j === ultJ && fimAnt != null ? fimAnt : pp.in; // a mesma fala do C1 cortada em dois: continua o mesmo trecho
    x = Math.min(Math.max(x, sv.s.start), sv.s.end - sl.dur); if (x < sv.s.start - 1e-3) { ultJ = -1; return; }
    if (presos.some(q => q.v === sv.v.id && x < q.b - 0.02 && x + sl.dur > q.a + 0.02)) { ultJ = -1; return; } // nunca o mesmo trecho duas vezes no mesmo criativo
    L[k] = { shotId: sv.s.id, in: +x.toFixed(3), fonte: 'igual ao C1', motivo: `Mesma fala do C1: o mesmo take, como nos seus criativos (o C2 repete o corpo do C1, só o gancho muda).` };
    presos.push({ v: sv.v.id, a: x, b: x + sl.dur }); n++; ultJ = j; fimAnt = x + sl.dur;
  });
  // 3) o resto fica como a seleção escolheu, menos o que bate num trecho preso e o gancho que repetiu um take do
  // gancho de outro criativo (esses são escolhidos de novo, sem aqueles takes)
  const doGancho = new Set(ganchos ? ganchos.shots : []), excluir = {};
  let refaz = 0;
  S.plan.forEach((p, k) => {
    if (L[k] || !p || p.faltou) return;
    if (S.slots[k].t0 < GANCHO_S && doGancho.has(p.shotId)) { excluir[k] = [...doGancho]; refaz++; return; }
    if (presos.some(q => q.v === p.videoId && p.in < q.b - 0.02 && p.out > q.a + 0.02)) { refaz++; return; }
    L[k] = { shotId: p.shotId, in: p.in, fonte: p.fonte, motivo: p.motivo, travado: p.travado, confClaude: p.confClaude, motivoRegras: p.motivoRegras };
  });
  if (!n && !refaz) return 0;
  S.plan = planDet(S.slots, S.videos, { locked: L, excluir });
  afterPlan(`${S.versao}: ${n} takes iguais aos do C1 onde a fala se repete; o gancho e o resto com takes próprios.`);
  return n;
}

// ---------- v82: app do Mac ----------
// avisa o app quando o estúdio está trabalhando (transcrevendo, analisando, gerando): o Mac não põe o app para dormir
if (window.__estudioApp && window.__estudioApp.ocupado) {
  let antes = false;
  setInterval(() => {
    let agora = false; try { agora = !!(VMS.rodando || S.levaRodando || pipeRunning || alignBusy || anaBusy || descrevendo || gravandoAgora); } catch {}
    if (agora !== antes) { antes = agora; try { window.__estudioApp.ocupado(agora); } catch {} }
  }, 2000);
}

// ---------- v99: passo a passo ----------
// O que o js/passos.js precisa do estúdio. A lógica continua toda aqui; lá fica só a tela.
let statusSite = null; if (window.__estudioWeb) window.__estudioWeb.status.then(st => { statusSite = st || {}; etapasPassos(); }).catch(() => {});
function trabalhoAgora() { // uma linha com o que está acontecendo por trás
  const t = id => ($(id) && $(id).textContent || '').trim();
  if (genBusy) return t('stNarr'); if (brindeBusy) return t('stBrinde') || 'Lendo o vídeo do brinde…';
  if (anaBusy || descrevendo || visaoBusy) return t('stVid'); if (alignBusy) return t('stAlign') || 'Ouvindo a narração…';
  return '';
}
const tudoPronto = () => !!(S.narration && S.blocks.length && S.videos.some(v => v.pool !== 'brinde') && S.plan.length && !(alignBusy || anaBusy || descrevendo || visaoBusy || brindeBusy || genBusy || pipeRunning || S.levaRodando));
const largura = id => { const w = parseFloat($(id) && $(id).style.width); return isFinite(w) ? w / 100 : 0; };
function passosLigar() {
  if (PASSOS) return;
  const pedidos = () => vmFontes().reduce((a, v) => a + vmQtdDe(v.voice_id), 0) || Math.round(+$('vmTotN').value) || 16;
  const L = () => window.__estudioWeb && window.__estudioWeb.iaLocal;
  PASSOS = montarPassos({
    S, VMS, go, motor, definirMotor, agora: trabalhoAgora, pronto: tudoPronto, pedidos, total: pedidos,
    nVideos: () => vidFilesSel.length || S.videos.filter(v => v.pool !== 'brinde').length,
    temPc: () => !!L(), temAppMac: () => !!(window.__estudioApp && window.__estudioApp.ollama), temVoz: () => geminiOk || elevenOk || !!voxOnde,
    claudeTxt: () => semCreditos ? 'Sem créditos na última tentativa.' : statusSite && !statusSite.claude ? 'Ainda não está ligado neste site (falta a chave).' : '',
    pcTxt: async () => {
      const A = window.__estudioApp && window.__estudioApp.ollama;
      if (A) { let st = null; try { st = await A.estado(); } catch {} if (st) return st.fase === 'pronto' ? 'Pronta para usar.' : st.fase === 'baixando' ? `Baixando o modelo: ${st.pct || 0}% (só na 1ª vez).` : st.fase === 'erro' ? (st.msg || 'Não ligou.') : 'Ligando…'; }
      let m = ''; try { m = await L().modelo(true); } catch {}
      if (m) return `Ollama aberto (${m}).`; return (await temWebGPU()) ? 'Ollama não encontrado: uso a IA do navegador (baixa 2,2 GB na 1ª vez).' : 'Ollama não encontrado neste computador. Abra o Ollama e escolha de novo.';
    },
    gerandoVoz: () => genBusy, criarVoz: () => generateNarration(), abaAudio: () => setTab('up'),
    ouvindo: () => !!(S.narration && !S.blocks.length),
    ...BR,
    semBrindeSeVazio: (tem) => {
      const quer = !!(tem && (vidsBrinde().length || brindeBusy)); if (S.brinde.tem === quer) return;
      S.brinde.tem = quer; segSet('temBrinde', quer ? 'sim' : 'nao'); aplicarBrinde(); brindeUi(); save(); if (S.plan.length && !brindeBusy) replanejarPorBrinde(true);
    },
    seguir: () => { if (tudoPronto()) autoExportar(); else encaixarAuto(); },
    definirQtd: (n) => { if (!(n >= 1)) return; $('pbQtd').value = Math.min(300, Math.round(n)); $('pbQtd').dispatchEvent(new Event('input')); },
    musicaTxt: () => { const n = musicasDoPublico().length; return n ? `${n} música${n > 1 ? 's' : ''} do ${pubMusica(S.publico)}` : `Sem música do ${pubMusica(S.publico)}. <label for="vmMus">Guardar músicas</label>`; },
    preparo: () => { const sh = S.videos.filter(v => v.pool !== 'brinde').flatMap(v => v.shots || []), ok = sh.filter(x => x.claude || x.vis).length; return Math.min(0.98, (S.blocks.length ? 0.2 : alignBusy ? 0.08 : 0) + (anaBusy ? 0.25 * largura('pVid') : sh.length ? 0.25 : 0) + (sh.length && !anaBusy ? 0.45 * Math.max(ok / sh.length, descrevendo || visaoBusy ? largura('pVid') : 0) : 0) + (S.plan.length ? 0.1 : 0)); },
    fracao: () => largura('vmPG'), geracaoTxt: () => {
      if (VMS.rodando) return $('vmSt').textContent;
      const er = VMS.itens.filter(i => i.estado === 'erro'), av = VMS.itens.filter(i => i.estado === 'aviso' && /em comum/.test(i.txt || '')), sem = VMS.itens.find(i => i.revFalhou);
      if (er.length) return `${er[0].nome} não saiu (${er[0].txt}). Clique nele para refazer.`;
      if (/^(Parei|Não consegui)/.test($('vmSt').textContent)) return $('vmSt').textContent;
      if (sem) return `${MOTOR_NOME[motor()] || 'A IA'} não conferiu alguns vídeos (${sem.revFalhou}); neles valeu a lógica do estúdio.`;
      return av.length > VMS.itens.length / 2 ? 'Vários ficaram parecidos entre si: com mais vídeos crus, eles saem mais diferentes.' : '';
    }, nomeDe: (i) => `C${($('vmCont').checked && !$('vmContBox').hidden ? vmUltimoDe() : 0) + i + 1}`,
    gerar: () => { vmRodar().catch(vmFalhou).finally(() => { renderPronto(); etapasPassos(); }); }, pausar: () => $('vmPausa').click(), cancelar: () => $('vmParar').click(),
    refazer: (nome) => { const it = VMS.itens.find(x => x.nome === nome); if (it && !VMS.rodando) vmRodar({ so: it }).catch(() => {}); },
    recomecar: () => { try { history.replaceState(null, '', location.pathname + location.search); } catch {} location.reload(); },
  });
  // o passo a passo não tem as opções do modo completo: vale o padrão delas
  if (PASSOS.salvo === 'simples') { S.brinde = { tem: false, nome: '', itens: [], modo: 'auto', usar: null, frase: '' }; segSet('temBrinde', 'nao'); segSet('brindeOnde', 'auto'); $('brindeFrase').value = ''; brindeUi(); // os brindes são de cada produto: começam vazios
    setLegModo('transcrever'); for (const id of ['pedacos', 'cortarSil']) if ($(id).checked) { $(id).checked = false; $(id).dispatchEvent(new Event('change')); } $('autoTag').checked = true; }
  segInit('motor', v => { definirMotor(v).catch(() => {}); });
  PASSOS.inicio();
}
passosLigar();
window.__passos = () => PASSOS; // ajuda a testar
