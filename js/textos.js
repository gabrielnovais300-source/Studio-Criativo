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
  W = new Worker(new URL('./texto-worker.js?v=86', import.meta.url), { type: 'module' });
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
  // v85: etiqueta parada no canto da tela ("男裤" do fornecedor), em vários quadros: não é estampa (estampa anda com a pessoa)
  if ((cx < 0.22 || cx > 0.78) && (cy < 0.22 || cy > 0.78) && w < 0.3 && h < 0.3 && (x.n || 0) >= 3) return true;
  return false;
}
// letreiros na tela durante o trecho [a, b] do vídeo cru
export function textosNoTrecho(vid, a, b) {
  if (!tratarTexto()) return [];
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
// ---------- v85: RECONSTRUIR a textura atrás da legenda (em vez de cobrir com a cor ao redor) ----------
// 1) dentro da caixa do letreiro, separa só as LETRAS (miolo branco/colorido e contorno escuro), comparando com o
//    fundo em volta da caixa — o fundo entre as letras fica como está;
// 2) a faixa é dividida em pedaços do tamanho de ~1 letra; para cada pedaço procura o deslocamento (dx, dy) em que
//    o fundo vizinho mais se parece com o fundo em volta das letras daquele pedaço, e copia de lá os pixels que
//    ficam atrás das letras (o tricô, a estampa, a parede continuam), corrigindo a cor pela diferença média;
// 3) de um quadro para o outro reaproveita os deslocamentos (busca completa a cada 6 quadros) — não "treme" e
//    pesa pouco. Se não der para separar as letras (fundo parecido com elas), reconstrói a caixa inteira.
const estadoRec = new WeakMap();
const LIM = 0.10;   // fração de "falhas" tolerada ao conferir um deslocamento
const LISO = 9;   // textura média (níveis por pixel) abaixo da qual o fundo é tratado como liso
export const __rec = { ultimo: null }; // diagnóstico
function dilatar(M, w, h, r, x0, y0, x1, y1) {
  // dilatação quadrada separável (máximo numa janela 2r+1) por somas acumuladas, só na caixa ampliada por r
  const X0 = Math.max(0, x0 - r), Y0 = Math.max(0, y0 - r), X1 = Math.min(w, x1 + r), Y1 = Math.min(h, y1 + r);
  const T = new Uint8Array(M.length), U = new Uint8Array(M.length), P = new Int32Array(Math.max(w, h) + 1);
  for (let y = Y0; y < Y1; y++) {
    const o = y * w; P[0] = 0; for (let x = 0; x < w; x++) P[x + 1] = P[x] + M[o + x];
    for (let x = X0; x < X1; x++) if (P[Math.min(w, x + r + 1)] - P[Math.max(0, x - r)] > 0) T[o + x] = 1;
  }
  for (let x = X0; x < X1; x++) {
    P[0] = 0; for (let y = 0; y < h; y++) P[y + 1] = P[y] + T[y * w + x];
    for (let y = Y0; y < Y1; y++) if (P[Math.min(h, y + r + 1)] - P[Math.max(0, y - r)] > 0) U[y * w + x] = 1;
  }
  return U;
}
export function reconstruir(g, rx, ry, rw, rh, chave) {
  const Tr = g.getTransform(), C = g.canvas;
  const bx = Math.floor(rx * Tr.a + Tr.e), by = Math.floor(ry * Tr.d + Tr.f), bw = Math.ceil(rw * Tr.a) + 1, bh = Math.ceil(rh * Tr.d) + 1;
  if (bw < 8 || bh < 6) return false;
  const vert0 = bh > bw * 1.3, esp0 = vert0 ? bw : bh; // letreiro em pé (chinês na lateral): a "espessura" é a largura
  const pad = Math.ceil(esp0 * 1.15 + 6);
  const X0 = Math.max(0, bx - pad), Y0 = Math.max(0, by - pad), X1 = Math.min(C.width, bx + bw + pad), Y1 = Math.min(C.height, by + bh + pad);
  const w = X1 - X0, h = Y1 - Y0; if (w < 12 || h < 12) return false;
  let img; try { img = g.getImageData(X0, Y0, w, h); } catch { return false; }
  const d = img.data, N = w * h;
  const ax = Math.max(0, bx - X0), ay = Math.max(0, by - Y0), axe = Math.min(w, bx + bw - X0), aye = Math.min(h, by + bh - Y0);
  if (axe - ax < 4 || aye - ay < 4) return false;
  const vert = (aye - ay) > (axe - ax) * 1.3, esp = vert ? axe - ax : aye - ay;
  // brilho, saturação e "valor" (só onde precisa: na caixa e numa amostra do fundo em volta)
  const Lu = i => (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
  const Mx = i => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), Mn = i => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const Sa = i => { const mx = Mx(i); return mx ? (mx - Mn(i)) / mx : 0; }, Va = i => Mx(i) / 255;
  const branco = i => Lu(i) > 0.86 && Sa(i) < 0.16, escuro = i => Lu(i) < 0.22, cor = i => Sa(i) > 0.55 && Va(i) > 0.62;
  // quanto o fundo EM VOLTA da caixa já parece letra (aí não dá para separar por cor)
  let nR = 0, fB = 0, fE = 0, fC = 0, tex = 0, nT = 0, nA = 0;
  const kg = Math.max(1, Math.round(esp / 16)); // passo do gradiente proporcional ao tamanho da letra (mesma medida em qualquer resolução)
  const pr = Math.max(2, Math.round(Math.sqrt(w * h / 6000)));
  // só a vizinhança da caixa conta para a textura (até ~1 espessura de distância)
  const vx0 = Math.max(0, ax - esp), vx1 = Math.min(w, axe + esp), vy0 = Math.max(0, ay - esp), vy1 = Math.min(h, aye + esp);
  for (let y = 0; y < h; y += pr) for (let x = 0; x < w; x += pr) {
    if (x >= ax && x < axe && y >= ay && y < aye) continue; const i = y * w + x; nR++;
    if (branco(i)) fB++; if (escuro(i)) fE++; if (cor(i)) fC++;
    if (x >= vx0 && x < vx1 && y >= vy0 && y < vy1 && x + kg < w && y + kg < h) { const gr = (Math.abs(Lu(i) - Lu(i + kg)) + Math.abs(Lu(i) - Lu(i + kg * w))) * 255; tex += gr; nT++; if (gr > 40) nA++; }
  }
  tex = nT ? tex / nT : 0; const arestas = nT ? nA / nT : 0;
  // fundo liso (parede, céu, fundo desfocado): preencher suave por dentro das letras fica melhor que copiar pedaços
  let liso = tex < LISO && arestas < 0.02; // borda forte em volta (perna, barra da roupa): copia a textura
  const uB = nR && fB / nR < 0.06, uE = nR && fE / nR < 0.06, uC = nR && fC / nR < 0.04;
  // claro/colorido (miolo da letra) e escuro (contorno), só dentro da caixa
  const W0 = new Uint8Array(N), D0 = new Uint8Array(N); let nW = 0, nD = 0;
  for (let y = ay; y < aye; y++) for (let x = ax, i = y * w + ax, j = i * 4; x < axe; x++, i++, j += 4) {
    const r0 = d[j], g0 = d[j + 1], b0 = d[j + 2], mx = r0 > g0 ? (r0 > b0 ? r0 : b0) : (g0 > b0 ? g0 : b0), mn = r0 < g0 ? (r0 < b0 ? r0 : b0) : (g0 < b0 ? g0 : b0);
    const L = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255, S = mx ? (mx - mn) / mx : 0;
    if ((uB && L > 0.86 && S < 0.16) || (uC && S > 0.55 && mx > 158)) { W0[i] = 1; nW++; }
    else if (uE && L < 0.30) { D0[i] = 1; nD++; } // contorno: até cinza-escuro (a borda serrilhada do contorno)
  }
  // legenda com contorno (o mais comum): a letra é o claro COLADO no escuro e o escuro colado no claro — uma perna,
  // um tênis branco ou um fundo escuro que passam pela faixa não entram
  const kq = Math.max(2, Math.round(esp * 0.08));
  let M = new Uint8Array(N), n = 0;
  if (nW && nD) {
    const D1 = dilatar(D0, w, h, kq, ax, ay, axe, aye), Wk = dilatar(W0, w, h, kq, ax, ay, axe, aye);
    // tem contorno? (o claro encostado no escuro e o escuro encostado no claro)
    let nWc = 0, nDc = 0; for (let y = ay; y < aye; y++) for (let i = y * w + ax, f = y * w + axe; i < f; i++) { if (W0[i] && D1[i]) nWc++; if (D0[i] && Wk[i]) nDc++; }
    const Dk = nWc > nW * 0.45 && nDc > nD * 0.3 ? dilatar(D0, w, h, kq * 3, ax, ay, axe, aye) : null; // miolo de letra grossa fica até ~3× longe do contorno
    if (Dk) for (let y = ay; y < aye; y++) for (let i = y * w + ax, f = y * w + axe; i < f; i++) if ((W0[i] && Dk[i]) || (D0[i] && Wk[i])) { M[i] = 1; n++; }
  }
  if (!n) { const F = nW ? W0 : D0; for (let y = ay; y < aye; y++) for (let i = y * w + ax, f = y * w + axe; i < f; i++) if (F[i]) { M[i] = 1; n++; } } // sem contorno: só o miolo
  const area = (axe - ax) * (aye - ay);
  // etiqueta/tarja: as letras estão numa placa de cor própria (a tarja vermelha do "男裤", a faixa preta da legenda):
  // o que não é letra dentro da caixa é liso e bem diferente do fundo em volta → reconstrói a caixa inteira
  let placa = false, corPlaca = null;
  { let si = [0, 0, 0], si2 = 0, ni = 0, so = [0, 0, 0], no = 0; const pa = Math.max(1, Math.round(esp / 12));
    for (let y = ay; y < aye; y += pa) for (let x = ax; x < axe; x += pa) { const i = y * w + x; if (M[i]) continue; const j = i * 4; si[0] += d[j]; si[1] += d[j + 1]; si[2] += d[j + 2]; si2 += d[j] * d[j] + d[j + 1] * d[j + 1] + d[j + 2] * d[j + 2]; ni++; }
    const e = Math.max(3, Math.round(esp * 0.3));
    for (let y = Math.max(0, ay - e); y < Math.min(h, aye + e); y += pa) for (let x = Math.max(0, ax - e); x < Math.min(w, axe + e); x += pa) { if (x >= ax && x < axe && y >= ay && y < aye) continue; const j = (y * w + x) * 4; so[0] += d[j]; so[1] += d[j + 1]; so[2] += d[j + 2]; no++; }
    if (ni > 20 && no > 20) {
      const mi = si.map(v => v / ni), mo = so.map(v => v / no), dv = Math.hypot(mi[0] - mo[0], mi[1] - mo[1], mi[2] - mo[2]);
      const sd = Math.sqrt(Math.max(0, si2 / ni / 3 - (mi[0] * mi[0] + mi[1] * mi[1] + mi[2] * mi[2]) / 3));
      placa = dv > 60 && sd < 38; if (placa) corPlaca = mi;
    }
  }
  const inteira = placa || !(uB || uE || uC) || n < area * 0.025 || n > area * 0.7;
  const r = Math.max(3, Math.round(esp * 0.09));
  // a placa passa da caixa do texto (cantos arredondados, margem): cresce sobre o que tem a cor dela, até ~0,6 letra
  const ex = placa ? Math.max(3, Math.round(esp * 0.6)) : 0;
  if (inteira) {
    M.fill(0); for (let y = ay; y < aye; y++) M.fill(1, y * w + ax, y * w + axe);
    if (placa) {
      for (let y = Math.max(0, ay - ex); y < Math.min(h, aye + ex); y++) for (let x = Math.max(0, ax - ex); x < Math.min(w, axe + ex); x++) {
        const i = y * w + x, j = i * 4; if (Math.hypot(d[j] - corPlaca[0], d[j + 1] - corPlaca[1], d[j + 2] - corPlaca[2]) < 55) M[i] = 1; }
      M = dilatar(M, w, h, r, Math.max(0, ax - ex), Math.max(0, ay - ex), Math.min(w, axe + ex), Math.min(h, aye + ex));
    }
  }
  else M = dilatar(M, w, h, r, ax, ay, axe, aye);
  // buraco inteiro (tarja/etiqueta, caixa toda): copiar um bloco grande de outro lugar traz pedaço de braço/objeto —
  // aí o preenchimento suave fica mais natural; a cópia de textura é para quando só as letras saem
  if (inteira) liso = true;
  // pedaços de ~1 letra, ao longo do letreiro (em pé: de cima para baixo)
  const tw = Math.max(8, Math.round(esp * 1.1));
  const st = (() => { let m = estadoRec.get(chave); if (!m) { m = new Map(); estadoRec.set(chave, m); } let e = m.get(w + 'x' + h); if (!e) { e = { offs: [], n: 0 }; m.set(w + 'x' + h, e); } return e; })();
  const completa = !st.offs.length || st.n++ % 8 === 0;
  const s = Math.max(2, Math.round(esp / 8)), lado = Math.min(pad - 2, Math.round(esp * 1.25 + r)), longo = Math.round(tw * 1.5);
  const R = vert ? lado : longo, Ry = vert ? longo : lado;
  const feito = new Uint8Array(N);
  const xs0 = Math.max(0, ax - r - ex), xs1 = Math.min(w, axe + r + ex), ys0 = Math.max(0, ay - r - ex), ys1 = Math.min(h, aye + r + ex);
  const P = []; // por pedaço: { tx, tx1, ty, ty1, buraco, anel, amostra, top: [[c,dx,dy]...] }
  const fim = vert ? ys1 : xs1, ini = vert ? ys0 : xs0;
  for (let t0 = ini; t0 < fim; t0 += tw) {
    const t1 = Math.min(fim, t0 + tw);
    const tx = vert ? xs0 : t0, tx1 = vert ? xs1 : t1, ty = vert ? t0 : ys0, ty1 = vert ? t1 : ys1;
    const buraco = []; for (let y = ty; y < ty1; y++) for (let x = tx; x < tx1; x++) if (M[y * w + x]) buraco.push(y * w + x);
    const e = r + 4, qx0 = Math.max(0, tx - e), qx1 = Math.min(w, tx1 + e), qy0 = Math.max(0, ty - e), qy1 = Math.min(h, ty1 + e);
    let anel = []; if (buraco.length && !liso) for (let y = qy0; y < qy1; y++) for (let x = qx0; x < qx1; x++) if (!M[y * w + x]) anel.push(y * w + x);
    if (anel.length > 300) { const k = anel.length / 300; anel = Array.from({ length: 300 }, (_, i) => anel[Math.floor(i * k)]); }
    const amostra = buraco.length > 32 ? Array.from({ length: 32 }, (_, i) => buraco[Math.floor(i * buraco.length / 32)]) : buraco;
    P.push({ tx, tx1, ty, ty1, buraco, anel, amostra, cache: new Map(), top: [] });
  }
  // quanto de "coisa" (borda, detalhe) tem o lugar de onde viria a cópia: muito mais que o fundo em volta = outro objeto
  const texEm = (i) => { const x = i % w, y = i / w | 0; if (x + kg >= w || y + kg >= h) return 0; return (Math.abs(Lu(i) - Lu(i + kg)) + Math.abs(Lu(i) - Lu(i + kg * w))) * 255; };
  const custo = (p, dx, dy) => {
    const kk = dx * 4096 + dy; if (p.cache.has(kk)) return p.cache.get(kk);
    let v = Infinity;
    if (dx || dy) {
      let ruim = 0; for (const i of p.amostra) { const x = i % w + dx, y = (i / w | 0) + dy; if (x < 0 || y < 0 || x >= w || y >= h || M[y * w + x]) ruim++; }
      if (ruim <= p.amostra.length * LIM) {
        let c = 0, k = 0; for (const i of p.anel) { const x = i % w + dx, y = (i / w | 0) + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (M[j]) continue;
          const a = i * 4, b = j * 4, d0 = d[a] - d[b], d1 = d[a + 1] - d[b + 1], d2 = d[a + 2] - d[b + 2]; c += d0 * d0 + d1 * d1 + d2 * d2; k++; }
        if (k >= p.anel.length * 0.5) {
          let tS = 0; for (const i of p.amostra) { const x = i % w + dx, y = (i / w | 0) + dy; tS += texEm(y * w + x); } tS /= p.amostra.length || 1;
          const excesso = Math.max(0, tS / (tex + 3) - 2.2);
          v = c / k * (1 + 0.15 * (Math.abs(dx) + Math.abs(dy)) / (esp + 1)) * (1 + excesso);
        }
      }
    }
    p.cache.set(kk, v); return v;
  };
  const ant = st.offs;
  P.forEach((p, t) => {
    if (!p.buraco.length || liso) return;
    const top = p.top, pondera = (dx, dy) => { const c = custo(p, dx, dy); if (!isFinite(c) || top.some(q => q[1] === dx && q[2] === dy)) return; top.push([c, dx, dy]); top.sort((u, v) => u[0] - v[0]); if (top.length > 3) top.length = 3; };
    if (completa || !ant[t]) { for (let dy = -Ry; dy <= Ry; dy += s) for (let dx = -R; dx <= R; dx += s) pondera(dx, dy); }
    else pondera(ant[t][0], ant[t][1]);
    const base = top.slice(), passo = completa || !ant[t] ? s : 2;
    for (const [, bx0, by0] of base) for (let dy = -passo; dy <= passo; dy++) for (let dx = -passo; dx <= passo; dx++) if (dx || dy) pondera(bx0 + dx, by0 + dy);
  });
  // o mesmo deslocamento em pedaços vizinhos não deixa emenda: escolha conjunta (Viterbi) com custo para trocar
  const cands = []; const vistos = new Set();
  for (const p of P) for (const [, dx, dy] of p.top) { const kk = dx + ',' + dy; if (!vistos.has(kk)) { vistos.add(kk); cands.push([dx, dy]); } }
  const ativos = P.map((p, t) => t).filter(t => P[t].buraco.length && P[t].top.length);
  const escolha = [];
  if (cands.length && ativos.length) {
    const melhoresC = ativos.map(t => P[t].top[0][0]).sort((u, v) => u - v), lam = 0.35 * (melhoresC[melhoresC.length >> 1] || 1);
    let prevT = -2, prevV = null, back = [];
    for (const t of ativos) {
      const cs = cands.map(([dx, dy]) => custo(P[t], dx, dy));
      const v = cs.map((c, ci) => {
        if (!isFinite(c)) return [Infinity, -1];
        if (!prevV || prevT !== t - 1) return [c, -1];
        let bv = Infinity, bi = -1; prevV.forEach(([pv], pi) => { const tot = pv + (pi === ci ? 0 : lam); if (tot < bv) { bv = tot; bi = pi; } });
        return [c + bv, bi];
      });
      back.push({ t, v, cont: prevV && prevT === t - 1 }); prevV = v; prevT = t;
    }
    // volta pelo caminho
    for (let k = back.length - 1, nxt = -1; k >= 0; k--) {
      const { t, v, cont } = back[k];
      let ci = nxt; if (ci < 0 || !isFinite(v[ci][0])) { ci = 0; v.forEach(([c], i) => { if (c < v[ci][0]) ci = i; }); }
      if (!isFinite(v[ci][0])) { nxt = -1; continue; }
      escolha[t] = cands[ci]; nxt = cont ? v[ci][1] : -1;
    }
  }
  const novos = P.map((p, t) => escolha[t] || (p.top[0] ? [p.top[0][1], p.top[0][2]] : ant[t] || null));
  // correção de cor de cada pedaço (diferença média entre o anel e o anel deslocado), suavizada entre pedaços
  const corrDe = (p, dx, dy) => { let a0 = 0, a1 = 0, a2 = 0, k = 0;
    for (const i of p.anel) { const x = i % w + dx, y = (i / w | 0) + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (M[j]) continue;
      a0 += d[i * 4] - d[j * 4]; a1 += d[i * 4 + 1] - d[j * 4 + 1]; a2 += d[i * 4 + 2] - d[j * 4 + 2]; k++; }
    return k ? [a0 / k, a1 / k, a2 / k] : [0, 0, 0]; };
  const corr = P.map(() => null); void corrDe; // (a cor agora vem da costura suave, no fim)
  // emenda entre pedaços com deslocamentos diferentes: o caminho de menor diferença (como no "image quilting")
  const ov = Math.max(3, Math.round(tw * 0.35)), emenda = [];
  for (let t = 1; t < P.length && !vert; t++) {
    const A = novos[t - 1], B = novos[t]; if (!A || !B || (A[0] === B[0] && A[1] === B[1])) continue;
    const cx0 = Math.max(0, P[t].tx - ov), cx1 = Math.min(w, P[t].tx + ov), cw = cx1 - cx0, rows = ys1 - ys0; if (cw < 2) continue;
    const E = new Float32Array(rows * cw);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cw; x++) {
      const X = cx0 + x, Y = ys0 + y, xa = X + A[0], ya = Y + A[1], xb = X + B[0], yb = Y + B[1];
      if (xa < 0 || ya < 0 || xa >= w || ya >= h || xb < 0 || yb < 0 || xb >= w || yb >= h) { E[y * cw + x] = 1e6; continue; }
      const ia = (ya * w + xa) * 4, ib = (yb * w + xb) * 4; let e = 0; for (let q = 0; q < 3; q++) { const dd = d[ia + q] - d[ib + q]; e += dd * dd; } E[y * cw + x] = e;
    }
    const D = new Float32Array(rows * cw), from = new Int8Array(rows * cw);
    for (let x = 0; x < cw; x++) D[x] = E[x];
    for (let y = 1; y < rows; y++) for (let x = 0; x < cw; x++) { let bv = D[(y - 1) * cw + x], bf = 0;
      if (x > 0 && D[(y - 1) * cw + x - 1] < bv) { bv = D[(y - 1) * cw + x - 1]; bf = -1; } if (x < cw - 1 && D[(y - 1) * cw + x + 1] < bv) { bv = D[(y - 1) * cw + x + 1]; bf = 1; }
      D[y * cw + x] = E[y * cw + x] + bv; from[y * cw + x] = bf; }
    let bx2 = 0; for (let x = 1; x < cw; x++) if (D[(rows - 1) * cw + x] < D[(rows - 1) * cw + bx2]) bx2 = x;
    const seam = new Int32Array(rows); for (let y = rows - 1; y >= 0; y--) { seam[y] = cx0 + bx2; bx2 += from[y * cw + bx2]; }
    emenda[t] = seam;
  }
  // copia: cada pixel atrás das letras vem do seu pedaço (ou do vizinho, conforme a emenda)
  const corrAlt = P.map(p => p.top.map(() => null));
  const offX = new Int16Array(N), offY = new Int16Array(N), orig = d; // a fonte nunca é pixel do buraco: d continua original ali
  if (liso) for (const p of P) for (const i of p.buraco) feito[i] = 1; // liso: só a interpolação suave, sem cópia
  for (let t = 0; t < P.length && !liso; t++) {
    const p = P[t], cxT = (p.tx + p.tx1) / 2, nTop = p.top.length;
    for (const i of p.buraco) {
      const x0 = i % w, y0 = i / w | 0;
      let u = t;
      if (emenda[t] && x0 < emenda[t][y0 - ys0]) u = t - 1;
      else if (emenda[t + 1] && x0 >= emenda[t + 1][y0 - ys0]) u = t + 1;
      for (let o = -2; o < nTop; o++) { // -2: o pedaço da emenda; -1: o próprio; 0…: as alternativas do próprio
        let ox, oy, ca;
        if (o === -2) { if (!novos[u]) continue; ox = novos[u][0]; oy = novos[u][1]; ca = corr[u]; }
        else if (o === -1) { if (u === t || !novos[t]) continue; ox = novos[t][0]; oy = novos[t][1]; ca = corr[t]; }
        else { ox = p.top[o][1]; oy = p.top[o][2]; ca = corrAlt[t][o]; }
        const x = x0 + ox, y = y0 + oy; if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (M[j]) continue;
        void ca; void cxT; // a cor é acertada depois, pela costura suave
        feito[i] = 1; offX[i] = ox; offY[i] = oy; break;
      }
    }
  }
  st.offs = novos;
  // costura sem emenda (como a "clonagem sem costura"): na borda do buraco, a diferença entre o fundo de verdade e o
  // que viria da cópia ali é espalhada suavemente para dentro (interpolação em pirâmide) — some a faixa mais clara
  // ou mais escura e o degrau na perna/no objeto que atravessa a legenda
  {
    const gx0 = Math.max(0, xs0 - 1), gx1 = Math.min(w, xs1 + 1), gy0 = Math.max(0, ys0 - 1), gy1 = Math.min(h, ys1 + 1), GW = gx1 - gx0, GH = gy1 - gy0;
    const F = new Float32Array(GW * GH * 3), Wt = new Float32Array(GW * GH);
    const viz = [-1, 1, -w, w];
    for (let y = gy0; y < gy1; y++) for (let x = gx0; x < gx1; x++) {
      const i = y * w + x; if (M[i]) continue;
      // fora do buraco e encostado nele: a diferença entre o real e a fonte do vizinho copiado
      let a0 = 0, a1 = 0, a2 = 0, k = 0;
      if (liso) { let enc = false; for (const o of viz) { const q = i + o; if (q >= 0 && q < N && M[q]) { enc = true; break; } }
        if (enc) { a0 = orig[i * 4]; a1 = orig[i * 4 + 1]; a2 = orig[i * 4 + 2]; k = 1; } }
      else for (const o of viz) { const q = i + o; if (q < 0 || q >= N || !M[q] || feito[q] !== 1) continue;
        const sx = x + offX[q], sy = y + offY[q]; if (sx < 0 || sy < 0 || sx >= w || sy >= h || M[sy * w + sx]) continue; const j = (sy * w + sx) * 4;
        a0 += orig[i * 4] - orig[j]; a1 += orig[i * 4 + 1] - orig[j + 1]; a2 += orig[i * 4 + 2] - orig[j + 2]; k++; }
      if (!k) continue; const g = (y - gy0) * GW + (x - gx0); F[g * 3] = a0 / k; F[g * 3 + 1] = a1 / k; F[g * 3 + 2] = a2 / k; Wt[g] = 1;
    }
    // pirâmide: desce somando (valor × peso) e sobe preenchendo onde não há peso
    const niveis = [[F, Wt, GW, GH]];
    for (let L = 0; L < 14; L++) {
      const [f, wt, cw, ch] = niveis[niveis.length - 1]; if (cw <= 1 && ch <= 1) break;
      const nw = Math.max(1, (cw + 1) >> 1), nh = Math.max(1, (ch + 1) >> 1), f2 = new Float32Array(nw * nh * 3), w2 = new Float32Array(nw * nh);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const a = y * cw + x, wv = wt[a]; if (!wv) continue; const b = (y >> 1) * nw + (x >> 1);
        w2[b] += wv; f2[b * 3] += f[a * 3] * wv; f2[b * 3 + 1] += f[a * 3 + 1] * wv; f2[b * 3 + 2] += f[a * 3 + 2] * wv; }
      for (let b = 0; b < nw * nh; b++) if (w2[b]) { f2[b * 3] /= w2[b]; f2[b * 3 + 1] /= w2[b]; f2[b * 3 + 2] /= w2[b]; w2[b] = Math.min(1, w2[b]); }
      niveis.push([f2, w2, nw, nh]);
    }
    for (let L = niveis.length - 2; L >= 0; L--) {
      const [f, wt, cw, ch] = niveis[L], [fc, , nw, nh] = niveis[L + 1];
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const a = y * cw + x; if (wt[a] >= 1) continue;
        // valor da camada de baixo (bilinear), misturado pelo que falta de peso
        const fx = Math.min(nw - 1, Math.max(0, (x - 0.5) / 2)), fy = Math.min(nh - 1, Math.max(0, (y - 0.5) / 2)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(nw - 1, x0 + 1), y1 = Math.min(nh - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
        const wv = wt[a];
        for (let q = 0; q < 3; q++) {
          const v = (fc[(y0 * nw + x0) * 3 + q] * (1 - tx) + fc[(y0 * nw + x1) * 3 + q] * tx) * (1 - ty) + (fc[(y1 * nw + x0) * 3 + q] * (1 - tx) + fc[(y1 * nw + x1) * 3 + q] * tx) * ty;
          f[a * 3 + q] = f[a * 3 + q] * wv + v * (1 - wv);
        }
        wt[a] = 1;
      }
    }
    for (let y = gy0; y < gy1; y++) for (let x = gx0; x < gx1; x++) {
      const i = y * w + x; if (!M[i] || feito[i] !== 1) continue;
      const sx = x + offX[i], sy = y + offY[i], j = (sy * w + sx) * 4, g = (y - gy0) * GW + (x - gx0);
      for (let q = 0; q < 3; q++) { const v = (liso ? 0 : orig[j + q]) + F[g * 3 + q]; d[i * 4 + q] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }
    }
  }
  // o que ficou sem fonte: média dos vizinhos já resolvidos (poucos pixels)
  let falta = []; for (let i = 0; i < N; i++) if (M[i] && !feito[i]) falta.push(i);
  for (let it = 0; it < 30 && falta.length; it++) {
    const resta = [];
    for (const i of falta) { let a0 = 0, a1 = 0, a2 = 0, k = 0;
      for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < N && (!M[j] || feito[j])) { a0 += d[j * 4]; a1 += d[j * 4 + 1]; a2 += d[j * 4 + 2]; k++; }
      if (k) { d[i * 4] = a0 / k; d[i * 4 + 1] = a1 / k; d[i * 4 + 2] = a2 / k; feito[i] = 2; } else resta.push(i); }
    falta = resta;
  }
  g.putImageData(img, X0, Y0);
  __rec.ultimo = { tex: +tex.toFixed(1), arestas: +arestas.toFixed(3), liso, vert, inteira, placa, n: P.length }; (__rec.todos ||= []).push(__rec.ultimo); if (__rec.todos.length > 50) __rec.todos.shift();
  return true;
}
// "Legenda do vídeo bruto" na Exportação: Não mexer (padrão desde a v88) · Reconstruir o fundo · Cobrir (mais leve)
let tratT = 0, tratV = false;
export const tratarTexto = () => { const t = Date.now(); if (t - tratT > 1000) { tratT = t; try { tratV = ['textura', 'cor'].includes(localStorage.getItem('estudio-legenda-bruta') || 'nada'); } catch { tratV = false; } } return tratV; };
let soCorT = 0, soCorV = false;
const soCor = () => { const t = Date.now(); if (t - soCorT > 1000) { soCorT = t; try { soCorV = localStorage.getItem('estudio-legenda-cor') === '1'; } catch { soCorV = false; } } return soCorV; };
// cobre, no quadro já desenhado, os letreiros ativos no tempo t do vídeo cru.
// jan = janela do take em frações do quadro 9:16 (wx0, wy0, tamanho s); destino [dx, dy, dw, dh]
export function cobrirLetreiros(g, cobrir, t, jan, dx, dy, dw, dh) {
  if (!tratarTexto()) return; // "Não mexer": o texto do vídeo cru fica como está
  for (const x of cobrir) {
    if (!ativo(x, t)) continue;
    const b = x.box, m = 0.012;   // folga: contorno/sombra do texto e o fundo colorido da etiqueta
    const X = dx + (b[0] - m - jan.x0) / jan.s * dw, Y = dy + (b[1] - m - jan.y0) / jan.s * dh;
    const Xb = dx + (b[2] + m - jan.x0) / jan.s * dw, Yb = dy + (b[3] + m - jan.y0) / jan.s * dh;
    const x0 = Math.max(dx, X), y0 = Math.max(dy, Y), x1 = Math.min(dx + dw, Xb), y1 = Math.min(dy + dh, Yb);
    if (x1 - x0 > 1 && y1 - y0 > 1) { let ok = false; if (!soCor()) try { ok = reconstruir(g, x0, y0, x1 - x0, y1 - y0, x); } catch (e) { console.warn('reconstruir', e); } if (!ok) preencher(g, x0, y0, x1 - x0, y1 - y0); }
  }
}
