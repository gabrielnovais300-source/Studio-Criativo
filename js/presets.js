// Presets de acabamento: cores, estilos de legenda, de CTA, de preço e de desconto, e visuais prontos
// (combinações deles). Tudo desenhado em canvas no mesmo sistema de 1080×1920 do vídeo final, centrado no
// ponto que o estúdio já usa para cada coisa (a legenda em 57%, o preço em 45,5%, o CTA em 44%, a faixa de
// baixo em 67%). Os estilos "caixa"/"caixa_alta"/"italico"/"karaoke" originais continuam em render.js.

const W = 1080;

// ---------- cores ----------
// cor = caixas e destaque; borda = contorno branco em volta das caixas (cores escuras pedem); fundo = moldura
export const CORES = {
  rosa: { nome: 'Magenta', cor: '#EB008C', borda: false, fundo: '#8E0B57' },   // medida nos criativos femininos
  verde: { nome: 'Verde', cor: '#0D702A', borda: true, fundo: '#718477' },     // medida nos criativos masculinos
  preto: { nome: 'Preto', cor: '#141414', borda: true, fundo: '#2A2A2A' },
  vermelho: { nome: 'Vermelho', cor: '#E10600', borda: false, fundo: '#7A0A06' },
  laranja: { nome: 'Laranja', cor: '#FF6B00', borda: false, fundo: '#8A3A05' },
  amarelo: { nome: 'Amarelo', cor: '#FFC300', borda: true, fundo: '#6B5410' },
  azul: { nome: 'Azul', cor: '#0A5BFF', borda: false, fundo: '#0B2F7A' },
  roxo: { nome: 'Roxo', cor: '#7A1FE0', borda: false, fundo: '#3D1470' },
  dourado: { nome: 'Dourado', cor: '#B8862B', borda: true, fundo: '#4A3A1C' },
  turquesa: { nome: 'Turquesa', cor: '#00A6A6', borda: false, fundo: '#0B5656' },
};
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function misturar(hex, alvo, k) { const a = hexRgb(hex) || [0, 0, 0], b = hexRgb(alvo) || [0, 0, 0]; return rgbHex(...a.map((v, i) => v + (b[i] - v) * k)); }
const luz = (hex) => { const c = hexRgb(hex) || [0, 0, 0]; return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; };
// paleta de um cfg de selos: uma das CORES, ou a cor que a pessoa escolheu ('pers' + corPers)
export function paletaDe(cfg) {
  const k = typeof cfg === 'string' ? cfg : cfg?.paleta;
  if (k === 'pers') {
    const cor = hexRgb(cfg?.corPers) ? cfg.corPers : '#EB008C', l = luz(cor);
    return { nome: 'Outra cor', cor, borda: l < 0.18 || l > 0.62, fundo: misturar(cor, '#000000', 0.45) };
  }
  return CORES[k] || CORES.rosa;
}

// ---------- tipografia ----------
const MS = (w, px, it = false) => `${it ? 'italic ' : ''}${w} ${Math.round(px * 10) / 10}px Montserrat, "Arial Black", Arial, sans-serif`;
const BB = (px) => `400 ${Math.round(px * 10) / 10}px "Bebas Neue", Anton, Impact, sans-serif`;
const AN = (px) => `400 ${Math.round(px * 10) / 10}px Anton, "Bebas Neue", Impact, sans-serif`;
const PF = (px) => `italic 800 ${Math.round(px * 10) / 10}px "Playfair Display", Georgia, serif`;
const CV = (px) => `700 ${Math.round(px * 10) / 10}px Caveat, "Segoe Print", cursive`;
export const FONTES_NOVAS = ['400 128px "Bebas Neue"', '400 150px Anton', 'italic 800 82px "Playfair Display"', '700 104px Caveat'];
const ROTULO = '#202020';

function tw(g, text, font) { g.font = font; return g.measureText(text).width; }
// metade da altura das maiúsculas da fonte (para centrar a linha na altura pedida), medida no próprio canvas.
// Só guarda a medida depois que a fonte carregou (medir antes dá a métrica da fonte reserva).
const capCache = new Map();
function meiaCap(g, font) {
  if (capCache.has(font)) return capCache.get(font);
  g.font = font; const a = g.measureText('H').actualBoundingBoxAscent;
  const v = (a > 0 ? a : parseFloat(font.match(/([\d.]+)px/)[1]) * 0.72) / 2;
  let ok = false; try { ok = typeof document === 'undefined' || !document.fonts || document.fonts.check(font); } catch {}
  if (ok) capCache.set(font, v);
  return v;
}
function otext(g, text, x, base, font, { fill = '#fff', lw = 10, align = 'left', shadow = true, stroke = '#000' } = {}) {
  g.save(); g.font = font; g.textAlign = align; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.miterLimit = 2;
  if (shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowOffsetY = Math.max(3, lw * 0.45); g.shadowBlur = 2; }
  if (lw > 0) { g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(text, x, base); }
  g.shadowColor = 'transparent'; g.fillStyle = fill; g.fillText(text, x, base); g.restore();
}
function caixa(g, x, y, w, h, r, fill, borda = 0, corBorda = '#fff') {
  if (borda) { g.fillStyle = corBorda; g.beginPath(); g.roundRect(x - borda, y - borda, w + 2 * borda, h + 2 * borda, r + borda); g.fill(); }
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}
const up = (s) => String(s || '').toLocaleUpperCase('pt-BR');
// divide em até `max` linhas com larguras parecidas
function quebrar(g, partes, font, maxW, max = 2) {
  const larg = (ps) => tw(g, ps.join(' '), font);
  if (partes.length < 2 || max < 2 || larg(partes) <= maxW) return [partes];
  let best = null;
  for (let k = 1; k < partes.length; k++) { const a = partes.slice(0, k), b = partes.slice(k), m = Math.max(larg(a), larg(b)); if (!best || m < best.m) best = { m, l: [a, b] }; }
  return best.l;
}
// palavra da vez (como o karaokê: acende 50 ms antes de começar)
function palavraDaVez(partes, words, t, a, b) {
  let cur = -1;
  if (words && words.length) { for (let i = 0; i < partes.length; i++) { const w0 = words[i]; if (w0 && t >= w0.start - 0.05) cur = i; } }
  else cur = Math.min(partes.length - 1, Math.floor((t - a) / Math.max(0.01, (b - a) / Math.max(1, partes.length))));
  return cur;
}
const popPalavra = (x) => { if (x == null || x >= 0.14) return 1; const k = Math.max(0, x) / 0.14; return k < 0.6 ? 0.72 + 0.4 * (k / 0.6) : 1.12 - 0.12 * ((k - 0.6) / 0.4); };

// ---------- legendas novas ----------
// base = tamanho da letra (px em 1080×1920); alt = altura da faixa da timeline, em múltiplos de base (cabe 2 linhas
// com contorno, sombra ou caixa); porPalavra = acompanha a palavra falada (precisa dos tempos das palavras)
export const LEGENDAS_NOVAS = {
  caixa_branca: { nome: 'Caixa branca', base: 66, alt: 3.6, fonte: ['Montserrat', 800, false] },
  faixa: { nome: 'Faixa escura', base: 72, alt: 3.4, fonte: ['Montserrat', 900, false] },
  amarela: { nome: 'Amarela', base: 90, alt: 2.8, fonte: ['Montserrat', 900, false] },
  destaque: { nome: 'Marca-texto', base: 76, alt: 3.4, porPalavra: true, fonte: ['Montserrat', 900, false] },
  palavra: { nome: 'Uma palavra por vez', base: 150, alt: 1.9, porPalavra: true, fonte: ['Anton', 400, false] },
  impacto: { nome: 'Impacto', base: 128, alt: 2.7, porPalavra: true, fonte: ['Bebas Neue', 400, false] },
  neon: { nome: 'Neon', base: 88, alt: 3.6, fonte: ['Montserrat', 800, true] },
  elegante: { nome: 'Elegante', base: 94, alt: 3.1, fonte: ['Playfair Display', 800, true] },
  manuscrita: { nome: 'Manuscrita', base: 122, alt: 2.8, fonte: ['Caveat', 700, false] },
  contorno_cor: { nome: 'Contorno colorido', base: 88, alt: 3.1, fonte: ['Montserrat', 900, false] },
};
export const ehLegendaNova = (s) => !!LEGENDAS_NOVAS[s];
export const legendaPorPalavra = (s) => /^karaoke/.test(s || '') || !!LEGENDAS_NOVAS[s]?.porPalavra;
export const NOMES_LEGENDA = { mov: 'Seu criativo (.mov)', italico: 'C1 · Itálico', caixa_alta: 'C2 · Caixa alta', karaoke: 'C1 · Karaokê', karaoke_cor: 'C2 · Karaokê', nenhuma: 'Sem legenda', ...Object.fromEntries(Object.entries(LEGENDAS_NOVAS).map(([k, v]) => [k, v.nome])) };

// desenha a legenda dos estilos novos centrada em y (mesma assinatura do drawCaption do render.js)
export function legendaNova(g, text, t, a, b, style, y, words, pal, escala = 1, entrada) {
  const E = LEGENDAS_NOVAS[style]; if (!E || !text) return false;
  const appear = entrada ?? 0.9 + 0.1 * Math.min(1, (t - a) / 0.08);
  g.save(); g.translate(W / 2, y); g.scale(appear, appear); g.letterSpacing = '0px';
  const px = E.base * escala, maxW = 900 * escala;
  const lista = (s) => s.split(/\s+/).filter(Boolean);
  // linhas centradas: desenha(linha, base, i) para cada linha; lh = distância entre as linhas
  const linhas = (ls, lh, desenha) => ls.forEach((l, i) => desenha(l, (i - (ls.length - 1) / 2) * lh, i));
  const caber = (fontDe, partes, base, max = 2) => { // diminui a letra até as linhas caberem
    let s = base, f = fontDe(s), ls = quebrar(g, partes, f, maxW, max);
    const larg = () => Math.max(...ls.map(l => tw(g, l.join(' '), f)));
    for (let k = 0; k < 8 && larg() > maxW; k++) { s *= Math.max(0.7, maxW / larg()); f = fontDe(s); ls = quebrar(g, partes, f, maxW, max); }
    return { s, f, ls };
  };
  switch (style) {
    case 'caixa_branca': { // texto escuro em caixas brancas, uma por linha (o padrão das redes)
      const { s, f, ls } = caber(p => MS(800, p), lista(text), px);
      const hc = meiaCap(g, f), padX = s * 0.36, h = s * 1.42, lh = h - 2;
      g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
      linhas(ls, lh, (l, cy) => { const w = tw(g, l.join(' '), f) + 2 * padX; caixa(g, -w / 2, cy - h / 2, w, h, s * 0.24, '#fff'); });
      g.restore();
      linhas(ls, lh, (l, cy) => otext(g, l.join(' '), 0, cy + hc, f, { align: 'center', lw: 0, shadow: false, fill: '#141414' }));
      break;
    }
    case 'faixa': { // maiúsculas brancas numa faixa escura translúcida
      const { s, f, ls } = caber(p => MS(900, p), lista(up(text)), px);
      const hc = meiaCap(g, f), lh = s * 1.16, pad = s * 0.34;
      const w = Math.max(...ls.map(l => tw(g, l.join(' '), f))) + 2 * pad * 1.4, h = lh * ls.length + 2 * pad - (lh - s);
      caixa(g, -w / 2, -h / 2, w, h, s * 0.18, 'rgba(10,10,10,.74)');
      g.fillStyle = pal.cor; g.fillRect(-w / 2, -h / 2, s * 0.16, h);
      linhas(ls, lh, (l, cy) => otext(g, l.join(' '), 0, cy + hc, f, { align: 'center', lw: 0, shadow: false }));
      break;
    }
    case 'amarela': { // amarelo forte com contorno preto grosso
      const { s, f, ls } = caber(p => MS(900, p), lista(up(text)), px);
      const hc = meiaCap(g, f);
      linhas(ls, s * 1.12, (l, cy) => otext(g, l.join(' '), 0, cy + hc, f, { align: 'center', lw: s * 0.15, fill: '#FFD60A' }));
      break;
    }
    case 'contorno_cor': { // branco com contorno na cor da paleta e outro preto por fora
      const { s, f, ls } = caber(p => MS(900, p), lista(up(text)), px);
      const hc = meiaCap(g, f);
      linhas(ls, s * 1.16, (l, cy) => { const tx = l.join(' '); otext(g, tx, 0, cy + hc, f, { align: 'center', lw: s * 0.32, stroke: '#000' }); otext(g, tx, 0, cy + hc, f, { align: 'center', lw: s * 0.17, stroke: pal.cor, shadow: false }); });
      break;
    }
    case 'neon': { // letra branca com brilho forte na cor da paleta (sem contorno preto)
      const { s, f, ls } = caber(p => MS(800, p, true), lista(text), px);
      const hc = meiaCap(g, f), clara = misturar(pal.cor, '#ffffff', 0.35);
      linhas(ls, s * 1.2, (l, cy) => {
        const tx = l.join(' ');
        g.save(); g.font = f; g.textAlign = 'center'; g.lineJoin = 'round';
        g.shadowColor = pal.cor; g.shadowBlur = s * 0.55; g.lineWidth = s * 0.1; g.strokeStyle = pal.cor;
        g.strokeText(tx, 0, cy + hc); g.strokeText(tx, 0, cy + hc); g.shadowBlur = s * 0.25; g.strokeText(tx, 0, cy + hc);
        g.lineWidth = s * 0.05; g.strokeStyle = clara; g.shadowBlur = 0; g.strokeText(tx, 0, cy + hc);
        g.fillStyle = '#fff'; g.fillText(tx, 0, cy + hc); g.restore();
      });
      break;
    }
    case 'elegante': { // serifada itálica, sem contorno, sombra macia
      const { s, f, ls } = caber(p => PF(p), lista(text), px);
      const hc = meiaCap(g, f);
      linhas(ls, s * 1.2, (l, cy) => {
        g.save(); g.font = f; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = s * 0.28; g.shadowOffsetY = s * 0.05;
        g.lineWidth = s * 0.05; g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineJoin = 'round'; g.strokeText(l.join(' '), 0, cy + hc);
        g.fillStyle = '#fff'; g.fillText(l.join(' '), 0, cy + hc); g.restore();
      });
      break;
    }
    case 'manuscrita': { // letra de mão, branca com contorno
      const { s, f, ls } = caber(p => CV(p), lista(text), px);
      const hc = meiaCap(g, f);
      linhas(ls, s * 0.98, (l, cy) => otext(g, l.join(' '), 0, cy + hc, f, { align: 'center', lw: s * 0.11 }));
      break;
    }
    case 'destaque': { // marca-texto: a palavra falada ganha uma caixa na cor da paleta
      const partes = lista(up(text)), cur = palavraDaVez(partes, words, t, a, b);
      const { s, f, ls } = caber(p => MS(900, p), partes, px);
      const hc = meiaCap(g, f), sp = tw(g, ' ', f), lh = s * 1.3; let i = 0;
      linhas(ls, lh, (l, cy) => {
        const ws = l.map(p => tw(g, p, f)), lw = ws.reduce((x, y) => x + y, 0) + sp * (l.length - 1); let x = -lw / 2;
        l.forEach((p, j) => {
          if (i === cur) { const pd = s * 0.16; g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 4; caixa(g, x - pd, cy - s * 0.6, ws[j] + 2 * pd, s * 1.2, s * 0.2, pal.cor); g.restore(); }
          otext(g, p, x, cy + hc, f, { lw: i === cur ? s * 0.08 : s * 0.13 });
          x += ws[j] + sp; i++;
        });
      });
      break;
    }
    case 'impacto': { // Bebas alta e condensada; a palavra falada na cor da paleta e um pouco maior
      const partes = lista(up(text)), cur = palavraDaVez(partes, words, t, a, b);
      const { s, f, ls } = caber(p => BB(p), partes, px);
      const fG = BB(s * 1.14), sp = tw(g, ' ', f), lh = s * 1.0; let i = 0;
      linhas(ls, lh, (l, cy) => {
        const ws = l.map((p, j) => tw(g, p, i + j === cur ? fG : f)), lw = ws.reduce((x, y) => x + y, 0) + sp * (l.length - 1); let x = -lw / 2;
        l.forEach((p, j) => {
          const on = i === cur, fo = on ? fG : f;
          otext(g, p, x, cy + meiaCap(g, fo), fo, { lw: s * 0.11, fill: on ? pal.cor : '#fff' });
          x += ws[j] + sp; i++;
        });
      });
      break;
    }
    case 'palavra': { // só a palavra falada, grande, com um "pop" quando entra
      const partes = lista(up(text)); if (!partes.length) break;
      const cur = Math.max(0, palavraDaVez(partes, words, t, a, b)), p = partes[cur];
      const w0 = words && words[cur], ini = w0 && w0.start != null ? t - (w0.start - 0.05) : (entrada != null ? null : t - a);
      let s = px, f = AN(s); const w = tw(g, p, f); if (w > maxW) { s *= maxW / w; f = AN(s); }
      const k = popPalavra(ini); g.scale(k, k);
      const ultima = cur === partes.length - 1 && partes.length > 1;
      otext(g, p, 0, meiaCap(g, f), f, { align: 'center', lw: s * 0.12, fill: ultima ? pal.cor : '#fff' });
      break;
    }
  }
  g.restore();
  return true;
}
// chave de animação para quem guarda a legenda desenhada (a timeline): muda quando o desenho muda
export function chaveDaLegenda(style, words, t) {
  if (style !== 'palavra' || !words || !words.length) return 0;
  let cur = -1; words.forEach((w, i) => { if (w && w.start != null && t >= w.start - 0.05) cur = i; });
  const w0 = words[Math.max(0, cur)], x = w0 && w0.start != null ? t - (w0.start - 0.05) : 1;
  return x >= 0.14 ? 'f' : Math.round(Math.max(0, x) / 0.02);
}

// ---------- CTA ----------
export const CTA_ESTILOS = { caixa: 'Caixas (modelo)', botao: 'Botão com cursor', pulso: 'Botão pulsando', seta: 'Seta para o botão', fita: 'Faixa inclinada' };
export const CTA_TEXTOS = {
  auto: { nome: 'Como a narração fala (Clique em Saiba mais)' },
  compre: { nome: 'Compre agora', top: 'COMPRE', big: 'AGORA' },
  garanta: { nome: 'Garanta o seu', top: 'GARANTA', big: 'O SEU' },
  aproveite: { nome: 'Aproveite agora', top: 'APROVEITE', big: 'AGORA' },
  peca: { nome: 'Peça já o seu', top: 'PEÇA JÁ', big: 'O SEU' },
  toque: { nome: 'Toque em Saiba mais', top: 'TOQUE EM', big: 'SAIBA MAIS' },
  ultimas: { nome: 'Últimas unidades', top: 'ÚLTIMAS', big: 'UNIDADES' },
  link: { nome: 'Clique no link', top: 'CLIQUE NO', big: 'LINK' },
  pers: { nome: 'Escrever o meu' },
};
// textos do CTA para um pedido: { top, big }; auto = o que a narração fala
export function textosDoCta(id, { auto = 'CLIQUE EM', top = '', big = '' } = {}) {
  if (id === 'pers') return { top: up(top.trim()) || auto, big: up(big.trim()) || 'SAIBA MAIS' };
  const T = CTA_TEXTOS[id]; if (T && T.top) return { top: T.top, big: T.big };
  return { top: auto, big: 'SAIBA MAIS' };
}

// ---------- preço ----------
export const PRECO_ESTILOS = { caixa: 'Caixas (modelo)', de_por: 'De / Por', etiqueta: 'Etiqueta', explosao: 'Explosão', parcelado: 'Parcelado', minimal: 'Só os números', cupom: 'Cupom' };
export const DESC_ESTILOS = { caixa: 'Caixas (modelo)', selo: 'Selo redondo', fita: 'Faixa inclinada' };
// "94,90", "94.90", "1.299,90", "R$ 49" → número
export function precoNum(s) {
  let x = String(s || '').replace(/[^\d.,]/g, ''); if (!x) return null;
  if (x.includes(',') && x.includes('.')) x = x.replace(/\./g, '').replace(',', '.');
  else if (x.includes(',')) x = x.replace(',', '.');
  else if (/\.\d{3}$/.test(x)) x = x.replace(/\./g, '');
  const n = parseFloat(x); return Number.isFinite(n) && n > 0 ? n : null;
}
export function partesDoPreco(n) { // 1299.9 → { re: '1.299', ce: '90' }; 49 → { re: '49', ce: '' }
  const c = Math.round(n * 100), re = Math.floor(c / 100), ce = c % 100;
  return { re: re.toLocaleString('pt-BR'), ce: ce ? String(ce).padStart(2, '0') : '' };
}
const fmtPreco = (n) => { const p = partesDoPreco(n); return p.re + (p.ce ? ',' + p.ce : ''); };
// preço "de" de um cfg: o que a pessoa escreveu, ou o que o desconto dá
export function precoDe(cfg) {
  const de = precoNum(cfg.precoDe), pr = precoNum(cfg.preco); if (de && (!pr || de > pr)) return de;
  const d = +String(cfg.desconto || '').replace(/\D/g, ''); return pr && d > 0 && d < 95 ? pr / (1 - d / 100) : null;
}

// estrela com n pontas
function estrela(g, n, R, r) { g.beginPath(); for (let i = 0; i < 2 * n; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); }
// cursor de seta (ponta em 0,0), branco com contorno
function cursor(g, x, y, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round';
  const p = [[0, 0], [0, 96], [25, 73], [42, 112], [61, 104], [44, 66], [78, 64]];
  g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath();
  g.lineWidth = 10; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
}
function setaDireita(g, cx, cy, s, cor) {
  g.save(); g.translate(cx, cy); g.strokeStyle = cor; g.lineWidth = s * 0.2; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-s * 0.42, 0); g.lineTo(s * 0.38, 0); g.moveTo(s * 0.06, -s * 0.34); g.lineTo(s * 0.4, 0); g.lineTo(s * 0.06, s * 0.34); g.stroke(); g.restore();
}

// Desenhadores dos estilos novos de selo: (cx, cy, escala, rotação em graus), como os do modelo. Só devolve os que
// fogem do padrão; o resto continua com o desenho do modelo. O movimento contínuo (pulsar, apertar, balançar) não
// fica no desenho: é escala/rotação/deslocamento do selo inteiro (movimentoDoSelo), para a timeline reproduzir igual.
export function selosNovos(g, cfg, pal = paletaDe(cfg)) {
  const out = {};
  const at = (cx, cy, s, rot, fn) => { g.save(); g.translate(cx, cy); if (rot) g.rotate(rot * Math.PI / 180); g.scale(s, s); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 16; g.shadowOffsetY = 6; fn(); g.restore(); };
  const rotulo = (text, cx, cy, font) => { const hc = meiaCap(g, font), w = tw(g, text, font) + 54, h = hc * 2 + 44; caixa(g, cx - w / 2, cy - h / 2, w, h, 14, ROTULO); otext(g, text, cx, cy + hc, font, { align: 'center', lw: 0, shadow: false }); return { w, h }; };
  const caixaCor = (x, y, w, h, r) => caixa(g, x, y, w, h, r, pal.cor, pal.borda ? 6 : 0);

  const ce = cfg.ctaEstilo || 'caixa';
  if (cfg.cta !== false && ce !== 'caixa' && CTA_ESTILOS[ce]) {
    const top = up(cfg.ctaTop || 'CLIQUE EM'), big = up(cfg.ctaBig || 'SAIBA MAIS');
    if (ce === 'botao') out.cta = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const fT = MS(900, 74), fB = MS(900, 100), wB = Math.min(tw(g, big, fB), 680), pw = wB + 250, ph = 158, x0 = -pw / 2, y0 = -52;
      otext(g, top, 0, y0 - 46 + meiaCap(g, fT), fT, { align: 'center', lw: 11 });
      g.save(); g.translate(0, y0 + ph / 2);
      caixa(g, x0, -ph / 2, pw, ph, ph / 2, '#fff', 8, pal.cor);
      g.save(); g.shadowColor = 'transparent'; g.font = fB; const k = Math.min(1, 680 / tw(g, big, fB)); g.translate(x0 + 64, 0); g.scale(k, 1);
      const clara = luz(pal.cor) > 0.55;
      g.fillStyle = clara ? '#141414' : pal.cor; g.textAlign = 'left'; g.fillText(big, 0, meiaCap(g, fB)); g.restore();
      g.beginPath(); g.arc(x0 + pw - 82, 0, 56, 0, 2 * Math.PI); g.fillStyle = pal.cor; g.fill(); setaDireita(g, x0 + pw - 82, 0, 70, clara ? '#141414' : '#fff');
      g.restore();
      cursor(g, x0 + pw - 74, y0 + ph / 2 + 6, 1.05);
    });
    if (ce === 'pulso') out.cta = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const fT = MS(800, 70), fB = MS(900, 112); let wB = tw(g, big, fB); const kB = Math.min(1, 720 / wB); wB *= kB;
      const pw = wB + 200, ph = 164, y0 = -38;
      rotulo(top, 0, -124, fT);
      g.save(); g.translate(0, y0 + ph / 2);
      g.save(); g.globalAlpha = 0.45; g.strokeStyle = pal.cor; g.lineWidth = 8; g.beginPath(); g.roundRect(-pw / 2 - 16, -ph / 2 - 16, pw + 32, ph + 32, ph / 2 + 16); g.stroke(); g.restore();
      caixa(g, -pw / 2, -ph / 2, pw, ph, ph / 2, pal.cor, pal.borda ? 7 : 0);
      g.save(); g.translate(-pw / 2 + 60, 0); g.scale(kB, 1); otext(g, big, 0, meiaCap(g, fB), fB, { lw: 11 }); g.restore();
      setaDireita(g, pw / 2 - 70, 0, 66, '#000'); setaDireita(g, pw / 2 - 72, -3, 60, '#fff');
      g.restore();
    });
    if (ce === 'seta') out.cta = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const fT = MS(900, 84), fB = MS(900, 132); let wB = tw(g, big, fB); const kB = Math.min(1, 940 / wB); wB *= kB;
      otext(g, top, 0, -168 + meiaCap(g, fT), fT, { align: 'center', lw: 12 });
      g.save(); g.scale(kB, 1); otext(g, big, 0, -30 + meiaCap(g, fB), fB, { align: 'center', lw: 15 }); g.restore();
      caixa(g, -wB / 2, 42, wB, 16, 8, pal.cor);
      for (const [dy, al] of [[108, 1], [158, 0.75]]) {
        g.save(); g.globalAlpha = al; g.translate(0, dy); g.lineCap = 'round'; g.lineJoin = 'round';
        const v = () => { g.beginPath(); g.moveTo(-62, -22); g.lineTo(0, 30); g.lineTo(62, -22); };
        v(); g.lineWidth = 34; g.strokeStyle = '#000'; g.stroke(); v(); g.lineWidth = 20; g.strokeStyle = pal.cor === '#141414' ? '#fff' : pal.cor; g.stroke(); g.restore();
      }
    });
    if (ce === 'fita') out.cta = (cx, cy, s, rot) => at(cx, cy, s, (rot || 0) - 4, () => {
      const tx = `${top} ${big}`, f0 = MS(900, 88), w0 = tw(g, tx, f0), k = Math.min(1, 930 / w0), h = 172;
      caixa(g, -W / 2 - 80, -h / 2, W + 160, h, 0, pal.cor);
      g.fillStyle = '#fff'; g.fillRect(-W / 2 - 80, -h / 2 + 12, W + 160, 7); g.fillRect(-W / 2 - 80, h / 2 - 19, W + 160, 7);
      g.save(); g.scale(k, k); otext(g, tx, 0, meiaCap(g, f0), f0, { align: 'center', lw: 12 }); g.restore();
    });
  }

  const pe = cfg.precoEstilo || 'caixa', pr = precoNum(cfg.preco);
  if (pr && pe !== 'caixa' && PRECO_ESTILOS[pe]) {
    const { re, ce: cents } = partesDoPreco(pr), txt = `R$ ${re}${cents ? ',' + cents : ''}`, chamada = up(cfg.precoChamada || '');
    // linha do preço numa caixa da cor: R$ pequeno, inteiro grande, centavos médios
    const precoEmCaixa = (cy, px, dx = 0, medir = false) => {
      const fR = MS(900, px * 0.5), fM = MS(900, px), fC = MS(900, px * 0.5);
      const wR = tw(g, 'R$', fR), wM = tw(g, re, fM), wC = cents ? tw(g, ',' + cents, fC) : 0, pad = px * 0.22, w = wR + 14 + wM + (cents ? wC + 6 : 0) + 2 * pad, h = px * 1.12;
      if (medir) return { w, h };
      caixa(g, dx - w / 2, cy - h / 2, w, h, px * 0.12, pal.cor, pal.borda ? 6 : 0);
      let x = dx - w / 2 + pad; const base = cy + meiaCap(g, fM);
      otext(g, 'R$', x, base - (meiaCap(g, fM) * 2 - meiaCap(g, fR) * 2), fR, { lw: px * 0.06 }); x += wR + 14;
      otext(g, re, x, base, fM, { lw: px * 0.09 }); x += wM + 6;
      if (cents) otext(g, ',' + cents, x, base - (meiaCap(g, fM) * 2 - meiaCap(g, fC) * 2), fC, { lw: px * 0.06 });
      return { w, h };
    };
    if (pe === 'de_por') out.preco = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const de = precoDe(cfg);
      if (de) {
        const f = MS(800, 70), d = 'DE ', tx = `R$ ${fmtPreco(de)}`, wd = tw(g, d, f), w = tw(g, tx, f), y = -130, x0 = -(wd + w) / 2;
        otext(g, d, x0, y + meiaCap(g, f), f, { lw: 10 }); otext(g, tx, x0 + wd, y + meiaCap(g, f), f, { lw: 10 });
        g.save(); g.shadowColor = 'transparent'; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + wd - 8, y + 9); g.lineTo(x0 + wd + w + 8, y - 7);
        g.strokeStyle = '#000'; g.lineWidth = 12; g.stroke(); g.strokeStyle = '#FF2D2D'; g.lineWidth = 6; g.stroke(); g.restore();
      } else rotulo(chamada || 'POR APENAS', 0, -128, MS(800, 58));
      const fP = MS(800, 56), wP = tw(g, 'POR', fP) + 54, r = precoEmCaixa(50, 150, 0, true), tot = wP + 16 + r.w;
      rotulo('POR', -tot / 2 + wP / 2, 50, fP);
      precoEmCaixa(50, 150, -tot / 2 + wP + 16 + r.w / 2);
    });
    if (pe === 'etiqueta') out.preco = (cx, cy, s, rot) => at(cx, cy, s, (rot || 0) - 6, () => {
      const fB = MS(900, 136), fC = MS(800, 52), wB = tw(g, txt, fB), w = wB + 170, h = 262, x0 = -w / 2, r = 26;
      const forma = () => { g.beginPath(); g.moveTo(x0 + 78, -h / 2); g.lineTo(w / 2 - r, -h / 2); g.arcTo(w / 2, -h / 2, w / 2, -h / 2 + r, r); g.lineTo(w / 2, h / 2 - r); g.arcTo(w / 2, h / 2, w / 2 - r, h / 2, r); g.lineTo(x0 + 78, h / 2); g.lineTo(x0, 0); g.closePath(); };
      forma(); g.lineWidth = 16; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke(); forma(); g.fillStyle = pal.cor; g.fill();
      g.save(); g.shadowColor = 'transparent'; g.beginPath(); g.arc(x0 + 52, 0, 19, 0, 2 * Math.PI); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x0 + 52, 0, 9, 0, 2 * Math.PI); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill(); g.restore();
      const cxT = x0 + 78 + (w - 78) / 2;
      otext(g, chamada || 'SÓ HOJE', cxT, -62 + meiaCap(g, fC), fC, { align: 'center', lw: 0, shadow: false });
      otext(g, txt, cxT, 42 + meiaCap(g, fB), fB, { align: 'center', lw: 12 });
    });
    if (pe === 'explosao') out.preco = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      g.save();
      estrela(g, 20, 276, 236); g.lineWidth = 18; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke(); estrela(g, 20, 276, 236); g.fillStyle = pal.cor; g.fill(); g.restore();
      const fC = MS(800, 44), fR = MS(900, 66), fM = MS(900, 190), fc = MS(900, 84);
      otext(g, chamada || 'POR APENAS', 0, -122 + meiaCap(g, fC), fC, { align: 'center', lw: 7 });
      const wR = tw(g, 'R$', fR), wM = tw(g, re, fM), wC = cents ? tw(g, ',' + cents, fc) : 0, tot = wR + 10 + wM + (cents ? wC + 4 : 0), k = Math.min(1, 400 / tot);
      g.save(); g.translate(0, 40 + meiaCap(g, fM) * k); g.scale(k, k);
      let x = -tot / 2; const sobe = (f) => -meiaCap(g, fM) * 2 + meiaCap(g, f) * 2;
      otext(g, 'R$', x, sobe(fR), fR, { lw: 8 }); x += wR + 10;
      otext(g, re, x, 0, fM, { lw: 13 }); x += wM + 4;
      if (cents) otext(g, ',' + cents, x, sobe(fc), fc, { lw: 9 });
      g.restore();
    });
    if (pe === 'parcelado') out.preco = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const n = Math.max(2, Math.min(24, parseInt(cfg.parcelas, 10) || 3)), parc = partesDoPreco(pr / n);
      rotulo(`EM ATÉ ${n}X DE`, 0, -138, MS(800, 58));
      const fR = MS(900, 75), fM = MS(900, 150), fC = MS(900, 75), wR = tw(g, 'R$', fR), wM = tw(g, parc.re, fM), wC = parc.ce ? tw(g, ',' + parc.ce, fC) : 0;
      const w = wR + 14 + wM + (parc.ce ? wC + 6 : 0) + 66, h = 168; caixaCor(-w / 2, 4 - h / 2, w, h, 20);
      let x = -w / 2 + 33; const base = 4 + meiaCap(g, fM);
      otext(g, 'R$', x, base - meiaCap(g, fM) * 2 + meiaCap(g, fR) * 2, fR, { lw: 9 }); x += wR + 14;
      otext(g, parc.re, x, base, fM, { lw: 13 }); x += wM + 6;
      if (parc.ce) otext(g, ',' + parc.ce, x, base - meiaCap(g, fM) * 2 + meiaCap(g, fC) * 2, fC, { lw: 9 });
      const fV = MS(800, 52); otext(g, `OU ${txt} À VISTA`, 0, 146 + meiaCap(g, fV), fV, { align: 'center', lw: 9 });
    });
    if (pe === 'minimal') out.preco = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const fR = MS(900, 112), fM = MS(900, 250), fC = MS(900, 124);
      let wM = tw(g, re, fM); const k = Math.min(1, 640 / wM); wM *= k;
      const wR = tw(g, 'R$', fR), wC = cents ? tw(g, ',' + cents, fC) : 0, tot = wR + 16 + wM + (cents ? wC + 6 : 0), base = meiaCap(g, fM) * k;
      if (chamada) { const f = MS(800, 56); otext(g, chamada, 0, -base - 40, f, { align: 'center', lw: 9 }); }
      for (const [dx, cor] of [[12, pal.cor === '#141414' ? '#555' : pal.cor], [0, '#fff']]) {
        let x = -tot / 2 + dx; const yb = base + dx;
        otext(g, 'R$', x, yb - meiaCap(g, fM) * 2 * k + meiaCap(g, fR) * 2, fR, { lw: 16, fill: cor, shadow: false }); x += wR + 16;
        g.save(); g.translate(x, yb); g.scale(k, k); otext(g, re, 0, 0, fM, { lw: 20, fill: cor, shadow: false }); g.restore(); x += wM + 6;
        if (cents) otext(g, ',' + cents, x, yb - meiaCap(g, fM) * 2 * k + meiaCap(g, fC) * 2, fC, { lw: 16, fill: cor, shadow: false });
      }
    });
    if (pe === 'cupom') out.preco = (cx, cy, s, rot) => at(cx, cy, s, rot, () => {
      const fB = MS(900, 140), fC = MS(800, 50), wB = Math.min(tw(g, txt, fB), 800), w = wB + 150, h = 272, rr = 34, x0 = -w / 2, y0 = -h / 2;
      g.beginPath(); g.moveTo(x0 + 22, y0); g.lineTo(-x0 - 22, y0); g.arcTo(-x0, y0, -x0, y0 + 22, 22); g.lineTo(-x0, -rr); g.arc(-x0, 0, rr, -Math.PI / 2, Math.PI / 2, true); g.lineTo(-x0, -y0 - 22); g.arcTo(-x0, -y0, -x0 - 22, -y0, 22);
      g.lineTo(x0 + 22, -y0); g.arcTo(x0, -y0, x0, -y0 - 22, 22); g.lineTo(x0, rr); g.arc(x0, 0, rr, Math.PI / 2, -Math.PI / 2, true); g.lineTo(x0, y0 + 22); g.arcTo(x0, y0, x0 + 22, y0, 22); g.closePath();
      g.fillStyle = '#fff'; g.fill();
      g.save(); g.shadowColor = 'transparent'; g.setLineDash([20, 13]); g.lineWidth = 6; g.strokeStyle = pal.cor; g.beginPath(); g.roundRect(x0 + 50, y0 + 20, w - 100, h - 40, 16); g.stroke(); g.restore();
      const cor = luz(pal.cor) > 0.72 ? '#141414' : pal.cor;
      otext(g, chamada || 'POR APENAS', 0, -62 + meiaCap(g, fC), fC, { align: 'center', lw: 0, shadow: false, fill: '#1a1a1a' });
      g.save(); g.font = fB; const k = Math.min(1, 800 / tw(g, txt, fB)); g.translate(0, 44 + meiaCap(g, fB) * k); g.scale(k, k); otext(g, txt, 0, 0, fB, { align: 'center', lw: 0, shadow: false, fill: cor }); g.restore();
    });
  }

  const de = cfg.descEstilo || 'caixa', n = String(cfg.desconto || '').replace(/\D/g, '');
  if (n && de !== 'caixa' && DESC_ESTILOS[de]) {
    if (de === 'selo') out.desconto = (cx, cy, s, rot) => at(cx, cy, s, (rot || 0) - 10, () => {
      g.beginPath(); g.arc(0, 0, 158, 0, 2 * Math.PI); g.fillStyle = '#fff'; g.fill();
      g.beginPath(); g.arc(0, 0, 146, 0, 2 * Math.PI); g.fillStyle = pal.cor; g.fill();
      g.save(); g.shadowColor = 'transparent'; g.setLineDash([10, 9]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(0, 0, 126, 0, 2 * Math.PI); g.stroke(); g.restore();
      const fN = MS(900, 116), fO = MS(900, 64); g.font = fN; const k = Math.min(1, 220 / tw(g, n + '%', fN));
      g.save(); g.translate(0, -18 + meiaCap(g, fN) * k); g.scale(k, k); otext(g, n + '%', 0, 0, fN, { align: 'center', lw: 11 }); g.restore();
      otext(g, 'OFF', 0, 70 + meiaCap(g, fO), fO, { align: 'center', lw: 8 });
    });
    if (de === 'fita') out.desconto = (cx, cy, s, rot) => at(cx, cy, s, (rot || 0) + 4, () => {
      const tx = `${n}% OFF`, f = MS(900, 112), w = tw(g, tx, f) + 190, h = 170, v = 44;
      const forma = () => { g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2 - v, 0); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.lineTo(-w / 2 + v, 0); g.closePath(); };
      forma(); g.lineWidth = 16; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke(); forma(); g.fillStyle = pal.cor; g.fill();
      otext(g, tx, 0, meiaCap(g, f), f, { align: 'center', lw: 12 });
    });
  }
  return out;
}

// Movimento contínuo de um selo enquanto está na tela: dt (s desde que entrou) → { s: escala, rot: graus, dy: px }.
// null = parado. É o mesmo no vídeo final e na timeline (vira quadros-chave do clipe do selo).
export function movimentoDoSelo(k, cfg) {
  if (!cfg) return null;
  const sen = (dt, per) => Math.sin(2 * Math.PI * (dt % per) / per);
  if (k === 'cta' && cfg.cta !== false) {
    if (cfg.ctaEstilo === 'pulso') return (dt) => ({ s: 1 + 0.045 * sen(dt, 0.9), rot: 0, dy: 0 });
    if (cfg.ctaEstilo === 'botao') return (dt) => { const f = (dt % 1.6) / 1.6, a = f > 0.55 && f < 0.75 ? Math.sin((f - 0.55) / 0.2 * Math.PI) : 0; return { s: 1 - 0.05 * a, rot: 0, dy: 0 }; };
    if (cfg.ctaEstilo === 'seta') return (dt) => ({ s: 1, rot: 0, dy: Math.round(14 * Math.abs(Math.sin(Math.PI * (dt % 0.8) / 0.8))) }); // px inteiro: a timeline move a imagem sem reamostrar
  }
  if (k === 'preco' && cfg.precoEstilo === 'explosao') return (dt) => ({ s: 1 + 0.03 * sen(dt, 0.8), rot: 3 * sen(dt, 1.6), dy: 0 });
  if (k === 'desconto' && cfg.descEstilo === 'selo') return (dt) => ({ s: 1 + 0.035 * sen(dt, 0.9), rot: 0, dy: 0 });
  return null;
}

// ---------- visuais prontos ----------
// combinações de legenda, cor e estilo de cada selo (o que não está aqui fica como está na tela).
// publico: F = feminino, M = masculino, A = os dois
export const VISUAIS = [
  { id: 'classico', publico: 'F', nome: 'Clássico magenta', cfg: { legenda: 'caixa_alta', paleta: 'rosa', ctaEstilo: 'caixa', precoEstilo: 'caixa', descEstilo: 'caixa' } },
  { id: 'classico_m', publico: 'M', nome: 'Clássico verde', cfg: { legenda: 'caixa_alta', paleta: 'verde', ctaEstilo: 'caixa', precoEstilo: 'caixa', descEstilo: 'caixa' } },
  { id: 'urbano', publico: 'M', nome: 'Urbano', cfg: { legenda: 'impacto', paleta: 'preto', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'selo' } },
  { id: 'esportivo', publico: 'M', nome: 'Esportivo azul', cfg: { legenda: 'palavra', paleta: 'azul', ctaEstilo: 'pulso', precoEstilo: 'explosao', descEstilo: 'fita' } },
  { id: 'redes', publico: 'A', nome: 'Caixa branca + botão', cfg: { legenda: 'caixa_branca', paleta: 'vermelho', ctaEstilo: 'botao', precoEstilo: 'etiqueta', descEstilo: 'selo' } },
  { id: 'black', publico: 'A', nome: 'Black Friday', cfg: { legenda: 'amarela', paleta: 'preto', ctaEstilo: 'fita', precoEstilo: 'de_por', descEstilo: 'fita' } },
  { id: 'liquida', publico: 'A', nome: 'Liquidação', cfg: { legenda: 'impacto', paleta: 'vermelho', ctaEstilo: 'pulso', precoEstilo: 'explosao', descEstilo: 'selo' } },
  { id: 'premium', publico: 'F', nome: 'Premium dourado', cfg: { legenda: 'elegante', paleta: 'dourado', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'caixa' } },
  { id: 'delicado', publico: 'F', nome: 'Delicado', cfg: { legenda: 'manuscrita', paleta: 'rosa', ctaEstilo: 'botao', precoEstilo: 'cupom', descEstilo: 'selo' } },
  { id: 'neon', publico: 'F', nome: 'Neon roxo', cfg: { legenda: 'neon', paleta: 'roxo', ctaEstilo: 'pulso', precoEstilo: 'minimal', descEstilo: 'fita' } },
  { id: 'parcelado', publico: 'M', nome: 'Parcelado azul', cfg: { legenda: 'faixa', paleta: 'azul', ctaEstilo: 'botao', precoEstilo: 'parcelado', descEstilo: 'caixa' } },
  { id: 'marca', publico: 'M', nome: 'Marca-texto verde', cfg: { legenda: 'destaque', paleta: 'verde', ctaEstilo: 'seta', precoEstilo: 'de_por', descEstilo: 'selo' } },
  { id: 'palavra', publico: 'A', nome: 'Palavra por palavra', cfg: { legenda: 'palavra', paleta: 'laranja', ctaEstilo: 'fita', precoEstilo: 'explosao', descEstilo: 'fita' } },
  { id: 'turquesa', publico: 'A', nome: 'Contorno turquesa', cfg: { legenda: 'contorno_cor', paleta: 'turquesa', ctaEstilo: 'caixa', precoEstilo: 'etiqueta', descEstilo: 'selo' } },
  { id: 'karaoke', publico: 'A', nome: 'Karaokê laranja', cfg: { legenda: 'karaoke', paleta: 'laranja', ctaEstilo: 'pulso', precoEstilo: 'caixa', descEstilo: 'caixa' } },
  { id: 'amarelo', publico: 'A', nome: 'Amarelo oferta', cfg: { legenda: 'impacto', paleta: 'amarelo', ctaEstilo: 'seta', precoEstilo: 'cupom', descEstilo: 'fita' } },
  { id: 'italico', publico: 'M', nome: 'Itálico + De/Por', cfg: { legenda: 'italico', paleta: 'verde', ctaEstilo: 'botao', precoEstilo: 'de_por', descEstilo: 'fita' } },
  { id: 'sobrio', publico: 'M', nome: 'Sóbrio preto', cfg: { legenda: 'faixa', paleta: 'preto', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'selo' } },
  { id: 'mov', publico: 'A', nome: 'Seu criativo (.mov)', cfg: { legenda: 'mov', paleta: 'rosa', ctaEstilo: 'caixa', precoEstilo: 'caixa', descEstilo: 'caixa' } },
];
