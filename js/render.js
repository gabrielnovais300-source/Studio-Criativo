// Montagem do vídeo final no navegador: 1080×1920, 30 fps, H.264 + AAC (ou Opus), MP4.
// Cada take toca o trecho escolhido do vídeo cru, recortado pra 9:16; por cima, legenda e selos
// opcionais no estilo dos criativos; por baixo, narração (+ música opcional, mais baixa).
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { openVideo, seek } from './video.js?v=114';
import { fonteRapida, abrirTake, semRapido } from './leitor.js?v=105';
import { matchTokens } from './text.js?v=103';
import { escritaNoTrecho, limparTrecho, remendosDoTake } from './apagador.js?v=114';
import { semEscritaComo, janelaNaMarra } from './corte-limpo.js?v=114';
import { colarRemendos } from './remendo.js?v=101';
import { drawCaptionMov, stickerDrawersMov, stickerTimelineMov, movHides, entradaMov, saidaMov, MOV_POS } from './mov.js?v=103';
import { CORES, paletaDe, legendaNova, ehLegendaNova, legendaPorPalavra, selosNovos, movimentoDoSelo, FONTES_NOVAS, precoNum, partesDoPreco } from './presets.js?v=86';

export const W = 1080, H = 1920;
export const PALETAS = CORES; // rosa, verde e preto medidos nos modelos + as cores novas (presets.js); 'pers' = cor própria (paletaDe)
export { paletaDe };
const ROTULO = '#202020';
const MS = (w, px, it = false) => `${it ? 'italic ' : ''}${w} ${px}px Montserrat, "Arial Black", Arial, sans-serif`;
const CAP = 0.72; // altura das maiúsculas da Montserrat em relação ao tamanho da fonte

export function cropFor(mode) {
  if (mode === 'L') return { zoom: 1.25, ax: 1, ay: 0.5 };   // texto na esquerda: corta a esquerda
  if (mode === 'R') return { zoom: 1.25, ax: 0, ay: 0.5 };   // texto na direita
  if (mode === 'Z') return { zoom: 1.18, ax: 0.5, ay: 0.5 }; // zoom central
  return { zoom: 1.06, ax: 0.5, ay: 0.5 };
}
export function cover(vw, vh, crop, BW = W, BH = H) {
  const s = Math.max(BW / vw, BH / vh) * crop.zoom, dw = vw * s, dh = vh * s;
  return [(BW - dw) * crop.ax, (BH - dh) * crop.ay, dw, dh];
}
// Enquadramento no produto: {z, cx, cy} = zoom e centro da janela, em coordenadas do quadro 9:16 de base
// (0–1). A janela nunca sai da imagem original (sem bordas pretas).
export function frameRect(vw, vh, fr, BW = W, BH = H) {
  const s0 = Math.max(BW / vw, BH / vh), bw = BW / s0, bh = BH / s0, bx = (vw - bw) / 2, by = (vh - bh) / 2;
  const z = Math.max(1, fr.z || 1), ww = bw / z, wh = bh / z;
  const sx = Math.max(0, Math.min(vw - ww, bx + (fr.cx ?? 0.5) * bw - ww / 2));
  const sy = Math.max(0, Math.min(vh - wh, by + (fr.cy ?? 0.5) * bh - wh / 2));
  return [sx, sy, ww, wh];
}
// caixa do produto (do Claude) → janela que deixa a peça com ~80% da altura, centro dela a 47% da tela
export function framingFromBox(b, zMax = 1.35) {
  const [x0, y0, x1, y1] = b; const bh = Math.max(0.05, y1 - y0), bwd = Math.max(0.05, x1 - x0);
  let z = Math.min(zMax, 0.8 / bh, 0.98 / bwd); z = Math.max(1, z);
  return { z: +z.toFixed(3), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 0.03 / z };
}
// janela de cada take: caixa do produto (Claude) > tipo de plano (tags) > padrão "produto em destaque"
// {zoom, ax, ay} (corte do "cover") → {z, cx, cy} (janela no quadro 9:16)
const comoJanela = c => c.z ? c : { z: c.zoom, cx: 0.5 + (c.ax - 0.5) * (1 - 1 / c.zoom), cy: 0.5 + (c.ay - 0.5) * (1 - 1 / c.zoom) };
// Enquadramento do take. Se no trecho usado há escrita na tela (legenda chinesa, letreiro, etiqueta) dentro da janela, ela vai
// anotada em "escrita": quem desenha (gravação, prévia) apaga antes com a IA. O enquadramento em si não muda por causa dela.
export function framingFor(vid, shot, cfg, p) {
  const fr = janelaBase(vid, shot, cfg, p);
  const a = p && Number.isFinite(p.in) ? p.in : shot ? shot.start : 0;
  const b = p && Number.isFinite(p.out) && p.out > a ? p.out : shot ? Math.max(shot.end, a + 0.5) : a + 1;
  const x = escritaNoTrecho(vid, shot, a, b + 0.04); if (!x) return fr;
  const j = comoJanela(fr), m = 0.5 / Math.max(1, j.z || 1), cx = Math.max(m, Math.min(1 - m, j.cx ?? 0.5)), cy = Math.max(m, Math.min(1 - m, j.cy ?? 0.5));
  if (!x.caixas.some(q => q[2] > cx - m && q[0] < cx + m && q[3] > cy - m && q[1] < cy + m)) return fr; // já fica fora da tela
  // v114: primeiro o CORTE LIMPO (js/corte-limpo.js): a escrita sai da tela pelo enquadramento, sem remendo. A IA só apaga marca
  // pequena ou a escrita que nenhum enquadramento tira. O vídeo do cartão do brinde fica como foi enviado.
  if (!vid.exato && !(p && p.frame && p.frame.z)) { const r = semEscritaComo(j, x.caixas, shot && Array.isArray(shot.caixa) && shot.caixa.length === 4 ? shot.caixa : null, vid); if (r.janela) return r.janela; }
  return { ...j, escrita: x };
}
function janelaBase(vid, shot, cfg, p) {
  if (p && p.frame && p.frame.z) return p.frame;                               // ajuste manual do take
  // v99: um vídeo só com vários brindes: a janela que mostra apenas o brinde falado (recorte achado pelo detector)
  if (p && p.brinde && shot && shot.recorte && shot.recorte.z) return shot.recorte;
  if (vid && vid.exato && !vid.cropManual) return cropFor('C'); // v112: vídeo do cartão do brinde: como foi enviado, sem aproximar
  // corte "lado limpo" do vídeo: escolhido à mão, ou o automático antigo quando o detector de texto não rodou
  if (vid && vid.crop && vid.crop !== 'C' && (vid.cropManual || !Array.isArray(vid.textos))) return cropFor(vid.crop);
  if (!cfg || cfg.enquadrar === 'inteiro') return cropFor('C');
  if (shot && Array.isArray(shot.caixa) && shot.caixa.length === 4) return framingFromBox(shot.caixa);
  const tg = (shot && shot.tags) || [];
  if (tg.includes('close_tecido') || tg.includes('detalhe')) return { z: 1.04, cx: 0.5, cy: 0.5 };
  if (tg.includes('kit_varias') || tg.includes('segurando_peca') || tg.includes('dobrado_pilha')) return { z: 1.08, cx: 0.5, cy: 0.48 };
  if (tg.includes('corpo_inteiro') || tg.includes('andando')) return { z: 1.2, cx: 0.5, cy: 0.42 };
  return { z: 1.14, cx: 0.5, cy: 0.45 };
}
function drawFramed(g, v, crop, dx, dy, dw, dh) {
  if (crop && crop.z) {
    const [sx, sy, sw, sh] = frameRect(v.videoWidth, v.videoHeight, crop, dw, dh); g.drawImage(v, sx, sy, sw, sh, dx, dy, dw, dh);
    if (crop.remendos) colarRemendos(g, crop.remendos.em(v.currentTime), v.videoWidth, v.videoHeight, sx, sy, dw / sw, dh / sh, dx, dy); // a escrita do vídeo cru, já apagada
    return;
  }
  const [x, y, w, h] = cover(v.videoWidth, v.videoHeight, crop || cropFor('C'), dw, dh); g.drawImage(v, dx + x, dy + y, w, h);
}
// moldura (modelo dos criativos com o vídeo dentro de um quadro branco)
export const MOLDURA = { x: 75, y: 128, w: 930, h: 1653 };
export function drawVideoLayer(g, v, crop, cfg) {
  const pal = paletaDe(cfg);
  if (cfg && cfg.moldura) {
    const M = MOLDURA, b = 8;
    g.fillStyle = pal.fundo; g.fillRect(0, 0, W, H);
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
    g.fillStyle = '#fff'; g.fillRect(M.x - b + 18, M.y - b + 18, M.w + 2 * b, M.h + 2 * b); g.restore();
    g.fillStyle = '#fff'; g.fillRect(M.x - b, M.y - b, M.w + 2 * b, M.h + 2 * b);
    g.fillStyle = '#000'; g.fillRect(M.x, M.y, M.w, M.h);
    if (v) { g.save(); g.beginPath(); g.rect(M.x, M.y, M.w, M.h); g.clip(); drawFramed(g, v, crop, M.x, M.y, M.w, M.h); g.restore(); }
    return;
  }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (v) { g.imageSmoothingQuality = 'high'; drawFramed(g, v, crop, 0, 0, W, H); }
}

export function pop(t, dur = 0.26) {
  if (t >= dur) return 1; const x = t / dur;
  return x < 0.62 ? 0.25 + 0.93 * (1 - (1 - x / 0.62) ** 2) : 1.18 - 0.18 * ((x - 0.62) / 0.38);
}

// ---------- texto com contorno (o padrão dos selos e legendas dos modelos) ----------
function otext(g, text, x, base, font, { fill = '#fff', lw = 10, align = 'left', shadow = true, stroke = '#000' } = {}) {
  g.save(); g.font = font; g.textAlign = align; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.miterLimit = 2;
  if (shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowOffsetY = Math.max(3, lw * 0.45); g.shadowBlur = 2; }
  if (lw > 0) { g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(text, x, base); }
  g.shadowColor = 'transparent'; g.fillStyle = fill; g.fillText(text, x, base); g.restore();
}
function tw(g, text, font) { g.font = font; return g.measureText(text).width; }
function rbox(g, x, y, w, h, r, fill, border = 0) {
  if (border) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - border, y - border, w + 2 * border, h + 2 * border, r + border); g.fill(); }
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}
function shadowed(g, fn) { g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 16; g.shadowOffsetY = 6; fn(); g.restore(); }

// ---------- selos (medidos nos criativos de referência, em pixels de 1080×1920) ----------
// variante "caixa": rótulo pequeno em caixa preta + texto grande branco com contorno numa caixa colorida
// variante "contorno" (modelos com legenda karaokê): rótulo só com contorno, sem caixa preta
export function stickerDrawers(g, cfg) {
  const pal = paletaDe(cfg);
  const cont = cfg.variante === 'contorno';
  const out = {};
  const label = (text, cx, top, font, h, padX) => {
    const w = tw(g, text, font) + padX * 2;
    if (cont) otext(g, text, cx, top + (h + CAP * parseFloat(font.match(/(\d+)px/)[1])) / 2, font, { align: 'center', lw: 12 });
    else { rbox(g, cx - w / 2, top, w, h, 14, ROTULO); otext(g, text, cx, top + (h + CAP * parseFloat(font.match(/(\d+)px/)[1])) / 2, font, { align: 'center', lw: 0, shadow: false }); }
  };
  const bigBox = (text, cx, top, font, h, padX, border) => {
    const w = tw(g, text, font) + padX * 2;
    rbox(g, cx - w / 2, top, w, h, 18, pal.cor, border ? 6 : 0);
    otext(g, text, cx, top + (h + CAP * parseFloat(font.match(/(\d+)px/)[1])) / 2, font, { align: 'center', lw: 10 });
  };
  const at = (cx, cy, s, fn) => { g.save(); g.translate(cx, cy); g.scale(s, s); shadowed(g, fn); g.restore(); };

  if (cfg.cta !== false) { // CLIQUE EM / SAIBA MAIS — 265 px de altura, centro em 44% da tela
    const top = cfg.ctaTop || 'CLIQUE EM', big = cfg.ctaBig || 'SAIBA MAIS';
    out.cta = (cx, cy, s) => at(cx, cy, s, () => {
      const H1 = cont ? 100 : 110, H2 = 155;
      bigBox(big, 0, -265 / 2 + H1, MS(900, 123), H2, 27, pal.borda);
      label(top, 0, -265 / 2, MS(cont ? 900 : 800, cont ? 92 : 97), H1, 27);
    });
  }
  if (cfg.preco) { // R$ (contorno) + 87 (caixa grande) + ,90 (caixa menor)
    const pp = partesDoPreco(precoNum(cfg.preco) || 0), re = pp.re, ce = pp.ce; // "1.299,90" → 1.299 e 90
    const fR = MS(900, 128), fM = MS(900, 235), fC = MS(900, 117);
    out.preco = (cx, cy, s) => at(cx, cy, s * (cont ? 1.12 : 1), () => {
      const wR = tw(g, 'R$', fR), wM = tw(g, re, fM), wC = ce ? tw(g, ',' + ce, fC) : 0;
      const bW = wM + 46, sW = ce ? wC + 26 : 0, total = wR - 12 + bW + (ce ? sW - 14 : 0);
      const x0 = -total / 2, bx = x0 + wR - 12;
      if (ce) rbox(g, bx + bW - 4, -67, sW + 4, 134, 16, pal.cor, pal.borda ? 5 : 0);
      rbox(g, bx, -105, bW, 210, 22, pal.cor, pal.borda ? 6 : 0);
      if (cont) { g.save(); g.shadowColor = pal.cor; g.shadowBlur = 44; g.font = fR; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('R$', x0, CAP * 128 / 2); g.font = fM; g.textAlign = 'center'; g.fillText(re, bx + bW / 2, CAP * 235 / 2); g.restore(); }
      otext(g, 'R$', x0, CAP * 128 / 2, fR, { lw: 11 });
      otext(g, re, bx + bW / 2, CAP * 235 / 2, fM, { align: 'center', lw: 14 });
      if (ce) otext(g, ',' + ce, bx + bW - 14, CAP * 117 / 2 + 4, fC, { lw: 10 });
    });
  }
  if (cfg.desconto) { // [50] [%] / OFF
    const n = String(cfg.desconto).replace(/\D/g, '');
    const fN = MS(900, 145), fP = MS(900, 66), fO = MS(900, 86);
    out.desconto = (cx, cy, s) => at(cx, cy, s, () => {
      const bW = tw(g, n, fN) + 50, cW = Math.max(183, tw(g, 'OFF', fO) + 6), total = bW + 17 + cW, x0 = -total / 2;
      rbox(g, x0, -78, bW, 157, 18, pal.cor, pal.borda ? 6 : 0);
      otext(g, n, x0 + bW / 2, CAP * 145 / 2, fN, { align: 'center', lw: 12 });
      const cx2 = x0 + bW + 17 + cW / 2;
      rbox(g, cx2 - 183 / 2, -78, 183, 80, 12, ROTULO);
      otext(g, '%', cx2, -38 + CAP * 66 / 2, fP, { align: 'center', lw: 0, shadow: false });
      otext(g, 'OFF', cx2, 74, fO, { align: 'center', lw: 10 });
    });
  }
  if (cfg.oferta && (cfg.oferta.top || cfg.oferta.big)) { // PAGUE 3 / LEVE 6
    const t1 = cfg.oferta.top || '', t2 = cfg.oferta.big || '';
    out.oferta = (cx, cy, s) => at(cx, cy, s, () => {
      bigBox(t2, 0, -276 / 2 + 97, MS(900, 126), 179, 42, true);
      if (t1) label(t1, 0, -276 / 2, MS(800, 68), 97, 30);
    });
  }
  // estilos novos de CTA, preço e desconto (presets.js) entram no lugar do desenho do modelo
  return Object.assign(out, selosNovos(g, cfg, pal));
}

// ---------- quando e onde cada selo aparece ----------
// Posições medidas nos modelos: CTA 44%, preço 47% (a legenda some enquanto o preço aparece),
// faixa de baixo (desconto/oferta) 67,5%, legenda 57,3%. O karaokê fica na MESMA altura das outras legendas
// (antes ia a 72%), então os selos usam as mesmas posições em todos os modelos.
export const POS = { cta: 0.4415, preco: 0.455, desconto: 0.667, descontoVerde: 0.742, oferta: 0.725, legenda: 0.573, karaoke: 0.573 };
export function stickerTimeline(blocks, cfg, audioDur, legenda) {
  if (legenda === 'mov' || cfg.variante === 'mov') return stickerTimelineMov(blocks, cfg, audioDur);
  const tl = [];
  const txt = b => matchTokens(b.text).join(' ');
  const has = (b, re) => re.test(txt(b));
  const iCta = blocks.findIndex(b => has(b, /\b(clique|clica|clicar|saiba)\b/));
  // sem CTA na fala: o selo entra nos últimos 2,6 s mesmo assim (se estiver ligado)
  const tCta = iCta >= 0 ? blocks[iCta].start : (cfg.cta !== false && audioDur > 4 ? audioDur - 2.6 : audioDur + 1);
  let tPreco = null, tPrecoFim = null;
  if (cfg.preco) {
    const inteiro = String(Math.floor(precoNum(cfg.preco) || 0) || '');
    const alvo = inteiro ? matchTokens(inteiro)[0] : '';
    let i = alvo ? blocks.findIndex(b => new RegExp('\\b' + alvo + '\\b').test(txt(b))) : -1;
    if (i < 0) i = blocks.findIndex(b => has(b, /\b(apenas|reais|conto|preco)\b/));
    if (i >= 0) {
      tPreco = blocks[i].start; let j = i;
      while (j + 1 < blocks.length && !/[.!?]$/.test(blocks[j].text.trim()) && blocks[j + 1].start - tPreco < 1.8) j++;
      tPrecoFim = Math.min(Math.max(blocks[j].end + 0.15, tPreco + 1.3), tPreco + 2.0, tCta);
      tl.push({ k: 'preco', a: tPreco, b: tPrecoFim, y: POS.preco });
    }
  }
  // faixa de baixo: desconto fica o vídeo todo; a oferta entra no gancho e quando a fala cita a oferta
  // karaokê quebra em 2 linhas: a faixa de baixo desce um pouco para não encostar na legenda
  const kar = /^karaoke/.test(legenda || '') || ehLegendaNova(legenda); // legendas que podem ter 2 linhas
  let yOf = kar ? 0.75 : POS.oferta;
  let yD = kar ? Math.max(0.695, cfg.paleta === 'verde' ? POS.descontoVerde : 0) : cfg.paleta === 'verde' ? POS.descontoVerde : POS.desconto;
  if (cfg.descEstilo === 'selo') yD = Math.max(yD, 0.745); // o selo redondo é mais alto: desce para não cobrir a legenda
  const hasOf = cfg.oferta && (cfg.oferta.top || cfg.oferta.big);
  // selo de desconto opcional: 'todo' (o vídeo todo, como nos modelos C1/C2), 'fala' (quando a narração cita o
  // desconto) ou 'inicio' (primeiros segundos)
  const quando = cfg.descQuando && cfg.descQuando !== 'auto' ? cfg.descQuando : 'todo';
  const hasD = !!cfg.desconto && quando === 'todo';
  let segs = [];
  const janD = cfg.desconto && quando !== 'todo' ? janelaDesconto(blocks, cfg, quando, tPreco, tPrecoFim, tCta) : null;
  if (hasOf && !hasD) segs.push({ k: 'oferta', a: 0, b: audioDur + 1 });
  else if (hasD && !hasOf) segs.push({ k: 'desconto', a: 0, b: audioDur + 1 });
  else if (hasD && hasOf) {
    const ofs = [[0, Math.min(2.4, tPreco ?? 2.4)]];
    blocks.forEach(b => { if (has(b, /\b(compre|pague|leve|leva|ganhe|kit)\b/) && b.start > 2.4 && b.start < tCta) ofs.push([b.start, Math.min(b.start + 3, tCta)]); });
    let a = 0; const merged = [];
    for (const [x, y] of ofs) { if (merged.length && x <= merged[merged.length - 1][1]) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], y); else merged.push([x, y]); }
    for (const [x, y] of merged) { if (x - a > 0.3) segs.push({ k: 'desconto', a, b: x }); segs.push({ k: 'oferta', a: x, b: y }); a = y; }
    segs.push({ k: 'desconto', a, b: audioDur + 1 });
  }
  if (tPreco !== null) { // o preço ocupa o meio: a faixa de baixo sai nesse intervalo
    const cut = []; for (const s of segs) { if (s.b <= tPreco || s.a >= tPrecoFim) cut.push(s); else { if (tPreco - s.a > 0.3) cut.push({ ...s, b: tPreco }); if (s.b - tPrecoFim > 0.3) cut.push({ ...s, a: tPrecoFim, re: true }); } }
    segs = cut;
  }
  if (janD) { // o desconto ocupa a faixa de baixo só nessa janela; a oferta sai nesse intervalo
    const cut = []; for (const s of segs) { if (s.b <= janD[0] || s.a >= janD[1]) cut.push(s); else { if (janD[0] - s.a > 0.3) cut.push({ ...s, b: janD[0] }); if (s.b - janD[1] > 0.3) cut.push({ ...s, a: janD[1], re: true }); } }
    segs = cut; segs.push({ k: 'desconto', a: janD[0], b: janD[1] });
  }
  for (const s of segs) tl.push({ ...s, y: s.k === 'oferta' ? yOf : yD });
  if (cfg.cta !== false && tCta < audioDur) tl.push({ k: 'cta', a: tCta, b: audioDur + 1, y: POS.cta });
  return { tl, tPreco, tPrecoFim, tCta };
}
// janela do selo de desconto quando ele NÃO fica o vídeo todo: na fala que cita o desconto (o número ou
// "desconto/off") por ~2,6 s; sem essa fala, ou com 'inicio', nos primeiros segundos — sempre fora do preço
export function janelaDesconto(blocks, cfg, quando, tPreco, tPrecoFim, tCta) {
  const txt = b => matchTokens(b.text).join(' ');
  const n = String(cfg.desconto).replace(/\D/g, ''), alvo = n ? (matchTokens(n)[0] || n) : '';
  let a = null;
  if (quando === 'fala') {
    let i = alvo ? blocks.findIndex(b => new RegExp('\\b' + alvo + '\\b').test(txt(b)) && /\b(desconto|off|porcento|por cento)\b/.test(txt(b) + ' ' + txt(blocks[blocks.indexOf(b) + 1] || { text: '' }))) : -1;
    if (i < 0) i = blocks.findIndex(b => /\b(desconto|off)\b/.test(txt(b)));
    if (i >= 0) a = Math.max(0, blocks[i].start - 0.05);
  }
  if (a === null) a = 0.2;
  let b = Math.min(a + 2.6, tCta);
  if (tPreco !== null && a < tPrecoFim && b > tPreco) { a = tPrecoFim + 0.05; b = Math.min(a + 2.4, tCta); }
  return b - a > 0.6 ? [a, b] : null;
}

// ---------- legenda ----------
// italico (C1): Montserrat itálico, frases curtas, 57% da altura · caixa_alta (C2): Montserrat Black maiúsculo
// karaoke (C1 calças): maiúsculas com contorno grosso, palavra falada na cor da paleta e maior · karaoke_cor (C2): só muda a cor
function capFont(style, px) {
  if (style === 'italico') return MS(700, px, true);
  return MS(900, px);
}
export function drawCaption(g, text, t, a, b, style, y, words, pal, escala = 1, entrada) {
  if (ehLegendaNova(style)) { legendaNova(g, text, t, a, b, style, y, words, pal, escala, entrada); return; }
  const up = style !== 'italico';
  const txt = up ? text.toLocaleUpperCase('pt-BR') : text;
  const kar = style === 'karaoke' || style === 'karaoke_cor';
  let size = Math.round((style === 'italico' ? 86 : kar ? 70 : 93) * escala);
  const maxW = (kar ? 900 : 940) * escala;
  // entrada: a timeline anima a entrada pelo próprio clipe e pede o desenho já assentado (1)
  const appear = entrada ?? 0.9 + 0.1 * Math.min(1, (t - a) / 0.08);
  g.save(); g.translate(W / 2, y); g.scale(appear, appear);
  if (!kar) {
    let f = capFont(style, size); let w = tw(g, txt, f);
    if (w > maxW) { size = Math.floor(size * maxW / w); f = capFont(style, size); }
    g.letterSpacing = up ? '-1px' : '0px';
    otext(g, txt, 0, CAP * size / 2, f, { align: 'center', lw: 7 });
    g.restore(); return;
  }
  // karaokê: palavra a palavra; a falada agora fica na cor da paleta (e maior no C1)
  const parts = txt.split(/\s+/).filter(Boolean);
  const grow = style === 'karaoke' ? 1.42 : 1;
  let cur = -1;
  if (words && words.length) { for (let i = 0; i < parts.length; i++) { const w0 = words[i]; if (w0 && t >= w0.start - 0.05) cur = i; } }
  else cur = Math.min(parts.length - 1, Math.floor((t - a) / Math.max(0.01, (b - a) / parts.length)));
  const f = capFont(style, size), fBig = capFont(style, Math.round(size * grow));
  g.letterSpacing = '0px';
  const space = tw(g, ' ', f);
  const ws = parts.map((p, i) => tw(g, p, i === cur ? fBig : f));
  // quebra em até 2 linhas
  let lines = [[0, parts.length]];
  const total = ws.reduce((s, x) => s + x, 0) + space * (parts.length - 1);
  if (total > maxW && parts.length > 1) {
    let best = 1, bestD = 1e9;
    for (let k = 1; k < parts.length; k++) { const l1 = ws.slice(0, k).reduce((s, x) => s + x, 0) + space * (k - 1), l2 = total - l1 - space; const d = Math.max(l1, l2); if (d < bestD) { bestD = d; best = k; } }
    lines = [[0, best], [best, parts.length]];
  }
  const lh = size * 1.18;
  lines.forEach(([i0, i1], li) => {
    const lw = ws.slice(i0, i1).reduce((s, x) => s + x, 0) + space * (i1 - i0 - 1);
    let x = -lw / 2; const base = (li - (lines.length - 1) / 2) * lh + CAP * size / 2;
    for (let i = i0; i < i1; i++) {
      const on = i === cur;
      otext(g, parts[i], x, base + (on && grow > 1 ? CAP * size * (grow - 1) / 2 : 0), on ? fBig : f, { lw: 14, fill: on ? pal.cor : '#fff' });
      x += ws[i] + space;
    }
  });
  g.restore();
}

// a legenda sai da tela enquanto o preço aparece (o selo ocupa o lugar dela) e, com os CTAs novos (mais altos),
// enquanto a frase do CTA é falada (o selo já diz a mesma coisa). Usado no vídeo final, na prévia e na timeline.
export function legendaEscondida(st, t, grupo, cfg) {
  if (st.tPreco !== null && t >= st.tPreco && t < st.tPrecoFim) return true;
  if (!grupo || !cfg || cfg.cta === false || !cfg.ctaEstilo || cfg.ctaEstilo === 'caixa' || t < st.tCta) return false;
  return grupo.end > st.tCta && grupo.start >= st.tCta - 0.4 && /\b(clique|clica|clicar|toque|toca|saiba|saibam)\b/.test(matchTokens(grupo.text).join(' '));
}

// karaokê usa frases um pouco maiores (como nos modelos): junta blocos vizinhos da mesma frase até ~22 letras
export function captionGroups(blocks, style) {
  if (!legendaPorPalavra(style)) return blocks;
  const out = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    const joinable = last && !/[.!?]$/.test(last.text.trim()) && (last.text.length + 1 + b.text.length) <= 22 && b.start - last.end < 0.25 && last.n < 2;
    if (joinable) { last.text += ' ' + b.text; last.end = b.end; last.words = (last.words || []).concat(b.words || []); last.n++; }
    else out.push({ text: b.text, start: b.start, end: b.end, words: (b.words || []).slice(), n: 1 });
  }
  return out;
}

// ---------- áudio ----------
async function mixAudio(narr, music, dur, opts) {
  const SR = 48000, len = Math.ceil(dur * SR);
  const off = new OfflineAudioContext(2, len, SR);
  const nb = off.createBuffer(1, narr.samples.length, narr.sampleRate); nb.copyToChannel(narr.samples, 0);
  const ns = off.createBufferSource(); ns.buffer = nb;
  const ng = off.createGain(); ng.gain.value = 1; ns.connect(ng).connect(off.destination); ns.start(0);
  if (music) {
    const ms = off.createBufferSource(); ms.buffer = music; ms.loop = true;
    const mg = off.createGain(); mg.gain.value = Math.pow(10, (opts.musicaDb ?? -30) / 20);
    mg.gain.setValueAtTime(mg.gain.value, Math.max(0, dur - 0.6)); mg.gain.linearRampToValueAtTime(0, dur);
    ms.connect(mg).connect(off.destination); ms.start(0, opts.musicaInicio || 0);
  }
  const r = await off.startRendering();
  // limitador simples
  for (let c = 0; c < 2; c++) { const d = r.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = d[i]; d[i] = v > 0.98 ? 0.98 : v < -0.98 ? -0.98 : v; } }
  return r;
}

async function pickAudioCodec() {
  const tries = [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }];
  for (const t of tries) {
    try { const s = await AudioEncoder.isConfigSupported({ codec: t.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }); if (s.supported) return t; } catch {}
  }
  return null;
}
async function pickVideoCodec(fps) {
  for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42003e']) {
    try { const s = await VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: 10e6, framerate: fps }); if (s.supported) return c; } catch {}
  }
  return null;
}

// ---------- camada de cima (selos + legenda), usada na gravação e na prévia ----------
export function makeOverlay(g, { blocks, stickers, legenda, dur }) {
  if (legenda === 'mov' || (stickers && stickers.variante === 'mov')) return makeOverlayMov(g, { blocks, stickers, legenda, dur });
  const pal = paletaDe(stickers);
  const capStyle = legenda || 'nenhuma';
  const cfg = stickers ? { ...stickers, variante: /^karaoke/.test(capStyle) ? 'contorno' : 'caixa' } : null;
  const draws = cfg ? stickerDrawers(g, cfg) : {};
  const st = cfg ? stickerTimeline(blocks, cfg, dur, capStyle) : { tl: [], tPreco: null, tPrecoFim: null, tCta: dur + 1 };
  const caps = captionGroups(blocks, capStyle);
  const yCap = /^karaoke/.test(capStyle) ? POS.karaoke : POS.legenda;
  const movs = Object.fromEntries(['cta', 'preco', 'desconto'].map(k => [k, movimentoDoSelo(k, cfg)]));
  const fn = (t) => {
    if (capStyle !== 'nenhuma') { // o preço (e a frase do CTA, nos CTAs novos) ocupa o lugar da legenda
      const b = caps.find(b => t >= b.start && t < b.end);
      if (b && !legendaEscondida(st, t, b, cfg)) drawCaption(g, b.text, t, b.start, b.end, capStyle, H * yCap, b.words, pal, stickers?.moldura && !/^karaoke/.test(capStyle) ? 0.8 : 1);
    }
    for (const s of st.tl) {
      if (t < s.a || t >= s.b || !draws[s.k]) continue;
      let sc = s.re ? 1 : pop(t - s.a); if (s.b - t < 0.12 && s.b < dur) sc *= Math.max(0.05, (s.b - t) / 0.12);
      const m = movs[s.k] ? movs[s.k](t - s.a) : null;
      draws[s.k](W / 2, H * s.y + (m ? m.dy : 0), sc * (s.esc || 1) * (m ? m.s : 1), m ? m.rot : 0);
    }
  };
  fn.timeline = st;
  return fn;
}

// modelo do .mov do usuário: legenda Poppins itálica + selos medidos no criativo dele (ver mov.js)
function makeOverlayMov(g, { blocks, stickers, legenda, dur }) {
  const cfg = stickers || { cta: true };
  const draws = { ...stickerDrawersMov(g, cfg), ...selosNovos(g, cfg) }; // estilos novos de selo valem aqui também
  const st = stickerTimelineMov(blocks, cfg, dur);
  const comLegenda = legenda !== 'nenhuma';
  // v88: os selos do .mov também andam com as outras legendas (ex.: C1 · Itálico); a legenda some do mesmo jeito
  const capMov = !legenda || legenda === 'mov', caps = capMov ? blocks : captionGroups(blocks, legenda);
  const yCap = /^karaoke/.test(legenda || '') ? POS.karaoke : POS.legenda, pal = paletaDe(cfg);
  const movs = Object.fromEntries(['cta', 'preco', 'desconto'].map(k => [k, movimentoDoSelo(k, cfg)]));
  const fn = (t) => {
    if (comLegenda) {
      const b = caps.find(b => t >= b.start && t < b.end);
      if (b && !movHides(st, t, b)) {
        if (capMov) drawCaptionMov(g, b.text, MOV_POS.legenda * H, stickers?.moldura ? 0.86 : 1);
        else drawCaption(g, b.text, t, b.start, b.end, legenda, H * yCap, b.words, pal, stickers?.moldura && !/^karaoke/.test(legenda) ? 0.8 : 1);
      }
    }
    for (const s of st.tl) {
      if (t < s.a || t >= s.b || !draws[s.k]) continue;
      const pin = entradaMov(t - s.a), pout = s.b < dur ? saidaMov(s.b - t) : 1;
      const sc = pin * pout; if (sc < 0.02) continue;
      const rot = -8 * (1 - pin) - 28 * (1 - pout), m = movs[s.k] ? movs[s.k](t - s.a) : null;
      draws[s.k](W / 2, H * s.y + (m ? m.dy : 0), sc * (s.esc || 1) * (m ? m.s : 1), rot + (m ? m.rot : 0));
    }
  };
  fn.timeline = st;
  return fn;
}

// amostra de um painel do acabamento (Exportar): 'leg' = legenda + faixa de baixo, 'preco', 'cta'
export function amostraPainel(g, painel, stickers, legenda) {
  const mov = legenda === 'mov' || stickers.variante === 'mov', capMov = legenda === 'mov';
  const cfg = { ...stickers, preco: stickers.preco || '94,90', variante: mov ? 'mov' : /^karaoke/.test(legenda || '') ? 'contorno' : 'caixa' };
  const draws = mov ? { ...stickerDrawersMov(g, cfg), ...selosNovos(g, cfg) } : stickerDrawers(g, cfg), pal = paletaDe(cfg);
  if (painel === 'leg') {
    const texto = 'Olha esse achado que chegou hoje', ws = texto.split(' ').map((_, i) => ({ start: i * 0.3, end: i * 0.3 + 0.28 }));
    if (capMov) drawCaptionMov(g, texto, MOV_POS.legenda * H, stickers.moldura ? 0.86 : 1);
    else if (mov && legenda && legenda !== 'nenhuma') { // selos do .mov com outra legenda: a legenda escolhida, sem a faixa de baixo
      const grupo = captionGroups([{ text: texto, start: 0, end: 2.4, words: ws }], legenda)[0];
      drawCaption(g, grupo.text, 0.95, grupo.start, grupo.end, legenda, H * POS.legenda, grupo.words, pal, stickers.moldura && !/^karaoke/.test(legenda) ? 0.8 : 1, 1);
    } else if (legenda && legenda !== 'nenhuma') {
      const grupo = captionGroups([{ text: texto, start: 0, end: 2.4, words: ws }], legenda)[0];
      drawCaption(g, grupo.text, 0.95, grupo.start, grupo.end, legenda, H * POS.legenda, grupo.words, pal, stickers.moldura && !/^karaoke/.test(legenda) ? 0.8 : 1, 1);
      const kar = /^karaoke/.test(legenda) || ehLegendaNova(legenda), temOf = cfg.oferta && (cfg.oferta.top || cfg.oferta.big);
      let yD = kar ? Math.max(0.695, cfg.paleta === 'verde' ? POS.descontoVerde : 0) : cfg.paleta === 'verde' ? POS.descontoVerde : POS.desconto;
      if (cfg.descEstilo === 'selo') yD = Math.max(yD, 0.745);
      if (draws.desconto) draws.desconto(W / 2, H * yD, 1, 0);
      else if (temOf && draws.oferta) draws.oferta(W / 2, H * (kar ? 0.75 : POS.oferta), 1, 0);
    }
  } else if (painel === 'preco' && draws.preco) draws.preco(W / 2, H * (mov ? MOV_POS.preco : POS.preco), 1, 0);
  else if (painel === 'cta' && draws.cta) draws.cta(W / 2, H * (mov ? MOV_POS.cta : POS.cta), 1, 0);
}

export async function loadFonts() {
  await document.fonts.ready;
  for (const f of ['italic 700 86px Montserrat', '900 93px Montserrat', '800 97px Montserrat', 'italic 600 106px Poppins', 'italic 800 200px Poppins', '800 160px Poppins', '900 160px Poppins', ...FONTES_NOVAS]) { try { await document.fonts.load(f); } catch {} }
}

// ---------- montagem ----------
export async function renderVideo(o) {
  const { plan, slots, videos, narration, music, blocks, fps = 30, onProgress = () => {}, signal } = o;
  if (typeof VideoEncoder === 'undefined') throw new Error('Este navegador não grava vídeo (WebCodecs). Use o Chrome ou o Edge atualizado no computador.');
  const vcodec = await pickVideoCodec(fps); if (!vcodec) throw new Error('O navegador não tem codificador H.264 disponível.');
  const acodec = await pickAudioCodec(); if (!acodec) throw new Error('O navegador não tem codificador de áudio disponível.');
  await loadFonts();

  const dur = narration.duration;
  const nFrames = Math.round(dur * fps);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, fastStart: 'in-memory',
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    audio: { codec: acodec.mux, sampleRate: 48000, numberOfChannels: 2 } });
  let encErr = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { encErr = e; } });
  venc.configure({ codec: vcodec, width: W, height: H, bitrate: o.bitrate || 9e6, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } });

  const canvas = o.canvas || document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false });
  const overlay = makeOverlay(g, { blocks, stickers: o.stickers, legenda: o.legenda, dur });

  const els = new Map();
  const getEl = async (vid) => { if (!els.has(vid.id)) els.set(vid.id, await openVideo(vid.file)); return els.get(vid.id); };
  let fi = 0;
  // Fade entre os takes (padrão 0,2 s): o take seguinte aparece por cima do atual, sobreposto, nos últimos quadros
  // do atual. Os primeiros quadros do take seguinte são capturados antes (busca quadro a quadro) e desenhados com
  // a opacidade subindo; depois o take seguinte continua de onde esses quadros pararam.
  const F = o.fade > 0 ? Math.max(1, Math.round(o.fade * fps)) : 0;
  const pool = []; for (let i = 0; i < F; i++) { const c = document.createElement('canvas'); c.width = W; c.height = H; pool.push({ c, g: c.getContext('2d', { alpha: false }) }); }
  let mistura = null; // quadros do próximo take, para o fade do take atual
  // v97: leitura direta do arquivo (js/leitor.js), na velocidade do computador; sem ela, o vídeo toca em 1× como antes
  const rapido = o.lento ? async () => null : (vid) => fonteRapida(vid.file);
  const fimDe = (k) => k === slots.length - 1 ? nFrames : Math.round(slots[k].t1 * fps);
  // v101: takes com escrita na tela: a limpeza de todos começa já, em segundo plano; cada um é aberto na vez dele
  const cropDe = (k) => { const p = plan[k], vid = p && !p.faltou ? videos.find(v => v.id === p.videoId && v.file) : null; return vid ? framingFor(vid, (vid.shots || []).find(x => x.id === p.shotId), o.stickers, { ...p, out: Math.max(p.out || 0, p.in + (fimDe(k) - (k ? fimDe(k - 1) : 0)) / fps) }) : null; };
  const limpando = new Map(), comEscrita = []; for (let k = 0; k < slots.length; k++) { const c = cropDe(k); if (c && c.escrita) { comEscrita.push(k); limparTrecho(c.escrita).catch(() => {}); } }
  const escritaFicou = [];
  const semEscrita = async (k, crop) => {
    if (!crop || !crop.escrita) return crop;
    if (!limpando.has(k)) limpando.set(k, remendosDoTake(crop.escrita, f => onProgress(fi / nFrames * 0.92, `Apagando a escrita do take ${k + 1} (${comEscrita.indexOf(k) + 1} de ${comEscrita.length}) · ${Math.round(f * 100)}%`)).catch(e => { console.warn('apagar escrita, take', k + 1, e && e.message || e); return { corte: janelaNaMarra(crop), fechar() {} }; }));
    // v114: a IA não deu conta (ou deixou borrado): o enquadramento tira a escrita, mesmo aproximando mais
    const r = await limpando.get(k); if (r && r.corte !== undefined) { if (!r.corte && !escritaFicou.includes(k + 1)) escritaFicou.push(k + 1); return r.corte || { ...crop, escrita: null }; }
    return r ? { ...crop, remendos: r } : crop;
  };
  const fecharAntes = (k) => { for (const [j, p] of limpando) if (j < k) { limpando.delete(j); p.then(r => r && r.fechar()); } };
  const respiro = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // deixa a tela responder (sem o atraso do setTimeout em segundo plano)
  const vaga = async () => { while (venc.encodeQueueSize > 12 && !encErr) await new Promise(r => { const t = setTimeout(ok, 250); function ok() { clearTimeout(t); venc.removeEventListener('dequeue', ok); r(); } venc.addEventListener('dequeue', ok); }); };
  let seguinte = null; // leitor do próximo take, já aberto por causa do fade: {k, L, n}
  const soltarSeguinte = () => { if (seguinte) { try { seguinte.L.fechar(); } catch {} seguinte = null; } };
  // abre o próximo take pela leitura direta; os primeiros quadros entram no fade e o take continua do mesmo ponto
  const adiantarProximo = async (k, need) => {
    if (!F || k >= slots.length || need <= F + 2) return null;
    const p = plan[k]; if (!p || p.faltou) return null; const vid = videos.find(v => v.id === p.videoId && v.file); if (!vid) return null;
    const fonte = await rapido(vid); if (!fonte) return undefined; // undefined = capture do jeito antigo
    try {
      const L = await abrirTake(fonte, p.in, F + Math.max(0, fimDe(k) - fimDe(k - 1)), fps), crop = await semEscrita(k, cropDe(k));
      await L.quadro(0); seguinte = { k, L };
      return { n: F, pintar: async (i) => { drawVideoLayer(pool[0].g, await L.quadro(i), crop, o.stickers); return pool[0].c; } };
    } catch (e) { console.warn('fade pela leitura direta:', e && e.message || e); semRapido(vid.file); soltarSeguinte(); return undefined; }
  };
  const capturarInicio = async (k) => {
    if (!F || k >= slots.length) return null;
    const p = plan[k]; if (!p || p.faltou) return null;
    const vid = videos.find(v => v.id === p.videoId && v.file); if (!vid) return null;
    try {
      const v = await getEl(vid), crop = await semEscrita(k, cropDe(k));
      v.pause();
      // busca de 2 em 2 quadros (o quadro do meio repete): metade das buscas, movimento ainda contínuo no fade
      const passo = F >= 4 ? 2 : 1;
      for (let i = 0; i < F; i++) { if (i % passo === 0) { await seek(v, p.in + i / fps); drawVideoLayer(pool[i].g, v, crop, o.stickers); } else pool[i].g.drawImage(pool[i - 1].c, 0, 0); }
      return { n: F };
    } catch { return null; }
  };
  const emit = async (v, crop) => {
    if (encErr) throw encErr;
    let porCima = null;
    if (mistura && mistura.i < mistura.n) { // últimos quadros do take: o próximo entra por cima, sobreposto
      if (mistura.pintar) { try { porCima = await mistura.pintar(mistura.i); } catch { porCima = mistura.i ? pool[0].c : null; } } else porCima = pool[mistura.i].c;
    }
    drawVideoLayer(g, v, crop, o.stickers);
    if (mistura && mistura.i < mistura.n) {
      if (porCima) { const u = (mistura.i + 1) / (mistura.n + 1); g.save(); g.globalAlpha = 0.5 - 0.5 * Math.cos(Math.PI * u); g.drawImage(porCima, 0, 0); g.restore(); } mistura.i++;
    }
    overlay(fi / fps);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(fi * 1e6 / fps), duration: Math.round(1e6 / fps) });
    venc.encode(frame, { keyFrame: fi % (fps * 2) === 0 }); frame.close();
    fi++;
    if (fi % 10 === 0) onProgress(fi / nFrames * 0.92, `Montando quadro ${fi} de ${nFrames}`);
  };

  let ultimoOk = null, ultimoQ = null; const falhas = [];
  try {
    for (let k = 0; k < slots.length; k++) {
      if (signal && signal.aborted) throw new Error('Cancelado.');
      const p = plan[k], s = slots[k];
      const fEnd = k === slots.length - 1 ? nFrames : Math.round(s.t1 * fps);
      const need = fEnd - fi; if (need <= 0) continue;
      const vid = p && !p.faltou ? videos.find(v => v.id === p.videoId && v.file) : null;
      // o take anterior terminou com o fade para este: este começa de onde os quadros do fade pararam
      const off = mistura && mistura.i >= mistura.n ? mistura.n : 0; mistura = null;
      // quadros iniciais do PRÓXIMO take, para o fade no fim deste (antes de tocar este, para não mexer no elemento)
      const meu = seguinte && seguinte.k === k ? seguinte : null; seguinte = null; // este take já está aberto (o fade usou os primeiros quadros dele)
      let prox = await adiantarProximo(k + 1, need);
      if (prox === undefined) prox = need > F + 2 ? await capturarInicio(k + 1) : null;
      const armarFade = () => { if (prox) mistura = { n: prox.n, i: 0, pintar: prox.pintar }; };
      // take sem vídeo: segura o último quadro bom (nunca para a gravação)
      if (!vid) { if (meu) meu.L.fechar(); while (fi < fEnd) { if (prox && fi === fEnd - prox.n) armarFade(); await emit(ultimoOk ? ultimoOk.v : null, ultimoOk && ultimoOk.crop); } continue; }
      const fi0 = fi;
      try {
      const crop = await semEscrita(k, cropDe(k)); fecharAntes(k - 1);
      let emitted = 0; const fonte = await rapido(vid);
      // v99: o take do brinde nunca passa do ponto em que o vídeo cru muda para outro brinde
      const teto = p.ate > p.in ? Math.max(0, Math.floor((p.ate - p.in) * fps - 0.5) - off) : Infinity;
      // se faltar pouco vídeo para a palavra, ele passa um pouco mais devagar (até 0,4×) em vez de congelar
      const passoQ = teto < need - 1 ? Math.max(0.4, teto / Math.max(1, need - 1)) : 1, qual = i => teto === Infinity ? i : Math.min(teto, Math.floor(i * passoQ));
      if (fonte) {
        let L = meu ? meu.L : null, base = off;
        try {
          if (!L) { L = await abrirTake(fonte, p.in + off / fps, need, fps); base = 0; }
          while (emitted < need) {
            const im = await L.quadro(base + qual(emitted)); if (prox && emitted === need - prox.n) armarFade();
            await emit(im, crop); emitted++; await vaga(); if (emitted % 12 === 0) await respiro();
            if (signal && signal.aborted) throw new Error('Cancelado.');
            if (emitted === need) { // cópia do último quadro, para o caso de o próximo take não abrir
              const c = ultimoQ || (ultimoQ = document.createElement('canvas')); c.width = im.videoWidth; c.height = im.videoHeight; const cg = c.getContext('2d', { alpha: false }); cg.drawImage(im, 0, 0, c.width, c.height); if (crop && crop.remendos) colarRemendos(cg, crop.remendos.em(im.currentTime), c.width, c.height, 0, 0, 1, 1);
              c.videoWidth = c.width; c.videoHeight = c.height; c.currentTime = im.currentTime; ultimoOk = { v: c, crop: crop && crop.remendos ? { ...crop, remendos: null } : crop };
            }
          }
          continue;
        } catch (e) {
          if ((signal && signal.aborted) || encErr) throw e;
          console.warn('leitura direta parou, sigo pelo jeito antigo:', vid.name, e && e.message || e); semRapido(vid.file); // termina este take tocando o vídeo
        } finally { if (L) L.fechar(); }
      } else if (meu) meu.L.fechar();
      const v = await getEl(vid);
      await seek(v, p.in + (off + emitted) / fps);
      if ('requestVideoFrameCallback' in v && teto >= need) {
        const fim = p.in + (off + need) / fps; // ponto de saída do take no vídeo cru
        // termina o take buscando quadro a quadro (lento, só quando o navegador pulou quadros ou travou)
        let fdSrc = 1 / 30, ultBusca = -1;
        const porBusca = async () => {
          v.pause();
          for (; emitted < need; emitted++) {
            const t = p.in + (off + emitted) / fps;
            if (ultBusca < 0 || t < ultBusca || t - ultBusca >= fdSrc * 0.95) { await seek(v, t); ultBusca = t; }
            if (prox && emitted === need - prox.n) armarFade();
            await emit(v, crop);
          }
        };
        await new Promise((res, rej) => {
          let busy = false, ended = false, done = false, lastMt = -1, lastCb = performance.now();
          const finish = () => { if (done) return; done = true; clearInterval(guard); v.pause(); res(); };
          const fail = (e) => { if (done) return; done = true; clearInterval(guard); v.pause(); rej(e); };
          const step = async (mediaTime) => {
            if (busy || done) return; busy = true;
            try {
              if (lastMt >= 0 && mediaTime - lastMt > 0.008 && mediaTime - lastMt < fdSrc) fdSrc = mediaTime - lastMt;
              lastMt = mediaTime;
              if (emitted < need && p.in + (off + emitted) / fps <= mediaTime + 0.5 / fps) {
                // Congela o vídeo enquanto grava os quadros deste instante. Se ele seguisse tocando, o quadro
                // desenhado seria um mais adiante — e no fim do take entraria a cena seguinte do vídeo cru.
                v.pause();
                if (mediaTime > fim + 0.05) await porBusca(); // passou do ponto de saída: nunca mostra o que vem depois
                else while (emitted < need && p.in + (off + emitted) / fps <= mediaTime + 0.5 / fps) { if (prox && emitted === need - prox.n) armarFade(); await emit(v, crop); emitted++; }
                while (venc.encodeQueueSize > 12) await new Promise(r => setTimeout(r, 4));
              }
            } catch (e) { fail(e); return; } finally { busy = false; }
            if (emitted >= need || ended) { finish(); return; }
            v.requestVideoFrameCallback(cb); // pede o próximo quadro antes de voltar a tocar (não perde nenhum)
            if (v.paused) await v.play().catch(() => {});
          };
          const cb = (now, meta) => { lastCb = performance.now(); step(meta.mediaTime); };
          // se a reprodução travar (sem quadro novo por 3 s), termina o take por busca em vez de esperar para sempre
          const guard = setInterval(() => { if (!done && !busy && performance.now() - lastCb > 3000) { busy = true; porBusca().then(finish, fail); } }, 500);
          v.addEventListener('ended', () => { ended = true; step(v.duration).then(finish); }, { once: true });
          v.requestVideoFrameCallback(cb);
          v.playbackRate = 1; // 2× deixa ~19% dos quadros fora do lugar e ganha só ~20%: fica em 1×
          v.play().catch(fail);
        });
        while (emitted < need) { if (prox && emitted === need - prox.n) armarFade(); await emit(v, crop); emitted++; } // segura o último quadro se faltou
      } else {
        for (let i = emitted; i < need; i++) { await seek(v, p.in + (off + qual(i)) / fps); if (prox && i === need - prox.n) armarFade(); await emit(v, crop); }
      }
      ultimoOk = { v, crop };
      } catch (e) {
        if ((signal && signal.aborted) || e === encErr) throw e;
        // o vídeo deste take não abriu/travou: completa o tempo dele com o último quadro bom e segue gravando
        falhas.push(k + 1); mistura = null;
        while (fi < Math.max(fEnd, fi0)) await emit(ultimoOk ? ultimoOk.v : null, ultimoOk && ultimoOk.crop);
      }
    }
    while (fi < nFrames) await emit(null);
    await venc.flush();
    if (encErr) throw encErr;

    onProgress(0.94, 'Mixando o áudio…');
    const mix = await mixAudio(narration, music, dur, o);
    let aerr = null;
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { aerr = e; } });
    aenc.configure({ codec: acodec.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const L = mix.getChannelData(0), R = mix.getChannelData(1), CH = 4800;
    for (let i = 0; i < L.length; i += CH) {
      const n = Math.min(CH, L.length - i), data = new Float32Array(n * 2);
      data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / 48000), data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); if (aerr) throw aerr;
    muxer.finalize();
    onProgress(1, 'Pronto');
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), audioCodec: acodec.mux, videoCodec: vcodec, frames: fi, falhas, escritaFicou };
  } finally {
    soltarSeguinte(); fecharAntes(Infinity);
    for (const v of els.values()) { v.pause(); URL.revokeObjectURL(v.src); v.remove(); }
    try { venc.state !== 'closed' && venc.close(); } catch {}
  }
}
