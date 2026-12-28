// ACHAR AS LETRAS (não a caixa): a escrita fica parada na tela enquanto a cena anda. As bordas que não saem do lugar são
// as da escrita; o que elas cercam (miolo, contorno, tarja) é a máscara. Só isso é apagado: entre as letras fica o original.
import { crescer } from './apagar.js?v=101';
const M0 = Math.min, M1 = Math.max;
// força da borda (maior dos 3 canais) de um quadro ou da média de vários
function bordas(I, W, H, k = 4) { const E = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) { let m = 0; for (let c = 0; c < 3; c++) { const gx = I[(i + 1) * k + c] - I[(i - 1) * k + c], gy = I[(i + W) * k + c] - I[(i - W) * k + c], g = gx * gx + gy * gy; if (g > m) m = g; } E[i] = Math.sqrt(m); } return E; }
const pct = (a, p) => { if (!a.length) return 0; const s = Float32Array.from(a).sort(); return s[M0(s.length - 1, Math.floor(s.length * p))]; };
// onde a escrita muda de frase (ou entra/sai): as bordas fortes de um quadro não batem com as do quadro seguinte
export function frases(D, W, H, box) {
  const n = D.length, [x0, y0, x1, y1] = box, B = []; const lim = 90;
  for (const d of D) { const b = new Uint8Array(((x1 - x0) >> 1) * ((y1 - y0) >> 1)), w = (x1 - x0) >> 1; let q = 0; for (let y = 0; y < (y1 - y0) >> 1; y++) for (let x = 0; x < w; x++) { const i = ((y0 + 2 * y) * W + x0 + 2 * x) * 4; let g = 0; for (let c = 0; c < 3; c++) { const a = x0 + 2 * x + 2 < W ? Math.abs(d[i + 8 + c] - d[i + c]) : 0, e = y0 + 2 * y + 2 < H ? Math.abs(d[i + 8 * W + c] - d[i + c]) : 0; g = M1(g, a, e); } if (g > lim) { b[y * w + x] = 1; q++; } } B.push({ b, q }); }
  const cortes = [0]; for (let t = 1; t < n; t++) { const a = B[t - 1], b = B[t]; let j = 0; for (let i = 0; i < a.b.length; i++) if (a.b[i] && b.b[i]) j++; const s = j / M1(1, M1(a.q, b.q)); if (s < 0.5 && M1(a.q, b.q) > a.b.length * 0.01) cortes.push(t); }
  return cortes.map((a, i) => [a, i + 1 < cortes.length ? cortes[i + 1] : n]);
}
// máscara das letras de uma frase: D = quadros em que ela está parada; box = caixa do detector (na região)
export function mascara(D, W, H, box, { alt = 0, diag = null } = {}) { // alt = altura da letra (a caixa pode ter várias linhas)
  const n = D.length, N = W * H, [x0, y0, x1, y1] = box; alt = alt || M0(x1 - x0, y1 - y0); const passo = M1(1, Math.floor(n / 12)), us = []; for (let i = 0; i < n; i += passo) us.push(D[i]);
  // média no tempo (a escrita fica nítida, o fundo que anda se desmancha)
  const A = new Float32Array(N * 3); for (const d of us) for (let i = 0, j = 0, k = 0; i < N; i++, j += 4, k += 3) { A[k] += d[j]; A[k + 1] += d[j + 1]; A[k + 2] += d[j + 2]; } for (let k = 0; k < A.length; k++) A[k] /= us.length;
  const E = bordas(A, W, H, 3), dentro = [], fora = [], f = Math.round(alt * 0.45) + 6;
  for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) { const e = E[y * W + x]; if (x >= x0 && x < x1 && y >= y0 && y < y1) dentro.push(e); else if (x < x0 - f || x >= x1 + f || y < y0 - f || y >= y1 + f) fora.push(e); }
  // o limite nunca passa de 36: a tarja preta num tecido escuro tem borda fraca, e errar para mais só apaga um pouco a mais
  const fundo = pct(fora, 0.9), forte = pct(dentro, 0.9), lim = M0(36, M1(26, fundo * 1.15));
  // o que se alcança de fora sem cruzar uma borda parada é fundo; o resto é escrita
  const bar = new Uint8Array(N); for (let i = 0; i < N; i++) if (E[i] > lim) bar[i] = 1;
  const vis = new Uint8Array(N), pilha = []; const por = i => { if (!vis[i] && !bar[i]) { vis[i] = 1; pilha.push(i); } }; for (let x = 0; x < W; x++) { por(x); por((H - 1) * W + x); } for (let y = 0; y < H; y++) { por(y * W); por(y * W + W - 1); }
  // sementes também em toda a volta da caixa (a tarja vai até ~0,7 letra além do texto)
  const v = Math.round(alt * 0.75) + 8; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < x0 - v || x >= x1 + v || y < y0 - v || y >= y1 + v) por(y * W + x);
  while (pilha.length) { const i = pilha.pop(), x = i % W, y = (i / W) | 0; if (x > 0) por(i - 1); if (x < W - 1) por(i + 1); if (y > 0) por(i - W); if (y < H - 1) por(i + W); }
  // pedaços soltos: ficam os que encostam na caixa do texto
  const M = new Uint8Array(N), lab = new Uint8Array(N), e = Math.round(alt * 0.12) + 2, bx0 = x0 - e, bx1 = x1 + e, by0 = y0 - e, by1 = y1 + e, lx0 = x0 - v, lx1 = x1 + v, ly0 = y0 - v, ly1 = y1 + v; let area = 0;
  for (let s = 0; s < N; s++) { if (vis[s] || lab[s]) continue; const c = [s]; lab[s] = 1; let toca = 0, u = 0; while (u < c.length) { const i = c[u++], x = i % W, y = (i / W) | 0; if (x >= bx0 && x < bx1 && y >= by0 && y < by1) toca++; for (const [q, ok] of [[i - 1, x > 0], [i + 1, x < W - 1], [i - W, y > 0], [i + W, y < H - 1]]) if (ok && !vis[q] && !lab[q]) { lab[q] = 1; c.push(q); } }
    if (toca < 3 || c.length < 6) continue;
    // cheio como uma tarja: vale até onde a tarja vai; fininho (a borda da perna, a costura, com a câmera parada): só junto do texto
    let ax = W, ay = H, bx = 0, by = 0; for (const i of c) { const x = i % W, y = (i / W) | 0; if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; } const g = c.length / ((bx - ax + 1) * (by - ay + 1)) > 0.55 ? v : e;
    for (const i of c) { const x = i % W, y = (i / W) | 0; if (x >= x0 - g && x < x1 + g && y >= y0 - g && y < y1 + g) { M[i] = 1; area++; } } }
  // sombra macia em volta: a faixa colada na letra é mais escura (ou mais clara) que a de um pouco mais longe?
  const r0 = M1(3, Math.round(alt * 0.045)), m0 = crescer(M, W, H, r0), m1 = crescer(M, W, H, r0 + 3), m2 = crescer(M, W, H, r0 + 10), m3 = crescer(M, W, H, r0 + 16); let a = 0, na = 0, b = 0, nb = 0;
  for (let i = 0; i < N; i++) { if (m0[i]) continue; const l = A[i * 3] * 0.3 + A[i * 3 + 1] * 0.59 + A[i * 3 + 2] * 0.11; if (m1[i]) { a += l; na++; } else if (!m2[i] && m3[i]) { b += l; nb++; } }
  const sombra = na > 50 && nb > 50 ? Math.abs(a / na - b / nb) : 0, r = sombra > 7 ? r0 + 9 : r0 + 2;
  if (diag) Object.assign(diag, { lim, fundo, forte, cobre: area / ((x1 - x0) * (y1 - y0)), sombra, r });
  const F = crescer(M, W, H, r);
  // tarja ou selo por trás das letras: por dentro é liso, e basta um pedaço da borda ser fraco (preto sobre tecido escuro) para
  // ele passar por fundo. Quando a cena anda, um pedaço que fica com a mesma cor o tempo todo, encostado na escrita e de cor
  // diferente do que vem logo depois dele, também é escrita
  if (area) {
    const V = new Float32Array(N); for (const d of us) for (let i = 0, j = 0, k = 0; i < N; i++, j += 4, k += 3) V[i] += Math.abs(d[j] - A[k]) + Math.abs(d[j + 1] - A[k + 1]) + Math.abs(d[j + 2] - A[k + 2]);
    const q = 1 / (3 * us.length), longe = []; for (let y = 1; y < H - 1; y += 3) for (let x = 1; x < W - 1; x += 3) if (x < x0 - f || x >= x1 + f || y < y0 - f || y >= y1 + f) longe.push(V[y * W + x] * q);
    const mexe = pct(longe, 0.5), t = M0(4, mexe * 0.35); if (diag) diag.mexe = mexe; // quanto a cena mexe em volta
    if (mexe > 3) {
      const S = new Uint8Array(N), G = new Uint8Array(N); let tem = 0; for (let y = M1(1, ly0); y < M0(H - 1, ly1); y++) for (let x = M1(1, lx0); x < M0(W - 1, lx1); x++) { const i = y * W + x; if (!M[i] && (V[i] + V[i - 1] + V[i + 1] + V[i - W] + V[i + W]) * 0.2 * q < t) S[i] = 1; }
      for (let s = W; s < N - W; s++) {
        if (S[s] !== 1) continue; const c = [s]; S[s] = 2; let u = 0, toca = 0, a = [0, 0, 0], b = [0, 0, 0], nb = 0;
        while (u < c.length) { const i = c[u++]; a[0] += A[i * 3]; a[1] += A[i * 3 + 1]; a[2] += A[i * 3 + 2]; for (const o of [-1, 1, -W, W]) { const j = i + o; if (j < 0 || j >= N) continue; if (M[j]) { toca++; continue; } if (S[j] === 1) { S[j] = 2; c.push(j); } else if (!S[j]) { const z = i + 5 * o; if (z >= 0 && z < N && !M[z]) { b[0] += A[z * 3]; b[1] += A[z * 3 + 1]; b[2] += A[z * 3 + 2]; nb++; } } } }
        if (!toca || c.length < alt * alt * 0.04 || nb < 8) continue; if (Math.hypot(...a.map((v, k) => v / c.length - b[k] / nb)) < 22) continue; for (const i of c) G[i] = 1; tem++;
      }
      if (diag) diag.tarjas = tem; if (tem) { const g = crescer(G, W, H, r0 + 3); for (let i = 0; i < N; i++) F[i] |= g[i]; }
    }
  }
  return { m: F, A, M };
}

// A escrita ainda aparece neste quadro (entrando ou sumindo aos poucos)? Compara o desenho dela com o quadro: 1 = igual, 0 = nada.
export function restoDaEscrita(d, { A, M }, W, H) {
  let sa = 0, sb = 0, sab = 0, saa = 0, sbb = 0, n = 0; for (let y = 3; y < H - 3; y += 2) for (let x = 3; x < W - 3; x += 2) { const i = y * W + x; if (!M[i]) continue; const l = (j) => A[j * 3] * 0.3 + A[j * 3 + 1] * 0.59 + A[j * 3 + 2] * 0.11, k = (j) => d[j * 4] * 0.3 + d[j * 4 + 1] * 0.59 + d[j * 4 + 2] * 0.11; for (const o of [3, 3 * W]) { const a = l(i + o) - l(i - o), b = k(i + o) - k(i - o); sa += a; sb += b; sab += a * b; saa += a * a; sbb += b * b; n++; } }
  if (n < 30) return 0; const va = saa - sa * sa / n, vb = sbb - sb * sb / n; return va > 0 && vb > 0 ? (sab - sa * sb / n) / Math.sqrt(va * vb) * Math.min(1, Math.sqrt(vb / va) * 2) : 0;
}
// Texto parado NA TELA (legenda, etiqueta do vídeo) ou parado NA CENA (marca bordada, estampa, rótulo do produto)?
// fica = quanto das bordas do texto continua no mesmo lugar; anda = quantos pontos a cena em volta andou (tela de 1080)
export function ondeEstaOTexto(D, W, H, box, { esc = 1, piramide, mover } = {}) {
  const N = W * H, [x0, y0, x1, y1] = box, dentro = (E) => { const o = []; for (let y = M1(2, y0); y < M0(H - 2, y1); y += 2) for (let x = M1(2, x0); x < M0(W - 2, x1); x += 2) o.push(E[y * W + x]); return pct(o, 0.92); };
  const A = new Float32Array(N * 3); let q = 0; for (const d of D) { for (let i = 0, j = 0, k = 0; i < N; i++, j += 4, k += 3) { A[k] += d[j]; A[k + 1] += d[j + 1]; A[k + 2] += d[j + 2]; } } for (let k = 0; k < A.length; k++) A[k] /= D.length;
  for (const d of [D[0], D[D.length >> 1], D[D.length - 1]]) q += dentro(bordas(d, W, H, 4)) / 3; const forte = dentro(bordas(A, W, H, 3)), fica = q > 0 ? forte / q : 0;
  const m = new Uint8Array(N); const f = Math.round(M0(x1 - x0, y1 - y0) * 0.2) + 4; for (let y = M1(0, y0 - f); y < M0(H, y1 + f); y++) m.fill(1, y * W + M1(0, x0 - f), y * W + M0(W, x1 + f));
  let anda = 0; const w = W >> 1, h = H >> 1, a = piramide(D[0], m, W, H); for (const k of [D.length >> 1, D.length - 1]) { const g = mover(a, piramide(D[k], m, W, H)), v = [], G = a[0].G, V = a[0].V; for (let y = 2; y < h - 2; y += 3) for (let x = 2; x < w - 2; x += 3) { const i = y * w + x; if (V[i] && Math.abs(G[i + 1] - G[i - 1]) + Math.abs(G[i + w] - G[i - w]) > 12) v.push(Math.hypot(g.u[i], g.v[i]) * 2 * esc); } if (v.length > 40) anda = M1(anda, pct(v, 0.5)); }
  // tinta de letreiro: branco puro ou cor viva chapada, com borda seca (texto filmado quase nunca é assim)
  let br = 0, t = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const k = (y * W + x) * 3, mx = M1(A[k], A[k + 1], A[k + 2]), mn = M0(A[k], A[k + 1], A[k + 2]); t++; if (mn > 238 || (mx > 215 && mn < 70)) br++; }
  const tinta = t ? br / t : 0; return { fica: +fica.toFixed(2), anda: +anda.toFixed(1), forte: Math.round(forte), tinta: +tinta.toFixed(2), tela: fica > 0.8 && (anda >= 4 || (forte > 170 && tinta > 0.08)) };
}
