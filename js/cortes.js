// v104: onde a imagem corta, quadro a quadro. Base: o detector do Corte Seco (diferença bloco a bloco, 8×8, em brilho e cor).
// O que mudou nele, medido em 971 cortes conhecidos: quadros repetidos (vídeo de 60 qps feito de 30) não contam mais, e a
// decisão olha também se a cor da cena mudou de vez e se um único quadro explica toda a mudança (movimento rápido não explica).
import { ARVORES, BASE, FUSAO } from './cortes-modelo.js?v=104';

export const CW = 72, CH = 128;
const N = CW * CH, COLS = 8, ROWS = 8, K = COLS * ROWS, TOPO = K >> 2, NH = 512, LONGE = 8;
const BLOCO = new Uint8Array(N); for (let y = 0, i = 0; y < CH; y++) for (let x = 0; x < CW; x++, i++) BLOCO[i] = ((y * ROWS / CH) | 0) * COLS + ((x * COLS / CW) | 0);
const POR_BLOCO = N / K;

export function paraYuv(rgba, out = new Uint8Array(N * 3)) {
  for (let i = 0, p = 0; i < N; i++, p += 4) { const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2], y = 0.299 * r + 0.587 * g + 0.114 * b; out[i] = y; out[N + i] = 128 + 0.564 * (b - y); out[2 * N + i] = 128 + 0.713 * (r - y); }
  return out;
}
function difBlocos(a, b) {
  const s = new Float32Array(K); let m = 0; for (let i = 0; i < N; i++) m += b[i] - a[i]; m = m / N * 0.5; // metade da mudança geral de luz não conta
  for (let i = 0; i < N; i++) s[BLOCO[i]] += Math.abs(b[i] - a[i] - m) + 0.6 * (Math.abs(b[N + i] - a[N + i]) + Math.abs(b[2 * N + i] - a[2 * N + i]));
  for (let k = 0; k < K; k++) s[k] /= POR_BLOCO; return s;
}
function um(bd) { const v = Float32Array.from(bd).sort(); let hi = 0, all = 0; for (let i = 0; i < K; i++) { all += v[i]; if (i >= K - TOPO) hi += v[i]; } return 0.5 * hi / TOPO + 0.5 * all / K; }
function cores(q) { const h = new Float32Array(NH), u = (v) => Math.max(0, Math.min(7, ((v - 128) >> 3) + 4)); for (let i = 0; i < N; i++) h[(q[i] >> 5) * 64 + u(q[N + i]) * 8 + u(q[2 * N + i])]++; return h; }
const difCores = (a, b) => { let s = 0; for (let i = 0; i < NH; i++) s += Math.abs(a[i] - b[i]); return s / (2 * N); };
const quantil = (a, q) => (a.length ? a.sort((x, y) => x - y)[Math.floor((a.length - 1) * q)] : 0);

// recebe os quadros na ordem; no fim, `chances()` dá a chance de corte antes de cada quadro recebido
export class Cortes {
  constructor() { this.n = 0; this.mapa = []; this.d = []; this.bd = []; this.volta = []; this.h1 = []; this.d5 = []; this.h5 = []; this.anel = []; this.ant = null; this.antD = 0; }
  quadro(yuv) {
    const i = this.n++; if (!this.anel.length) { this.guarda(yuv, null, 0, i); return; }
    const ult = this.anel[this.anel.length - 1], bd = difBlocos(ult.q, yuv), d = um(bd);
    // quadro repetido: igual ao anterior, no meio de uma cena que se mexe
    if (d < 0.35 || d < 0.16 * this.antD) { this.antD *= 0.9; return; }
    this.antD = d; this.guarda(yuv, bd, d, i);
  }
  guarda(q, bd, d, i) {
    const t = this.d.length, A = this.anel, h = cores(q); this.mapa.push(i); this.bd.push(bd || new Float32Array(K)); this.d.push(d); this.volta.push([Infinity, Infinity]); this.d5.push(0); this.h5.push(0);
    this.h1.push(t ? difCores(A[A.length - 1].h, h) : 0);
    for (let k = 1; k <= 2; k++) if (t - k >= 1 && A.length > k) this.volta[t - k][k - 1] = um(difBlocos(A[A.length - 1 - k].q, q)); // piscada: volta ao que era
    if (A.length >= 5) { const a = A[A.length - 5]; this.d5[t - 2] = um(difBlocos(a.q, q)); this.h5[t - 2] = difCores(a.h, h); } // 3 quadros antes × 2 depois do ponto
    A.push({ q, h }); if (A.length > 6) A.shift();
  }
  sinais(t) {
    const { d, bd, volta, h1, h5, d5 } = this, n = d.length, viz = [];
    for (let i = Math.max(1, t - 12); i <= Math.min(n - 1, t + 12); i++) if (Math.abs(i - t) > 1) viz.push(i);
    const base = quantil(viz.map(i => d[i]), 0.65), perto = [t - 2, t - 1, t + 1, t + 2].filter(i => i > 0 && i < n), adj = perto.map(i => d[i]).sort((a, b) => b - a), r = []; let parte = 0;
    for (let k = 0; k < K; k++) { const q = bd[t][k] / (quantil(viz.map(i => bd[i][k]), 0.65) + 1); r.push(Math.log(q + 0.05)); if (q > 2) parte++; }
    const v = Math.min(volta[t][0], volta[t][1]), mx = (a, de, ate) => { let m = 0; for (let i = Math.max(1, de); i <= Math.min(n - 1, ate); i++) m = Math.max(m, a[i]); return m; };
    const hv = Math.max(mx(h1, t - 4, t - 1), mx(h1, t + 1, t + 4)), D5 = d5[t] || 0;
    return [Math.log(d[t] + 0.5), Math.log(d[t] / (base + 1) + 0.05), Math.log((d[t] + 0.5) / ((adj[0] || 0) + 1)), Math.log((d[t] + 0.5) / ((adj[1] || 0) + 1)), parte / K, quantil(r.slice(), 0.5), quantil(r, 0.85), Math.min(1.5, v === Infinity ? 1 : v / (d[t] + 0.5)),
      h1[t], h1[t] / (hv + 0.03), h5[t], h5[t] / (Math.max(h5[t - 5] || 0, h5[t + 5] || 0) + 0.03), D5 ? Math.min(3, d[t] / (D5 + 0.5)) : 1, D5 / (Math.max(d5[t - 5] || 0, d5[t + 5] || 0) + 1), D5 / (Math.min(d5[t - 5] || 0, d5[t + 5] || 0) + 1), quantil(viz.map(i => h1[i]), 0.65)];
  }
  // [chance por quadro recebido]; a chance vale para o corte entre o quadro anterior e este
  chances() {
    const out = new Float32Array(this.n);
    for (let t = 1; t < this.d.length; t++) { if (this.d[t] < 1.2) continue; const f = this.sinais(t); let s = BASE; for (const no of ARVORES) { let i = 0; while (no[i].length > 1) i = f[no[i][0]] <= no[i][1] ? no[i][2] : no[i][3]; s += no[i][0]; } out[this.mapa[t]] = 1 / (1 + Math.exp(-s)); }
    return out;
  }
}

// ---------- fusão (uma cena derretendo na outra) ----------
// Num quadro de fusão, a imagem é uma mistura exata da cena de antes (A) com a de depois (B): I = α·A + (1−α)·B. Movimento não faz
// isso. Para cada quadro: quanto A e B diferem, quanto sobra fora da mistura e como o α anda, em duas distâncias (0,1 s e 0,2 s).
const PW = 36, PH = 64, PN = PW * PH * 3, JAN = [0.1, 0.2], PASSO_F = 0.031;
function pequeno(yuv) { const o = new Uint8Array(PN); for (let c = 0; c < 3; c++) { const b = c * N, d = c * PW * PH; for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const i = b + 2 * y * CW + 2 * x; o[d + y * PW + x] = (yuv[i] + yuv[i + 1] + yuv[i + CW] + yuv[i + CW + 1] + 2) >> 2; } } return o; }
const rms = (a, b) => { let s = 0; for (let i = 0; i < PN; i++) { const v = a[i] - b[i]; s += v * v; } return Math.sqrt(s / PN); };
function mistura(A, I, B) { let ab = 0, ib = 0, ii = 0; for (let i = 0; i < PN; i++) { const u = A[i] - B[i], v = I[i] - B[i]; ab += u * u; ib += u * v; ii += v * v; } const al = ab ? ib / ab : 0.5; return [Math.sqrt(ab / PN), al, Math.sqrt(Math.max(0, ii - al * ib) / (ab + 200))]; }
export class Fusoes {
  constructor() { this.q = []; this.f = []; this.ult = -1; this.k = 0; }
  quadro(yuv, t) { if (t - this.ult < PASSO_F - 1e-3) return; this.ult = t; this.q.push({ t, p: pequeno(yuv) }); this.anda(false); } // no máximo 30 por segundo
  anda(fim) { const Q = this.q; while (this.k < Q.length && (fim || Q[Q.length - 1].t >= Q[this.k].t + 0.215)) { this.f.push(this.mede(this.k)); this.k++; while (this.k > 0 && Q[0].t < Q[Math.min(this.k, Q.length - 1)].t - 0.45) { Q.shift(); this.k--; } } }
  mede(k) { const Q = this.q, t = Q[k].t, r = [t], acha = (x) => { let b = k; for (let i = 0; i < Q.length; i++) if (Math.abs(Q[i].t - x) < Math.abs(Q[b].t - x)) b = i; return b; };
    for (const d of JAN) { const a = acha(t - d), b = acha(t + d), a2 = acha(t - d / 2), b2 = acha(t + d / 2); if (a === k || b === k) { r.push(0, 0.5, 1, 0.5, 0.5, 1, 1); continue; }
      const A = Q[a].p, B = Q[b].p, m = mistura(A, Q[k].p, B), m1 = mistura(A, Q[a2].p, B), m2 = mistura(A, Q[b2].p, B); r.push(m[0], m[1], m[2], m1[1], m2[1], m1[2], m2[2]); }
    r.push(rms(Q[acha(t - 0.3)].p, Q[acha(t - 0.15)].p), rms(Q[Math.max(0, k - 1)].p, Q[k].p)); return r; }
  // [[t, chance de este quadro estar no meio de uma fusão]]
  sinais() { this.anda(true); const F = this.f; return F.map((f, i) => { const viz = (x) => { let b = i; for (let j = i; j >= 0 && F[j].t !== null && F[j][0] >= x - 0.02; j--) b = j; for (let j = i; j < F.length && F[j][0] <= x + 0.02; j++) if (x > f[0]) b = j; return F[b]; };
    const an = viz(f[0] - 0.2), de = viz(f[0] + 0.2); return [...f.slice(1), an[1], de[1], f[1] / (Math.max(an[1], de[1]) + 4), f[15], de[15]]; }); }
  chances() { const S = this.sinais(); return S.map((x, i) => { let s = FUSAO.base; for (const no of FUSAO.arvores) { let k = 0; while (no[k].length > 1) k = x[no[k][0]] <= no[k][1] ? no[k][2] : no[k][3]; s += no[k][0]; } return [this.f[i][0], 1 / (1 + Math.exp(-s))]; }); }
}
// põe em cada amostra a chance de corte antes dela e a de ser meio de fusão (as amostras vêm na mesma ordem dos quadros)
export function juntarCortes(samples, cortes, fusoes) {
  const c = cortes.chances(), f = fusoes.chances(); let w = 0;
  samples.forEach((x, i) => { x.corte = c[i] || 0; let m = 0; while (w < f.length && f[w][0] <= x.t + 1e-3) m = Math.max(m, f[w++][1]); x.fusao = m; });
}
