// TEXTO ESCRITO NOS TAKES (legenda chinesa, letreiro na lateral, etiqueta "男裤" do fornecedor):
// 1) o detector (js/texto-worker.js) acha caixas de texto nos quadros de cada vídeo cru: 1 por segundo e, onde a escrita
//    entra ou sai (ou num take curto), de meio em meio segundo;
// 2) aqui separo o que é ESCRITA DA TELA (fica no mesmo lugar enquanto a cena anda) do que é texto da cena (a marca bordada,
//    a estampa, o rótulo do produto, que andam junto) — esse fica. Na dúvida, o js/apagador-worker.js tira a prova no vídeo;
// 3) a seleção prefere os takes (e os pedaços de take) sem escrita; a escrita que sobrar é apagada pela IA (js/apagador.js).
export const PASSO = 0.5;          // um quadro a cada 0,5 s fica guardado para o detector (nem todos são lidos)
import { registrarModelo } from './vez.js?v=105';
import { semEscritaComo, escritaPequena } from './corte-limpo.js?v=114';
const LW = 320, LH = 576;          // tamanho do quadro que o detector olha (9:16)
export const TOL = 0.3;            // a escrita pode ter começado/terminado até ~meia amostra antes/depois

// ligado por padrão ("Apagar com IA"); 'nada' = deixar a escrita do vídeo cru como está
let tratT = 0, tratV = true;
export const tratarTexto = () => { const t = Date.now(); if (t - tratT > 1000) { tratT = t; try { tratV = (localStorage.getItem('estudio-escrita') || 'ia') !== 'nada'; } catch { tratV = true; } } return tratV; };
export const mudouTratarTexto = () => { tratT = 0; };

// ---------- detector (em segundo plano; dois ao mesmo tempo em computador com folga) ----------
const NW = () => 1; // v105: um detector (eram 2): roda no processador, em segundo plano, enquanto a placa faz o resto
let WS = [], seq = 0; const pend = new Map();
function novo() {
  const w = { w: new Worker(new URL('./texto-worker.js?v=101', import.meta.url), { type: 'module' }), n: 0 };
  w.w.onmessage = (e) => { const m = e.data, p = pend.get(m.id); if (!p) return; pend.delete(m.id); w.n--; m.type === 'error' ? p.rej(new Error(m.message)) : p.res(m); };
  w.w.onerror = (e) => { for (const [id, p] of pend) if (p.w === w) { pend.delete(id); p.rej(new Error(e.message || 'falha no detector de texto')); } WS = WS.filter(x => x !== w); };
  WS.push(w); return w;
}
function pedir(quadros) {
  const w = WS.length < NW() && !WS.some(x => !x.n) ? novo() : WS.reduce((a, b) => b.n < a.n ? b : a, WS[0] || novo()); w.n++;
  return new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej, w }); w.w.postMessage({ cmd: 'detectar', id, quadros }, quadros.filter(q => q.bmp).map(q => q.bmp)); }).then(m => m.res);
}
registrarModelo('textos', { aberto: () => WS.length > 0, emUso: () => pend.size > 0, soltar: () => soltarTextos() });
export function soltarTextos() { if (pend.size) return; for (const w of WS) try { w.w.terminate(); } catch {} WS = []; }
let desliga = 0; const descansar = () => { clearTimeout(desliga); desliga = setTimeout(soltarTextos, 45000); }; // parado, devolve a memória
async function ler(quadros) { // em lotes de 8, repartidos entre os detectores
  const L = []; for (let i = 0; i < quadros.length; i += 8) L.push(quadros.slice(i, i + 8)); const out = []; let k = 0;
  await Promise.all(Array.from({ length: Math.min(NW(), L.length) }, async () => { while (k < L.length) { const i = k++; out[i] = await pedir(L[i]); } })); return out.flat();
}
// quadros: [{ t, blob }] de 0,5 em 0,5 s; shots: os takes já separados → letreiros [{ t0, t1, n, box, troca }]
let fila = Promise.resolve();
export function detectarTextos(quadros, shots = []) {
  const job = fila.then(async () => {
    clearTimeout(desliga); const N = quadros.length, res = new Array(N), par = [], impar = [];
    quadros.forEach((q, i) => (i % 2 ? impar : par).push(i));
    (await ler(par.map(i => quadros[i]))).forEach((r, j) => { res[par[j]] = r; });
    // os do meio: onde a escrita muda de um segundo para o outro, e nos takes que nenhum quadro lido pegou
    const igual = (a, b) => a && b && a.caixas.length === b.caixas.length && a.caixas.every(x => b.caixas.some(y => iou(x, y) > 0.6));
    const cego = (t) => shots.some(s => t >= s.start && t <= s.end && !par.some(i => quadros[i].t >= s.start && quadros[i].t <= s.end));
    const falta = impar.filter(i => cego(quadros[i].t) || !igual(res[i - 1], res[i + 1] || { caixas: [] }) && ((res[i - 1]?.caixas.length || 0) + (res[i + 1]?.caixas.length || 0) > 0));
    (await ler(falta.map(i => quadros[i]))).forEach((r, j) => { res[falta[j]] = r; });
    descansar(); return letreiros(res.filter(Boolean));
  });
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

// caixas por quadro → textos que ficam num lugar da tela [{t0, t1, n, box, troca, certo}] (box = união, em frações do quadro 9:16)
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
    const nLinha = t.filter(([, b]) => linha(b)).length, b0 = t[0][1];
    // fixo: ≥ 2 quadros seguidos com cara de texto, ou ≥ 4 quadros parado no mesmo lugar; visto uma vez só, precisa ter
    // cara de legenda (linha comprida)
    const parado = iou(t[0][1], t[t.length - 1][1]) >= 0.5 || mesmaFaixa(t[0][1], t[t.length - 1][1]);
    if (!((t.length >= 2 && nLinha * 2 >= t.length) || (t.length >= 4 && parado) || (t.length === 1 && linha(b0) && Math.max(larg(b0) / LW, alt(b0) / LH) >= 0.22))) continue;
    const box = [1, 1, 0, 0]; for (const [, b] of t) { box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); }
    // legenda que troca de frase: a largura da caixa muda ao longo do rastro (logo na roupa não muda de tamanho assim)
    const ws = t.map(([, b]) => b[2] - b[0]), troca = t.length >= 2 && Math.max(...ws) - Math.min(...ws) > 0.06 && nLinha * 2 >= t.length;
    out.push({ t0: res[t[0][0]].t, t1: res[t[t.length - 1][0]].t, n: t.length, box: box.map(v => +v.toFixed(4)), troca,
      am: [...new Set([t.length >> 1, 0, t.length - 1])].map(k => [res[t[k][0]].t, t[k][1].slice(0, 4)]) }); // até 3 momentos em que foi visto
  }
  return out;
}

// O formato e o lugar já dizem que é escrita da tela? (faixa larga, texto na borda, título em cima, legenda embaixo)
function peloLugar(x) {
  const b = x.box, w = b[2] - b[0], h = b[3] - b[1], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const deitado = w * LW >= 1.8 * h * LH, emPe = h * LH >= 2.2 * w * LW;
  if (x.troca) return true;                                        // legenda trocando de frase
  if (deitado && w >= 0.38) return true;                           // faixa larga de legenda, em qualquer altura
  if (deitado && (cy < 0.2 || cy > 0.7)) return true;              // legenda embaixo / título em cima
  if (emPe && (cx < 0.2 || cx > 0.8)) return true;                 // letreiro chinês em pé na lateral
  if ((b[0] < 0.03 || b[2] > 0.97) && (deitado || emPe)) return true; // colado na borda da tela
  return (cx < 0.22 || cx > 0.78) && (cy < 0.22 || cy > 0.78) && w < 0.3 && h < 0.3 && (x.n || 0) >= 3; // etiqueta parada no canto
}
// x.prova (tirada no próprio vídeo): 'tela' = parado na tela enquanto a cena anda; 'cena' = anda junto com a roupa/produto
export function ehLetreiro(x) {
  if (!x || !x.box) return false; if (x.prova === 'tela') return true; if (x.prova === 'cena') return false; return peloLugar(x);
}
// tira a prova no vídeo, em até 3 momentos de cada texto: no meio da tela ou pequeno, o lugar não basta para saber; e uma
// estampa larga da roupa também não pode ser apagada. "Tela" com um momento só; "cena" precisa de todos (no meio de uma troca
// de frase a legenda também parece andar)
export async function provarTextos(vid, provar) {
  const L = (vid.textos || []).filter(x => !x.prova && x.am && !(x.troca && x.n > 3)).slice(0, 40), itens = [], de = [];
  for (const x of L) for (const [t, box] of x.am) { const s = (vid.shots || []).find(s => t >= s.start - 0.05 && t <= s.end + 0.05); itens.push({ t, box, c0: s ? s.start : t - 0.3, c1: s ? s.end : t + 0.3 }); de.push(x); }
  if (!itens.length) return; const R = (await provar(vid, itens)) || [];
  for (const x of L) {
    const r = R.filter((q, i) => q && de[i] === x); if (!r.length) continue; x.medida = r;
    if (r.some(q => q.tela)) x.prova = 'tela'; else if (r.every(q => q.fica < (r.length > 1 ? 0.6 : 0.5) && q.anda >= 4 && (r.length > 1 || q.forte < 110))) x.prova = 'cena';
  }
}
// escritas na tela durante o trecho [a, b] do vídeo cru
export function textosNoTrecho(vid, a, b) {
  if (!tratarTexto()) return [];
  const L = vid && vid.textos; if (!L || !L.length || !(b > a)) return [];
  return L.filter(x => x.t0 - TOL < b && x.t1 + TOL > a && ehLetreiro(x));
}

// resumo de cada take para a seleção: em que pedaços dele há escrita na tela (trechos) e quanto dela (area)
export function marcarTextos(vid) {
  if (!vid || !Array.isArray(vid.textos)) return;
  for (const s of vid.shots || []) {
    const lets = textosNoTrecho(vid, s.start, s.end); if (!lets.length) { s.letreiro = { tipo: 'nenhum', area: 0 }; continue; }
    const iv = []; for (const x of lets.slice().sort((a, b) => a.t0 - b.t0)) { const a = Math.max(s.start, x.t0 - TOL), b = Math.min(s.end, x.t1 + TOL), u = iv[iv.length - 1]; if (u && a <= u[1] + 0.2) u[1] = Math.max(u[1], b); else iv.push([+a.toFixed(3), +b.toFixed(3)]); }
    const area = Math.min(1, lets.reduce((a, { box: b }) => a + (b[2] - b[0]) * (b[3] - b[1]), 0)), tudo = iv.reduce((a, [x, y]) => a + y - x, 0) >= (s.end - s.start) * 0.9;
    // v114: z = quanto o corte limpo precisa aproximar para a escrita sair da tela (0 = nenhum corte tira: só apagando com a IA)
    const cx = lets.map(x => x.box), r = semEscritaComo({ z: 1.14, cx: 0.5, cy: 0.45 }, cx, null, vid);
    s.letreiro = { tipo: tudo ? 'todo' : 'parte', area: +area.toFixed(4), trechos: iv, z: r.janela ? r.janela.z : 0, pequena: !r.janela && escritaPequena(cx) };
  }
}
