// Editor da montagem em estilo podcast: takes em duas faixas (A/B, como numa ilha de edição), atropelamento
// preciso, aparar as bordas, mover, ouvir, desfazer; transcrição de cada take (Whisper) e ordem pelo roteiro.
import * as P from './podcast.js?v=103';
import { decodeFile, toMono, resample } from './audio.js?v=103';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ms = s => Math.round(s * 1000);
const fmtT = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0').replace('.', ',')}`; };
const PICOS_POR_S = 600;
const RULER = 26, LANE = 72, GAP = 8, TOP = RULER + 8, ALT = TOP + 2 * LANE + GAP + 12, BORDA = 7;

export class Montagem {
  constructor({ transcrever, roteiro, onUsar, onBaixar, toast }) {
    this.transcrever = transcrever; this.roteiro = roteiro; this.onUsar = onUsar; this.onBaixar = onBaixar; this.toast = toast || (() => {});
    this.cfg = { ...P.PADRAO }; this.takes = []; this.mix = null; this.sel = null; this.seq = 0;
    this.view = { pps: 60, x0: 0 }; this.play = { on: false, t: 0 };
    this.hist = []; this.fut = []; this.fila = Promise.resolve(); this.pend = 0;
    this.cv = $('mtTl'); this.g = this.cv.getContext('2d');
    this.ligar();
    new ResizeObserver(() => this.tamanho()).observe(this.cv.parentElement);
  }

  // ---------- entrada ----------
  async adicionar(files) {
    const lista = [...files].sort((a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true }));
    $('montagem').hidden = false; this.status(`Lendo ${lista.length} take${lista.length > 1 ? 's' : ''}…`); this.prog(0.02);
    const novos = [];
    for (let i = 0; i < lista.length; i++) {
      const f = lista[i];
      try {
        const ab = await decodeFile(f);
        let x = toMono(ab); if (ab.sampleRate !== P.SR) x = await resample(x, ab.sampleRate, P.SR);
        // um arquivo comprido com várias frases (narração inteira): cada trecho entre pausas vira uma parte, para
        // o atropelamento valer em TODAS as pausas e não só entre arquivos
        const partes = x.length / P.SR >= 6 ? P.dividirNasPausas(x) : [[0, x.length]];
        if (partes.length > 2) {
          const base = f.name.replace(/\.[^.]+$/, '');
          partes.forEach(([a, b], k) => { const t = { id: ++this.seq, nome: `${base} · parte ${k + 1}`, orig: x.slice(a, b), ativo: true, cortaIni: 0, cortaFim: 0, atropelo: null, ganhoDb: 0, palavras: [], texto: '', parteDe: f.name, ordemArquivo: this.takes.length + novos.length };
            this.preparar(t); novos.push(t); });
          this.divididos = (this.divididos || 0) + 1;
        } else {
          const t = { id: ++this.seq, nome: f.name, orig: x, ativo: true, cortaIni: 0, cortaFim: 0, atropelo: null, ganhoDb: 0, palavras: null, texto: '', ordemArquivo: this.takes.length + novos.length };
          this.preparar(t); novos.push(t);
        }
      } catch (e) { this.toast(`Não consegui ler ${f.name}: ${e.message}`, 'err'); }
      this.prog(0.02 + 0.3 * (i + 1) / lista.length); await new Promise(r => setTimeout(r, 0));
    }
    if (!novos.length) { this.status('Nenhum take pôde ser lido.', 'err'); return; }
    this.marcar(); this.takes.push(...novos);
    if (!this.sel) this.sel = novos[0].id;
    this.remixar(true); this.ajustarZoom();
    // partes de um mesmo arquivo já estão na ordem: não precisam de transcrição nem de ordem pelo roteiro
    const aTranscrever = novos.filter(t => !t.parteDe);
    if (!aTranscrever.length) { const np = novos.length; this.prog(1); this.status(`Separei o áudio em ${np} partes nas pausas e juntei no atropelamento escolhido (${($('mtAtropV') || {}).textContent || ''}). Mude o atropelamento se quiser mais ou menos respiro.`, 'ok'); this.desenhar(); this.inspetor(); return; }
    this.status(`${this.takes.length} takes na montagem. Transcrevendo cada um com o Whisper para mostrar o texto e pôr na ordem do roteiro…`);
    for (const t of aTranscrever) this.enfileirar(t);
    this.fila.then(() => this.aposTranscrever());
  }
  preparar(t) {
    t.p = P.prepararTake(t.orig, this.cfg);
    const bin = Math.round(P.SR / PICOS_POR_S), n = Math.ceil(t.p.y.length / bin), pk = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; const a = i * bin, b = Math.min(t.p.y.length, a + bin); for (let k = a; k < b; k++) { const v = Math.abs(t.p.y[k]); if (v > m) m = v; } pk[i] = m; }
    let top = 0; for (const v of pk) if (v > top) top = v; t.picos = pk; t.picoMax = top || 1;
  }
  enfileirar(t) {
    this.pend++; t.transcrevendo = true;
    this.fila = this.fila.then(async () => {
      try {
        const r = await this.transcrever(t.orig, P.SR);
        t.palavras = r.words || []; t.texto = String(r.text || t.palavras.map(w => w.word).join(' ')).replace(/\s+/g, ' ').trim();
      } catch (e) { t.palavras = []; t.texto = ''; t.erroTx = e.message || String(e); }
      t.transcrevendo = false; this.pend--;
      const feitos = this.takes.filter(x => x.palavras).length;
      this.status(this.pend ? `Transcrevendo os takes com o Whisper (${feitos} de ${this.takes.length})…` : 'Transcrição dos takes pronta.');
      this.prog(this.pend ? 0.35 + 0.6 * feitos / this.takes.length : 1);
      this.desenhar(); this.inspetor();
    });
  }
  aposTranscrever() {
    if (this.pend) return;
    const rot = this.roteiro();
    if (this.takes.some(t => t.parteDe)) { this.status(`${this.takes.length} takes na montagem, na ordem em que foram enviados.`, 'ok'); return; }
    if (rot && rot.split(/\s+/).length >= 4) this.ordenarRoteiro(rot, true);
    else this.status(`${this.takes.length} takes transcritos e alinhados. Sem roteiro, a ordem é a dos nomes dos arquivos — cole o roteiro em “Ordem pelo roteiro” para conferir.`, 'ok');
  }
  ordenarRoteiro(rot, auto = false) {
    if (this.pend) { this.status('Espere a transcrição dos takes terminar para ordenar pelo roteiro.', 'err'); return; }
    this.marcar();
    const { ordem, repetidos, fora } = P.ordenarPeloRoteiro(this.takes, rot);
    const mudou = ordem.some((t, i) => t !== this.takes[i]);
    this.takes = ordem; this.remixar(); this.inspetor();
    const partes = [`${ordem.length - fora.length} take${ordem.length - fora.length === 1 ? '' : 's'} na ordem do roteiro`];
    if (repetidos.length) partes.push(`${repetidos.length} repetido${repetidos.length > 1 ? 's' : ''} (gravado${repetidos.length > 1 ? 's' : ''} de novo) ficou${repetidos.length > 1 ? 'ram' : ''} de fora — o mais novo de cada par entrou`);
    if (fora.length) partes.push(`${fora.length} não ${fora.length > 1 ? 'foram achados' : 'foi achado'} no roteiro e ${fora.length > 1 ? 'foram' : 'foi'} para o fim`);
    this.status((mudou || !auto ? 'Pronto: ' : 'A ordem dos arquivos já batia com o roteiro: ') + partes.join('; ') + '.', fora.length ? '' : 'ok');
  }

  // ---------- estado ----------
  foto() { return JSON.stringify({ ordem: this.takes.map(t => t.id), lead: this.cfg.lead, at: this.cfg.atropelo, t: this.takes.map(t => [t.id, t.ativo, t.cortaIni, t.cortaFim, t.atropelo, t.ganhoDb, t.repetidoDe || null]) }); }
  aplicarFoto(s) {
    const o = JSON.parse(s), byId = new Map(this.takes.map(t => [t.id, t]));
    this.cfg.lead = o.lead; this.cfg.atropelo = o.at; $('mtAtrop').value = ms(o.at); this.rotuloAtrop();
    for (const [id, a, ci, cf, at, g, rep] of o.t) { const t = byId.get(id); if (t) Object.assign(t, { ativo: a, cortaIni: ci, cortaFim: cf, atropelo: at, ganhoDb: g, repetidoDe: rep }); }
    this.takes = o.ordem.map(id => byId.get(id)).filter(Boolean);
    this.remixar(); this.inspetor();
  }
  marcar() { this.hist.push(this.foto()); if (this.hist.length > 100) this.hist.shift(); this.fut = []; this.botoes(); }
  desfazer() { if (!this.hist.length) return; this.fut.push(this.foto()); this.aplicarFoto(this.hist.pop()); this.botoes(); }
  refazer() { if (!this.fut.length) return; this.hist.push(this.foto()); this.aplicarFoto(this.fut.pop()); this.botoes(); }
  botoes() { $('mtUndo').disabled = !this.hist.length; $('mtRedo').disabled = !this.fut.length; $('mtUsar').disabled = $('mtBaixar').disabled = !this.takes.some(t => t.ativo); }

  // remix: posições na hora (desenho), áudio final logo depois (loudness + limitador)
  remixar(agora = false) {
    this.layout = P.posicionar(this.takes, this.cfg); this.desenhar(); this.botoes();
    clearTimeout(this._rt);
    const fazer = () => {
      if (!this.takes.some(t => t.ativo)) { this.mix = null; this.resumo(); return; }
      this.mix = P.mixar(this.takes, this.cfg); this.layout = { lay: this.mix.lay, total: this.mix.total };
      this.resumo(); this.desenhar();
      if (this.play.on) this.tocar(this.tempoAtual());
    };
    if (agora) fazer(); else this._rt = setTimeout(fazer, 90);
  }
  resumo() {
    const m = this.mix, at = this.takes.filter(t => t.ativo).length;
    $('mtResumo').textContent = m ? `${at} takes · ${String(m.total.toFixed(2)).replace('.', ',')} s · ${isFinite(m.lufs) ? m.lufs.toFixed(1).replace('.', ',') : '—'} LUFS · pico ${m.picoDb.toFixed(1).replace('.', ',')} dBTP` : 'Sem takes ativos';
    this.relogio();
  }

  // ---------- controles ----------
  ligar() {
    const rel = () => { this.cfg.atropelo = +$('mtAtrop').value / 1000; this.rotuloAtrop(); this.remixar(); };
    $('mtAtrop').addEventListener('pointerdown', () => this.marcar());
    $('mtAtrop').addEventListener('keydown', e => { if (/Arrow|Page|Home|End/.test(e.key)) this.marcar(); });
    $('mtAtrop').addEventListener('input', rel);
    $('mtPreset').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      this.marcar(); $('mtAtrop').value = b.dataset.v;
      for (const t of this.takes) t.atropelo = null; // o padrão vale para todas as emendas
      rel();
    });
    const proc = () => {
      Object.assign(this.cfg, { encurtar: $('mtEncurtar').checked, pausaMin: clamp(+$('mtPausaMin').value || 200, 80, 2000) / 1000, pausaManter: clamp(+$('mtPausaManter').value || 85, 20, 600) / 1000, passaAlta: $('mtPassaAlta').checked });
      for (const t of this.takes) this.preparar(t);
      this.remixar();
    };
    for (const id of ['mtEncurtar', 'mtPausaMin', 'mtPausaManter', 'mtPassaAlta']) $(id).addEventListener('change', proc);
    $('mtNivelar').addEventListener('change', () => { this.cfg.nivelar = $('mtNivelar').checked; this.remixar(); });
    $('mtLufs').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      for (const x of $('mtLufs').querySelectorAll('button')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      this.cfg.lufs = b.dataset.v === 'orig' ? null : +b.dataset.v; this.remixar();
    });
    $('mtOrdenar').addEventListener('click', () => { const r = $('mtRoteiro').value.trim() || this.roteiro(); if (!r) { this.status('Cole o roteiro para eu achar a ordem dos takes.', 'err'); return; } this.ordenarRoteiro(r); });
    $('mtPlay').addEventListener('click', () => this.alternar());
    $('mtZoomIn').addEventListener('click', () => this.zoom(1.6));
    $('mtZoomOut').addEventListener('click', () => this.zoom(1 / 1.6));
    $('mtZoomFit').addEventListener('click', () => this.ajustarZoom());
    $('mtUndo').addEventListener('click', () => this.desfazer());
    $('mtRedo').addEventListener('click', () => this.refazer());
    $('mtRealinhar').addEventListener('click', () => {
      this.marcar(); this.cfg.lead = P.PADRAO.lead;
      for (const t of this.takes) { t.atropelo = null; t.cortaIni = 0; t.cortaFim = 0; t.ganhoDb = 0; }
      this.remixar(); this.inspetor(); this.status('Todas as emendas voltaram para o atropelamento padrão, sem aparas à mão.', 'ok');
    });
    $('mtScroll').addEventListener('input', () => { this.view.x0 = +$('mtScroll').value; this.desenhar(); });
    $('mtBaixar').addEventListener('click', () => { if (this.mix) this.onBaixar(P.wav(this.mix.y, { bits: 24, estereo: true }), 'narracao_montada_48k_24bit.wav'); });
    $('mtUsar').addEventListener('click', () => this.usar());
    $('mtLimpar').addEventListener('click', () => { this.parar(); this.marcar(); this.takes = []; this.sel = null; this.mix = null; this.remixar(); this.inspetor(); $('montagem').hidden = true; });
    this.ligarCanvas(); this.rotuloAtrop(); this.botoes();
  }
  rotuloAtrop() {
    const v = +$('mtAtrop').value;
    $('mtAtropV').textContent = v > 0 ? `${v} ms de atropelo` : v < 0 ? `${-v} ms de respiro` : 'encostado (0 ms)';
    for (const b of $('mtPreset').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === v ? 'true' : 'false');
  }
  status(m, k = '') { const e = $('mtStatus'); e.textContent = m; e.className = 'status' + (k ? ' ' + k : ''); }
  prog(f) { $('mtProg').style.width = `${Math.round(clamp(f, 0, 1) * 100)}%`; }

  async usar() {
    if (!this.mix) return;
    this.parar();
    if (this.pend) { this.status(`Terminando a transcrição dos takes (${this.takes.filter(t => t.palavras).length} de ${this.takes.length})…`); await this.fila; }
    const words = P.palavrasNaLinha(this.takes, this.mix.lay);
    const temTodas = this.takes.filter(t => t.ativo).every(t => t.palavras && t.palavras.length);
    this.onUsar({ samples: this.mix.y, sampleRate: P.SR, words: temTodas ? words : null, takes: this.takes.filter(t => t.ativo).length, lufs: this.mix.lufs });
  }

  // ---------- reprodução ----------
  tempoAtual() { return this.play.on ? clamp(this.ac.currentTime - this.play.base, 0, this.mix ? this.mix.total : 0) : this.play.t; }
  alternar() { if (this.play.on) this.parar(); else this.tocar(this.play.t >= (this.mix?.total || 0) - 0.02 ? 0 : this.play.t); }
  tocar(t0, trecho = null) {
    const y = trecho || (this.mix && this.mix.y); if (!y) return;
    if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: P.SR });
    this.ac.resume();
    if (this.src) { try { this.src.onended = null; this.src.stop(); } catch {} }
    const b = this.ac.createBuffer(1, y.length, P.SR); b.copyToChannel(y, 0);
    const s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.ac.destination);
    const off = trecho ? 0 : clamp(t0, 0, y.length / P.SR);
    s.start(0, off); this.src = s;
    this.play = { on: !trecho, t: trecho ? this.play.t : off, base: this.ac.currentTime - off, solo: !!trecho };
    s.onended = () => { if (this.src === s && this.play.on) { this.play = { on: false, t: this.mix ? this.mix.total : 0 }; this.relogio(); this.desenhar(); } };
    $('mtPlay').textContent = this.play.on ? 'Pausar' : 'Tocar'; $('mtPlay').setAttribute('aria-pressed', this.play.on ? 'true' : 'false');
    if (this.play.on && !this._loopOn) { this._loopOn = true; this.loop(); }
  }
  parar() {
    if (this.play.on) this.play = { on: false, t: this.tempoAtual() };
    if (this.src) { try { this.src.onended = null; this.src.stop(); } catch {} this.src = null; }
    $('mtPlay').textContent = 'Tocar'; $('mtPlay').setAttribute('aria-pressed', 'false'); this.desenhar(); this.relogio();
  }
  loop() {
    if (!this.play.on) { this._loopOn = false; return; }
    const t = this.tempoAtual(), w = this.cssW();
    // a linha do tempo acompanha o cursor
    if ((t - this.view.x0) * this.view.pps > w - 40) { this.view.x0 = t - 40 / this.view.pps; this.scrollSync(); }
    this.desenhar(); this.relogio();
    requestAnimationFrame(() => this.loop());
  }
  relogio() { $('mtTempo').textContent = `${fmtT(this.tempoAtual())} / ${fmtT(this.mix ? this.mix.total : 0)}`; }
  buscar(t) { const tt = clamp(t, 0, this.mix ? this.mix.total : 0); if (this.play.on) this.tocar(tt); else { this.play.t = tt; this.desenhar(); this.relogio(); } }
  ouvirTake(t) {
    const l = this.layout.lay.find(x => x.t === t); if (!l) return;
    const g = Math.pow(10, (P.ganhosNivelados(this.takes, this.cfg)[this.takes.indexOf(t)]) / 20);
    const y = t.p.y.slice(Math.round(l.inn * P.SR), Math.round(l.out * P.SR)); for (let i = 0; i < y.length; i++) y[i] *= g;
    this.tocar(0, y);
  }

  // ---------- linha do tempo ----------
  cssW() { return this.cv.clientWidth || 800; }
  tamanho() {
    const d = window.devicePixelRatio || 1, w = this.cssW();
    if (this.view.fit) { const tot = (this.layout && this.layout.total) || 10; this.view.pps = clamp((w - 24) / tot, 8, 1500); this.view.x0 = 0; }
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(ALT * d); this.cv.style.height = ALT + 'px';
    this.g.setTransform(d, 0, 0, d, 0, 0); this.scrollSync(); this.desenhar();
  }
  ajustarZoom() { const tot = (this.layout && this.layout.total) || 10; this.view.fit = true; this.view.pps = clamp((this.cssW() - 24) / tot, 8, 1500); this.view.x0 = 0; this.scrollSync(); this.desenhar(); }
  zoom(f, ancora = null) {
    const w = this.cssW(), tA = ancora ?? (this.play.on || this.play.t ? this.tempoAtual() : this.view.x0 + w / 2 / this.view.pps);
    const px = (tA - this.view.x0) * this.view.pps;
    this.view.fit = false; this.view.pps = clamp(this.view.pps * f, 8, 1500); this.view.x0 = Math.max(0, tA - px / this.view.pps);
    this.scrollSync(); this.desenhar();
  }
  scrollSync() {
    const tot = (this.layout && this.layout.total) || 0, vis = this.cssW() / this.view.pps, max = Math.max(0, tot - vis + 0.5);
    this.view.x0 = clamp(this.view.x0, 0, max);
    const sc = $('mtScroll'); sc.max = String(max); sc.step = '0.01'; sc.value = String(this.view.x0); sc.hidden = max <= 0.01;
  }
  X(t) { return (t - this.view.x0) * this.view.pps; }
  T(x) { return this.view.x0 + x / this.view.pps; }
  raia(i) { return TOP + (i % 2) * (LANE + GAP); }
  cores() {
    // as variáveis do tema usam light-dark(): o canvas só entende a cor já resolvida, então pergunta a um elemento
    if (!this._prova) { this._prova = document.createElement('i'); this._prova.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; this.cv.parentElement.appendChild(this._prova); }
    const cor = v => { this._prova.style.color = `var(${v})`; return getComputedStyle(this._prova).color; };
    const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    return { a: cor('--acc'), b: dark ? '#3b82f6' : '#2563eb', ink: cor('--ink'), mute: cor('--mute'), line: cor('--line'), p2: cor('--p2'), p3: cor('--p3'), dark };
  }
  desenhar() {
    const g = this.g, W = this.cssW(), c = this.cores(), lay = (this.layout && this.layout.lay) || [];
    g.clearRect(0, 0, W, ALT);
    // raias
    g.fillStyle = c.p2; g.fillRect(0, TOP, W, LANE); g.fillRect(0, TOP + LANE + GAP, W, LANE);
    // régua
    g.fillStyle = c.mute; g.font = '500 11px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
    const passos = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30]; const p = passos.find(s => s * this.view.pps >= 70) || 30;
    const t0 = Math.floor(this.view.x0 / p) * p, t1 = this.T(W);
    g.strokeStyle = c.line; g.lineWidth = 1;
    for (let t = t0; t <= t1 + p; t += p / 5) {
      const x = Math.round(this.X(t)) + 0.5, maior = Math.abs(t / p - Math.round(t / p)) < 1e-6;
      g.beginPath(); g.moveTo(x, maior ? 6 : 16); g.lineTo(x, RULER); g.stroke();
      if (maior) g.fillText(p < 1 ? `${t.toFixed(p < 0.1 ? 2 : 1).replace('.', ',')} s` : fmtT(t).replace(/,\d+$/, ''), x + 4, 11);
    }
    g.beginPath(); g.moveTo(0, RULER + 0.5); g.lineTo(W, RULER + 0.5); g.stroke();
    // emendas (zona em que as duas vozes se cruzam)
    let ultRot = -1e9;
    for (let i = 1; i < lay.length; i++) {
      const a = lay[i - 1], b = lay[i], x0 = this.X(b.pos), x1 = this.X(a.fim);
      if (x1 > x0) { g.fillStyle = c.dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)'; g.fillRect(x0, TOP, x1 - x0, 2 * LANE + GAP); }
      const xv = this.X(b.VS); g.strokeStyle = c.mute; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(Math.round(xv) + 0.5, TOP - 4); g.lineTo(Math.round(xv) + 0.5, TOP + 2 * LANE + GAP); g.stroke(); g.setLineDash([]);
      if (xv - ultRot >= 40) {
        ultRot = xv;
        const at = ms(b.atropelo), txt = at > 0 ? `${at}` : at < 0 ? `+${-at}` : '0';
        g.font = '600 10.5px Inter, system-ui, sans-serif'; const tw = g.measureText(txt).width + 8;
        g.fillStyle = b.t.atropelo !== null ? c.a : c.mute; g.globalAlpha = 0.9; this.rr(xv - tw / 2, TOP - 7, tw, 13, 4); g.fill(); g.globalAlpha = 1;
        g.fillStyle = '#fff'; g.fillText(txt, xv - tw / 2 + 4, TOP - 0.5);
      }
    }
    // clipes
    lay.forEach((l, i) => {
      const t = l.t, x = this.X(l.pos), w = (l.out - l.inn) * this.view.pps, y = this.raia(i) + 4, h = LANE - 8;
      if (x > W || x + w < 0) return;
      const cor = i % 2 ? c.b : c.a, sel = t.id === this.sel;
      g.fillStyle = cor; g.globalAlpha = sel ? 0.95 : 0.8; this.rr(x, y, w, h, 6); g.fill(); g.globalAlpha = 1;
      // fala x bordas (pré/pós) — as bordas mais apagadas
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.fillRect(x, y, (l.vs - l.inn) * this.view.pps, h); g.fillRect(this.X(l.VE), y, (l.out - l.ve) * this.view.pps, h);
      // forma de onda
      g.save(); this.rr(x, y, w, h, 6); g.clip();
      g.fillStyle = 'rgba(255,255,255,.62)';
      const mid = y + h / 2 + 7, amp = (h - 22) / 2, xa = Math.max(0, Math.floor(x)), xb = Math.min(W, Math.ceil(x + w));
      for (let px = xa; px < xb; px++) {
        const ta = l.inn + (px - x) / this.view.pps, tb = ta + 1 / this.view.pps;
        let m = 0; for (let k = Math.floor(ta * PICOS_POR_S); k < Math.ceil(tb * PICOS_POR_S); k++) if (t.picos[k] > m) m = t.picos[k];
        const hh = Math.max(1, Math.pow(m / t.picoMax, 0.8) * amp); g.fillRect(px, mid - hh, 1, hh * 2);
      }
      // rótulo: número + texto transcrito
      g.fillStyle = '#fff'; g.font = '700 11.5px Inter, system-ui, sans-serif'; g.textBaseline = 'top';
      const ordem = this.takes.filter(z => z.ativo).indexOf(t) + 1;
      const rot = `${ordem} · ${t.transcrevendo ? 'transcrevendo…' : t.texto ? '“' + t.texto + '”' : t.nome}`;
      g.fillText(rot, x + 6, y + 5);
      g.restore(); g.textBaseline = 'middle';
      if (sel) { g.strokeStyle = c.ink; g.lineWidth = 2; this.rr(x + 1, y + 1, w - 2, h - 2, 6); g.stroke(); g.lineWidth = 1;
        g.fillStyle = c.ink; g.fillRect(x + 2, y + h / 2 - 9, 3, 18); g.fillRect(x + w - 5, y + h / 2 - 9, 3, 18); }
    });
    if (!lay.length) { g.fillStyle = c.mute; g.font = '500 13px Inter, system-ui, sans-serif'; g.fillText('Solte os takes acima para montar a narração.', 16, TOP + LANE); }
    // cursor
    const xp = this.X(this.tempoAtual());
    if (xp >= 0 && xp <= W) { g.strokeStyle = c.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xp, 0); g.lineTo(xp, ALT - 4); g.stroke(); g.fillStyle = c.ink; g.beginPath(); g.moveTo(xp - 6, 0); g.lineTo(xp + 6, 0); g.lineTo(xp, 9); g.fill(); g.lineWidth = 1; }
  }
  rr(x, y, w, h, r) { const g = this.g; r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  acertar(x, y) {
    const lay = (this.layout && this.layout.lay) || [];
    for (let i = lay.length - 1; i >= 0; i--) {
      const l = lay[i], cx = this.X(l.pos), w = (l.out - l.inn) * this.view.pps, cy = this.raia(i);
      if (y >= cy && y <= cy + LANE && x >= cx - 3 && x <= cx + w + 3) {
        const borda = x <= cx + BORDA ? 'ini' : x >= cx + w - BORDA ? 'fim' : null;
        return { l, i, borda };
      }
    }
    return null;
  }
  ligarCanvas() {
    const cv = this.cv; let arr = null;
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (!arr) { const h = y < RULER ? null : this.acertar(x, y); cv.style.cursor = y < RULER ? 'pointer' : h ? (h.borda ? 'ew-resize' : 'grab') : 'default'; return; }
      const dt = (x - arr.x) / this.view.pps, t = arr.take;
      if (arr.modo === 'cursor') { this.buscar(this.T(x)); return; }
      if (Math.abs(x - arr.x) > 2) arr.mexeu = true;
      if (arr.modo === 'mover') {
        if (arr.primeiro) this.cfg.lead = Math.max(0, arr.lead + dt);
        else t.atropelo = clamp(arr.at - dt, -2, 1.5);
      } else if (arr.modo === 'ini') {
        // apara o começo sem a fala sair do lugar (a emenda com o anterior compensa)
        const ci = clamp(arr.ci + dt, -t.p.vs, t.p.ve - t.p.vs - arr.cf - 0.08);
        t.cortaIni = ci;
        if (arr.primeiro) this.cfg.lead = Math.max(0, arr.lead + (ci - arr.ci));
        else t.atropelo = arr.at - (ci - arr.ci);
      } else if (arr.modo === 'fim') {
        t.cortaFim = clamp(arr.cf - dt, -(t.p.dur - t.p.ve), t.p.ve - t.p.vs - t.cortaIni - 0.08);
      }
      this.remixar(); this.inspetor();
    });
    cv.addEventListener('pointerdown', e => {
      cv.focus(); const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (y < RULER) { arr = { modo: 'cursor', x }; cv.setPointerCapture(e.pointerId); this.buscar(this.T(x)); return; }
      const h = this.acertar(x, y);
      if (!h) { this.sel = null; this.inspetor(); this.buscar(this.T(x)); this.desenhar(); return; }
      this.sel = h.l.t.id; this.inspetor();
      const t = h.l.t, primeiro = h.i === 0;
      arr = { modo: h.borda || 'mover', x, take: t, primeiro, lead: this.cfg.lead, at: h.l.atropelo ?? this.cfg.atropelo, ci: t.cortaIni, cf: t.cortaFim, antes: this.foto() };
      if (arr.modo === 'mover') cv.style.cursor = 'grabbing';
      cv.setPointerCapture(e.pointerId); this.desenhar();
    });
    const soltar = () => {
      if (arr && arr.mexeu && arr.antes) { this.hist.push(arr.antes); this.fut = []; this.botoes(); }
      arr = null; cv.style.cursor = 'default';
    };
    cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
    cv.addEventListener('dblclick', e => { const r = cv.getBoundingClientRect(); const h = this.acertar(e.clientX - r.left, e.clientY - r.top); if (h) this.tocar(h.l.pos); });
    cv.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); const r = cv.getBoundingClientRect(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, this.T(e.clientX - r.left)); return; }
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0; if (!d) return;
      e.preventDefault(); this.view.x0 += d / this.view.pps; this.scrollSync(); this.desenhar();
    }, { passive: false });
    cv.addEventListener('keydown', e => {
      const t = this.takes.find(z => z.id === this.sel), mod = e.ctrlKey || e.metaKey; let ok = true;
      if (e.key === ' ') this.alternar();
      else if (mod && (e.key === 'z' || e.key === 'Z')) e.shiftKey ? this.refazer() : this.desfazer();
      else if (mod && (e.key === 'y' || e.key === 'Y')) this.refazer();
      else if (e.key === 'Home') this.buscar(0);
      else if (e.key === 'End') this.buscar(this.mix ? this.mix.total : 0);
      else if (e.key === '+' || e.key === '=') this.zoom(1.4);
      else if (e.key === '-') this.zoom(1 / 1.4);
      else if (t && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.altKey) this.moverOrdem(t, e.key === 'ArrowLeft' ? -1 : 1);
      else if (t && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) this.empurrar(t, (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 0.01));
      else if (t && (e.key === 'Delete' || e.key === 'Backspace')) this.alternarAtivo(t);
      else if (e.key === 'Tab' && this.takes.length && !e.shiftKey && this.sel) { const at = this.takes.filter(z => z.ativo), k = at.findIndex(z => z.id === this.sel); if (k >= 0 && k < at.length - 1) { this.sel = at[k + 1].id; this.inspetor(); this.desenhar(); } else ok = false; }
      else ok = false;
      if (ok) { e.preventDefault(); e.stopPropagation(); }
    });
  }
  // ←/→: desloca o take (e tudo depois dele) em 10 ms; com Shift, 50 ms
  empurrar(t, d) {
    this.marcar(); const l = this.layout.lay.find(x => x.t === t);
    if (l && l.atropelo === null) this.cfg.lead = Math.max(0, this.cfg.lead + d);
    else t.atropelo = clamp((t.atropelo ?? this.cfg.atropelo) - d, -2, 1.5);
    this.remixar(); this.inspetor();
  }
  moverOrdem(t, d) {
    const k = this.takes.indexOf(t), j = k + d; if (k < 0 || j < 0 || j >= this.takes.length) return;
    this.marcar(); [this.takes[k], this.takes[j]] = [this.takes[j], this.takes[k]]; this.remixar(); this.inspetor();
  }
  alternarAtivo(t) { this.marcar(); t.ativo = !t.ativo; if (t.ativo) t.repetidoDe = null; this.remixar(); this.inspetor(); }

  // ---------- inspetor do take selecionado ----------
  inspetor() {
    const box = $('mtInsp'), t = this.takes.find(z => z.id === this.sel);
    const fora = this.takes.filter(z => !z.ativo);
    $('mtFora').innerHTML = fora.length ? `<b>Fora da montagem:</b> ` + fora.map(z => `<button class="btn sm ghost" data-volta="${z.id}" title="${esc(z.nome)}">${esc(z.texto ? '“' + z.texto.slice(0, 40) + (z.texto.length > 40 ? '…' : '') + '”' : z.nome)}${z.repetidoDe ? ' · repetido' : ''} — voltar</button>`).join(' ') : '';
    $('mtFora').hidden = !fora.length;
    if (!t) { box.innerHTML = `<p class="mute sm m0">Clique num take para ajustar. Arraste o meio para mudar a emenda com o anterior, as bordas para aparar. Espaço toca, ←/→ empurra 10 ms (Shift: 50 ms), Alt+←/→ muda a ordem, Delete tira o take, Ctrl+Z desfaz, Ctrl+roda dá zoom.</p>`; return; }
    const l = this.layout && this.layout.lay.find(x => x.t === t), at = this.takes.filter(z => z.ativo), num = at.indexOf(t) + 1;
    const g = P.ganhosNivelados(this.takes, this.cfg)[this.takes.indexOf(t)];
    const ini = l ? l.atropelo === null : at[0] === t;
    const val = (id, v) => { const e = box.querySelector('#' + id); if (e && document.activeElement !== e) e.value = v; };
    if (box.dataset.take !== String(t.id) || !box.querySelector('#mtIAt')) {
      box.dataset.take = String(t.id);
      box.innerHTML = `<div class="row between"><div><b id="mtINum"></b> <span class="mute sm">${esc(t.nome)}</span></div><span class="mute sm" id="mtIInfo"></span></div>
        <p class="mt-txt" id="mtITxt"></p>
        <div class="row mt-campos">
          <div><label for="mtIAt" id="mtIAtL"></label><div class="row g6"><input type="number" id="mtIAt" step="5" class="w100"><button class="btn sm ghost" id="mtIAtReset">Padrão</button></div></div>
          <div><label for="mtICi">Aparar início (ms)</label><input type="number" id="mtICi" step="5" class="w100"></div>
          <div><label for="mtICf">Aparar fim (ms)</label><input type="number" id="mtICf" step="5" class="w100"></div>
          <div><label for="mtIG">Volume extra (dB)</label><input type="number" id="mtIG" step="0.5" class="w100"></div>
        </div>
        <div class="row mt8 g6"><button class="btn sm" id="mtIAnt">◀ Antes</button><button class="btn sm" id="mtIDep">Depois ▶</button><button class="btn sm" id="mtIOuvir">Ouvir este take</button><button class="btn sm" id="mtIDaqui">Tocar daqui</button><button class="btn sm" id="mtITirar"></button></div>`;
      const num2 = (id, fn) => { const e = box.querySelector('#' + id); e.addEventListener('change', () => { const antes = this.foto(); fn(+e.value); if (this.foto() !== antes) { this.hist.push(antes); this.fut = []; this.botoes(); } this.remixar(); this.inspetor(); }); };
      num2('mtIAt', v => { if (ini) this.cfg.lead = Math.max(0, v / 1000); else t.atropelo = clamp(v / 1000, -2, 1.5); });
      num2('mtICi', v => { t.cortaIni = clamp(v / 1000, -t.p.vs, t.p.ve - t.p.vs - t.cortaFim - 0.08); });
      num2('mtICf', v => { t.cortaFim = clamp(v / 1000, -(t.p.dur - t.p.ve), t.p.ve - t.p.vs - t.cortaIni - 0.08); });
      num2('mtIG', v => { t.ganhoDb = clamp(v, -12, 12); });
      box.querySelector('#mtIAtReset').onclick = () => { this.marcar(); if (ini) this.cfg.lead = P.PADRAO.lead; else t.atropelo = null; this.remixar(); this.inspetor(); };
      box.querySelector('#mtIAnt').onclick = () => this.moverOrdem(t, -1);
      box.querySelector('#mtIDep').onclick = () => this.moverOrdem(t, 1);
      box.querySelector('#mtIOuvir').onclick = () => this.ouvirTake(t);
      box.querySelector('#mtIDaqui').onclick = () => { const l2 = this.layout.lay.find(x => x.t === t); if (l2) this.tocar(Math.max(0, l2.pos - 0.4)); };
      box.querySelector('#mtITirar').onclick = () => this.alternarAtivo(t);
    }
    box.querySelector('#mtINum').textContent = t.ativo ? `Take ${num} de ${at.length}` : 'Take fora da montagem';
    box.querySelector('#mtIInfo').textContent = `fala de ${((t.p.ve - t.p.vs) - t.cortaIni - t.cortaFim).toFixed(2).replace('.', ',')} s · ${isFinite(t.p.loud) ? t.p.loud.toFixed(1).replace('.', ',') + ' LUFS' : ''}${this.cfg.nivelar ? ` · nivelado ${g >= 0 ? '+' : ''}${g.toFixed(1).replace('.', ',')} dB` : ''}`;
    box.querySelector('#mtITxt').textContent = t.transcrevendo ? 'Transcrevendo…' : t.texto ? `“${t.texto}”` : t.erroTx ? `Não transcrevi: ${t.erroTx}` : '—';
    box.querySelector('#mtIAtL').textContent = ini ? 'Silêncio antes da 1ª palavra (ms)' : 'Atropelo com o anterior (ms)';
    val('mtIAt', ini ? ms(this.cfg.lead) : ms(t.atropelo ?? this.cfg.atropelo));
    val('mtICi', ms(t.cortaIni)); val('mtICf', ms(t.cortaFim)); val('mtIG', t.ganhoDb);
    box.querySelector('#mtIAt').title = ini ? '' : 'Positivo: a fala deste take começa antes de a anterior terminar. Negativo: respiro entre as duas.';
    box.querySelector('#mtITirar').textContent = t.ativo ? 'Tirar da montagem' : 'Voltar para a montagem';
    for (const id of ['mtIAnt', 'mtIDep']) box.querySelector('#' + id).disabled = !t.ativo;
  }
}

// botões "voltar" da lista de takes fora (delegado: a lista é redesenhada)
export function ligarFora(m) {
  $('mtFora').addEventListener('click', e => { const b = e.target.closest('[data-volta]'); if (!b) return; const t = m.takes.find(z => z.id === +b.dataset.volta); if (t) { m.alternarAtivo(t); m.sel = t.id; m.inspetor(); } });
}
