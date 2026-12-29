// Linha do tempo multi-faixa da etapa Edição: tempo, legenda, takes, selos e voz, com cursor.
import { peaks } from './audio.js?v=103';
import { thumbAt } from './video.js?v=112';
import { valorPorMenos } from './mov.js?v=103';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);

export const STICKER_NAMES = { preco: 'Preço', desconto: 'Desconto', oferta: 'Oferta', pormenos: 'Por menos de', cta: 'Saiba Mais' };

export function stickerLabel(s, cfg) {
  if (s.k === 'preco') return `R$ ${cfg.preco}`;
  if (s.k === 'desconto') return `${cfg.desconto}% OFF`;
  if (s.k === 'oferta') return `${cfg.oferta.top} ${cfg.oferta.big}`.trim();
  if (s.k === 'pormenos') return `POR MENOS DE R$${valorPorMenos(cfg)}`;
  return `${cfg.ctaTop || 'CLIQUE EM'} ${cfg.ctaBig || 'SAIBA MAIS'}`;
}

export function renderTimeline(S, { pps, selected = -1, stickers = null, stl = null }) {
  const dur = S.narration ? S.narration.duration : 0;
  const inner = $('tlInner'), scroller = $('tlScroll');
  const width = Math.max(scroller.clientWidth || 600, Math.ceil(dur * pps) + 8);
  inner.style.width = width + 'px';
  const step = pps < 45 ? 2 : 1;
  const ticks = []; for (let t = 0; t <= dur + 1e-6; t += step) ticks.push(`<span style="left:${t * pps}px">${t}s</span>`);
  $('trRuler').innerHTML = ticks.join('');
  // palavras como o Whisper encaixou (vermelho = tempo duvidoso)
  const words = S.blocks.flatMap(b => b.words || []).filter(w => w && w.start != null);
  $('trWords').innerHTML = words.map(w => `<div class="wd${w.ok === false ? ' duv' : ''}" style="left:${w.start * pps}px;width:${Math.max(2, ((w.end ?? w.start) - w.start) * pps)}px" title="${esc(w.w)} · ${w.start.toFixed(2).replace('.', ',')} s">${esc(w.w)}</div>`).join('');
  // legenda editável: clicar seleciona; as pontas (alças) arrastam o começo e o fim do bloco
  $('trBlk').innerHTML = S.blocks.map((b, i) => `<div class="blk${i === S.selB ? ' sel' : ''}" data-b="${i}" style="left:${b.start * pps}px;width:${Math.max(2, (b.end - b.start) * pps - 2)}px" title="${esc(b.text)} · clique para corrigir">${i === S.selB ? '<i class="alca l" data-alca="ini" aria-hidden="true"></i>' : ''}${esc(b.text)}${i === S.selB ? '<i class="alca r" data-alca="fim" aria-hidden="true"></i>' : ''}</div>`).join('');
  const shot = id => { for (const v of S.videos) for (const s of v.shots) if (s.id === id) return { s, v }; return null; };
  $('trTk').innerHTML = S.slots.map((sl, k) => {
    const p = S.plan[k]; const sv = p && !p.faltou ? shot(p.shotId) : null;
    const img = sv ? thumbAt(sv.v, p.in + sl.dur / 2) : '';
    const lbl = `Take ${k + 1}, ${sl.t0.toFixed(2).replace('.', ',')} a ${sl.t1.toFixed(2).replace('.', ',')} segundos: ${sl.fala}${sv ? (p.preenchido ? ' (repete imagem: faltou vídeo novo)' : '') : ' (sem vídeo)'}`;
    const cls = !sv ? ' miss' : p.brinde ? ' brinde' : p.fonte === 'manual' ? ' man' : p.preenchido ? ' rep' : (p.conf != null && p.conf < 50 ? ' low' : '');
    const sy = S.sync && S.sync[k];
    const syl = sy ? ` Corte ${sy.st === 'ok' ? 'no tempo' : sy.st === 'wa' ? 'até 3 quadros fora' : 'fora do tempo'}, desvio ${Math.round(sy.d * 1000)} ms.` : '';
    // arrastar o bloco para outro bloco troca os dois takes de lugar; no selecionado, a alça ↔ desliza o trecho
    // do vídeo cru (escolhe de que momento sai a imagem, sem mexer no corte)
    const alca = sv && k === selected ? '<i class="slip" data-slip="1" title="Arraste para os lados: escolhe de que momento do vídeo sai a imagem" aria-hidden="true">↔</i>' : '';
    return `<button class="tk${cls}" data-k="${k}" draggable="${sv ? 'true' : 'false'}" aria-pressed="${k === selected}" aria-label="${esc(lbl + syl)}" style="left:${sl.t0 * pps}px;width:${Math.max(4, sl.dur * pps - 2)}px;${img ? `background-image:url('${img}')` : ''}">${k + 1}${alca}</button>`;
  }).join('') + (S.sync || []).filter(x => x.k > 0).map(x => `<span class="cut ${x.st}" style="left:${x.corte * pps}px" aria-hidden="true"></span>`).join('');
  $('trStk').innerHTML = stl && stickers ? stl.tl.map(s => {
    const b = Math.min(s.b, dur);
    return `<div class="stk ${s.k}" style="left:${s.a * pps}px;width:${Math.max(4, (b - s.a) * pps - 2)}px" title="${esc(STICKER_NAMES[s.k])}">${esc(stickerLabel(s, stickers))}</div>`;
  }).join('') : '';
  const cv = $('tlWave'); cv.width = Math.min(16000, Math.ceil(dur * pps * 2)); cv.style.width = dur * pps + 'px'; cv.style.right = 'auto';
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
  if (S.narration) {
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc-tx').trim() || '#ff5c9a';
    const pk = peaks(S.narration.samples, cv.width); g.fillStyle = acc;
    for (let i = 0; i < cv.width; i++) { const h = Math.max(1, pk[i] * cv.height * 0.92); g.fillRect(i, (cv.height - h) / 2, 1, h); }
  }
}

let lastB = -1;
export function setPlayhead(S, t, pps, follow) {
  const ph = $('ph'); ph.style.left = (t * pps) + 'px';
  const sc = $('tlScroll');
  if (follow) { const x = t * pps; if (x < sc.scrollLeft + 40 || x > sc.scrollLeft + sc.clientWidth - 60) sc.scrollLeft = Math.max(0, x - sc.clientWidth * 0.3); }
  const bi = S.blocks.findIndex(b => t >= b.start && t < b.end);
  if (bi !== lastB) {
    const blks = $('trBlk').children;
    if (blks[lastB]) blks[lastB].classList.remove('on');
    if (blks[bi]) blks[bi].classList.add('on');
    lastB = bi;
  }
}
