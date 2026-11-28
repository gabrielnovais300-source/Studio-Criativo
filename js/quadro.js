// Medidas de cada quadro (iguais no navegador e no worker que decodifica o vídeo sozinho).
export const SW = 54, SH = 96, BW = 6, BH = 8; // grade de 9×12 blocos
export const THUMB_W = 108, THUMB_H = 192;

export function coverRect(vw, vh, W, H, zoom = 1, ax = 0.5, ay = 0.5) {
  const s = Math.max(W / vw, H / vh) * zoom;
  const dw = vw * s, dh = vh * s;
  return [(W - dw) * ax, (H - dh) * ay, dw, dh];
}

export function blockMeans(data) {
  const nx = SW / BW, ny = SH / BH, out = new Float32Array(nx * ny * 3);
  for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
    let r = 0, g = 0, b = 0;
    for (let y = by * BH; y < by * BH + BH; y++) for (let x = bx * BW; x < bx * BW + BW; x++) {
      const i = (y * SW + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2];
    }
    const k = (by * nx + bx) * 3, n = BW * BH; out[k] = r / n; out[k + 1] = g / n; out[k + 2] = b / n;
  }
  return out;
}
export function sharpness(data) { // energia de borda (pra evitar quadros borrados)
  let s = 0, n = 0;
  for (let y = 1; y < SH - 1; y += 2) for (let x = 1; x < SW - 1; x += 2) {
    const i = (y * SW + x) * 4, g = data[i] + data[i + 1] + data[i + 2];
    const gx = data[i + 4] + data[i + 5] + data[i + 6] - (data[i - 4] + data[i - 3] + data[i - 2]);
    const gy = data[i + SW * 4] + data[i + SW * 4 + 1] + data[i + SW * 4 + 2] - (data[i - SW * 4] + data[i - SW * 4 + 1] + data[i - SW * 4 + 2]);
    s += Math.abs(gx) + Math.abs(gy); n++;
  }
  return s / n;
}

// "Pose/enquadramento" do quadro: histograma de orientação das bordas numa grade 6×8 (4 direções),
// indiferente à cor da peça. Dois takes com o mesmo ângulo e a mesma posição da pessoa ficam parecidos
// mesmo com shorts de cores diferentes: é o corte "troca de cor no mesmo lugar" do criativo de referência.
export function poseDesc(d) {
  const N = SW * SH, Y = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) Y[i] = d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114;
  const Hh = new Float32Array(192);
  for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) {
    const i = y * SW + x, gx = Y[i + 1] - Y[i - 1], gy = Y[i + SW] - Y[i - SW];
    const m = Math.hypot(gx, gy); if (m < 1) continue;
    let a = Math.atan2(gy, gx); if (a < 0) a += Math.PI;
    const b = Math.min(3, (a / (Math.PI / 4)) | 0), cx = Math.min(5, (x / 9) | 0), cy = Math.min(7, (y / 12) | 0);
    Hh[(cy * 6 + cx) * 4 + b] += m;
  }
  let n = 0; for (let i = 0; i < 192; i++) { Hh[i] = Math.sqrt(Hh[i]); n += Hh[i] * Hh[i]; } n = Math.sqrt(n) || 1;
  const q = new Int8Array(192); for (let i = 0; i < 192; i++) q[i] = Math.round(Hh[i] / n * 127);
  return q;
}
export function corCentro(d) { // cor média do miolo do quadro (onde a peça costuma estar)
  let r = 0, g = 0, b = 0, k = 0;
  for (let y = 24; y < 72; y++) for (let x = 14; x < 40; x++) { const i = (y * SW + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; k++; }
  return [Math.round(r / k), Math.round(g / k), Math.round(b / k)];
}


// tudo o que a separação de takes guarda de um quadro (d = RGBA SW×SH); prevGy = brilho do quadro anterior
export function amostra(t, d, prevGy) {
  const gy = new Uint8Array(SW * SH); for (let i = 0, j = 0; i < gy.length; i++, j += 4) gy[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  let dif = 0; if (prevGy) { for (let i = 0; i < gy.length; i++) dif += Math.abs(gy[i] - prevGy[i]); dif /= gy.length; }
  let lu = 0; for (let i = 0; i < d.length; i += 16) lu += d[i] + d[i + 1] + d[i + 2];
  return { s: { t, dif, b: blockMeans(d), sharp: sharpness(d), luma: lu / (d.length / 16) / 3, pose: poseDesc(d), cor: corCentro(d) }, gy };
}
