// v101: põe na tela os remendos de um quadro (js/apagador.js). As caixas estão em frações do quadro 9:16 de base, o recorte
// central do vídeo cru; (sx, sy) é o ponto do vídeo cru que cai no canto do destino e (kx, ky) a escala até ele.
export function colarRemendos(g, L, vw, vh, sx, sy, kx, ky, dx = 0, dy = 0) {
  if (!L) return; const s = Math.max(1080 / vw, 1920 / vh), bw = 1080 / s, bh = 1920 / s, bx = (vw - bw) / 2, by = (vh - bh) / 2;
  for (const { caixa: b, bmp } of L) g.drawImage(bmp, dx + (bx + b[0] * bw - sx) * kx, dy + (by + b[1] * bh - sy) * ky, (b[2] - b[0]) * bw * kx, (b[3] - b[1]) * bh * ky);
}
