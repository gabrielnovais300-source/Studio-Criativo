// Casca da interface: as 6 etapas (estado, resumo, bloqueio por pré-requisito), cabeçalho "Etapa k de 6",
// inspetor da etapa, desfazer/refazer, janela de confirmação, atalhos de teclado e avisos para leitor de tela.
export const ETAPAS = [
  { id: 's1', n: 1, nome: 'Narração', hash: 'narracao' },
  { id: 's2', n: 2, nome: 'Legenda', hash: 'legenda' },
  { id: 's3', n: 3, nome: 'Vídeos e takes', hash: 'takes' },
  { id: 's4', n: 4, nome: 'Seleção', hash: 'selecao' },
  { id: 's5', n: 5, nome: 'Sincronia', hash: 'sincronia' },
  { id: 's6', n: 6, nome: 'Exportar', hash: 'exportar' },
];
const EXTRA = { sp: 'padrao', sv: 'visao-geral', home: 'inicio', sb: 'brindes' }; // telas fora da contagem das 6 etapas
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = { done: 'i-ok', warn: 'i-warn', err: 'i-x', locked: 'i-lock' };
const TXT = { done: 'Pronta', work: 'Trabalhando…', warn: 'Com avisos', err: 'Com erro', locked: 'Bloqueada', todo: 'A fazer' };
const ico = (k) => ICON[k] ? `<svg aria-hidden="true"><use href="#${ICON[k]}"/></svg>` : '';

const est = Object.fromEntries(ETAPAS.map(e => [e.id, { k: 'todo', sum: '', gate: [], badge: '' }]));
let atual = 's1';

export function idDoHash(h) {
  h = String(h || '').replace(/^#/, '');
  const e = ETAPAS.find(x => x.hash === h || x.id === h); if (e) return e.id;
  const x = Object.entries(EXTRA).find(([, v]) => v === h) || (EXTRA[h] ? [h] : null); return x ? x[0] : null;
}
export function hashDe(id) { const e = ETAPAS.find(x => x.id === id); return e ? e.hash : (EXTRA[id] || id); }
export function estado(id) { return est[id]; }
export function etapaAtual() { return atual; }

// k: 'todo' | 'work' | 'done' | 'warn' | 'err'; sum: resumo curto; gate: [{ msg, go }] (pré-requisitos que faltam)
export function setEstado(id, patch) { if (!est[id]) return; Object.assign(est[id], patch); desenhar(); }

export function desenhar() {
  const prontas = ETAPAS.filter(e => est[e.id].k === 'done' || est[e.id].k === 'warn').length;
  for (const e of ETAPAS) {
    const s = est[e.id]; const locked = s.gate && s.gate.length > 0 && s.k !== 'work';
    const b = document.querySelector(`.step[data-s=${e.id}]`);
    if (b) {
      if (s.k && s.k !== 'todo') b.dataset.state = s.k; else delete b.dataset.state;
      b.dataset.locked = locked ? 'true' : 'false';
      const sum = b.querySelector('.sum'); if (sum) sum.textContent = s.sum || (locked ? 'Falta: ' + s.gate.map(g => g.curto || g.msg).join(' e ') : '');
      const stx = b.querySelector('.st'); if (stx) stx.innerHTML = s.k === 'work' ? '' : ico(locked && s.k === 'todo' ? 'locked' : s.k);
      b.setAttribute('aria-label', `Etapa ${e.n} de 6: ${e.nome}. ${locked && s.k === 'todo' ? TXT.locked : TXT[s.k] || ''}${s.sum ? '. ' + s.sum : ''}`);
    }
    const sec = $(e.id); if (!sec) continue;
    const pos = sec.querySelector('[data-pos]');
    if (pos) pos.innerHTML = `<span>Etapa ${e.n} de 6</span><span class="meter" aria-hidden="true">${ETAPAS.map(x => `<i class="${x.id === e.id ? 'cur' : (est[x.id].k === 'todo' ? '' : est[x.id].k)}"></i>`).join('')}</span>`;
    const bd = sec.querySelector('[data-badge]');
    if (bd) { const k = locked && s.k === 'todo' ? 'locked' : s.k; bd.dataset.k = k; bd.innerHTML = k === 'todo' ? '' : `${ico(k)}<span>${esc(s.badge || TXT[k])}</span>`; }
    const gate = sec.querySelector('[data-gate]');
    if (gate) {
      gate.hidden = !locked;
      if (locked) gate.innerHTML = `<h3><svg aria-hidden="true"><use href="#i-lock"/></svg>Antes desta etapa falta</h3><ul>${s.gate.map(g => `<li><span>${esc(g.msg)}</span>${g.go ? `<button class="btn sm" data-go="${esc(g.go)}">Ir para ${esc(ETAPAS.find(x => x.id === g.go)?.nome || 'a etapa')}</button>` : ''}</li>`).join('')}</ul>`;
    }
    const nx = sec.querySelector('[data-next]');
    if (nx) { const alvo = est[nx.dataset.go]; nx.classList.toggle('pri', !!(s.k === 'done' || s.k === 'warn') && !(alvo && alvo.k === 'done')); }
  }
  const m = $('overallMeter'); if (m) m.innerHTML = ETAPAS.map(e => `<i class="${est[e.id].k === 'todo' ? '' : est[e.id].k}"></i>`).join('');
  const t = $('overallTxt'); if (t) t.textContent = `${prontas} de 6 etapas prontas`;
  document.dispatchEvent(new Event('etapas'));
}

// troca de etapa: painel, trilho, inspetor e endereço (#narracao, #legenda…)
export function mostrar(id, { focar = false } = {}) {
  atual = id;
  for (const b of document.querySelectorAll('.step')) { if (b.dataset.s === id) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
  for (const sec of document.querySelectorAll('main > section')) sec.hidden = sec.id !== id;
  for (const p of document.querySelectorAll('.ipane')) p.hidden = p.dataset.for !== id;
  document.body.dataset.view = id;
  try { history.replaceState(null, '', '#' + hashDe(id)); } catch {}
  if (focar) { const h = document.querySelector(`#${id} h2`); if (h) h.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }
  const b = document.querySelector(`.step[data-s=${id}]`); if (b && b.scrollIntoView && matchMedia('(max-width: 899px)').matches) b.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// aviso para leitor de tela (a etapa avançou, take escolhido, erro…)
export function anunciar(msg) { const a = $('anuncio'); if (!a) return; a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 40); }

// desfazer/refazer: tirar() devolve uma cópia do estado; aplicar(cópia) restaura
export function criarHistorico({ tirar, aplicar, limite = 80, onMudar = () => {} }) {
  const passado = [], futuro = [];
  const sync = () => {
    for (const b of document.querySelectorAll('[data-undo]')) { b.disabled = !passado.length; b.title = passado.length ? `Desfazer: ${passado[passado.length - 1].rotulo} (Ctrl+Z)` : 'Nada para desfazer'; }
    for (const b of document.querySelectorAll('[data-redo]')) { b.disabled = !futuro.length; b.title = futuro.length ? `Refazer: ${futuro[futuro.length - 1].rotulo} (Ctrl+Shift+Z)` : 'Nada para refazer'; }
    onMudar();
  };
  const h = {
    marcar(rotulo) { passado.push({ rotulo, snap: tirar() }); if (passado.length > limite) passado.shift(); futuro.length = 0; sync(); },
    desfazer() { if (!passado.length) return null; const p = passado.pop(); futuro.push({ rotulo: p.rotulo, snap: tirar() }); aplicar(p.snap); sync(); return p.rotulo; },
    refazer() { if (!futuro.length) return null; const f = futuro.pop(); passado.push({ rotulo: f.rotulo, snap: tirar() }); aplicar(f.snap); sync(); return f.rotulo; },
    limpar() { passado.length = 0; futuro.length = 0; sync(); },
    get tamanho() { return passado.length; },
  };
  document.addEventListener('click', e => {
    if (e.target.closest('[data-undo]')) { const r = h.desfazer(); if (r) anunciar('Desfeito: ' + r); }
    else if (e.target.closest('[data-redo]')) { const r = h.refazer(); if (r) anunciar('Refeito: ' + r); }
  });
  sync();
  return h;
}

// janela de confirmação com a consequência explícita (no lugar do confirm(), que o app não pode usar)
// nao = outro caminho (não só cancelar): aí Esc devolve null e o botão devolve false
export function confirmar({ titulo, texto, ok = 'Continuar', perigo = false, nao = '' }) {
  const d = $('dlgConfirm'); $('cfTitle').textContent = titulo; $('cfText').textContent = texto;
  const bOk = $('cfOk'), bNo = $('cfCancel'); bOk.textContent = ok; bOk.className = 'btn ' + (perigo ? 'danger' : 'pri'); bNo.textContent = nao || 'Cancelar';
  return new Promise(res => {
    const fim = (v) => { bOk.onclick = bNo.onclick = null; d.oncancel = null; if (d.open) d.close(); res(v); };
    bOk.onclick = () => fim(true); bNo.onclick = () => fim(false); d.oncancel = (e) => { e.preventDefault(); fim(nao ? null : false); };
    d.showModal(); (nao ? bOk : bNo).focus();
  });
}

// atalhos: Alt+1…6 etapas, Ctrl+Z / Ctrl+Shift+Z, J/K take anterior/próximo, ? lista
export function atalhos({ ir, desfazer, refazer, anterior, proximo }) {
  const digitando = (t) => t && t.closest && t.closest('input,textarea,select,[contenteditable]');
  document.addEventListener('keydown', e => {
    if (document.body.classList.contains('tl-aberta')) return; // a timeline está por cima: as teclas são dela
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-6]$/.test(e.key)) { e.preventDefault(); ir(ETAPAS[+e.key - 1].id); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-6]$/.test(e.code)) { e.preventDefault(); ir(ETAPAS[+e.code.slice(5) - 1].id); return; }
    if (digitando(e.target) || document.querySelector('dialog[open]')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); desfazer(); return; }
    if (mod && ((e.key === 'z' || e.key === 'Z') && e.shiftKey || e.key === 'y' || e.key === 'Y')) { e.preventDefault(); refazer(); return; }
    if (mod || e.altKey) return;
    if (e.key === '?') { e.preventDefault(); $('dlgAtalhos').showModal(); return; }
    if (e.key === 'j' || e.key === 'J') { anterior(); return; }
    if (e.key === 'k' || e.key === 'K') { proximo(); return; }
  });
  $('btnAtalhos').addEventListener('click', () => $('dlgAtalhos').showModal());
  $('atClose').addEventListener('click', () => $('dlgAtalhos').close());
}

// botão ocupado: mostra o giro sem mudar a largura, avisa leitores de tela
export function ocupado(el, sim) { if (!el) return; if (sim) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy'); }
