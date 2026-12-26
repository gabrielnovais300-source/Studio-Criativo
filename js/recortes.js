// v99: um vídeo só com vários brindes → em que segundos (e em que pedaço do quadro) cada brinde aparece.
// A IA grátis (OWL-ViT, roda no computador de quem usa: js/brindes-worker.js) procura cada brinde pelo nome nos
// quadros do vídeo; aqui ficam as contas, sem DOM, para dar para testar: separarBrindes(quadros, n, cortes, dur).
//
// quadros: [{ t, boxes: [{ b: [x0, y0, x1, y1] (frações do quadro), s: [nota de cada brinde] }] }]
// devolve, para cada brinde: null (não achei separado) ou { start, end, pico, det, recorte: null | [x0, y0, x1, y1] }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
export const iou = (a, b) => { const i = inter(a, b); return i / Math.max(1e-6, area(a) + area(b) - i); };
const lim = b => [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(1, b[2]), Math.min(1, b[3])];
const MIN_ABS = 0.08;   // nota mínima (0–1) para dizer que o brinde está no vídeo
const REL = 0.38;       // "aparece neste quadro": nota ≥ 38% da melhor nota dele no vídeo

export function separarBrindes(quadros, n, cortes = [], dur = 0, { minDur = 0.3 } = {}) {
  const Q = [...quadros].sort((a, b) => a.t - b.t); if (!Q.length || !n) return Array(n).fill(null);
  const passo = Q.length > 1 ? (Q[Q.length - 1].t - Q[0].t) / (Q.length - 1) : 0.25;
  const melhor = Array.from({ length: n }, () => Array(Q.length).fill(null)), topo = Array(n).fill(0);
  Q.forEach((q, i) => { for (let g = 0; g < n; g++) for (const x of q.boxes) { const b = lim(x.b), a = area(b); if (a < 0.003) continue; const m = melhor[g][i]; if (!m || x.s[g] > m.s) melhor[g][i] = { s: x.s[g], b, todas: x.s }; if (x.s[g] > topo[g]) topo[g] = x.s[g]; } });
  // o brinde g está neste quadro? (nota boa para ele, e a caixa não é mais de outro brinde do que dele)
  const aqui = (g, i) => { const m = melhor[g][i]; if (!m || topo[g] < MIN_ABS || m.s < Math.max(MIN_ABS * 0.7, topo[g] * REL)) return null;
    const meu = m.s / topo[g]; for (let o = 0; o < n; o++) if (o !== g && topo[o] >= MIN_ABS && m.todas[o] / topo[o] > meu * 1.05 && m.todas[o] > m.s) return null; // a mesma caixa é o outro brinde
    return { ...m, r: meu }; };
  const P = melhor.map((_, g) => Q.map((q, i) => aqui(g, i)));
  const cena = Q.map(q => cortes.filter(c => c <= q.t + 1e-3).length);  // nunca junta quadros de cenas diferentes do vídeo cru
  const borda = (i, lado) => { // até onde vai o quadro i: metade do passo, sem passar do corte
    const t = Q[i].t + lado * passo / 2, c = cortes.filter(c => (lado > 0 ? c > Q[i].t + 1e-3 && c <= Q[i].t + passo + 1e-3 : c <= Q[i].t + 1e-3 && c > Q[i].t - passo - 1e-3));
    return lado > 0 ? Math.min(dur || Infinity, c.length ? Math.min(...c) - 0.03 : i === Q.length - 1 && dur ? dur : t) : Math.max(0, c.length ? Math.max(...c) + 0.03 : i === 0 ? 0 : t);
  };
  // trechos seguidos em que o brinde aparece (aceita um quadro falho no meio)
  const trechos = (g) => {
    const out = []; let i = 0;
    while (i < Q.length) {
      if (!P[g][i]) { i++; continue; }
      let j = i; while (j + 1 < Q.length && cena[j + 1] === cena[i] && (P[g][j + 1] || (j + 2 < Q.length && P[g][j + 2] && cena[j + 2] === cena[i]))) j++;
      const ks = []; for (let k = i; k <= j; k++) if (P[g][k]) ks.push(k);
      // sozinho na tela? (nenhum outro brinde aparece em outra parte do quadro)
      // (um outro que só aparece num quadro ou outro não conta: é um piscar do vídeo ou erro do detector)
      const outros = new Set(); let juntos = 0; for (let o = 0; o < n; o++) if (o !== g && ks.filter(k => P[o][k]).length >= Math.max(1, ks.length * 0.25)) outros.add(o);
      for (const k of ks) if ([...outros].some(o => P[o][k])) juntos++;
      const a = borda(i, -1), b = borda(j, 1), med = ks.reduce((s, k) => s + P[g][k].r, 0) / ks.length;
      if (b - a >= minDur) out.push({ g, a, b, ks, med, soZinho: 1 - juntos / ks.length, outros: [...outros] });
      i = j + 1;
    }
    return out;
  };
  const T = Array.from({ length: n }, (_, g) => trechos(g));
  const nota = t => t.med * 2 + t.soZinho * 1.6 + Math.min(1.5, t.b - t.a) * 0.6;
  const res = Array(n).fill(null);
  for (let g = 0; g < n; g++) {
    for (const t of [...T[g]].sort((x, y) => nota(y) - nota(x))) {
      let ks = t.ks, a = t.a, b = t.b, recorte = null;
      if (t.soZinho < 1 && t.soZinho >= 0.34) { // parte do trecho mostra só ele: fica com a maior parte assim
        let bi = -1, bj = -2; for (let x = 0; x < ks.length; x++) { if (t.outros.some(o => P[o][ks[x]])) continue; let y = x; while (y + 1 < ks.length && !t.outros.some(o => P[o][ks[y + 1]])) y++; if (y - x > bj - bi) { bi = x; bj = y; } x = y; }
        const a2 = borda(ks[Math.max(0, bi)], -1), b2 = borda(ks[Math.max(0, bj)], 1); if (bi >= 0 && b2 - a2 >= Math.max(minDur, 0.6)) { ks = ks.slice(bi, bj + 1); a = a2; b = b2; }
      }
      // a cena inteira é dele: estica até os cortes do vídeo cru, parando onde aparece outro brinde (o detector falha em
      // um quadro ou outro, mas o objeto continua ali)
      if (!t.outros.length || !t.outros.some(o => ks.some(k => P[o][k]))) {
        const vazio = k => { for (let o = 0; o < n; o++) if (o !== g && P[o][k]) return false; return true; };
        let i0 = ks[0], j0 = ks[ks.length - 1]; while (i0 > 0 && cena[i0 - 1] === cena[i0] && vazio(i0 - 1)) i0--; while (j0 + 1 < Q.length && cena[j0 + 1] === cena[j0] && vazio(j0 + 1)) j0++;
        if (cortes.length) { a = Math.min(a, borda(i0, -1)); b = Math.max(b, borda(j0, 1)); } // sem corte nenhum no vídeo (uma tomada só), vale só onde ele foi visto
      }
      const pico = ks.reduce((m, k) => P[g][k].s > P[g][m].s ? k : m, ks[0]);
      const junto = t.outros.some(o => ks.some(k => P[o][k]));
      if (junto) { // outro brinde na mesma imagem: recorta só este (se as caixas não se misturam)
        const med4 = L => [0, 1, 2, 3].map(q => { const v = L.map(x => x[q]).sort((p, r) => p - r); return v[v.length >> 1]; });
        const minha = med4(ks.map(k => P[g][k].b)); let livre = true;
        for (const o of t.outros) { const kk = ks.filter(k => P[o][k]); if (!kk.length) continue; const dele = med4(kk.map(k => P[o][k].b)); if (iou(minha, dele) > 0.25 || inter(minha, dele) > 0.45 * Math.min(area(minha), area(dele))) livre = false; }
        if (!livre || area(minha) > 0.8) continue;
        recorte = minha;
      }
      const achado = { start: +a.toFixed(3), end: +b.toFixed(3), pico: +Q[pico].t.toFixed(3), det: +P[g][pico].s.toFixed(3), recorte, outras: junto ? t.outros.map(o => { const kk = ks.filter(k => P[o][k]); return kk.length ? P[o][kk[kk.length >> 1]].b : null; }).filter(Boolean) : [] };
      // o melhor trecho é o principal; os outros em que ele também aparece bem ficam de opção (`mais`)
      if (!res[g]) res[g] = { ...achado, mais: [] }; else if (achado.det >= res[g].det * 0.5 && res[g].mais.length < 3) res[g].mais.push(achado);
    }
  }
  return res;
}

// recorte → janela no quadro 9:16 ({ z, cx, cy } do render): mostra o brinde inteiro com folga, sem os outros brindes,
// com no máximo 2,6× de aproximação. W×H = tamanho do vídeo cru
export function janelaDoRecorte(box, outras, W, H, { zMax = 2.6 } = {}) {
  // caixa em frações do vídeo → frações da base 9:16 (o "cover" central, como no render)
  const r = 9 / 16, bw = Math.min(1, (H * r) / W), bh = Math.min(1, (W / r) / H), bx = (1 - bw) / 2, by = (1 - bh) / 2;
  const f = b => [(b[0] - bx) / bw, (b[1] - by) / bh, (b[2] - bx) / bw, (b[3] - by) / bh];
  const c = f(box), w = c[2] - c[0], h = c[3] - c[1], cx0 = (c[0] + c[2]) / 2, cy0 = (c[1] + c[3]) / 2;
  let z = Math.min(zMax, 0.86 / Math.max(0.05, w), 0.86 / Math.max(0.05, h)); z = Math.max(1, z);
  let cx = cx0, cy = cy0;
  const prende = () => { const m = 0.5 / z; cx = Math.max(m, Math.min(1 - m, cx)); cy = Math.max(m, Math.min(1 - m, cy)); };
  prende();
  // ainda aparece um pedaço de outro brinde? aproxima ou desliza para o lado contrário, sem cortar este
  for (let v = 0; v < 24; v++) {
    const m = 0.5 / z, jan = [cx - m, cy - m, cx + m, cy + m]; let pior = null, pa = 0;
    for (const o of outras || []) { const x = f(o), i = inter(jan, x) / Math.max(1e-6, area(x)); if (i > pa) { pa = i; pior = x; } }
    if (!pior || pa < 0.06) break;
    const dx = cx0 - (pior[0] + pior[2]) / 2, dy = cy0 - (pior[1] + pior[3]) / 2, folga = 0.02;
    if (Math.abs(dy) >= Math.abs(dx)) cy += Math.sign(dy) * folga; else cx += Math.sign(dx) * folga;
    const cabe = () => { const q = 0.5 / z; return c[0] >= cx - q - 0.04 * w && c[2] <= cx + q + 0.04 * w && c[1] >= cy - q - 0.04 * h && c[3] <= cy + q + 0.04 * h; };
    if (!cabe()) { cx = cx0; cy = cy0; }
    if (z < zMax) z = Math.min(zMax, z * 1.05);
    prende();
  }
  return { z: +z.toFixed(3), cx: +cx.toFixed(4), cy: +cy.toFixed(4) };
}
