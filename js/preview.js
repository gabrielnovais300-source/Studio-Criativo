// Prévia ao vivo da edição: toca a narração (+ música) e, por cima, o trecho de cada take
// recortado em 9:16, com a mesma legenda e os mesmos selos da gravação final.
import { W, H, framingFor, makeOverlay, loadFonts, drawVideoLayer } from './render.js?v=21';
import { openVideo, seek } from './video.js?v=21';

const SCALE = 0.5; // a prévia desenha em 540×960 (metade), a gravação em 1080×1920

export class Preview {
  constructor(canvas, { onTime = () => {}, onState = () => {} } = {}) {
    this.c = canvas; this.c.width = W * SCALE; this.c.height = H * SCALE;
    this.g = canvas.getContext('2d', { alpha: false });
    this.onTime = onTime; this.onState = onState;
    this.els = new Map(); this.t = 0; this.playing = false; this.p = null; this.ac = null; this.src = [];
    this.raf = 0; this.drawBlank();
    // camada do vídeo separada: se o quadro novo ainda não chegou (busca em andamento), repete o último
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
    for (const [id, v] of this.els) if (!p.videos.some(x => x.id === id)) { v.pause(); URL.revokeObjectURL(v.src); v.remove(); this.els.delete(id); }
    await this.seek(this.t);
    if (wasPlaying) this.play();
  }
  stickerTimeline() { return this.overlay ? this.overlay.timeline : null; }

  async el(vid) {
    if (!this.els.has(vid.id)) this.els.set(vid.id, openVideo(vid.file));
    return this.els.get(vid.id);
  }
  slotAt(t) {
    const s = this.p.slots; let lo = 0, hi = s.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m].t0 <= t) lo = m; else hi = m - 1; }
    return lo;
  }
  target(t) {
    const k = this.slotAt(t), s = this.p.slots[k], pl = this.p.plan[k];
    if (!pl || pl.faltou) return { k, vid: null };
    const vid = this.p.videos.find(v => v.id === pl.videoId);
    const shot = vid && (vid.shots || []).find(x => x.id === pl.shotId);
    return { k, vid, at: pl.in + Math.max(0, t - s.t0), fim: pl.in + (s.t1 - s.t0), crop: framingFor(vid, shot, this.p.stickers, pl) };
  }
  paint(v, crop, t) {
    const lg = this.lg;
    if (v === null || (v && v.readyState >= 2 && !v.seeking)) { lg.setTransform(SCALE, 0, 0, SCALE, 0, 0); drawVideoLayer(lg, v, crop, this.p && this.p.stickers); lg.setTransform(1, 0, 0, 1, 0, 0); }
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.lf, 0, 0);
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0); this.overlay && this.overlay(t);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  async seek(t) {
    if (!this.p) return;
    this.t = Math.max(0, Math.min(t, this.duration));
    if (this.playing) { this.stopAudio(); this.startAudio(this.t); this.cur = null; return; }
    const tg = this.target(this.t); const tok = (this.seekTok = (this.seekTok || 0) + 1);
    let v = null;
    if (tg.vid) { v = await this.el(tg.vid); try { await seek(v, tg.at); } catch {} }
    if (tok !== this.seekTok) return;
    this.paint(v, tg.crop, this.t); this.onTime(this.t);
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
      const gn = this.ac.createGain(); gn.gain.value = Math.pow(10, (this.p.musicaDb ?? -20) / 20);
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
    this.playing = true; this.startAudio(this.t); this.cur = null; this.onState(true);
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
    for (const v of this.els.values()) v.then(x => x.pause());
    this.onState(false);
  }
  toggle() { this.playing ? this.pause() : this.play(); }

  frame(t) {
    const tg = this.target(t);
    if (!tg.vid) { this.paint(null, null, t); this.onTime(t); return; }
    const pv = this.els.get(tg.vid.id);
    if (!pv) { this.el(tg.vid); this.paint(undefined, null, t); this.onTime(t); return; }
    pv.then(v => {
      if (!this.playing) return;
      const key = tg.k;
      if (this.cur !== key) { // entrou num take novo: posiciona e toca
        this.cur = key; for (const [id, o] of this.els) if (id !== tg.vid.id) o.then(x => x.pause());
        v.currentTime = tg.at; v.play().catch(() => {});
      } else {
        if (!v.seeking && Math.abs(v.currentTime - tg.at) > 0.35) v.currentTime = tg.at;
        // nunca deixa o vídeo cru passar do ponto de saída do take (logo adiante pode vir outra cena): segura o quadro
        if (!v.seeking && v.currentTime >= tg.fim - 0.03) { if (!v.paused) v.pause(); }
        else if (v.paused && !v.seeking) v.play().catch(() => {});
      }
      this.paint(v, tg.crop, t);
      // deixa o próximo take já posicionado se for de outro vídeo
      const s = this.p.slots[key]; const nx = this.p.plan[key + 1];
      if (nx && !nx.faltou && s.t1 - t < 0.45 && nx.videoId !== tg.vid.id && this.preK !== key + 1) {
        this.preK = key + 1; const nv = this.p.videos.find(x => x.id === nx.videoId);
        if (nv) this.el(nv).then(e => { if (e.paused) e.currentTime = nx.in; });
      }
    });
    this.onTime(t);
  }
  destroy() { this.pause(); for (const v of this.els.values()) v.then(x => { URL.revokeObjectURL(x.src); x.remove(); }); this.els.clear(); }
}
