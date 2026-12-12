// TEXTO QUEIMADO NOS TAKES (letreiro chinês na lateral, legenda, etiqueta "男裤" do fornecedor):
// 1) o detector (js/texto-worker.js) acha caixas de texto em 1 quadro por segundo de cada vídeo cru;
// 2) aqui separo o que é LETREIRO FIXO (a mesma caixa, no mesmo lugar da tela, em quadros seguidos) do que é
//    texto que mexe junto com a pessoa (a logo bordada na peça, estampa da camiseta) — esse fica;
// 3) em cada take, o enquadramento corta o letreiro quando dá (zoom pequeno, puxando para o lado limpo) e,
//    se não der sem estragar o enquadramento, o letreiro é coberto com o fundo ao redor, quadro a quadro.
export const PASSO = 1.0;          // 1 quadro por segundo do vídeo cru vai para o detector
const LW = 320, LH = 576;          // tamanho do quadro que o detector olha (9:16)
export const TOL = 0.75;                  // o letreiro pode ter começado/terminado até ~1 quadro de amostra antes/depois

let W = null, seq = 0; const pend = new Map();
function worker() {
  if (W) return W;
  W = new Worker(new URL('./texto-worker.js?v=76', import.meta.url), { type: 'module' });
  W.onmessage = (e) => { const m = e.data, p = pend.get(m.id); if (!p) return; pend.delete(m.id); m.type === 'error' ? p.rej(new Error(m.message)) : p.res(m); };
  W.onerror = (e) => { for (const p of pend.values()) p.rej(new Error(e.message || 'falha no detector de texto')); pend.clear(); W = null; };
  return W;
}
// fila: um vídeo por vez no detector (os quadros de cada vídeo vão juntos, transferidos)
let fila = Promise.resolve();
export function detectarTextos(quadros) {
  const job = fila.then(() => new Promise((res, rej) => {
    const id = ++seq; pend.set(id, { res, rej });
    worker().postMessage({ cmd: 'detectar', id, quadros }, quadros.map(q => q.bmp));
  })).then(m => letreiros(m.res));
  fila = job.catch(() => {});
  return job;
}

const iou = (a, b) => {
  const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i;
  return u > 0 ? i / u : 0;
};
const larg = b => (b[2] - b[0]) * LW, alt = b => (b[3] - b[1]) * LH;
// cara de linha de texto (horizontal ou vertical): logo bordada e mão não têm
const linha = b => Math.max(larg(b) / alt(b), alt(b) / larg(b)) >= 1.5 && Math.min(larg(b), alt(b)) >= 6;
// legenda que troca de frase: outra largura, mesma faixa da tela
const mesmaFaixa = (a, b) => linha(a) && linha(b) && larg(a) > alt(a) && larg(b) > alt(b)
  && Math.abs((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) < 0.02 && Math.min(alt(a), alt(b)) / Math.max(alt(a), alt(b)) > 0.65 && Math.min(a[2], b[2]) > Math.max(a[0], b[0]);

// caixas por quadro → letreiros fixos [{t0, t1, n, box}] (box = união, em frações do quadro 9:16)
export function letreiros(res) {
  const tr = [];
  res.forEach((q, i) => {
    for (const b of q.caixas || []) {
      let best = null, bv = 0;
      for (const t of tr) {
        const [j, bb] = t[t.length - 1]; if (j === i || i - j > 2) continue;
        const v = iou(b, bb); if (v >= 0.55 && v > bv) { best = t; bv = v; } else if (!best && mesmaFaixa(b, bb)) best = t;
      }
      if (best) best.push([i, b]); else tr.push([[i, b]]);
    }
  });
  const out = [];
  for (const t of tr) {
    const nLinha = t.filter(([, b]) => linha(b)).length;
    // fixo: ≥ 2 quadros seguidos com cara de texto, ou ≥ 4 quadros parado no mesmo lugar
    const parado = iou(t[0][1], t[t.length - 1][1]) >= 0.5 || mesmaFaixa(t[0][1], t[t.length - 1][1]);
    if (!((t.length >= 2 && nLinha * 2 >= t.length) || (t.length >= 4 && parado))) continue;
    const box = [1, 1, 0, 0]; for (const [, b] of t) { box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); }
    // legenda que troca de frase: a largura da caixa muda ao longo do rastro (logo na roupa não muda de tamanho assim)
    const ws = t.map(([, b]) => b[2] - b[0]), troca = t.length >= 2 && Math.max(...ws) - Math.min(...ws) > 0.06 && nLinha * 2 >= t.length;
    out.push({ t0: res[t[0][0]].t, t1: res[t[t.length - 1][0]].t, n: t.length, box: box.map(v => +v.toFixed(4)), troca });
  }
  return out;
}

// Só é escondido o que tem cara de legenda/letreiro do vídeo: faixa larga de texto, texto na borda da tela
// (letreiro chinês na lateral, legenda embaixo, título em cima) ou legenda que troca de frase. Texto pequeno no
// meio da tela é marca/estampa/etiqueta da roupa: fica como está, sem borrar nem cobrir.
export function ehLetreiro(x) {
  const b = x && x.box; if (!b) return false;
  const w = b[2] - b[0], h = b[3] - b[1], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const deitado = w * LW >= 1.8 * h * LH, emPe = h * LH >= 2.2 * w * LW;
  if (x.troca) return true;                                        // legenda trocando de frase
  if (deitado && w >= 0.38) return true;                           // faixa larga de legenda, em qualquer altura
  if (deitado && (cy < 0.2 || cy > 0.7)) return true;              // legenda embaixo / título em cima
  if (emPe && (cx < 0.2 || cx > 0.8)) return true;                 // letreiro chinês em pé na lateral
  if ((b[0] < 0.03 || b[2] > 0.97) && (deitado || emPe)) return true; // colado na borda da tela
  return false;
}
// letreiros na tela durante o trecho [a, b] do vídeo cru
export function textosNoTrecho(vid, a, b) {
  const L = vid && vid.textos; if (!L || !L.length || !(b > a)) return [];
  return L.filter(x => x.t0 - TOL < b && x.t1 + TOL > a && ehLetreiro(x));
}
const ativo = (x, t) => x.t0 - TOL <= t && t <= x.t1 + TOL;

// Janela {z, cx, cy} (mesma convenção do frameRect: zoom e centro, em frações do quadro 9:16) que esconde os
// letreiros mexendo o mínimo no enquadramento pedido; o que ainda ficar na tela vai em "cobrir".
export function semTexto(fr, lets, { zMax = 1.36, margem = 0.02, fixo = false } = {}) {
  const z0 = Math.max(1, fr.z || 1), cx0 = fr.cx ?? 0.5, cy0 = fr.cy ?? 0.5;
  const vis = (z, cx, cy) => {
    const h = 0.5 / z; let a = 0;
    for (const { box: b } of lets) {
      const x0 = Math.max(cx - h, b[0] - margem), x1 = Math.min(cx + h, b[2] + margem), y0 = Math.max(cy - h, b[1] - margem), y1 = Math.min(cy + h, b[3] + margem);
      if (x1 > x0 && y1 > y0) a += (x1 - x0) * (y1 - y0);
    }
    return a * z * z; // fração da tela coberta por letreiro
  };
  const clamp = (c, h) => Math.max(h, Math.min(1 - h, c));
  let best = null;
  const zTop = Math.max(z0, zMax);
  for (let z = z0; z <= zTop + 1e-9; z += fixo ? 1 : 0.02) {
    const h = 0.5 / z;
    const G = fixo ? 0 : 32;
    for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
      const cx = fixo ? cx0 : clamp(cx0 + (i - 16) / 32 * 0.4, h), cy = fixo ? cy0 : clamp(cy0 + (j - 16) / 32 * 0.4, h);
      const v = vis(z, cx, cy);
      // cobrir deixa um fundo liso no lugar do texto: só quando cortar exigiria zoom/deslocamento grande
      const custo = 3 * (z - z0) + 1.5 * (Math.abs(cx - cx0) + Math.abs(cy - cy0)) + 60 * v;
      if (!best || custo < best.custo - 1e-9) best = { custo, z, cx, cy, v };
    }
  }
  const f = { ...fr, z: +best.z.toFixed(3), cx: +best.cx.toFixed(4), cy: +best.cy.toFixed(4) };
  const h = 0.5 / f.z;
  // cobre só o letreiro que de fato aparece na janela (a folga da margem não conta)
  const cobrir = lets.filter(({ box: b }) => b[2] > f.cx - h + 0.002 && b[0] < f.cx + h - 0.002 && b[3] > f.cy - h + 0.002 && b[1] < f.cy + h - 0.002);
  if (cobrir.length) f.cobrir = cobrir.map(x => ({ t0: x.t0, t1: x.t1, box: x.box }));
  else delete f.cobrir;
  f.semTexto = true;
  return f;
}

// resumo de cada take para a seleção: 'nenhum' (sem letreiro), 'corte' (o enquadramento esconde) ou
// 'cobre' (precisa cobrir com o fundo; area = fração da tela)
export function marcarTextos(vid) {
  if (!vid || !Array.isArray(vid.textos)) return;
  for (const s of vid.shots || []) {
    const lets = textosNoTrecho(vid, s.start, s.end);
    if (!lets.length) { s.letreiro = { tipo: 'nenhum', area: 0 }; continue; }
    const f = semTexto({ z: 1.12, cx: 0.5, cy: 0.46 }, lets);
    const area = f.cobrir ? f.cobrir.reduce((a, { box: b }) => a + (b[2] - b[0]) * (b[3] - b[1]), 0) : 0;
    s.letreiro = { tipo: f.cobrir ? 'cobre' : 'corte', area: +area.toFixed(4), z: f.z };
  }
}

// ---- cobrir o letreiro com o fundo ao redor (pull-push: a região com o buraco é reduzida pela metade até o
// buraco sumir — a média ignora os pixels transparentes — e depois cada nível preenche o buraco do nível de
// cima). Fica um fundo liso, da cor do que está em volta, sem borrar o resto do quadro.
const pool = new Map();
function tela(k, w, h) {
  let c = pool.get(k);
  if (!c || c.width !== w || c.height !== h) { c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); pool.set(k, c); }
  const x = c.getContext('2d', { willReadFrequently: false }); x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true; x.clearRect(0, 0, w, h);
  return [c, x];
}
export function preencher(g, rx, ry, rw, rh) {
  const T = g.getTransform(), C = g.canvas;
  // retângulo em pixels da tela (o preview desenha com escala)
  const px = Math.floor(rx * T.a + T.e), py = Math.floor(ry * T.d + T.f), pw = Math.ceil(rw * T.a) + 1, ph = Math.ceil(rh * T.d) + 1;
  const pad = Math.ceil(Math.max(pw, ph) * 0.35 + 6);
  const X0 = Math.max(0, px - pad), Y0 = Math.max(0, py - pad), X1 = Math.min(C.width, px + pw + pad), Y1 = Math.min(C.height, py + ph + pad);
  const w = X1 - X0, h = Y1 - Y0; if (w < 3 || h < 3) return;
  const [c0, x0] = tela('n0', w, h);
  x0.drawImage(C, X0, Y0, w, h, 0, 0, w, h);
  x0.clearRect(px - X0, py - Y0, pw, ph);
  const nv = [[c0, x0, w, h]];
  for (let k = 1, cw = w, ch = h; (cw > 2 || ch > 2) && k < 14; k++) {
    const nw = Math.max(1, (cw + 1) >> 1), nh = Math.max(1, (ch + 1) >> 1);
    const [c, x] = tela('n' + k, nw, nh); x.drawImage(nv[k - 1][0], 0, 0, cw, ch, 0, 0, nw, nh);
    nv.push([c, x, nw, nh]); cw = nw; ch = nh;
  }
  // topo opaco: cor média do que sobrou (sem o buraco)
  const [ct, xt, tw, th] = nv[nv.length - 1];
  const d = xt.getImageData(0, 0, tw, th).data; let sr = 0, sg = 0, sb = 0, sa = 0;
  for (let i = 0; i < d.length; i += 4) { const al = d[i + 3] / 255; sr += d[i] * al; sg += d[i + 1] * al; sb += d[i + 2] * al; sa += al; }
  if (sa > 0) { xt.globalCompositeOperation = 'destination-over'; xt.fillStyle = `rgb(${Math.round(sr / sa)},${Math.round(sg / sa)},${Math.round(sb / sa)})`; xt.fillRect(0, 0, tw, th); }
  for (let k = nv.length - 2; k >= 0; k--) {
    const [, x, nw, nh] = nv[k], [cc, , cw, ch] = nv[k + 1];
    x.globalCompositeOperation = 'destination-over'; x.drawImage(cc, 0, 0, cw, ch, 0, 0, nw, nh); x.globalCompositeOperation = 'source-over';
  }
  // borda suave: o fundo preenchido entra com uma máscara esfumada (o miolo do buraco fica 100% coberto)
  const r = Math.max(2, Math.round(Math.min(pw, ph) * 0.12));
  const [cm, xm] = tela('mask', w, h);
  xm.filter = `blur(${Math.max(1, r / 2)}px)`; xm.fillStyle = '#fff'; xm.fillRect(px - X0 - r / 2, py - Y0 - r / 2, pw + r, ph + r); xm.filter = 'none';
  x0.globalCompositeOperation = 'destination-in'; x0.drawImage(cm, 0, 0); x0.globalCompositeOperation = 'source-over';
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(c0, 0, 0, w, h, X0, Y0, w, h);
  g.restore();
}
// cobre, no quadro já desenhado, os letreiros ativos no tempo t do vídeo cru.
// jan = janela do take em frações do quadro 9:16 (wx0, wy0, tamanho s); destino [dx, dy, dw, dh]
export function cobrirLetreiros(g, cobrir, t, jan, dx, dy, dw, dh) {
  for (const x of cobrir) {
    if (!ativo(x, t)) continue;
    const b = x.box, m = 0.012;   // folga: contorno/sombra do texto e o fundo colorido da etiqueta
    const X = dx + (b[0] - m - jan.x0) / jan.s * dw, Y = dy + (b[1] - m - jan.y0) / jan.s * dh;
    const Xb = dx + (b[2] + m - jan.x0) / jan.s * dw, Yb = dy + (b[3] + m - jan.y0) / jan.s * dh;
    const x0 = Math.max(dx, X), y0 = Math.max(dy, Y), x1 = Math.min(dx + dw, Xb), y1 = Math.min(dy + dh, Yb);
    if (x1 - x0 > 1 && y1 - y0 > 1) preencher(g, x0, y0, x1 - x0, y1 - y0);
  }
}
