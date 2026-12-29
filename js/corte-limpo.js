// v114: CORTE LIMPO. A legenda chinesa quase sempre fica embaixo, em cima ou na lateral do vídeo cru. Em vez de apagar (e arriscar um
// borrão no lugar), o enquadramento aproxima um pouco e se afasta dela: a escrita sai da tela e a imagem é toda de verdade.
// Só contas, sem tela: usado na gravação, na prévia, no projeto exportado e na nota dos takes.
const PAD = 0.014; // folga em volta da escrita (a caixa do detector é justa e a sombra da letra passa dela)
// j = janela que o take teria { z, cx, cy }; caixas = [[x0,y0,x1,y1]] da escrita; prod = caixa do produto, se alguém a mediu
// → { z, cx, cy, limpo: true } com a MENOR aproximação que tira a escrita, ou null
export function janelaSemEscrita(j, caixas, prod = null, zMax = 1.5) {
  const z0 = Math.max(1, j.z || 1), cx0 = j.cx ?? 0.5, cy0 = j.cy ?? 0.5, C = caixas.map(q => [q[0] - PAD, q[1] - PAD * 0.7, q[2] + PAD, q[3] + PAD * 0.7]);
  const parte = (x0, y0, x1, y1) => !prod ? 1 : Math.max(0, Math.min(x1, prod[2]) - Math.max(x0, prod[0])) * Math.max(0, Math.min(y1, prod[3]) - Math.max(y0, prod[1])) / Math.max(1e-6, (prod[2] - prod[0]) * (prod[3] - prod[1]));
  for (let z = z0; z <= zMax + 1e-9; z += 0.02) {
    const m = 0.5 / z, lim = v => Math.max(m, Math.min(1 - m, v)), bons = (v, a, b, meio) => [...new Set([lim(v), ...(meio ? [lim(meio)] : []), ...C.flatMap(q => [q[b] + m + 1e-4, q[a] - m - 1e-4]).filter(x => x >= m - 1e-9 && x <= 1 - m + 1e-9)])];
    // a melhor janela encosta em alguma escrita ou é a original: basta olhar esses lugares
    let best = null; for (const cy of bons(cy0, 1, 3, prod && (prod[1] + prod[3]) / 2)) for (const cx of bons(cx0, 0, 2, prod && (prod[0] + prod[2]) / 2)) {
      const x0 = cx - m, y0 = cy - m, x1 = cx + m, y1 = cy + m; if (C.some(q => q[2] > x0 && q[0] < x1 && q[3] > y0 && q[1] < y1)) continue;
      const d = parte(x0, y0, x1, y1); if (prod && d < 0.75) continue;
      const s = 4 * d - Math.abs(cx - cx0) - Math.abs(cy - cy0); if (!best || s > best.s) best = { s, cx, cy };
    }
    if (best) return { z: +z.toFixed(3), cx: +best.cx.toFixed(4), cy: +best.cy.toFixed(4), limpo: true };
  }
  return null;
}
// até quanto dá para aproximar sem a imagem ficar mole: vídeo cru pequeno aproxima menos
export const zoomLimpo = (vid) => { const w = vid && vid.width && vid.height ? Math.min(vid.width, vid.height * 9 / 16) : 1080; return w >= 1000 ? 1.6 : w >= 700 ? 1.45 : 1.3; };
// marca pequena (o @ ou o logo do canal): a IA apaga sem deixar rastro. Frase inteira, não: é ali que nasce o borrão
export const escritaPequena = (caixas) => caixas.length <= 2 && caixas.every(b => (b[3] - b[1]) <= 0.035 && (b[2] - b[0]) <= 0.26);
// o que fazer com a escrita de um take → { janela } (corte limpo) ou { apagar: true }
export function semEscritaComo(j, caixas, prod, vid) {
  const z = zoomLimpo(vid), a = janelaSemEscrita(j, caixas, prod, Math.max(z, (j.z || 1) + 0.12)); if (a) return { janela: a };
  if (escritaPequena(caixas)) return { apagar: true };
  const b = janelaSemEscrita(j, caixas, prod, z + 0.35) || (prod ? janelaSemEscrita(j, caixas, null, z + 0.2) : null); return b ? { janela: b } : { apagar: true };
}
// último recurso, quando a IA não apagou ou deixou borrado: aproxima o quanto for preciso
export const janelaNaMarra = (crop) => crop && crop.escrita ? janelaSemEscrita(crop, crop.escrita.caixas, null, 2.4) : null;
