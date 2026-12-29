// Modelo "Seu criativo (.mov)": medido quadro a quadro no criativo de referência do usuário (C1_1.mov, Liana).
// Legenda: Poppins SemiBold Itálico, um pouco condensada, branca, contorno fino preto e sombra dura deslocada.
// Selos (em pixels de 1080×1920, centro x = 540):
//   preço "R$94,90": no centro (y≈822), contorno triplo (preto, rosa, preto); entra no "por apenas", sai no fim do preço
//   "50%OFF": no centro (y≈863), caixa rosa + caixa preta com borda rosa; entra no número, sai no fim de "desconto"
//   "POR MENOS DE R$100": fixo embaixo (1263–1515) do fim do desconto até "acaba neste domingo"
//   "CLIQUE EM / SAIBA MAIS" com cursor: em cima (650–955) da fala do CTA até o fim
// A legenda some enquanto o preço, o desconto e a frase do CTA estão na tela (o selo diz a mesma coisa).
import { matchTokens } from './text.js?v=103';
import { paletaDe, misturar, precoNum, partesDoPreco } from './presets.js?v=86';

const W = 1080, H = 1920;
export const MOV_PAL = {
  rosa: { cor: '#F40562', cor2: '#FA0180' },   // medidos no .mov: (244,5,98) e (250,1,127)
  verde: { cor: '#12A04A', cor2: '#14B455' },
  preto: { cor: '#2B2B2B', cor2: '#3A3A3A' },
};
export const MOV_POS = { legenda: 1118 / H, preco: 822 / H, desconto: 863 / H, pormenos: 1388 / H, cta: 802 / H };

export const PP = (w, px, it = false) => `${it ? 'italic ' : ''}${w} ${Math.round(px * 10) / 10}px Poppins, Montserrat, "Arial Black", Arial, sans-serif`;
const MN = (w, px) => `${w} ${Math.round(px * 10) / 10}px Montserrat, Poppins, "Arial Black", Arial, sans-serif`;

function setFont(g, font, track) { g.font = font; try { g.letterSpacing = (track || 0) + 'px'; } catch {} }
function width(g, text, font, sx = 1, track = 0) { setFont(g, font, track); return g.measureText(text).width * sx; }

// texto com camadas de contorno (de fora para dentro) e sombra dura opcional; sx = condensação horizontal
// (o traço é compensado para ficar com a mesma espessura na horizontal e na vertical, ±10%)
function camadas(g, text, x, base, font, { sx = 1, track = 0, layers = [], fill = '#fff', align = 'center', sombra = null } = {}) {
  g.save(); g.translate(x, base); g.scale(sx, 1);
  setFont(g, font, track); g.textAlign = align; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.miterLimit = 2;
  const k = 1 / Math.sqrt(sx);
  if (sombra) {
    g.save(); g.translate(sombra.dx / sx, sombra.dy); g.fillStyle = sombra.cor; g.strokeStyle = sombra.cor;
    const lw = layers.length ? layers[0].w : 0; if (lw) { g.lineWidth = 2 * lw * k; g.strokeText(text, 0, 0); }
    g.fillText(text, 0, 0); g.restore();
  }
  for (const L of layers) { g.lineWidth = 2 * L.w * k; g.strokeStyle = L.cor; g.strokeText(text, 0, 0); }
  g.fillStyle = fill; g.fillText(text, 0, 0);
  g.restore();
}
function caixa(g, x, y, w, h, r, fill, borda = 0, corBorda = '#000') {
  if (borda) { g.fillStyle = corBorda; g.beginPath(); g.roundRect(x - borda, y - borda, w + 2 * borda, h + 2 * borda, r + borda); g.fill(); }
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}

// ---------- legenda ----------
// Medida no .mov: "maravilhoso!" com 566 px de largura e 83 px de altura (topo do "l" até a base), base em y=1118.
const LEG = { px: 106, sx: 0.83, track: -0.03, w: 3.5, dx: 5, dy: 7, maxW: 960 };
function quebra(g, text, font, sx, track, maxW) {
  const ws = text.split(/\s+/).filter(Boolean); if (ws.length < 2) return [text];
  let best = null;
  for (let k = 1; k < ws.length; k++) {
    const a = ws.slice(0, k).join(' '), b = ws.slice(k).join(' ');
    const m = Math.max(width(g, a, font, sx, track), width(g, b, font, sx, track));
    if (!best || m < best.m) best = { m, l: [a, b] };
  }
  return best && best.m <= maxW ? best.l : [text];
}
export function drawCaptionMov(g, text, base = MOV_POS.legenda * H, escala = 1) {
  if (!text) return;
  let px = LEG.px * escala; let font = PP(600, px, true);
  let w = width(g, text, font, LEG.sx, LEG.track * px);
  let linhas = [text];
  if (w > LEG.maxW * escala) {
    // frase comprida: tenta 2 linhas no tamanho cheio; se ainda não couber, reduz
    linhas = quebra(g, text, font, LEG.sx, LEG.track * px, LEG.maxW * escala);
    const mw = Math.max(...linhas.map(l => width(g, l, font, LEG.sx, LEG.track * px)));
    if (mw > LEG.maxW * escala) { px *= LEG.maxW * escala / mw; font = PP(600, px, true); }
  }
  const lh = px * 1.08;
  linhas.forEach((l, i) => camadas(g, l, W / 2, base - (linhas.length - 1 - i) * lh, font,
    { sx: LEG.sx, track: LEG.track * px, layers: [{ cor: '#000', w: LEG.w * escala }], sombra: { cor: '#000', dx: LEG.dx * escala, dy: LEG.dy * escala } }));
}

// ---------- selos ----------
// valor do selo fixo: "por menos de cem reais" na fala, ou o preço arredondado para cima (94,90 → 100)
export function valorPorMenos(cfg) {
  if (cfg.porMenos) return String(cfg.porMenos).replace(/\D/g, '');
  const p = parseFloat(String(cfg.preco || '').replace(/\./g, '').replace(',', '.'));
  if (!isFinite(p) || p <= 0) return '';
  const passo = p < 50 ? 10 : p < 200 ? 50 : 100;
  return String(Math.ceil((p + 0.001) / passo) * passo);
}

export function stickerDrawersMov(g, cfg) {
  const pal = MOV_PAL[cfg.paleta] || (({ cor }) => ({ cor, cor2: misturar(cor, '#ffffff', 0.12) }))(paletaDe(cfg));
  const out = {};
  // desenha centrado em (cx, cy), escala s e rotação rot (graus); o desenho usa coordenadas absolutas do .mov
  const at = (ox, oy, cx, cy, s, rot, fn) => { g.save(); g.translate(cx, cy); if (rot) g.rotate(rot * Math.PI / 180); g.scale(s, s); g.translate(-ox, -oy); fn(); g.restore(); };
  // Tipografia ajustada glifo a glifo contra o .mov (tamanho, condensação sx, espaçamento e "negrito" b do CapCut,
  // que engorda a letra com um traço branco de b px antes dos contornos).
  const T = {
    rs:   { f: (px) => PP(800, px, true), px: 172, sx: 0.86, tr: 0, b: 6 },
    int:  { f: (px) => PP(800, px, true), px: 299, sx: 1.03, tr: -6, b: 6 },
    cent: { f: (px) => PP(800, px, true), px: 192, sx: 0.84, tr: -6, b: 6 },
    pct:  { f: (px) => PP(800, px, true), px: 253, sx: 1.04, tr: -22, b: 6 },
    off:  { f: (px) => PP(800, px, true), px: 192, sx: 0.9, tr: 0, b: 6 },
    r100: { f: (px) => MN(900, px), px: 168, sx: 1.2, tr: 2, b: 6 },
    pmd:  { f: (px) => MN(900, px), px: 63, sx: 0.93, tr: 0, b: 0 },
    cli:  { f: (px) => PP(800, px), px: 110, sx: 1.03, tr: -4, b: 4 },
    sm:   { f: (px) => PP(800, px), px: 153, sx: 1.04, tr: -4, b: 6 },
  };
  const ink = (st, text) => { setFont(g, st.f(st.px), st.tr); const m = g.measureText(text); return { bl: m.actualBoundingBoxLeft * st.sx, br: m.actualBoundingBoxRight * st.sx, w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * st.sx + 2 * st.b }; };
  // escreve com a borda esquerda da tinta (já com o negrito) em X; layers = contornos medidos a partir da borda engordada
  const escreve = (st, text, X, base, layers, fill = '#fff') => {
    const m = ink(st, text);
    const L = layers.map(l => ({ cor: l.cor, w: l.w + st.b }));
    if (st.b) L.push({ cor: fill, w: st.b });
    camadas(g, text, X + st.b + m.bl, base - st.b, st.f(st.px), { sx: st.sx, track: st.tr, align: 'left', layers: L, fill });
  };

  if (cfg.preco) { // R$ · inteiro · ,centavos — contorno: preto 9, rosa 21, preto 7 (de dentro para fora)
    const { re, ce } = partesDoPreco(precoNum(cfg.preco) || 0);
    const P = [{ st: T.rs, t: 'R$', base: 898 }, { st: T.int, t: re, base: 929 }];
    if (ce) P.push({ st: T.cent, t: ',' + ce, base: 897 });
    const GAPS = [8, 4];
    out.preco = (cx, cy, s, rot) => {
      const ws = P.map(p => ink(p.st, p.t).w); const tot = ws.reduce((a, b) => a + b, 0) + GAPS.slice(0, P.length - 1).reduce((a, b) => a + b, 0);
      const fit = Math.min(1, 940 / tot);
      at(540, 822, cx, cy, s * fit, rot, () => {
        let x = 540 - tot / 2; const xs = ws.map((w, i) => { const x0 = x; x += w + (GAPS[i] || 0); return x0; });
        // camada por camada em todas as partes: o contorno de uma não cobre o miolo da vizinha
        const camadasPreco = [[{ cor: '#000', w: 37 }], [{ cor: pal.cor, w: 30 }], [{ cor: '#000', w: 9 }], []];
        for (const L of camadasPreco) P.forEach((p, i) => {
          if (L.length) { const m = ink(p.st, p.t); camadas(g, p.t, xs[i] + p.st.b + m.bl, p.base - p.st.b, p.st.f(p.st.px), { sx: p.st.sx, track: p.st.tr, align: 'left', layers: [{ cor: L[0].cor, w: L[0].w + p.st.b }], fill: L[0].cor }); }
          else escreve(p.st, p.t, xs[i], p.base, []);
        });
      });
    };
  }
  if (cfg.desconto) { // [50%] caixa rosa (borda preta) + [OFF] caixa preta (borda rosa), encostadas
    const n = String(cfg.desconto).replace(/\D/g, '') + '%';
    out.desconto = (cx, cy, s, rot) => {
      const wN = ink(T.pct, n).w, wO = ink(T.off, 'OFF').w;
      const b1 = 33 + wN + 30, b2 = 16 + wO + 32, over = 25, tot = b1 + b2 - over;
      const fit = Math.min(1, 940 / tot);
      at(540, 863, cx, cy, s * fit, rot, () => {
        const x1 = 540 - tot / 2, x2 = x1 + b1 - over;
        caixa(g, x1 + 10, 752, b1 - 20, 223, 44, pal.cor, 10, '#000');
        caixa(g, x2 + 20, 820, b2 - 40, 145, 30, '#000', 14, pal.cor);
        g.save(); g.strokeStyle = '#000'; g.lineWidth = 6; g.beginPath(); g.roundRect(x2 + 3, 803, b2 - 6, 179, 47); g.stroke(); g.restore();
        escreve(T.pct, n, x1 + 33, 969, [{ cor: '#000', w: 8 }]);
        escreve(T.off, 'OFF', x2 + 16, 951, []);
      });
    };
  }
  const vm = valorPorMenos(cfg);
  if (vm) { // POR MENOS DE (caixa preta) sobre R$100 (caixa rosa com borda preta)
    out.pormenos = (cx, cy, s, rot) => at(540, 1388, cx, cy, s, rot, () => {
      const t2 = 'R$' + vm, w2 = ink(T.r100, t2).w, wt = ink(T.pmd, 'POR MENOS DE').w;
      const bw = 29 + w2 + 26, x2 = 540 - bw / 2;
      caixa(g, x2 + 4, 1313, bw - 8, 198, 26, pal.cor2, 4, '#000');
      escreve(T.r100, t2, x2 + 29, 1487, [{ cor: '#000', w: 5 }]);
      const lw = 29 + wt + 27, xl = 540 - lw / 2;
      caixa(g, xl, 1263, lw, 77, 18, '#0d0d0d');
      escreve(T.pmd, 'POR MENOS DE', xl + 29, 1325, []);
    });
  }
  if (cfg.cta !== false) { // [CLIQUE EM](rosa) [cursor](preto) / SAIBA MAIS com contorno triplo
    const top = (cfg.ctaTop || 'CLIQUE EM').toUpperCase(), big = (cfg.ctaBig || 'SAIBA MAIS').toUpperCase();
    out.cta = (cx, cy, s, rot) => at(540, 802, cx, cy, s, rot, () => {
      const wT = ink(T.cli, top).w, wB = ink(T.sm, big).w;
      const boxW = 46 + wT + 28, pillW = 257, lineW = boxW + pillW, x0 = 540 - lineW / 2;
      caixa(g, x0 + boxW - 12, 650, pillW + 12, 159, 40, '#0d0d0d');
      cursor(g, x0 + boxW - 5 - 735, 0);
      caixa(g, x0 + 9, 681, boxW - 18, 109, 28, pal.cor, 9, '#000');
      escreve(T.cli, top, x0 + 46, 763, [{ cor: '#000', w: 8 }]);
      const fitB = Math.min(1, 920 / wB);
      g.save(); g.translate(540, 876); g.scale(fitB, fitB); g.translate(-540, -876);
      const xB = 540 - wB / 2;
      for (const L of [[{ cor: '#000', w: 26 }], [{ cor: pal.cor, w: 21 }], [{ cor: '#000', w: 11 }]]) {
        const m = ink(T.sm, big); camadas(g, big, xB + T.sm.b + m.bl, 936 - T.sm.b, T.sm.f(T.sm.px), { sx: T.sm.sx, track: T.sm.tr, align: 'left', layers: [{ cor: L[0].cor, w: L[0].w + T.sm.b }], fill: L[0].cor });
      }
      escreve(T.sm, big, xB, 936, []);
      g.restore();
    });
  }
  return out;
}

// cursor de clique medido no .mov (coordenadas da caixa preta que começa em x=735): seta branca de cantos
// arredondados apontando para cima/esquerda e 4 riscos de "clique" à direita
function cursor(g, dx, dy) {
  g.save(); g.translate(dx, dy); g.lineJoin = 'round'; g.lineCap = 'round'; g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const seta = [[803, 694], [828, 781], [846, 758], [866, 792], [889, 779], [869, 746], [893, 727]];
  g.beginPath(); seta.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath();
  g.lineWidth = 9; g.stroke(); g.fill();
  g.lineWidth = 10;
  for (const [a, b, c, d] of [[882, 667, 885, 692], [917, 667, 906, 692], [921, 707, 946, 698], [921, 727, 946, 737]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  g.restore();
}

// ---------- quando cada selo aparece (curvas medidas no .mov) ----------
// entrada ≈ 0,5 s (acelera nos primeiros 0,14 s e assenta devagar), saída ≈ 0,2 s encolhendo e girando
export function entradaMov(t, dur = 0.5) {
  if (t >= dur) return 1; const x = Math.max(0, t / dur);
  return x < 0.26 ? 0.42 * Math.pow(x / 0.26, 1.3) : 0.42 + 0.58 * (1 - Math.pow(1 - (x - 0.26) / 0.74, 2.2));
}
export function saidaMov(rest, dur = 0.2) { if (rest >= dur) return 1; return Math.pow(Math.max(0, rest / dur), 1.2); }

const sa = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function stickerTimelineMov(blocks, cfg, audioDur) {
  const tl = [];
  const txt = b => matchTokens(b.text).join(' ');
  const has = (b, re) => re.test(txt(b));
  const iCta = blocks.findIndex(b => has(b, /\b(clique|clica|clicar|saiba)\b/));
  const tCta = iCta >= 0 ? blocks[iCta].start : (cfg.cta !== false && audioDur > 4 ? audioDur - 2.6 : audioDur + 1);
  const ocultar = [];   // intervalos sem legenda (o selo fala no lugar dela)
  let tPreco = null, tPrecoFim = null, tDescFim = null;
  if (cfg.preco) {
    const inteiro = String(Math.floor(precoNum(cfg.preco) || 0) || '');
    const alvo = inteiro ? matchTokens(inteiro)[0] : '';
    let i = alvo ? blocks.findIndex(b => new RegExp('\\b' + alvo + '\\b').test(txt(b))) : -1;
    if (i < 0) i = blocks.findIndex(b => has(b, /\b(reais|conto|preco)\b/));
    if (i >= 0) {
      let a = i; // "por apenas" logo antes do número entra junto (o selo cresce durante essa fala)
      if (i > 0 && has(blocks[i - 1], /\b(apenas|por|so|custa|sai)\b/) && blocks[i].start - blocks[i - 1].start < 1.2) a = i - 1;
      let j = i; while (j + 1 < blocks.length && !/[.!?]$/.test(blocks[j].text.trim()) && blocks[j + 1].start - blocks[i].start < 1.6 && has(blocks[j + 1], /\b(e|reais|centavos|noventa|\d+)\b/) && !has(blocks[j + 1], /\b(com|desconto)\b/)) j++;
      tPreco = blocks[a].start; tPrecoFim = Math.min(blocks[j].end, tCta);
      tl.push({ k: 'preco', a: tPreco, b: tPrecoFim, y: MOV_POS.preco });
      ocultar.push([blocks[a].start - 0.01, blocks[j].end]);
    }
  }
  const quandoD = cfg.descQuando && cfg.descQuando !== 'auto' ? cfg.descQuando : 'fala';
  if (cfg.desconto) {
    const n = String(cfg.desconto).replace(/\D/g, '');
    let i = quandoD === 'inicio' ? -1 : blocks.findIndex(b => (n && new RegExp('\\b' + (matchTokens(n)[0] || n) + '\\b').test(txt(b))) && b.start >= (tPrecoFim ?? 0) - 0.05);
    if (i < 0 && quandoD !== 'inicio') i = blocks.findIndex(b => has(b, /\b(desconto|off)\b/));
    if (i < 0) { // a narração não cita o desconto (ou pediu no começo): o selo entra nos primeiros segundos, fora do preço
      let a = 0.3, b = Math.min(2.6, tCta);
      if (tPreco !== null && a < tPrecoFim && b > tPreco) { a = tPrecoFim + 0.05; b = Math.min(a + 2.3, tCta); }
      if (b - a > 0.6) { tDescFim = b; tl.push({ k: 'desconto', a, b, y: MOV_POS.desconto }); ocultar.push([a, b]); }
    }
    if (i >= 0) {
      let j = i; while (j + 1 < blocks.length && !/[.!?]$/.test(blocks[j].text.trim()) && has(blocks[j + 1], /\b(desconto|off|de)\b/) && blocks[j + 1].start - blocks[i].start < 1.6) j++;
      const a = Math.max(blocks[i].start - 0.02, (tPrecoFim ?? 0) + 0.05);
      tDescFim = Math.min(blocks[j].end - 0.05, tCta);
      tl.push({ k: 'desconto', a, b: tDescFim, y: MOV_POS.desconto });
      ocultar.push([a, blocks[j].end]);
    }
  }
  const vm = valorPorMenos(cfg);
  if (vm) { // fixo embaixo: entra depois do preço (ou do desconto, se ele vem logo em seguida) e fica até a
    // urgência ("acaba neste domingo") ou o CTA; sai enquanto outro selo grande está na tela e volta depois
    let ini = tPrecoFim;
    const desc = tl.find(x => x.k === 'desconto');
    if (desc && (ini === null || desc.a - ini < 2.5)) ini = Math.max(ini ?? 0, desc.b);
    if (ini === null && desc) ini = desc.b;
    if (ini !== null) {
      const iUrg = blocks.findIndex(b => b.start > ini && has(b, /\b(acaba|termina|ultim\w*|encerra)\b/));
      const fim = iUrg >= 0 ? Math.min(blocks[iUrg].start + 0.3, tCta - 0.2) : tCta - 0.6;
      const buracos = tl.filter(x => x.k !== 'cta' && x.b > ini + 0.2 && x.a < fim).map(x => [x.a - 0.05, x.b + 0.2]).sort((x, y) => x[0] - y[0]);
      let a = ini + 0.2;
      for (const [h0, h1] of buracos) { if (h0 - a > 1.2) tl.push({ k: 'pormenos', a, b: h0, y: MOV_POS.pormenos }); a = Math.max(a, h1); }
      if (fim - a > 1.2) tl.push({ k: 'pormenos', a, b: fim, y: MOV_POS.pormenos });
    }
  }
  if (cfg.desconto && quandoD === 'todo') {
    const ocup = tl.filter(x => x.k === 'pormenos' || x.k === 'desconto' || x.k === 'preco').map(x => [x.a - 0.1, x.b + 0.1]).sort((x, y) => x[0] - y[0]);
    let a = 0;
    for (const [h0, h1] of ocup) { if (h0 - a > 1) tl.push({ k: 'desconto', a, b: h0, y: MOV_POS.pormenos, esc: 0.62, re: true }); a = Math.max(a, h1); }
    if (tCta - 0.1 - a > 1) tl.push({ k: 'desconto', a, b: tCta - 0.1, y: MOV_POS.pormenos, esc: 0.62, re: true });
  }
  if (cfg.cta !== false && tCta < audioDur) {
    tl.push({ k: 'cta', a: tCta, b: audioDur + 1, y: MOV_POS.cta });
    if (iCta >= 0) { let j = iCta; while (j + 1 < blocks.length && /\b(saiba|mais|clique|em)\b/.test(txt(blocks[j + 1])) && !/[.!?]$/.test(blocks[j].text.trim())) j++; ocultar.push([blocks[iCta].start - 0.01, blocks[j].end]); }
  }
  return { tl, tPreco, tPrecoFim, tCta, ocultar };
}
export const movHides = (st, t, b) => st.ocultar.some(([a, z]) => b.start >= a - 0.02 && b.end <= z + 0.05 && t >= a && t < z + 0.05);
