// APAGAR ESCRITA DO VÍDEO — só contas (sem tela, sem rede), para o worker e para os testes.
// A ideia: a legenda fica parada na tela e a cena anda por trás. Então o que está atrás de uma letra agora quase sempre
// aparece limpo alguns quadros antes ou depois. Aqui isso é achado (movimento de cada pedacinho da imagem) e copiado:
// são pixels de verdade do próprio vídeo. Só o que nunca aparece em nenhum quadro vai para a IA (MI-GAN), e uma vez por
// trecho: os outros quadros acompanham esse desenho pelo movimento, por isso não treme.

// ---------- utilidades ----------
const M0 = Math.min, M1 = Math.max;
// soma em janela (2r+1)² por somas corridas; T = rascunho do mesmo tamanho
function janela(S, w, h, r, T, O) {
  for (let y = 0; y < h; y++) {
    const o = y * w; let a = 0; const f = M0(r, w - 1); for (let x = 0; x <= f; x++) a += S[o + x];
    for (let x = 0; x < w; x++) { T[o + x] = a; const e = x + r + 1, s = x - r; if (e < w) a += S[o + e]; if (s >= 0) a -= S[o + s]; }
  }
  const col = new Float32Array(w); const f = M0(r, h - 1);
  for (let y = 0; y <= f; y++) { const o = y * w; for (let x = 0; x < w; x++) col[x] += T[o + x]; }
  for (let y = 0; y < h; y++) {
    const o = y * w; for (let x = 0; x < w; x++) O[o + x] = col[x];
    const e = y + r + 1, s = y - r; if (e < h) { const p = e * w; for (let x = 0; x < w; x++) col[x] += T[p + x]; } if (s >= 0) { const p = s * w; for (let x = 0; x < w; x++) col[x] -= T[p + x]; }
  }
  return O;
}
// máscara maior em r pontos (quadrado)
export function crescer(M, w, h, r) {
  if (r < 1) return M.slice();
  const T = new Uint8Array(M.length), O = new Uint8Array(M.length);
  for (let y = 0; y < h; y++) { const o = y * w; let u = -1e9; for (let x = 0; x < w; x++) { if (M[o + x]) u = x; if (x - u <= r) T[o + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (M[o + x]) u = x; if (u - x <= r) T[o + x] = 1; } }
  for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { const i = y * w + x; if (T[i]) u = y; if (y - u <= r) O[i] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { const i = y * w + x; if (T[i]) u = y; if (u - y <= r) O[i] = 1; } }
  return O;
}

// ---------- movimento ----------
// pirâmide de um quadro em tons de cinza: metade do tamanho, e metade da metade… com a validade (0 = letra em cima)
function nivel0(rgba, masc, W, H) { // metade do tamanho
  const w = W >> 1, h = H >> 1, G = new Float32Array(w * h), V = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = 2 * y * W + 2 * x, b = a + W; let s = 0, n = 0;
    for (const i of [a, a + 1, b, b + 1]) if (!masc || !masc[i]) { const j = i * 4; s += 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]; n++; }
    const k = y * w + x; if (n === 4) { G[k] = s / 4; V[k] = 1; } else G[k] = n ? s / n : 0;
  }
  return { G, V, w, h };
}
function menor(p) {
  const w = p.w >> 1, h = p.h >> 1, G = new Float32Array(w * h), V = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = 2 * y * p.w + 2 * x, b = a + p.w; const v = p.V[a] + p.V[a + 1] + p.V[b] + p.V[b + 1]; const k = y * w + x;
    if (v > 0) { G[k] = (p.G[a] * p.V[a] + p.G[a + 1] * p.V[a + 1] + p.G[b] * p.V[b] + p.G[b + 1] * p.V[b + 1]) / v; V[k] = v >= 2 ? 1 : 0; }
  }
  return { G, V, w, h };
}
export function piramide(rgba, masc, W, H, n = 4) {
  const P = [nivel0(rgba, masc, W, H)]; while (P.length < n && M0(P[P.length - 1].w, P[P.length - 1].h) >= 24) P.push(menor(P[P.length - 1]));
  return P;
}
class Rasc { constructor(n) { this.n = n; this.a = Array.from({ length: 12 }, () => new Float32Array(n)); } }
let RZ = null; const rasc = (n) => (RZ && RZ.n >= n ? RZ : (RZ = new Rasc(n))).a;
// Lucas-Kanade em janela, só com pixels sem letra; onde não há textura (ou é letra) o movimento vem dos vizinhos
function passoLK(I, J, U, Vv, r, vezes, lim) {
  const { w, h, G: gi, V: vi } = I, gj = J.G, vj = J.V, n = w * h, [a11, a12, a22, b1, b2, T, s11, s12, s22, sb1, sb2, C] = rasc(n);
  for (let k = 0; k < vezes; k++) {
    a11.fill(0, 0, n); a12.fill(0, 0, n); a22.fill(0, 0, n); b1.fill(0, 0, n); b2.fill(0, 0, n);
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      if (!vi[i] || !vi[i - 1] || !vi[i + 1] || !vi[i - w] || !vi[i + w]) continue;
      const X = x + U[i], Y = y + Vv[i]; if (!(X >= 1 && Y >= 1 && X < w - 2 && Y < h - 2)) continue;
      const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, p = y0 * w + x0; if (vj[p] + vj[p + 1] + vj[p + w] + vj[p + w + 1] < 4) continue;
      const q = (gj[p] * (1 - fx) + gj[p + 1] * fx) * (1 - fy) + (gj[p + w] * (1 - fx) + gj[p + w + 1] * fx) * fy;
      const gx = (gi[i + 1] - gi[i - 1]) * 0.5, gy = (gi[i + w] - gi[i - w]) * 0.5; let e = q - gi[i];
      const pe = 1 / (1 + (e * e) / 400); // o que não combina (outra coisa passando) pesa menos
      a11[i] = pe * gx * gx; a12[i] = pe * gx * gy; a22[i] = pe * gy * gy; b1[i] = pe * gx * e; b2[i] = pe * gy * e;
    }
    janela(a11, w, h, r, T, s11); janela(a12, w, h, r, T, s12); janela(a22, w, h, r, T, s22); janela(b1, w, h, r, T, sb1); janela(b2, w, h, r, T, sb2);
    const reg = (2 * r + 1) * (2 * r + 1) * 0.6; // textura mínima para acreditar
    for (let i = 0; i < n; i++) {
      const p = s11[i] + reg, q = s12[i], t = s22[i] + reg, d = p * t - q * q; let du = -(t * sb1[i] - q * sb2[i]) / d, dv = -(p * sb2[i] - q * sb1[i]) / d;
      if (du > lim) du = lim; else if (du < -lim) du = -lim; if (dv > lim) dv = lim; else if (dv < -lim) dv = -lim; U[i] += du; Vv[i] += dv;
      const tr = s11[i] + s22[i], df = Math.sqrt((s11[i] - s22[i]) ** 2 + 4 * q * q); C[i] = 0.02 + M1(0, (tr - df) / 2) / (reg * 4 + M1(0, (tr - df) / 2)) + 0.15 * tr / (tr + reg * 8); // confiança: canto > borda > liso
    }
    alisar(U, Vv, C, w, h, r, T, a11, a12, a22);
  }
}
function alisar(U, V, C, w, h, r, T, A, B, D) { // média do movimento em volta, pesada pela confiança
  const n = w * h; for (let i = 0; i < n; i++) { A[i] = U[i] * C[i]; B[i] = V[i] * C[i]; }
  const a = new Float32Array(n), b = new Float32Array(n); janela(A, w, h, r, T, a); janela(B, w, h, r, T, b); janela(C, w, h, r, T, D);
  for (let i = 0; i < n; i++) { const q = 1 / (D[i] + 1e-6); U[i] = a[i] * q; V[i] = b[i] * q; }
}
function dobrar(U, w, h, W, H) { // movimento do nível menor → nível maior
  const O = new Float32Array(W * H); for (let y = 0; y < H; y++) { const Y = M0(h - 1, M1(0, (y - 0.5) / 2)), y0 = Y | 0, y1 = M0(h - 1, y0 + 1), fy = Y - y0; for (let x = 0; x < W; x++) { const X = M0(w - 1, M1(0, (x - 0.5) / 2)), x0 = X | 0, x1 = M0(w - 1, x0 + 1), fx = X - x0; O[y * W + x] = 2 * ((U[y0 * w + x0] * (1 - fx) + U[y0 * w + x1] * fx) * (1 - fy) + (U[y1 * w + x0] * (1 - fx) + U[y1 * w + x1] * fx) * fy); } }
  return O;
}
// movimento de A para B: para cada ponto de A, onde ele está em B (em pontos da metade do tamanho)
export function mover(A, B, ini, { r = 6, vezes = [1, 2, 3, 3], ate = 0 } = {}) {
  let U = null, V = null;
  if (ini) { U = ini.u.slice(); V = ini.v.slice(); passoLK(A[0], B[0], U, V, r, vezes[0], 1.5); return firmar(A[0], B[0], { u: U, v: V }, r); }
  for (let l = A.length - 1; l >= ate; l--) {
    const { w, h } = A[l]; if (!U) { U = new Float32Array(w * h); V = new Float32Array(w * h); } else { const p = A[l + 1]; U = dobrar(U, p.w, p.h, w, h); V = dobrar(V, p.w, p.h, w, h); }
    passoLK(A[l], B[l], U, V, l >= 2 ? 4 : r, vezes[l] || 3, 2);
  }
  return ate ? { u: U, v: V } : firmar(A[0], B[0], { u: U, v: V }, r);
}
// Atrás da letra não dá para ver o movimento: ele é calculado por quem está em volta. Um plano (posição → movimento) é
// ajustado na vizinhança de cada ponto, então giro, aproximação e balanço continuam certos por dentro da letra.
const FX = { n: 0 };
function firmar(A, B, f, r, forca = 1) {
  const { w, h, G, V } = A, n = w * h, gj = B.G, vj = B.V; if (FX.n !== n) { FX.n = n; FX.a = Array.from({ length: 14 }, () => new Float32Array(n)); FX.s = Array.from({ length: 13 }, () => new Float32Array(n)); }
  const C = FX.a[0], T = FX.a[12]; C.fill(0);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    if (!V[i] || !V[i - 1] || !V[i + 1] || !V[i - w] || !V[i + w]) continue; const a = (x + f.u[i] + 0.5) | 0, b = (y + f.v[i] + 0.5) | 0; if (a < 0 || b < 0 || a >= w || b >= h || !vj[b * w + a]) continue;
    const gx = (G[i + 1] - G[i - 1]) / 2, gy = (G[i + w] - G[i - w]) / 2, e = Math.abs(gj[b * w + a] - G[i]); C[i] = (M0(150, gx * gx + gy * gy) + 0.4) / (1 + (e / 6) ** 4);
  }
  const O = { u: f.u.slice(), v: f.v.slice(), q: new Float32Array(n).fill(9) }, [, X, Y, XX, XY, YY, U, XU, YU, W, XW, YW, , Q] = FX.a, s = FX.s, cx = w / 2, cy = h / 2, esc = 1 / 32;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const c = C[i], a = (x - cx) * esc, b = (y - cy) * esc, u = f.u[i], v = f.v[i]; X[i] = c * a; Y[i] = c * b; XX[i] = c * a * a; XY[i] = c * a * b; YY[i] = c * b * b; U[i] = c * u; XU[i] = c * a * u; YU[i] = c * b * u; W[i] = c * v; XW[i] = c * a * v; YW[i] = c * b * v; Q[i] = c * (u * u + v * v); }
  const campos = [C, X, Y, XX, XY, YY, U, XU, YU, W, XW, YW, Q];
  for (const R of [r * 6, r * 3]) {
    campos.forEach((q, k) => janela(q, w, h, R, T, s[k])); const dens = (2 * R + 1) ** 2;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const c = s[0][i]; if (c < dens * 0.05) continue; const mx = s[1][i] / c, my = s[2][i] / c, cov = 0.01;
      const xx = s[3][i] / c - mx * mx + cov, xy = s[4][i] / c - mx * my, yy = s[5][i] / c - my * my + cov, det = xx * yy - xy * xy, mu = s[6][i] / c, mv = s[9][i] / c, xu = s[7][i] / c - mx * mu, yu = s[8][i] / c - my * mu, xv = s[10][i] / c - mx * mv, yv = s[11][i] / c - my * mv;
      const res = s[12][i] / c - mu * mu - mv * mv - (yy * xu * xu - 2 * xy * xu * yu + xx * yu * yu + yy * xv * xv - 2 * xy * xv * yv + xx * yv * yv) / det; O.q[i] = Math.sqrt(M1(0, res)); if (V[i]) continue;
      const a = (x - cx) * esc - mx, b = (y - cy) * esc - my, pu = mu + ((yy * xu - xy * yu) * a + (xx * yu - xy * xu) * b) / det, pv = mv + ((yy * xv - xy * yv) * a + (xx * yv - xy * xv) * b) / det;
      const p = R === r * 6 ? 1 : c / (c + dens * 4); O.u[i] += p * (pu - O.u[i]); O.v[i] += p * (pv - O.v[i]);
    }
  }
  return O;
}
export function compor(f, g, w, h) { // A→B e B→C → A→C
  const n = w * h, u = new Float32Array(n), v = new Float32Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const X = M0(w - 1.001, M1(0, x + f.u[i])), Y = M0(h - 1.001, M1(0, y + f.v[i])), x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, p = y0 * w + x0, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    u[i] = f.u[i] + g.u[p] * a + g.u[p + 1] * b + g.u[p + w] * c + g.u[p + w + 1] * d; v[i] = f.v[i] + g.v[p] * a + g.v[p + 1] * b + g.v[p + w] * c + g.v[p + w + 1] * d;
  }
  return { u, v };
}
// quanto A e B (trazido pelo movimento) combinam em volta de cada ponto, e a diferença de luz entre eles
export function conferir(A, B, f, r = 10) {
  const { w, h } = A[0], gi = A[0].G, vi = A[0].V, gj = B[0].G, vj = B[0].V, n = w * h, D = new Float32Array(n), N = new Float32Array(n), S = new Float32Array(n), T = new Float32Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!vi[i]) continue; const X = x + f.u[i], Y = y + f.v[i]; if (!(X >= 0 && Y >= 0 && X < w - 1 && Y < h - 1)) continue;
    const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, p = y0 * w + x0; if (vj[p] + vj[p + 1] + vj[p + w] + vj[p + w + 1] < 4) continue;
    const q = (gj[p] * (1 - fx) + gj[p + 1] * fx) * (1 - fy) + (gj[p + w] * (1 - fx) + gj[p + w + 1] * fx) * fy; N[i] = 1; S[i] = gi[i] - q;
  }
  // perto da beirada da letra vale a vizinhança pequena; no miolo (sem nada para conferir) vale a maior
  const E = new Float32Array(n).fill(99), sN = new Float32Array(n), sS = new Float32Array(n), sD = new Float32Array(n), L = new Float32Array(n);
  for (const R of [r * 3, r]) {
    janela(N, w, h, R, T, sN); janela(S, w, h, R, T, sS); for (let i = 0; i < n; i++) L[i] = sN[i] > 3 ? sS[i] / sN[i] : 0;
    for (let i = 0; i < n; i++) D[i] = N[i] ? Math.abs(S[i] - L[i]) : 0; janela(D, w, h, R, T, sD);
    const min = (2 * R + 1) ** 2 * 0.12; for (let i = 0; i < n; i++) if (sN[i] > min) E[i] = sD[i] / sN[i] + 0.25 * Math.abs(L[i]);
  }
  return E;
}
// ---------- cor num ponto quebrado (Catmull-Rom: não amolece a imagem) ----------
const PES = new Float32Array(257 * 4); for (let i = 0; i <= 256; i++) { const t = i / 256, t2 = t * t, t3 = t2 * t; PES[i * 4] = -0.5 * t + t2 - 0.5 * t3; PES[i * 4 + 1] = 1 - 2.5 * t2 + 1.5 * t3; PES[i * 4 + 2] = 0.5 * t + 2 * t2 - 1.5 * t3; PES[i * 4 + 3] = -0.5 * t2 + 0.5 * t3; }
function cor(I, W, H, X, Y, out) {
  const x0 = Math.floor(X), y0 = Math.floor(Y), a = ((X - x0) * 256 + 0.5 | 0) * 4, b = ((Y - y0) * 256 + 0.5 | 0) * 4; let r = 0, g = 0, z = 0;
  for (let j = -1; j < 3; j++) { const yy = M0(H - 1, M1(0, y0 + j)) * W, q = PES[b + j + 1]; if (!q) continue; for (let i = -1; i < 3; i++) { const e = q * PES[a + i + 1]; if (!e) continue; const p = (yy + M0(W - 1, M1(0, x0 + i))) * 4; r += e * I[p]; g += e * I[p + 1]; z += e * I[p + 2]; } }
  out[0] = r; out[1] = g; out[2] = z;
}
// letra a menos de 2 pontos? (o ponto trazido não pode encostar em letra)
const limpo = (M, W, H, X, Y) => { const x = Math.floor(X), y = Math.floor(Y); if (x < 1 || y < 1 || x > W - 3 || y > H - 3) return false; const p = y * W + x; return !(M[p] | M[p + 1] | M[p + W] | M[p + W + 1] | M[p - 1] | M[p - W] | M[p + 2] | M[p + 2 * W]); };
// movimento num ponto do tamanho cheio
function em(F, w, h, x, y) { const X = M0(w - 1.001, M1(0, (x - 0.5) / 2)), Y = M0(h - 1.001, M1(0, (y - 0.5) / 2)), x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, p = y0 * w + x0; return (F[p] * (1 - fx) + F[p + 1] * fx) * (1 - fy) + (F[p + w] * (1 - fx) + F[p + w + 1] * fx) * fy; }

function extremo(A, w, h, R, maior) { // menor/maior valor numa janela (2R+1)²
  const B = new Float32Array(A.length), C = new Float32Array(A.length);
  for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) { const a = o + M1(0, x - R), z = o + M0(w - 1, x + R); let v = A[a]; if (maior) { for (let i = a + 1; i <= z; i++) if (A[i] > v) v = A[i]; } else for (let i = a + 1; i <= z; i++) if (A[i] < v) v = A[i]; B[o + x] = v; } }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { const a = M1(0, y - R) * w + x, z = M0(h - 1, y + R) * w + x; let v = B[a]; if (maior) { for (let i = a + w; i <= z; i += w) if (B[i] > v) v = B[i]; } else for (let i = a + w; i <= z; i += w) if (B[i] < v) v = B[i]; C[y * w + x] = v; }
  return C;
}
// cor inventada fora do que existe em volta (um quadradinho laranja no tecido preto): volta para a faixa de cores da vizinhança
export function segurarCor(I, falta, M, W, H, raio) {
  const e = 4, w = Math.ceil(W / e), h = Math.ceil(H / e), n = w * h, R = Math.max(3, Math.round(raio / e));
  for (let c = 0; c < 3; c++) {
    const S = new Float32Array(n), Q = new Float32Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = y * W + x; if (M[p]) continue; const k = (y >> 2) * w + (x >> 2); S[k] += I[p * 4 + c]; Q[k]++; }
    let lo = new Float32Array(n).fill(999), hi = new Float32Array(n).fill(-999); for (let i = 0; i < n; i++) if (Q[i] >= 6) lo[i] = hi[i] = S[i] / Q[i];
    lo = extremo(lo, w, h, R, false); hi = extremo(hi, w, h, R, true);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = y * W + x; if (!falta[p]) continue; const k = (y >> 2) * w + (x >> 2); if (hi[k] < 0) continue; const v = I[p * 4 + c], a = lo[k] - 8, b = hi[k] + 8; if (v < a) I[p * 4 + c] = a + (v - a) * 0.06; else if (v > b) I[p * 4 + c] = b + (v - b) * 0.06; }
  }
}
// ---------- pedaço de trabalho: só o retângulo em volta das letras (com 12 pontos de folga) ----------
// R = { x0, y0, w, h } na região; as máscaras "locais" têm R.w × R.h: 1 = letra, 2 = faixa de 10 pontos em volta
const recorte = (M, W, R) => { const O = new Uint8Array(R.w * R.h); for (let y = 0; y < R.h; y++) O.set(M.subarray((R.y0 + y) * W + R.x0, (R.y0 + y) * W + R.x0 + R.w), y * R.w); return O; };
const marcarFaixa = (Ml, R) => { const F = crescer(Ml, R.w, R.h, 10); for (let i = 0; i < F.length; i++) F[i] = Ml[i] ? 1 : F[i] ? 2 : 0; return F; };
// cor de C (região inteira) trazida pelo movimento f para os pontos marcados
function trazerCor(C, onde, f, W, H, R) {
  const w = W >> 1, h = H >> 1, novo = new Float32Array(R.w * R.h * 3), c3 = [0, 0, 0];
  for (let y = R.y0, p = 0; y < R.y0 + R.h; y++) for (let x = R.x0; x < R.x0 + R.w; x++, p++) { if (!onde[p]) continue; cor(C, W, H, x + 2 * em(f.u, w, h, x, y), y + 2 * em(f.v, w, h, x, y), c3); novo[p * 3] = c3[0]; novo[p * 3 + 1] = c3[1]; novo[p * 3 + 2] = c3[2]; }
  return novo;
}
// diferença de luz entre o quadro e o pedaço trazido, medida na faixa em volta e espalhada para dentro: sem emenda
function acertarBorda(I, novo, onde, W, R) {
  const w = (R.w + 3) >> 2, h = (R.h + 3) >> 2, n = w * h, D = [0, 1, 2].map(() => new Float32Array(n)), N = new Float32Array(n);
  for (let y = 0, p = 0; y < R.h; y++) for (let x = 0; x < R.w; x++, p++) { if (onde[p] !== 2) continue; const k = (y >> 2) * w + (x >> 2), i = ((R.y0 + y) * W + R.x0 + x) * 4; N[k]++; for (let c = 0; c < 3; c++) D[c][k] += I[i + c] - novo[p * 3 + c]; }
  const T = new Float32Array(n), O = [0, 1, 2].map(() => new Float32Array(n)), P = new Float32Array(n), sN = new Float32Array(n), s = new Float32Array(n);
  for (const r of [2, 5, 14]) { janela(N, w, h, r, T, sN); for (let c = 0; c < 3; c++) { janela(D[c], w, h, r, T, s); for (let i = 0; i < n; i++) if (sN[i] >= 1) O[c][i] += M0(1, sN[i] / 24) / (r * r) * s[i] / sN[i]; } for (let i = 0; i < n; i++) if (sN[i] >= 1) P[i] += M0(1, sN[i] / 24) / (r * r); }
  for (let i = 0; i < n; i++) if (P[i]) for (let c = 0; c < 3; c++) O[c][i] /= P[i];
  for (let c = 0; c < 3; c++) { janela(O[c], w, h, 1, T, s); for (let i = 0; i < n; i++) { const X = i % w, Y = (i / w) | 0; O[c][i] = s[i] / ((M0(w - 1, X + 1) - M1(0, X - 1) + 1) * (M0(h - 1, Y + 1) - M1(0, Y - 1) + 1)); } }
  for (let y = 0, p = 0; y < R.h; y++) for (let x = 0; x < R.w; x++, p++) { if (onde[p] !== 1) continue; const X = M0(w - 1.001, M1(0, (x - 1.5) / 4)), Y = M0(h - 1.001, M1(0, (y - 1.5) / 4)), x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, k = y0 * w + x0; for (let c = 0; c < 3; c++) { const F = O[c]; novo[p * 3 + c] += (F[k] * (1 - fx) + F[k + 1] * fx) * (1 - fy) + (F[k + w] * (1 - fx) + F[k + w + 1] * fx) * fy; } }
  return novo;
}
// diferença média (em volta de cada ponto) entre duas cores locais
function diferenca(a, b, Ml, R, r, X) {
  const n = R.w * R.h, D = new Float32Array(n), O = new Float32Array(n); for (let i = 0; i < n; i++) if (Ml[i] === 1) { const j = i * 3; D[i] = (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2])) / 3; }
  janela(D, R.w, R.h, r, X.T, O); for (let i = 0; i < n; i++) O[i] = X.N[i] ? O[i] / X.N[i] : 0; return O;
}

// De onde vem, no próprio vídeo, o que está atrás de cada letra: segue o ponto quadro a quadro (para trás ou para a frente)
// até ele aparecer sem letra. Guarda só o endereço (quadro, x, y): a cor é lida uma vez, sem amolecer.
function enderecos(quadros, W, H, ir, ini, fim, dir, R, guardar, { maxQ = 0.45, maxE = 6, longe = 45 } = {}) {
  const w = W >> 1, h = H >> 1, n = R.w * R.h, out = []; let ant = null;
  for (let t = ini; t !== fim; t += dir) {
    const M = quadros[t].m, S = { s: new Int16Array(n).fill(-1), x: new Float32Array(n), y: new Float32Array(n), c: new Float32Array(n) }, a = t - dir;
    if (t !== ini) {
      const f = ir(t, a), E = f.E, Ma = quadros[a].v || quadros[a].m;
      for (let y = R.y0, p = 0; y < R.y0 + R.h; y++) for (let x = R.x0; x < R.x0 + R.w; x++, p++) {
        if (!M[y * W + x]) continue; const j = M0(h - 1, y >> 1) * w + M0(w - 1, x >> 1), q = f.q ? f.q[j] : 0; if (q > maxQ || E[j] > maxE) continue;
        const X = x + 2 * em(f.u, w, h, x, y), Y = y + 2 * em(f.v, w, h, x, y); if (!(X >= 1 && Y >= 1 && X < W - 2 && Y < H - 2)) continue;
        if (limpo(Ma, W, H, X, Y)) { S.s[p] = a; S.x[p] = X; S.y[p] = Y; S.c[p] = 0.12 + q; continue; }
        const x0 = Math.round(X) - R.x0, y0 = Math.round(Y) - R.y0; if (!ant || x0 < 0 || y0 < 0 || x0 >= R.w || y0 >= R.h) continue; const k = y0 * R.w + x0; if (ant.s[k] < 0) continue;
        const c = ant.c[k] + 0.06 + q * 0.5; if (c > 1.6 || Math.abs(ant.s[k] - t) > longe) continue; S.s[p] = ant.s[k]; S.x[p] = ant.x[k] + X - x0 - R.x0; S.y[p] = ant.y[k] + Y - y0 - R.y0; S.c[p] = c;
      }
    }
    if (guardar.has(t)) out[t] = S; ant = S;
  }
  return out;
}
// ---------- o trabalho ----------
// quadros: [{ d: RGBA, m: máscara (1 = letra), v: opcional, m + outras escritas da região que são apagadas à parte }] em ordem, da mesma cena; W, H = tamanho da região (pares)
// ia(rgba, W, H, buraco, k, vez) → RGBA com o buraco desenhado · alvo(i): este quadro vai para o vídeo? (os outros só ajudam)
// anterior: índice de um quadro que já veio limpo do pedaço de trás (o desenho novo continua o dele)
// devolve [] por quadro: RGBA da região já sem a escrita (só os pontos da máscara mudam)
export async function apagar(quadros, W, H, ia, { alvo = () => true, passo = 3, reais = true, raio = 70, denso = 0.6, maxChaves = 400, anterior = -1, diag = null, respirar = async () => {}, avisar = () => {} } = {}) {
  const n = quadros.length, w = W >> 1, h = H >> 1; let t0 = Date.now(); const T = {}; const marca = (k) => { T[k] = (T[k] || 0) + Date.now() - t0; t0 = Date.now(); };
  const tem = quadros.map(q => q.m.some(v => v)), alvos = quadros.map((q, i) => i).filter(i => alvo(i) && tem[i]); if (!alvos.length) return [];
  const ruim = (q) => q.v || q.m, P = quadros.map(q => piramide(q.d, ruim(q), W, H));
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0; for (const q of new Set(quadros.map(q => q.m))) for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (q[i]) { if (x < bx0) bx0 = x; if (x >= bx1) bx1 = x + 1; if (y < by0) by0 = y; if (y >= by1) by1 = y + 1; }
  bx0 = M1(0, bx0 - 12); by0 = M1(0, by0 - 12); const R = { x0: bx0, y0: by0, w: M0(W, bx1 + 12) - bx0, h: M0(H, by1 + 12) - by0 }, N = R.w * R.h, X = { T: new Float32Array(N), N: null };
  const loc = new Map(), local = (i) => { const m = quadros[i].m; if (!loc.has(m)) { const l = recorte(m, W, R), o = marcarFaixa(l, R), vv = recorte(ruim(quadros[i]), W, R); for (let p = 0; p < N; p++) if (vv[p] && !l[p]) o[p] = 0; const q = new Float32Array(N), s = new Float32Array(N); for (let p = 0; p < N; p++) q[p] = l[p]; janela(q, R.w, R.h, 5, X.T, s); loc.set(m, { l, o, N: s }); } return loc.get(m); };
  marca('preparo');
  const viz = new Map(), par = (i, k) => { const c = i * 4096 + k; if (!viz.has(c)) viz.set(c, mover(P[i], P[k])); return viz.get(c); };
  const recentes = [], rota = new Map(), ir = (i, k) => { const c = i * 4096 + k; if (rota.has(c)) return rota.get(c); let f = null; const dir = k > i ? 1 : -1; for (let s = i; s !== k; s += dir) { const g = par(s, s + dir); f = f ? compor(f, g, w, h) : g; } if (Math.abs(k - i) > 1) f = mover(P[i], P[k], f, { vezes: [1] }); f.E = conferir(P[i], P[k], f); rota.set(c, f); if (Math.abs(k - i) > 1) { recentes.push(c); if (recentes.length > 14) rota.delete(recentes.shift()); } return f; }; // os compostos ocupam memória: ficam só os últimos
  // confiança no movimento, em cada ponto (metade do tamanho): 0 (não dá para seguir) … 1 (certo)
  const fe = (f, j) => { const e = f.E[j], q = f.q ? f.q[j] : 0; return M1(0, M0(1, (11 - e) / 6)) * M1(0, M0(1, (1.1 - q) / 0.6)); };
  const confianca = (f, l) => { const o = new Float32Array(N); for (let y = 0, p = 0; y < R.h; y++) for (let x = 0; x < R.w; x++, p++) if (l[p]) o[p] = fe(f, M0(h - 1, (R.y0 + y) >> 1) * w + M0(w - 1, (R.x0 + x) >> 1)); return o; };
  const firme = (i, k) => { const f = ir(i, k), m = quadros[i].m; let s = 0, q = 0; for (let y = R.y0 >> 1; y < (R.y0 + R.h) >> 1; y += 2) for (let x = R.x0 >> 1; x < (R.x0 + R.w) >> 1; x += 2) if (m[2 * y * W + 2 * x]) { s += fe(f, y * w + x); q++; } return q ? s / q : 1; };
  // 1) quadros-chave (vão para a IA): 1 a cada `passo`; onde o movimento é rápido demais para seguir, todos
  let chaves = []; for (let a = 0; a < alvos.length; a += passo) chaves.push(alvos[a]); if (chaves[chaves.length - 1] !== alvos[alvos.length - 1]) chaves.push(alvos[alvos.length - 1]);
  const mais = []; for (let c = 0; c + 1 < chaves.length; c++) { const a = chaves[c], z = chaves[c + 1]; if (z - a < 2) continue; const m = (a + z) >> 1; if (M0(firme(m, a), firme(m, z)) < 0.55) for (let i = a + 1; i < z; i++) if (tem[i]) mais.push(i); await respirar(); }
  if (chaves.length + mais.length <= maxChaves) chaves = [...chaves, ...mais].sort((x, y) => x - y); marca('chaves');
  // 2) pixels de verdade, do próprio vídeo; o que sobra é desenhado pela IA
  let vai = null, volta = null; if (reais && n > 2) { const G = new Set(chaves); vai = enderecos(quadros, W, H, ir, 0, n, 1, R, G); await respirar(); volta = enderecos(quadros, W, H, ir, n - 1, -1, -1, R, G); await respirar(); } marca('enderecos');
  let nr = 0, nt = 0; const ind = new Map(), falt = new Map(), c3 = [0, 0, 0], loca = (d) => { const o = new Float32Array(N * 3); for (let y = 0, p = 0; y < R.h; y++) for (let x = 0; x < R.w; x++, p++) { const i = ((R.y0 + y) * W + R.x0 + x) * 4; o[p * 3] = d[i]; o[p * 3 + 1] = d[i + 1]; o[p * 3 + 2] = d[i + 2]; } return o; };
  for (const [ci, k] of chaves.entries()) {
    const { l } = local(k), out = new Uint8ClampedArray(quadros[k].d), fl = l.slice(); let resta = 0;
    if (vai) {
      const a = vai[k], z = volta[k], D = new Float32Array(N); let q = 0; const x = new Float32Array(N), y = new Float32Array(N), L1 = new Float32Array(N), qual = p => { const ca = a.s[p] >= 0 ? a.c[p] : 9, cz = z.s[p] >= 0 ? z.c[p] : 9; return M0(ca, cz) > 8 ? null : ca <= cz ? a : z; };
      for (let p = 0; p < N; p++) if (l[p]) { nt++; L1[p] = 1; if (qual(p)) { D[p] = 1; q++; } }
      // só vale onde quase tudo em volta também foi achado: ilhas soltas de pixel real atrapalham o desenho da IA
      if (q) { janela(D, R.w, R.h, 26, X.T, x); janela(L1, R.w, R.h, 26, X.T, y); for (let p = 0; p < N; p++) if (D[p] && x[p] >= denso * y[p]) { const S = qual(p), i = ((R.y0 + ((p / R.w) | 0)) * W + R.x0 + p % R.w) * 4; cor(quadros[S.s[p]].d, W, H, S.x[p], S.y[p], c3); out[i] = c3[0]; out[i + 1] = c3[1]; out[i + 2] = c3[2]; fl[p] = 0; nr++; } }
    }
    for (let p = 0; p < N; p++) resta += fl[p]; marca('reais');
    if (resta) { const F = new Uint8Array(W * H); for (let y = 0; y < R.h; y++) F.set(fl.subarray(y * R.w, (y + 1) * R.w), (R.y0 + y) * W + R.x0); const b = await ia(out, W, H, F, k, ci); marca('ia'); segurarCor(b, F, ruim(quadros[k]), W, H, raio); ind.set(k, b); } else ind.set(k, out);
    falt.set(k, fl); await respirar(); avisar((ci + 1) / chaves.length); marca('reais');
  }
  // 3) votação no tempo: cada quadro-chave compara o seu desenho com os dos vizinhos (trazidos pelo movimento). Um detalhe
  //    inventado que só existe em um deles perde; o que já foi escolhido no anterior tem preferência, para não tremer.
  const cheio = new Map(), devolver = (k, f) => { const out = new Uint8ClampedArray(quadros[k].d), { l } = local(k); for (let y = 0, p = 0; y < R.h; y++) for (let x = 0; x < R.w; x++, p++) if (l[p]) { const i = ((R.y0 + y) * W + R.x0 + x) * 4; out[i] = f[p * 3]; out[i + 1] = f[p * 3 + 1]; out[i + 2] = f[p * 3 + 2]; } return out; };
  for (const [ci, k] of chaves.entries()) {
    const { l, o, N: Nl } = local(k), fl = falt.get(k), cand = [{ v: loca(ind.get(k)), peso: null, bonus: 0.6 }]; X.N = Nl;
    const por = (C, a, bonus) => { if (Math.abs(a - k) > 7) return; const f = ir(k, a); cand.push({ v: acertarBorda(quadros[k].d, trazerCor(C, o, f, W, H, R), o, W, R), peso: confianca(f, l), bonus }); };
    if (ci) por(cheio.get(chaves[ci - 1]), chaves[ci - 1], 2.2); else if (anterior >= 0) por(quadros[anterior].d, anterior, 2.2); if (ci + 1 < chaves.length) por(ind.get(chaves[ci + 1]), chaves[ci + 1], 0); if (ci + 2 < chaves.length) por(ind.get(chaves[ci + 2]), chaves[ci + 2], 0);
    const m = cand.length, res = new Float32Array(N * 3), custo = cand.map(() => new Float32Array(N)), soma = cand.map(() => new Float32Array(N));
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) { const d = diferenca(cand[a].v, cand[b].v, l, R, 5, X), pa = cand[a].peso, pb = cand[b].peso; for (let p = 0; p < N; p++) if (l[p]) { const dd = M0(40, d[p]), qa = pa ? pa[p] : 1, qb = pb ? pb[p] : 1; custo[a][p] += qb * dd; soma[a][p] += qb; custo[b][p] += qa * dd; soma[b][p] += qa; } }
    const cs = new Float64Array(m);
    for (let p = 0; p < N; p++) {
      if (!l[p]) continue; let mn = 1e9, s = 0, r = 0, g = 0, z = 0; for (let a = 0; a < m; a++) { const q = cand[a].peso ? cand[a].peso[p] : 1; cs[a] = q < 0.12 ? 1e9 : custo[a][p] / (soma[a][p] + 0.3) - cand[a].bonus + 7 * (1 - q); if (!a && !fl[p]) cs[0] -= 4; if (cs[a] < mn) mn = cs[a]; } // pixel de verdade pesa mais
      for (let a = 0; a < m; a++) { if (cs[a] > 1e8) continue; const e = Math.exp((mn - cs[a]) / 0.7); if (e < 0.01) continue; const v = cand[a].v; s += e; r += e * v[p * 3]; g += e * v[p * 3 + 1]; z += e * v[p * 3 + 2]; } res[p * 3] = r / s; res[p * 3 + 1] = g / s; res[p * 3 + 2] = z / s;
    }
    cheio.set(k, devolver(k, res)); await respirar();
  }
  marca('voto');
  // 4) os quadros entre dois quadros-chave recebem os dois, trazidos pelo movimento
  const res = [];
  for (const i of alvos) {
    if (cheio.has(i)) { res[i] = cheio.get(i); continue; } let a = null, z = null; for (const k of chaves) { if (k < i) a = k; else if (z === null) z = k; }
    const { l, o, N: Nl } = local(i), lados = [a, z].filter(k => k !== null), pes = lados.length === 2 ? [(z - i) / (z - a), (i - a) / (z - a)] : [1], C = [], V = []; X.N = Nl;
    for (const k of lados) { const f = ir(i, k); V.push(acertarBorda(quadros[i].d, trazerCor(cheio.get(k), o, f, W, H, R), o, W, R)); C.push(confianca(f, l)); }
    // onde os dois concordam, mistura; onde não, fica o mais confiável (misturar duas bordas diferentes daria borda dupla)
    const f = V[0], d = V.length === 2 ? diferenca(V[0], V[1], l, R, 5, X) : null;
    if (d) for (let p = 0; p < N; p++) if (l[p]) { const e = 1 + M0(6, M1(0, d[p] - 4) * 0.8), g0 = (pes[0] * (0.02 + C[0][p])) ** e, g1 = (pes[1] * (0.02 + C[1][p])) ** e, q = g1 / (g0 + g1); for (let c = p * 3; c < p * 3 + 3; c++) f[c] += q * (V[1][c] - f[c]); }
    res[i] = devolver(i, f); await respirar();
  }
  marca('meio'); if (diag) Object.assign(diag, { T, chaves, reais: nt ? nr / nt : 0 }); return res;
}
