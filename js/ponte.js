// Ponte estúdio → timeline. Transforma o criativo montado (takes, narração, legenda, selos, enquadramento)
// num projeto da timeline, quadro a quadro igual ao que o "Gravar vídeo final" grava:
//  · cada take começa e termina no MESMO quadro (a conta é a do render: o corte cai em round(t1 × fps));
//  · o enquadramento vira posição e escala do clipe; o letreiro queimado continua coberto;
//  · a legenda vira clipes de texto no estilo do estúdio, nos quadros exatos em que ela aparece;
//  · os selos (preço, desconto, oferta, CTA) viram imagens com a mesma entrada e saída;
//  · a narração (já sem as pausas) entra em zero; a música entra baixa e some no fim.
// Nada aqui grava vídeo: só descreve a edição para a timeline abrir.
import { W, H, paletaDe, MOLDURA, cropFor, cover, frameRect, framingFor, stickerDrawers, stickerTimeline, captionGroups, pop, loadFonts, legendaEscondida } from './render.js?v=114';
import { janelaNaMarra } from './corte-limpo.js?v=114';
import { stickerDrawersMov, stickerTimelineMov, movHides, entradaMov, saidaMov } from './mov.js?v=103';
import { selosNovos, movimentoDoSelo, LEGENDAS_NOVAS } from './presets.js?v=86';
import { clipeLimpo } from './apagador-clipe.js?v=114';
import { ESTILOS, idDoEstilo, faixa, ehKaraoke } from './ponte-legenda.js?v=114';

export const VERSAO_PONTE = 1;
const P = (v) => ({ v, k: [] });
const r4 = (x) => Math.round(x * 1e4) / 1e4;

// ---------- identidades estáveis (o mesmo arquivo vira sempre a mesma mídia; nada é guardado em dobro) ----------
export function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
const chave = (s) => fnv(s) + fnv(s.split('').reverse().join('') + '#' + s.length);
async function digest(buf) {
  try { const d = new Uint8Array(await crypto.subtle.digest('SHA-1', buf)); return [...d.slice(0, 9)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch { const u = new Uint8Array(buf); let s = ''; const passo = Math.max(1, Math.floor(u.length / 4096)); for (let i = 0; i < u.length; i += passo) s += String.fromCharCode(u[i]); return chave(s + u.length); }
}
const idArquivo = (f) => 'ast_e' + chave(`${f.name}|${f.size}|${f.lastModified || 0}`);

// ---------- tempo em quadros ----------
// O render grava round(dur × fps) quadros; o take k vai até round(t1 × fps) e o último vai até o fim.
export function quadrosDosTakes(slots, dur, fps) {
  const nF = Math.round(dur * fps), takes = []; let fi = 0;
  for (let k = 0; k < slots.length; k++) {
    const fEnd = k === slots.length - 1 ? nF : Math.round(slots[k].t1 * fps);
    if (fEnd - fi <= 0) continue;
    takes.push({ k, f0: fi, f1: fEnd }); fi = fEnd;
  }
  return { nF, takes };
}
// início e duração de um clipe que ocupa os quadros [f0, f1): início + duração nunca passa do quadro f1
// (um bit a mais faria o clipe aparecer num quadro extra na exportação)
export function intervalo(f0, f1, fps) {
  const start = f0 / fps, fim = f1 / fps; let d = fim - start;
  while (start + d > fim) d -= Number.EPSILON * Math.max(1, fim);
  return { start, duration: d };
}
// lista de valores por quadro → keyframes (só onde o valor muda; entre eles a timeline interpola em linha reta,
// então em cada quadro o valor é exatamente o do estúdio)
export function keyframes(vals, fps, fixo = null) {
  const n = vals.length; if (!n) return P(fixo ?? 100);
  if (vals.every(v => v === vals[0])) return P(vals[0]);
  const k = [];
  for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || vals[i] !== vals[i - 1] || vals[i] !== vals[i + 1]) k.push({ t: i / fps, v: vals[i], ease: 'linear' });
  return { v: vals[n - 1], k };
}

// ---------- enquadramento do take → posição e escala do clipe ----------
// crop = janela {z, cx, cy} (ou o corte antigo {zoom, ax, ay}); destino = retângulo do quadro onde o vídeo aparece.
// Devolve o que a timeline precisa (clipe com encaixe "fill", centro do quadro como origem) e o trecho do vídeo cru
// que fica à vista.
export function transformDoTake(vw, vh, crop, destino = [0, 0, W, H]) {
  const [dx, dy, dw, dh] = destino; let sx, sy, sw;
  if (crop && crop.z) [sx, sy, sw] = frameRect(vw, vh, crop, dw, dh);
  else { const [x, y, w] = cover(vw, vh, crop && crop.zoom ? crop : cropFor('C'), dw, dh); const s = w / vw; sx = -x / s; sy = -y / s; sw = dw / s; }
  const k = dw / sw, f = Math.max(W / vw, H / vh);
  return { escala: 100 * k / f, x: dx + (vw / 2 - sx) * k - W / 2, y: dy + (vh / 2 - sy) * k - H / 2, k, visivel: [sx, sy, sw, dh / k] };
}
// escrita que não deu para apagar (caixas no quadro 9:16 de base) → regiões no vídeo cru, só a parte que aparece na janela
export function regioesDoLetreiro(vw, vh, crop, destino, visivel) {
  if (!crop || !crop.escrita) return [];
  const [, , dw, dh] = destino, s0 = Math.max(dw / vw, dh / vh), bw = dw / s0, bh = dh / s0, bx = (vw - bw) / 2, by = (vh - bh) / 2, m = 0.012;
  const [vx, vy, vW, vH] = visivel, out = [];
  crop.escrita.caixas.forEach((b, i) => {
    const x0 = Math.max(vx, bx + (b[0] - m) * bw), y0 = Math.max(vy, by + (b[1] - m) * bh), x1 = Math.min(vx + vW, bx + (b[2] + m) * bw), y1 = Math.min(vy + vH, by + (b[3] + m) * bh);
    if (x1 - x0 < 1 || y1 - y0 < 1) return;
    out.push({ id: 'rg_e' + i, t0: r4(Math.max(0, crop.escrita.a - 0.1)), t1: r4(crop.escrita.b + 0.1), x: x0 / vw, y: y0 / vh, w: (x1 - x0) / vw, h: (y1 - y0) / vh, label: 'Escrita do vídeo' });
  });
  return out;
}

// ---------- legenda: em que quadros cada frase aparece ----------
// Repete a conta do desenho final quadro a quadro (inclusive a regra de a legenda sair enquanto o preço aparece).
export function legendasPorQuadro({ blocks, legenda, st, nF, fps, cfg: cfgL = null, selosMov = false }) {
  if (!legenda || legenda === 'nenhuma') return { grupos: [], trechos: [] };
  const mov = legenda === 'mov', escondeMov = mov || selosMov;
  const grupos = mov ? blocks : captionGroups(blocks, legenda);
  const trechos = []; let cur = -1, f0 = 0;
  for (let f = 0; f <= nF; f++) {
    let i = -1;
    if (f < nF) {
      const t = f / fps;
      if (escondeMov) { i = grupos.findIndex(b => t >= b.start && t < b.end); if (i >= 0 && movHides(st, t, grupos[i])) i = -1; }
      else { i = grupos.findIndex(b => t >= b.start && t < b.end); if (i >= 0 && legendaEscondida(st, t, grupos[i], cfgL)) i = -1; }
    }
    if (i !== cur) { if (cur >= 0) trechos.push({ i: cur, f0, f1: f }); cur = i; f0 = f; }
  }
  return { grupos, trechos };
}
// palavras do clipe: o texto que aparece, palavra a palavra, com o tempo de cada uma (relativo ao clipe)
function palavrasDoGrupo(b, inicioClipe) {
  const partes = String(b.text || '').trim().split(/\s+/).filter(Boolean), ws = b.words || [], n = partes.length || 1, d = (b.end - b.start) / n;
  return partes.map((text, i) => {
    const w = ws[i];
    if (ws.length) return w && w.start != null ? { text, start: r4(w.start - inicioClipe), end: r4((w.end ?? w.start + 0.2) - inicioClipe) } : { text, start: null, end: null };
    // sem tempos por palavra: divisão igual (a mesma do desenho; o +0,05 compensa a antecipação do karaokê)
    return { text, start: r4(b.start + i * d + 0.05 - inicioClipe), end: r4(b.start + (i + 1) * d - inicioClipe) };
  });
}

// ---------- selos: imagem + quadros + animação ----------
function novaTela(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const paraBlob = (c) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('não consegui gerar a imagem')), 'image/png'));
// recorta a tela no desenho (pixels com alguma opacidade)
function recorte(c) {
  const g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) { const o = y * w * 4; for (let x = 0; x < w; x++) if (d[o + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null;
  const out = novaTela(x1 - x0 + 1, y1 - y0 + 1); out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { c: out, x0, y0 };
}
const NOME_SELO = { cta: 'CTA', preco: 'Preço', desconto: 'Desconto', oferta: 'Oferta', pormenos: 'Por menos de' };

export function selosPorQuadro({ blocks, stickers, legenda, dur, nF, fps }) {
  const mov = legenda === 'mov' || (stickers && stickers.variante === 'mov');
  const tela = novaTela(W, H), g = tela.getContext('2d');
  let draws, st;
  if (mov) { const cfg = stickers || { cta: true }; draws = { ...stickerDrawersMov(g, cfg), ...selosNovos(g, cfg) }; st = stickerTimelineMov(blocks, cfg, dur); }
  else {
    const cfg = stickers ? { ...stickers, variante: /^karaoke/.test(legenda || '') ? 'contorno' : 'caixa' } : null;
    draws = cfg ? stickerDrawers(g, cfg) : {}; st = cfg ? stickerTimeline(blocks, cfg, dur, legenda || 'nenhuma') : { tl: [], tPreco: null, tPrecoFim: null, tCta: dur + 1 };
  }
  const itens = [], cfgM = mov ? (stickers || { cta: true }) : stickers;
  st.tl.forEach((s, ordem) => {
    if (!draws[s.k]) return;
    let f0 = -1, f1 = -1; const esc = [], rot = [], dys = [], mv = movimentoDoSelo(s.k, cfgM);
    for (let f = 0; f < nF; f++) {
      const t = f / fps; if (t < s.a || t >= s.b) continue;
      if (f0 < 0) f0 = f; f1 = f + 1;
      const m = mv ? mv(t - s.a) : null; dys.push(m ? m.dy : 0);
      if (mov) { const pin = entradaMov(t - s.a), pout = s.b < dur ? saidaMov(s.b - t) : 1, sc = pin * pout; esc.push(sc < 0.02 ? 0 : 100 * sc * (m ? m.s : 1)); rot.push(sc < 0.02 ? 0 : -8 * (1 - pin) - 28 * (1 - pout) + (m ? m.rot : 0)); }
      else { let sc = s.re ? 1 : pop(t - s.a); if (s.b - t < 0.12 && s.b < dur) sc *= Math.max(0.05, (s.b - t) / 0.12); esc.push(100 * sc * (m ? m.s : 1)); rot.push(m ? m.rot : 0); }
    }
    if (f0 < 0) return;
    itens.push({ k: s.k, y: s.y, mult: s.esc || 1, f0, f1, esc, rot, dys, ordem });
  });
  // uma imagem por selo diferente (o mesmo selo pode entrar mais de uma vez)
  const imagens = new Map();
  const imagemDe = (it) => {
    const id = `${it.k}|${it.y}|${it.mult}`;
    if (!imagens.has(id)) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      draws[it.k](W / 2, H * it.y, it.mult, 0);
      const r = recorte(tela);
      imagens.set(id, r ? { ...r, w: r.c.width, h: r.c.height, k: it.k } : null);
    }
    return imagens.get(id);
  };
  for (const it of itens) it.img = imagemDe(it);
  return { st, itens: itens.filter(it => it.img), mov };
}
// moldura (modelo com o vídeo num quadro branco): fundo + sombra + borda, com um buraco onde o vídeo aparece
function telaDaMoldura(stickers) {
  const pal = paletaDe(stickers), M = MOLDURA, b = 8;
  const c = novaTela(W, H), g = c.getContext('2d');
  g.fillStyle = pal.fundo; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
  g.fillStyle = '#fff'; g.fillRect(M.x - b + 18, M.y - b + 18, M.w + 2 * b, M.h + 2 * b); g.restore();
  g.fillStyle = '#fff'; g.fillRect(M.x - b, M.y - b, M.w + 2 * b, M.h + 2 * b);
  g.clearRect(M.x, M.y, M.w, M.h);
  return c;
}

// ---------- áudio ----------
// WAV em ponto flutuante de 32 bits: a narração passa para a timeline sem perder nada
export function wavFloat(canais, sr) {
  const n = canais[0].length, ch = canais.length, buf = new ArrayBuffer(44 + n * ch * 4), v = new DataView(buf);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 4, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 4, true); v.setUint16(32, ch * 4, true); v.setUint16(34, 32, true); s(36, 'data'); v.setUint32(40, n * ch * 4, true);
  const out = new Float32Array(buf, 44);
  if (ch === 1) out.set(canais[0]); else for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) out[i * ch + c] = canais[c][i];
  return buf;
}

// ---------- clipes ----------
const AUDIO0 = () => ({ detached: false, fadeIn: 0, fadeOut: 0, fadeCurve: 'power', stem: 'full', denoise: 0, muted: false, voice: null });
function clipe(id, type, o) {
  return {
    id, type, trackId: o.trackId, assetId: o.assetId || null, name: o.name || type, start: o.start, duration: o.duration, in: o.in || 0,
    enabled: true, reverse: false, frameBlend: false, uniform: true, fit: o.fit || 'fit', blend: 'normal', crop: { l: 0, t: 0, r: 0, b: 0 },
    props: { x: P(0), y: P(0), scaleX: P(100), scaleY: P(100), rotation: P(0), anchorX: P(0), anchorY: P(0), opacity: P(100), speed: P(1), volume: P(0), pan: P(0), ...(o.props || {}) },
    effects: o.effects || [], transitionIn: null, audio: { ...AUDIO0(), ...(o.audio || {}) }, linkId: null, groupId: null, color: null, ...(o.extra || {}),
  };
}
const trilha = (id, kind, name, extra = {}) => ({ id, kind, name, locked: false, hidden: false, muted: false, solo: false, gainDb: 0, pan: 0, height: kind === 'audio' ? 64 : 58, ...extra });
const curto = (s, n = 34) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

async function medidasDoVideo(vid) {
  if (vid.width && vid.height) return { w: vid.width, h: vid.height, dur: vid.duration || vid.dur || 0 };
  const v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; const url = URL.createObjectURL(vid.file);
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('não abriu ' + vid.name)); v.src = url; setTimeout(() => rej(new Error('demorou para abrir ' + vid.name)), 15000); });
    return { w: v.videoWidth, h: v.videoHeight, dur: v.duration };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}

// assinatura do que importa na edição (para saber se a timeline foi mexida à mão e se o estúdio mudou)
export function assinar(p) {
  const pr = (o) => o ? Object.keys(o).sort().map(k => [k, r4(o[k].v), (o[k].k || []).map(q => [r4(q.t), r4(q.v)])]) : 0;
  const clips = Object.values(p.clips || {}).map(c => [c.id, c.type, c.trackId, c.assetId, r4(c.start), r4(c.duration), r4(c.in), c.enabled !== false, c.fit, pr(c.props),
    c.crop ? [c.crop.l, c.crop.t, c.crop.r, c.crop.b] : 0, c.text ? [c.text.content, c.text.size, c.text.font] : 0,
    c.caption ? [c.caption.style, c.caption.highlight, (c.caption.words || []).map(w => [w.text, w.start == null ? null : r4(w.start)]), c.caption.entrada ? r4(c.caption.entrada.t0) : 0] : 0,
    (c.effects || []).map(f => [f.type, f.enabled !== false, f.data && f.data.mode, ((f.data && f.data.regions) || []).length]),
    c.transitionIn ? [c.transitionIn.type, c.transitionIn.duration] : 0, !!(c.audio && c.audio.muted), c.audio ? c.audio.fadeOut : 0]).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const tracks = (p.tracks || []).map(t => [t.id, t.kind, !!t.hidden, !!t.muted, t.gainDb || 0]);
  const marks = (p.markers || []).map(m => [r4(m.time), m.label || '']);
  return chave(JSON.stringify([p.settings.width, p.settings.height, p.settings.fps, tracks, clips, marks, p.master ? p.master.gainDb : 0]));
}

/**
 * Monta o projeto da timeline.
 * e = { nome, versao, produto, fps, slots, plan, videos, narration {samples, sampleRate, duration}, blocks, legenda, stickers,
 *       music (AudioBuffer), musicFile (File), musicaDb, partes [texto por take], sync [{d, st}] }
 * → { project, media: Map(idDaMídia → Blob), resumo }
 */
export async function montarProjeto(e) {
  await loadFonts();
  const fps = e.fps || 30, dur = e.narration.duration, { nF, takes } = quadrosDosTakes(e.slots, dur, fps);
  const cfg = e.stickers || null, legenda = e.legenda || 'nenhuma', moldura = !!(cfg && cfg.moldura);
  const destino = moldura ? [MOLDURA.x, MOLDURA.y, MOLDURA.w, MOLDURA.h] : [0, 0, W, H];
  const media = new Map(), assets = {}, clips = {}, markers = [], tracks = [];

  // --- selos e legenda (mesmas contas do desenho final) ---
  const selos = selosPorQuadro({ blocks: e.blocks, stickers: cfg, legenda, dur, nF, fps });
  const leg = legendasPorQuadro({ blocks: e.blocks, legenda, st: selos.st, nF, fps, cfg, selosMov: selos.mov });

  // trilhas de selos: cada selo vai na primeira em que não encosta em outro (faixa de baixo e meio aparecem juntos)
  const faixasSelo = [];
  for (const it of selos.itens) {
    let n = faixasSelo.findIndex(L => L.every(o => it.f0 >= o.f1 || it.f1 <= o.f0));
    if (n < 0) { n = faixasSelo.length; faixasSelo.push([]); }
    faixasSelo[n].push(it); it.faixa = n;
  }
  // de cima para baixo: selos (o último desenhado fica por cima), legenda, moldura, takes, narração, música
  for (let n = faixasSelo.length - 1; n >= 0; n--) tracks.push(trilha('trk_e_selo' + n, 'video', n ? 'Selos ' + (n + 1) : 'Selos'));
  if (leg.trechos.length) tracks.push(trilha('trk_e_leg', 'text', 'Legenda'));
  if (moldura) tracks.push(trilha('trk_e_mold', 'video', 'Moldura', { locked: true }));
  tracks.push(trilha('trk_e_takes', 'video', 'Takes'));
  tracks.push(trilha('trk_e_narr', 'audio', 'Narração'));
  if (e.music && e.musicFile) tracks.push(trilha('trk_e_mus', 'audio', 'Música'));

  // --- takes ---
  const medidas = new Map(); let cobertos = 0, semTake = 0;
  let nTk = 0;
  for (const tk of takes) {
    const p = e.plan[tk.k], sl = e.slots[tk.k];
    const vid = p && !p.faltou ? e.videos.find(v => v.id === p.videoId && v.file) : null;
    const { start, duration } = intervalo(tk.f0, tk.f1, fps);
    if (!vid) { semTake++; markers.push({ id: 'mk_e_falta' + tk.k, time: start, type: 'marker', label: `Take ${tk.k + 1} sem vídeo`, color: '#ff5252' }); continue; }
    if (!medidas.has(vid.id)) medidas.set(vid.id, await medidasDoVideo(vid));
    const shot = (vid.shots || []).find(x => x.id === p.shotId), crop0 = framingFor(vid, shot, cfg, p); let crop = crop0, m = medidas.get(vid.id), aid = idArquivo(vid.file), entrada = p.in, limpo = false;
    if (crop.escrita) { // v101: o take vai para a timeline já sem a escrita (um arquivo só dele, no lugar do vídeo cru)
      try { const c = await clipeLimpo(crop.escrita, `take-${tk.k + 1}-sem-escrita`, fps); limpo = true; if (c) { m = { ...m, w: c.w, h: c.h, dur: c.dur }; aid = idArquivo(c.file); entrada = 0; assets[aid] = { id: aid, name: c.file.name, kind: 'video', mime: 'video/mp4', size: c.file.size, duration: c.dur, width: c.w, height: c.h, hasAudio: false, internal: false, createdAt: 0, semAudio: true }; media.set(aid, c.file); } }
      catch (e) { console.warn('take sem escrita para a timeline:', e && e.message || e); crop = janelaNaMarra(crop) || crop; } // v114: em vez de cobrir com um borrão, o enquadramento tira a escrita
    }
    if (!assets[aid]) {
      assets[aid] = { id: aid, name: vid.name || vid.file.name, kind: 'video', mime: vid.file.type || 'video/mp4', size: vid.file.size, duration: m.dur, width: m.w, height: m.h, hasAudio: false, internal: false, createdAt: 0, semAudio: true };
      media.set(aid, vid.file);
    }
    const tr = transformDoTake(m.w, m.h, crop, destino);
    const regs = limpo ? [] : regioesDoLetreiro(m.w, m.h, crop, destino, tr.visivel);
    const effects = regs.length ? [{ id: 'fx_e_let' + tk.k, type: 'redact', enabled: true, params: { size: P(24), pad: P(0) }, data: { mode: 'fill', regions: regs } }] : [];
    if (regs.length) cobertos++;
    const id = 'clp_e_tk' + String(tk.k + 1).padStart(3, '0');
    clips[id] = clipe(id, 'video', { trackId: 'trk_e_takes', assetId: aid, name: `${tk.k + 1} · ${curto(sl.fala || (e.blocks[sl.b0] || {}).text)}`, start, duration, in: entrada, fit: 'fill',
      props: { scaleX: P(tr.escala), scaleY: P(tr.escala), x: P(tr.x), y: P(tr.y) }, effects, audio: { muted: true },
      extra: { estudio: { take: tk.k + 1, shot: p.shotId, f0: tk.f0, f1: tk.f1 } } });
    // fade entre os takes (o mesmo do vídeo final): fusão na entrada de cada take, menos o primeiro
    if (e.fade > 0 && nTk++ > 0) clips[id].transitionIn = { type: 'dissolve', duration: Math.min(e.fade, duration) };
  }

  // --- moldura ---
  if (moldura) {
    const blob = await paraBlob(telaDaMoldura(cfg)), aid = 'ast_e' + await digest(await blob.arrayBuffer());
    assets[aid] = { id: aid, name: 'moldura.png', kind: 'image', mime: 'image/png', size: blob.size, duration: null, width: W, height: H, hasAudio: false, internal: true, createdAt: 0 };
    media.set(aid, new File([blob], 'moldura.png', { type: 'image/png' }));
    const { start, duration } = intervalo(0, nF, fps);
    clips.clp_e_mold = clipe('clp_e_mold', 'image', { trackId: 'trk_e_mold', assetId: aid, name: 'Moldura', start, duration, fit: 'none' });
  }

  // --- legenda ---
  const idEst = idDoEstilo(legenda), E = idEst ? ESTILOS[idEst] : null;
  if (E) {
    const kar = /^karaoke/.test(E.estilo), mov = E.estilo === 'mov'; // (a moldura diminui as legendas que não são karaokê, como no vídeo final)
    const escala = mov ? (moldura ? 0.86 : 1) : (moldura && !kar ? 0.8 : 1);
    const F = faixa(idEst, escala), pal = paletaDe(cfg), fN = LEGENDAS_NOVAS[E.estilo]?.fonte;
    leg.trechos.forEach((tc, n) => {
      const b = leg.grupos[tc.i], { start, duration } = intervalo(tc.f0, tc.f1, fps);
      const words = palavrasDoGrupo(b, start);
      // entrada da frase (90% → 100% em 80 ms), contada do começo da fala como no desenho final: quem anima é o
      // próprio estilo, com o mesmo desenho do vídeo final (t0 = quando a fala começa, em relação ao clipe)
      const entrada = mov ? null : { t0: b.start - start, dur: 0.08 };
      const id = 'clp_e_lg' + String(n + 1).padStart(3, '0');
      clips[id] = clipe(id, 'caption', { trackId: 'trk_e_leg', name: curto(b.text, 40), start, duration,
        props: { y: P(F.ancora - H / 2), anchorY: P(F.y0 - F.h / 2) },
        extra: {
          text: { content: String(b.text || '').trim(), font: fN ? fN[0] : mov ? 'Poppins' : 'Montserrat', size: r4(E.base * escala), weight: fN ? fN[1] : mov ? 600 : E.estilo === 'italico' ? 700 : 900, italic: fN ? fN[2] : mov || E.estilo === 'italico', color: '#ffffff', stroke: '#000000', strokeWidth: kar ? 7 : 3.5,
            bg: '#000000', bgOpacity: 0, align: 'center', shadow: 0, shadowColor: '#000000', lineHeight: 1.15, letterSpacing: 0, animIn: 'none', animOut: 'none', animDur: 0.08 },
          caption: { words, style: idEst, highlight: pal.cor, maxWords: Math.max(1, words.length), ...(entrada ? { entrada } : {}) },
          estudio: { bloco: tc.i, f0: tc.f0, f1: tc.f1 },
        } });
    });
  }

  // --- selos ---
  const idsImg = new Map();
  for (const it of selos.itens) {
    const im = it.img; let aid = idsImg.get(im);
    if (!aid) {
      const blob = await paraBlob(im.c); aid = 'ast_e' + await digest(await blob.arrayBuffer()); idsImg.set(im, aid);
      const nome = `selo-${im.k}.png`;
      assets[aid] = { id: aid, name: nome, kind: 'image', mime: 'image/png', size: blob.size, duration: null, width: im.w, height: im.h, hasAudio: false, internal: true, createdAt: 0 };
      media.set(aid, new File([blob], nome, { type: 'image/png' }));
    }
    const { start, duration } = intervalo(it.f0, it.f1, fps);
    const id = `clp_e_sl${String(it.ordem + 1).padStart(2, '0')}`;
    clips[id] = clipe(id, 'image', { trackId: 'trk_e_selo' + it.faixa, assetId: aid, name: NOME_SELO[it.k] || it.k, start, duration, fit: 'none',
      props: { y: it.dys && it.dys.some(v => v) ? keyframes(it.dys.map(v => H * it.y - H / 2 + v), fps) : P(H * it.y - H / 2), anchorX: P(W / 2 - (im.x0 + im.w / 2)), anchorY: P(H * it.y - (im.y0 + im.h / 2)), scaleX: keyframes(it.esc, fps), scaleY: P(100), rotation: keyframes(it.rot, fps, 0) },
      extra: { estudio: { selo: it.k, f0: it.f0, f1: it.f1 } } });
  }

  // --- narração ---
  {
    const wav = wavFloat([e.narration.samples], e.narration.sampleRate), aid = 'ast_e' + await digest(wav);
    const nome = `narracao-${e.versao || 'C1'}.wav`;
    assets[aid] = { id: aid, name: nome, kind: 'audio', mime: 'audio/wav', size: wav.byteLength, duration: dur, width: 0, height: 0, hasAudio: true, internal: false, createdAt: 0 };
    media.set(aid, new File([wav], nome, { type: 'audio/wav' }));
    clips.clp_e_narr = clipe('clp_e_narr', 'audio', { trackId: 'trk_e_narr', assetId: aid, name: 'Narração', start: 0, duration: dur });
  }
  // --- música: baixa, em laço, some nos últimos 0,6 s (como na gravação) ---
  if (e.music && e.musicFile) {
    const aid = idArquivo(e.musicFile), md = e.music.duration;
    assets[aid] = { id: aid, name: e.musicFile.name, kind: 'audio', mime: e.musicFile.type || 'audio/mpeg', size: e.musicFile.size, duration: md, width: 0, height: 0, hasAudio: true, internal: false, createdAt: 0 };
    media.set(aid, e.musicFile);
    let t = 0, n = 0;
    while (t < dur - 1e-3 && md > 0.2 && n < 200) {
      const d = Math.min(md, dur - t), ultimo = t + d >= dur - 1e-3; n++;
      clips['clp_e_mus' + n] = clipe('clp_e_mus' + n, 'audio', { trackId: 'trk_e_mus', assetId: aid, name: 'Música', start: t, duration: d,
        props: { volume: P(e.musicaDb ?? -30) }, audio: ultimo ? { fadeOut: Math.min(0.6, d), fadeCurve: 'linear' } : {} });
      t += d;
    }
  }

  // --- marcadores: onde cada parte do roteiro começa ---
  if (e.partes) {
    let ant = null;
    for (const tk of takes) {
      const parte = e.partes[tk.k]; if (!parte || /^Passagem/.test(parte)) continue;
      const rot = String(parte).split(' + ')[0].split(/ \/ | \(/)[0].trim(); if (!rot || rot === ant) continue; ant = rot; // nome curto: "Gancho", "Kit", "Preço"…
      markers.push({ id: 'mk_e_p' + tk.k, time: tk.f0 / fps, type: 'marker', label: rot, color: '#eb008c' });
    }
  }
  markers.sort((a, b) => a.time - b.time);

  const nome = e.nome || 'criativo';
  const project = {
    version: 1, id: 'prj_e' + chave(nome), name: nome, createdAt: Date.now(), updatedAt: Date.now(), kind: 'edit',
    settings: { width: W, height: H, fps, aspect: '9:16', background: '#000000', sampleRate: 48000 },
    assets, tracks, clips, markers, imageDocs: {}, master: { gainDb: 0, limiter: !!(e.music && e.musicFile) }, inPoint: null, outPoint: null,
  };
  const s = e.sync || [], cortes = s.filter(x => x.k > 0 && !x.interno);
  const resumo = {
    takes: takes.length - semTake, semTake, legendas: leg.trechos.length, selos: selos.itens.length, quadros: nF, fps, dur: nF / fps, cobertos, moldura,
    cortes: cortes.length, noTempo: cortes.filter(x => x.st === 'ok').length, maiorDesvioMs: Math.round(1000 * cortes.reduce((m, x) => Math.max(m, Math.abs(x.d || 0)), 0)),
  };
  project.estudio = { ponte: VERSAO_PONTE, versao: e.versao || '', produto: e.produto || '', legenda, mbps: 9, resumo, assinatura: '' };
  project.estudio.assinatura = assinar(project);
  return { project, media, resumo };
}
