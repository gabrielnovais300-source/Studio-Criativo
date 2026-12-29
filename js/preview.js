// Prévia ao vivo da edição: toca a narração (+ música) e, por cima, o trecho de cada take
// recortado em 9:16, com a mesma legenda e os mesmos selos da gravação final.
//
// Sem travar nos cortes: cada take tem o SEU <video>, já posicionado no ponto de entrada antes do corte (o take
// atual e os dois seguintes). No corte é só dar play. Antes a prévia usava um <video> por vídeo cru e buscava o
// ponto de entrada na hora do corte — a imagem parava uns décimos de segundo, principalmente quando dois takes
// seguidos vinham do mesmo vídeo cru, e o corte parecia atrasado em relação à fala.
import { W, H, framingFor, makeOverlay, loadFonts, drawVideoLayer } from './render.js?v=114';
import { openVideo, seek } from './video.js?v=114';
import { remendosDoTake } from './apagador.js?v=114';
import { janelaNaMarra } from './corte-limpo.js?v=114';

const SCALE = 0.5;      // a prévia desenha em 540×960 (metade), a gravação em 1080×1920
const ADIANTE = 3;      // takes seguintes já posicionados
const MAX_POR_VIDEO = 4, MAX_TOTAL = 10;

// take mais curto que a fala (ate = onde a cena acaba): passa mais devagar, igual ao vídeo gravado (js/render.js)
const passo = (i) => { const d = i.s.t1 - i.s.t0, L = i.pl.ate ? i.pl.ate - i.pl.in : Infinity; return L < d - 0.02 && L > 0 ? Math.max(0.4, L / d) : 1; };
export class Preview {
  constructor(canvas, { onTime = () => {}, onState = () => {} } = {}) {
    this.c = canvas; this.c.width = W * SCALE; this.c.height = H * SCALE;
    this.g = canvas.getContext('2d', { alpha: false });
    this.onTime = onTime; this.onState = onState;
    this.t = 0; this.playing = false; this.p = null; this.ac = null; this.src = [];
    this.livres = new Map();   // videoId → [<video>] parados, prontos para outro take
    this.uso = new Map();      // k → { k, vid, in, fim, el (Promise), e (<video> quando pronto), ok }
    this.raf = 0; this.cur = -1; this.drawBlank();
    // camada do vídeo separada: se o quadro novo ainda não chegou, repete o último (nunca pisca preto)
    this.lf = document.createElement('canvas'); this.lf.width = this.c.width; this.lf.height = this.c.height;
    this.lg = this.lf.getContext('2d', { alpha: false }); this.lg.fillStyle = '#000'; this.lg.fillRect(0, 0, this.lf.width, this.lf.height);
  }
  drawBlank(msg) {
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, this.c.width, this.c.height);
    if (msg) { g.fillStyle = '#8d8e96'; g.font = '600 18px Inter, sans-serif'; g.textAlign = 'center'; g.fillText(msg, this.c.width / 2, this.c.height / 2); }
  }
  get duration() { return this.p ? this.p.narration.duration : 0; }

  async setProject(p) {
    const wasPlaying = this.playing; this.pause();
    this.p = p; await loadFonts();
    this.g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    this.overlay = makeOverlay(this.g, { blocks: p.blocks, stickers: p.stickers, legenda: p.legenda, dur: p.narration.duration });
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.nb = null; this.t = Math.min(this.t, this.duration);
    // o plano mudou: todos os <video> voltam para a reserva; os de vídeos que saíram do projeto são fechados
    for (const k of [...this.uso.keys()]) this.soltar(k);
    for (const [id, l] of this.livres) if (!p.videos.some(x => x.id === id)) { for (const e of l) this.fechar(e); this.livres.delete(id); }
    this.cur = -1;
    await this.seek(this.t);
    if (wasPlaying) this.play();
  }
  stickerTimeline() { return this.overlay ? this.overlay.timeline : null; }

  fechar(e) { Promise.resolve(e).then(x => { try { x.pause(); URL.revokeObjectURL(x.src); x.remove(); } catch {} }).catch(() => {}); }
  total() { let n = this.uso.size; for (const l of this.livres.values()) n += l.length; return n; }
  // <video> para um take: reaproveita um parado do mesmo vídeo cru ou abre outro
  pegar(vid) {
    const l = this.livres.get(vid.id);
    if (l && l.length) return l.pop();
    return openVideo(vid.file);
  }
  soltar(k) {
    const u = this.uso.get(k); if (!u) return;
    this.uso.delete(k); u.solto = true; if (u.rem) { u.rem.fechar(); u.rem = null; }
    u.el.then(e => {
      try { e.pause(); e.playbackRate = 1; } catch {}
      const l = this.livres.get(u.vid.id) || []; this.livres.set(u.vid.id, l);
      if (l.length >= MAX_POR_VIDEO || this.total() >= MAX_TOTAL) this.fechar(e); else l.push(Promise.resolve(e));
    }).catch(() => {});
  }
  slotAt(t) {
    const s = this.p.slots; let lo = 0, hi = s.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m].t0 <= t) lo = m; else hi = m - 1; }
    return lo;
  }
  info(k) {
    const s = this.p.slots[k], pl = this.p.plan[k];
    if (!s || !pl || pl.faltou) return null;
    const vid = this.p.videos.find(v => v.id === pl.videoId); if (!vid || !vid.file) return null;
    const shot = (vid.shots || []).find(x => x.id === pl.shotId);
    return { k, s, pl, vid, crop: framingFor(vid, shot, this.p.stickers, { ...pl, out: Math.max(pl.out || 0, pl.in + s.t1 - s.t0) }) };
  }
  // posiciona (sem tocar) o <video> do take k no ponto de entrada
  preparar(k, at) {
    if (k < 0 || !this.p || k >= this.p.slots.length) return null;
    const i = this.info(k); if (!i) return null;
    let u = this.uso.get(k);
    if (u && (u.vid.id !== i.vid.id || Math.abs(u.in - i.pl.in) > 1e-3)) { this.soltar(k); u = null; }
    if (u) return u;
    const ponto = at ?? i.pl.in;
    u = { k, vid: i.vid, in: i.pl.in, fim: Math.min(i.pl.in + (i.s.t1 - i.s.t0), i.pl.ate || Infinity), crop: i.crop, e: null, ok: false, alvo: ponto };
    u.el = Promise.resolve(this.pegar(i.vid)).then(async e => { try { e.pause(); await seek(e, ponto); } catch {} if (this.uso.get(k) === u) { u.e = e; u.ok = true; } return e; });
    u.el.catch(() => {});
    this.uso.set(k, u);
    // take com escrita na tela: apaga em segundo plano (o mesmo resultado serve para a gravação) e troca assim que ficar pronto
    if (u.crop && u.crop.escrita) remendosDoTake(u.crop.escrita).then(r => { if (!r) return; if (u.solto) { r.fechar(); return; } u.rem = r; u.crop = { ...u.crop, remendos: r }; if (!this.playing && this.p && u.ok && this.slotAt(this.t) === k) this.paint(u.e, u.crop, this.t); }, e => { console.warn('prévia sem apagar a escrita:', e && e.message || e); const c = janelaNaMarra(u.crop); if (!c || u.solto) return; u.crop = c; if (!this.playing && this.p && u.ok && this.slotAt(this.t) === k) this.paint(u.e, u.crop, this.t); });
    return u;
  }
  // mantém só o take atual e os próximos; o resto volta para a reserva
  janela(k) {
    for (const kk of [...this.uso.keys()]) if (kk < k || kk > k + ADIANTE) this.soltar(kk);
    for (let d = 1; d <= ADIANTE; d++) this.preparar(k + d);
  }
  paint(v, crop, t, mix = null) {
    const lg = this.lg;
    const pintou = v === null || (v && v.readyState >= 2 && !v.seeking);
    if (pintou) { lg.setTransform(SCALE, 0, 0, SCALE, 0, 0); drawVideoLayer(lg, v, crop, this.p && this.p.stickers); lg.setTransform(1, 0, 0, 1, 0, 0); }
    // fade entre os takes (igual ao vídeo final): o take seguinte entra sobreposto nos últimos quadros do atual
    if (pintou && mix && mix.e && mix.e.readyState >= 2 && !mix.e.seeking && mix.a > 0) {
      if (!this.mf) { this.mf = document.createElement('canvas'); this.mf.width = this.lf.width; this.mf.height = this.lf.height; this.mg = this.mf.getContext('2d', { alpha: false }); }
      this.mg.setTransform(SCALE, 0, 0, SCALE, 0, 0); drawVideoLayer(this.mg, mix.e, mix.crop, this.p && this.p.stickers); this.mg.setTransform(1, 0, 0, 1, 0, 0);
      lg.save(); lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalAlpha = Math.min(1, mix.a); lg.drawImage(this.mf, 0, 0); lg.restore();
    }
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.lf, 0, 0);
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0); this.overlay && this.overlay(t);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // compatibilidade (testes antigos): alvo do tempo t
  target(t) {
    const k = this.slotAt(t), i = this.info(k);
    if (!i) return { k, vid: null };
    return { k, vid: i.vid, at: i.pl.in + Math.max(0, t - i.s.t0) * passo(i), fim: Math.min(i.pl.in + (i.s.t1 - i.s.t0), i.pl.ate || Infinity), crop: i.crop };
  }

  async seek(t) {
    if (!this.p) return;
    this.t = Math.max(0, Math.min(t, this.duration));
    if (this.playing) { this.stopAudio(); this.startAudio(this.t); this.cur = -1; return; }
    const k = this.slotAt(this.t), i = this.info(k); const tok = (this.seekTok = (this.seekTok || 0) + 1);
    if (!i) { this.paint(null, null, this.t); this.onTime(this.t); return; }
    const at = i.pl.in + Math.max(0, this.t - i.s.t0) * passo(i);
    const u = this.preparar(k); this.janela(k);
    let e = null; try { e = await u.el; await seek(e, at); } catch {}
    if (tok !== this.seekTok) return;
    this.paint(e, u.crop, this.t); this.onTime(this.t);
  }

  buffers() {
    if (this.nb) return;
    const n = this.p.narration;
    this.nb = this.ac.createBuffer(1, n.samples.length, n.sampleRate); this.nb.copyToChannel(n.samples, 0);
  }
  startAudio(t) {
    this.buffers();
    const s = this.ac.createBufferSource(); s.buffer = this.nb; s.connect(this.ac.destination); s.start(0, t);
    this.src = [s];
    if (this.p.music) {
      const m = this.ac.createBufferSource(); m.buffer = this.p.music; m.loop = true;
      const gn = this.ac.createGain(); gn.gain.value = Math.pow(10, (this.p.musicaDb ?? -30) / 20);
      m.connect(gn).connect(this.ac.destination); m.start(0, (t % this.p.music.duration)); this.src.push(m);
    }
    this.t0 = this.ac.currentTime - t;
  }
  stopAudio() { for (const s of this.src) { try { s.stop(); } catch {} } this.src = []; }

  async play() {
    if (!this.p || this.playing) return;
    if (this.t >= this.duration - 0.05) this.t = 0;
    if (!this.ac) this.ac = new AudioContext({ sampleRate: 48000 });
    try { await this.ac.resume(); } catch {}
    // o take de partida e os próximos já posicionados antes de soltar o som
    const k0 = this.slotAt(this.t), i0 = this.info(k0);
    if (i0) { const u = this.preparar(k0, i0.pl.in + Math.max(0, this.t - i0.s.t0)); this.janela(k0); await Promise.race([u.el, new Promise(r => setTimeout(r, 600))]).catch(() => {}); }
    this.playing = true; this.startAudio(this.t); this.cur = -1; this.onState(true);
    const loop = () => {
      if (!this.playing) return;
      const t = this.ac.currentTime - this.t0; this.t = t;
      if (t >= this.duration) { this.pause(); this.t = this.duration; this.onTime(this.t); return; }
      this.frame(t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  pause() {
    if (!this.playing) return;
    this.playing = false; cancelAnimationFrame(this.raf); this.stopAudio();
    for (const u of this.uso.values()) if (u.e) { try { u.e.pause(); u.e.playbackRate = 1; } catch {} }
    this.onState(false);
  }
  toggle() { this.playing ? this.pause() : this.play(); }

  frame(t) {
    const k = this.slotAt(t), i = this.info(k);
    if (!i) { if (this.cur !== k) { this.cur = k; for (const u of this.uso.values()) if (u.e) u.e.pause(); } this.paint(null, null, t); this.onTime(t); return; }
    const vel = passo(i), want = Math.min(i.pl.in + Math.max(0, t - i.s.t0) * vel, i.pl.ate ? Math.max(i.pl.in, i.pl.ate - 0.04) : Infinity); // v99: o take do brinde segura o último quadro
    const u = this.preparar(k, want);
    if (this.cur !== k) {
      // corte: para o take anterior e solta o novo (já parado no ponto de entrada)
      const ant = this.uso.get(this.cur); if (ant && ant.e) { try { ant.e.pause(); } catch {} }
      this.cur = k; this.janela(k);
      if (u.ok) { if (Math.abs(u.e.currentTime - want) > 0.25) u.e.currentTime = want; u.e.playbackRate = vel; u.e.play().catch(() => {}); }
    }
    if (u.ok) {
      const e = u.e;
      if (e.paused && !e.seeking && e.currentTime < u.fim - 0.03) e.play().catch(() => {});
      // acompanha a fala sem buscar (busca = imagem parada): acelera ou desacelera um pouco até alcançar
      const dif = e.currentTime - want;
      if (!e.seeking) {
        if (Math.abs(dif) > 0.6) e.currentTime = want;
        else e.playbackRate = vel * (dif < -0.05 ? 1.15 : dif > 0.05 ? 0.88 : 1);
      }
      // nunca passa do ponto de saída do take (logo adiante pode vir outra cena): segura o quadro
      if (!e.seeking && e.currentTime >= u.fim - 0.03 && !e.paused) e.pause();
      const F = this.p.fade || 0, falta = i.s.t1 - t; let mix = null;
      if (F > 0 && falta < F) { const n = this.uso.get(k + 1); if (n && n.ok) mix = { e: n.e, crop: n.crop, a: 1 - falta / F }; }
      this.paint(e, u.crop, t, mix);
    } else this.paint(undefined, null, t);
    this.onTime(t);
  }
  destroy() {
    this.pause();
    for (const u of this.uso.values()) { u.solto = true; if (u.rem) u.rem.fechar(); this.fechar(u.el); }
    for (const l of this.livres.values()) for (const e of l) this.fechar(e);
    this.uso.clear(); this.livres.clear();
  }
}
