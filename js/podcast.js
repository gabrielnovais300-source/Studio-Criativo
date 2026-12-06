// Montagem da narração em estilo podcast, a partir de takes separados (ex.: um arquivo do ElevenLabs por frase).
// Sem nada de interface aqui: só o processamento do áudio, em Float32 a 48 kHz, mono por dentro.
//
//  1. análise de cada take: onde a fala começa e termina (envelope de 5 ms, limiar adaptado ao próprio take,
//     bordas estendidas até a consoante/cauda mais fraca) e onde estão as pausas internas;
//  2. pausas internas longas encurtadas para um respiro curto, emendadas com crossfade de potência igual
//     (guarda o mapa de tempo para as palavras da transcrição continuarem certas);
//  3. volume igualado entre os takes (loudness da fala, ITU-R BS.1770);
//  4. atropelamento preciso: o take seguinte começa a FALAR exatamente N ms antes de a fala do anterior
//     terminar (ou N ms depois, se for respiro) — medido fala com fala, não pela borda do arquivo;
//  5. mixagem com fades de potência igual nas bordas, loudness final em LUFS e limitador de pico verdadeiro
//     (−1 dBTP), para não estourar onde duas vozes se encostam.

export const SR = 48000;

export const PADRAO = {
  atropelo: 0.06,      // s: a fala seguinte começa 60 ms antes da anterior terminar (negativo = respiro)
  lead: 0.05,          // s de silêncio antes da primeira palavra
  cauda: 0.18,         // s depois da última palavra
  pre: 0.025,          // s de áudio antes do início da fala de cada take (pega o ataque da consoante)
  post: 0.07,          // s depois do fim da fala (deixa a cauda natural da última sílaba)
  encurtar: true,      // encurta pausas longas dentro do take
  pausaMin: 0.2,       // s: pausa interna maior que isto é encurtada…
  pausaManter: 0.085,  // s: …para este respiro
  xfade: 0.012,        // s: crossfade das emendas internas
  nivelar: true,       // iguala o volume da fala entre os takes
  passaAlta: true,     // tira ronco abaixo de 70 Hz
  lufs: -14,           // loudness final (estéreo); null = não mexe no volume
  teto: -1,            // dBTP do limitador
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (arr, p) => { const a = Array.from(arr).sort((x, y) => x - y); return a.length ? a[clamp(Math.floor(p * (a.length - 1)), 0, a.length - 1)] : -120; };

// ---------- filtros ----------
function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o;
  }
  return y;
}
// passa-alta Butterworth de 2ª ordem (receita RBJ), tira o DC e o ronco sem mexer na voz
export function passaAlta(x, sr = SR, fc = 70) {
  const w = 2 * Math.PI * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
  return biquad(x, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0);
}
// ponderação K da BS.1770 (coeficientes oficiais para 48 kHz)
function pesoK(x) {
  const s = biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
  return biquad(s, 1, -2, 1, -1.99004745483398, 0.99007225036621);
}

// ---------- loudness (ITU-R BS.1770-4, blocos de 400 ms com 75% de sobreposição, portas −70 LUFS e −10 LU) ----------
// dualMono: a voz vai igual nos dois canais do vídeo, então mede como estéreo (+3,01 dB em relação ao mono)
export function loudness(x, { dualMono = true } = {}) {
  const y = pesoK(x), N = Math.round(0.4 * SR), H = Math.round(0.1 * SR);
  const P = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) P[i + 1] = P[i] + y[i] * y[i];
  const z = [];
  if (y.length < N) { if (y.length) z.push(P[y.length] / y.length); }
  else for (let s = 0; s + N <= y.length; s += H) z.push((P[s + N] - P[s]) / N);
  const ch = dualMono ? 2 : 1, L = v => -0.691 + 10 * Math.log10(ch * v + 1e-20);
  const abs = z.filter(v => L(v) > -70); if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const g = abs.filter(v => L(v) > rel); if (!g.length) return -Infinity;
  return L(g.reduce((a, b) => a + b, 0) / g.length);
}

// pico verdadeiro aproximado: amostras + 3 pontos interpolados (Catmull-Rom) entre cada par (≈ sobreamostragem 4×)
function envPicoVerdadeiro(x) {
  const n = x.length, e = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p0 = x[Math.max(0, i - 1)], p1 = x[i], p2 = x[Math.min(n - 1, i + 1)], p3 = x[Math.min(n - 1, i + 2)];
    let m = Math.abs(p1);
    // entre amostras só passa do pico quando já está perto do topo: calcula a interpolação só aí
    if (Math.max(m, Math.abs(p2)) > 0.45) for (const t of [0.25, 0.5, 0.75]) {
      const t2 = t * t, t3 = t2 * t;
      const v = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      const a = Math.abs(v); if (a > m) m = a;
    }
    e[i] = m;
  }
  return e;
}
export function picoVerdadeiroDb(x) { let m = 0; const e = envPicoVerdadeiro(x); for (let i = 0; i < e.length; i++) if (e[i] > m) m = e[i]; return 20 * Math.log10(m + 1e-12); }

// limitador com antecipação: o ganho começa a baixar 2 ms antes do pico (rampa linear, sem estalo) e volta em ~80 ms
export function limitar(x, tetoDb = -1, { antecipaMs = 2, soltaMs = 80 } = {}) {
  const n = x.length, c = Math.pow(10, tetoDb / 20), L = Math.max(1, Math.round(antecipaMs * SR / 1000));
  const env = envPicoVerdadeiro(x);
  let precisa = false; for (let i = 0; i < n; i++) if (env[i] > c) { precisa = true; break; }
  if (!precisa) return { y: x, reducaoDb: 0 };
  const need = new Float32Array(n); for (let i = 0; i < n; i++) need[i] = env[i] > c ? c / env[i] : 1;
  // mínimo à frente (janela de L+1 amostras) com fila monotônica
  const m = new Float32Array(n), q = new Int32Array(n); let h = 0, t = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (t > h && need[q[t - 1]] >= need[i]) t--;
    q[t++] = i;
    while (q[h] > i + L) h++;
    m[i] = need[q[h]];
  }
  // média móvel de L amostras: garante ganho ≤ necessário no pico e ataque em rampa
  const g = new Float32Array(n); let s = 0;
  for (let i = 0; i < n; i++) { s += m[i]; if (i >= L) s -= m[i - L]; g[i] = s / Math.min(i + 1, L); }
  const rel = 1 - Math.exp(-1 / (soltaMs * SR / 1000)); let cur = 1, minG = 1;
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    cur = g[i] < cur ? g[i] : cur + (g[i] - cur) * rel;
    if (cur > g[i]) cur = g[i];
    if (cur < minG) minG = cur;
    let v = x[i] * cur; if (v > c) v = c; else if (v < -c) v = -c;
    y[i] = v;
  }
  return { y, reducaoDb: 20 * Math.log10(minG) };
}

// ---------- análise da fala de um take ----------
// Envelope a cada 5 ms (janela de 10 ms). O limiar se adapta ao chão de ruído e ao pico de CADA take:
// "fala certa" > hi; a borda da fala se estende enquanto estiver acima de lo (pega "s", "f" e caudas).
export function analisar(x) {
  const hop = Math.round(SR * 0.005), win = hop * 2;
  const n = Math.max(0, Math.floor((x.length - win) / hop) + 1);
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0; const o = i * hop;
    for (let k = 0; k < win; k++) { const v = x[o + k]; s += v * v; }
    db[i] = 10 * Math.log10(s / win + 1e-12);
  }
  const chao = pct(db, 0.08), topo = pct(db, 0.985);
  const hi = Math.max(chao + 0.42 * (topo - chao), topo - 34);
  const lo = Math.max(chao + 7, topo - 46);
  const T = i => (i * hop + win / 2) / SR;
  // trechos acima de hi, unindo buracos de até 70 ms (dentro de palavra)
  let regs = []; let st = -1, last = -1;
  for (let i = 0; i < n; i++) {
    if (db[i] > hi) { if (st < 0) st = i; else if (i - last > 14) { regs.push([st, last]); st = i; } last = i; }
  }
  if (st >= 0) regs.push([st, last]);
  // tira estalos isolados (< 30 ms e fracos)
  regs = regs.filter(([a, b]) => b - a >= 6 || Math.max(...db.subarray(a, b + 1)) > hi + 10);
  // estende as bordas enquanto a energia estiver acima de lo (máx. 120 ms antes, 260 ms depois)
  const ext = regs.map(([a, b], k) => {
    const lim0 = k ? regs[k - 1][1] + 1 : 0, lim1 = k < regs.length - 1 ? regs[k + 1][0] - 1 : n - 1;
    // a borda acompanha o som enquanto ele CAI para fora da fala (cauda da sílaba, ataque da consoante). Se voltar a
    // subir é respiração ou ruído: não é fala, e contar isso deixava uma pausa inteira entre os takes.
    let a2 = a, pa = db[a]; while (a2 - 1 >= lim0 && a - (a2 - 1) <= 24 && db[a2 - 1] > lo && db[a2 - 1] <= pa + 2) { a2--; pa = Math.min(pa, db[a2]); }
    let b2 = b, pb = db[b]; while (b2 + 1 <= lim1 && (b2 + 1) - b <= 52 && db[b2 + 1] > lo && db[b2 + 1] <= pb + 2) { b2++; pb = Math.min(pb, db[b2]); }
    return [T(a2) - hop / SR, T(b2) + hop / SR];
  });
  const dur = x.length / SR;
  const falas = [];
  for (const [a, b] of ext) { const r = [clamp(a, 0, dur), clamp(b, 0, dur)]; if (falas.length && r[0] - falas[falas.length - 1][1] < 0.03) falas[falas.length - 1][1] = r[1]; else falas.push(r); }
  const vs = falas.length ? falas[0][0] : 0, ve = falas.length ? falas[falas.length - 1][1] : dur;
  return { falas, vs, ve, chao, topo, hi, lo, dur };
}

// ---------- um áudio só, comprido: separa nas pausas ----------
// Pausa = 30 dB ou mais abaixo da voz por pausaMin ou mais (silêncio ou respiração). Cada parte vai do meio de uma
// pausa ao meio da seguinte; parte curta demais gruda na vizinha. Devolve [[amostraInicial, amostraFinal], …]
// (uma parte só = não havia pausa para separar).
export function dividirNasPausas(x, { pausaMin = 0.15, parteMin = 0.45 } = {}) {
  const H = Math.round(SR * 0.005), n = Math.floor(x.length / H); if (n < 40) return [[0, x.length]];
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = i * H, f = k + H; k < f; k++) e += x[k] * x[k]; db[i] = 10 * Math.log10(e / H + 1e-12); }
  const voz = pct(db, 0.95) - 30, minF = Math.round(pausaMin / 0.005);
  let i0 = 0; while (i0 < n && db[i0] <= voz) i0++; let i1 = n - 1; while (i1 > i0 && db[i1] <= voz) i1--;
  const cortes = [];
  for (let i = i0; i <= i1; i++) { if (db[i] > voz) continue; let j = i; while (j <= i1 && db[j] <= voz) j++; if (j - i >= minF) cortes.push(Math.round((i + j) / 2) * H); i = j; }
  const partes = []; let a = 0;
  for (const c of cortes) { if ((c - a) / SR >= parteMin) { partes.push([a, c]); a = c; } }
  if (partes.length && (x.length - a) / SR < parteMin) partes[partes.length - 1][1] = x.length; else partes.push([a, x.length]);
  return partes;
}

// ---------- pausas internas: corta o meio da pausa longa e emenda com crossfade de potência igual ----------
// Devolve o áudio novo e o mapa [inicioOriginal, fimOriginal, inicioNovo] de cada pedaço mantido.
export function encurtarPausas(x, an, { pausaMin = 0.2, pausaManter = 0.085, xfade = 0.012 } = {}) {
  const F = Math.max(2, Math.round(xfade * SR));
  const cortes = []; // [c1, c2]: mantém até c1 e volta a partir de c2 (tempo original)
  for (let k = 1; k < an.falas.length; k++) {
    const p0 = an.falas[k - 1][1], p1 = an.falas[k][0];
    if (p1 - p0 > pausaMin) cortes.push([p0 + pausaManter / 2, p1 - pausaManter / 2]);
  }
  if (!cortes.length) return { y: x, mapa: [[0, x.length / SR, 0]] };
  const pedacos = []; let s = 0;
  for (const [c1, c2] of cortes) { pedacos.push([s, Math.round(c1 * SR) + (F >> 1)]); s = Math.round(c2 * SR) - (F >> 1); }
  pedacos.push([s, x.length]);
  const total = pedacos.reduce((a, [p, q]) => a + (q - p), 0) - F * (pedacos.length - 1);
  const y = new Float32Array(Math.max(1, total)); const mapa = []; let pos = 0;
  pedacos.forEach(([p, q], k) => {
    const seg = x.subarray(p, q);
    if (k === 0) { y.set(seg, 0); mapa.push([p / SR, q / SR, 0]); pos = seg.length; return; }
    const ini = pos - F;
    for (let j = 0; j < F && j < seg.length; j++) {
      const th = (j + 0.5) / F * Math.PI / 2;
      y[ini + j] = y[ini + j] * Math.cos(th) + seg[j] * Math.sin(th);
    }
    if (seg.length > F) y.set(seg.subarray(F), pos);
    mapa.push([p / SR, q / SR, ini / SR]);
    pos = ini + seg.length;
  });
  return { y: y.subarray(0, pos), mapa };
}
// tempo no take original → tempo no take com as pausas encurtadas
export function mapearTempo(mapa, t) {
  for (let k = 0; k < mapa.length; k++) {
    const [a, b, o] = mapa[k];
    if (t < a) return k ? o : 0;                      // caiu num trecho cortado: vai para a emenda
    if (t <= b) return o + (t - a);
  }
  const [a, b, o] = mapa[mapa.length - 1]; return o + (b - a);
}

// ---------- preparo de um take ----------
// Recebe o áudio já em mono 48 kHz; devolve o take pronto para montar (sem mexer no original).
export function prepararTake(orig, cfg = PADRAO) {
  let x = cfg.passaAlta ? passaAlta(orig) : orig;
  const an = analisar(x);
  let y = x, mapa = [[0, x.length / SR, 0]];
  if (cfg.encurtar) ({ y, mapa } = encurtarPausas(x, an, cfg));
  const vs = mapearTempo(mapa, an.vs), ve = mapearTempo(mapa, an.ve);
  const loud = loudness(y.subarray(Math.round(vs * SR), Math.round(ve * SR)), { dualMono: true });
  return { y, mapa, an, vs, ve, loud, dur: y.length / SR };
}

// ---------- posições na linha do tempo ----------
// takes: [{ p (prepararTake), ativo, cortaIni, cortaFim, atropelo (null = global), ganhoDb }]
// cortaIni/cortaFim (s): quanto da fala foi aparado à mão no começo/fim do take.
export function posicionar(takes, cfg = PADRAO) {
  const lay = []; let veAnt = null;
  for (const t of takes) {
    if (!t.ativo) continue;
    const p = t.p, vs = clamp(p.vs + (t.cortaIni || 0), 0, p.dur), ve = clamp(p.ve - (t.cortaFim || 0), vs + 0.05, p.dur);
    const inn = Math.max(0, vs - cfg.pre), out = Math.min(p.dur, ve + cfg.post);
    const at = t.atropelo ?? cfg.atropelo;
    const VS = veAnt === null ? cfg.lead + (vs - inn) : veAnt - at;    // onde a FALA deste take começa
    const pos = VS - (vs - inn);
    lay.push({ t, inn, out, vs, ve, pos, VS, VE: pos + (ve - inn), fim: pos + (out - inn), atropelo: veAnt === null ? null : at });
    veAnt = pos + (ve - inn);
  }
  // nada pode começar antes do zero (atropelo exagerado no começo)
  const desloc = lay.length ? Math.min(0, ...lay.map(l => l.pos)) : 0;
  if (desloc < 0) for (const l of lay) { l.pos -= desloc; l.VS -= desloc; l.VE -= desloc; l.fim -= desloc; }
  const total = lay.length ? Math.max(...lay.map(l => l.fim), lay[lay.length - 1].VE + cfg.cauda) : 0;
  return { lay, total };
}

// ganho de cada take para a fala ficar no mesmo volume (mediana dos takes), limitado a ±9 dB
export function ganhosNivelados(takes, cfg = PADRAO) {
  const ls = takes.filter(t => t.ativo && isFinite(t.p.loud)).map(t => t.p.loud).sort((a, b) => a - b);
  const alvo = ls.length ? ls[ls.length >> 1] : -20;
  // partes de um mesmo arquivo ficam com o volume que já tinham entre si (nivelar parte por parte achataria a fala)
  return takes.map(t => (cfg.nivelar && !t.parteDe && isFinite(t.p.loud) ? clamp(alvo - t.p.loud, -9, 9) : 0) + (t.ganhoDb || 0));
}

// ---------- mixagem ----------
// Soma cada take na posição dele, com fade de entrada (seno) e de saída (cosseno) — potência igual onde as
// vozes se cruzam. Depois: loudness final e limitador de pico verdadeiro.
export function mixar(takes, cfg = PADRAO, { final = true } = {}) {
  const { lay, total } = posicionar(takes, cfg);
  const g = ganhosNivelados(takes, cfg);
  const n = Math.ceil(total * SR) + 1, out = new Float32Array(n);
  for (const l of lay) {
    const y = l.t.p.y, k = takes.indexOf(l.t), lin = Math.pow(10, g[k] / 20);
    const i0 = Math.round(l.inn * SR), i1 = Math.round(l.out * SR), o0 = Math.round(l.pos * SR);
    const fi = Math.max(1, Math.round(Math.min(l.vs - l.inn, 0.015) * SR)), fo = Math.max(1, Math.round(Math.min(l.out - l.ve, 0.05) * SR));
    const len = i1 - i0;
    for (let j = 0; j < len; j++) {
      let w = 1;
      if (j < fi) w = Math.sin((j + 0.5) / fi * Math.PI / 2);
      else if (j >= len - fo) w = Math.cos((j - (len - fo) + 0.5) / fo * Math.PI / 2);
      const o = o0 + j; if (o >= 0 && o < n) out[o] += y[i0 + j] * lin * w;
    }
  }
  let y = out, ganhoFinal = 0, reducaoDb = 0;
  const antes = loudness(out);
  if (final && cfg.lufs !== null && isFinite(antes)) {
    ganhoFinal = clamp(cfg.lufs - antes, -24, 24);
    const k = Math.pow(10, ganhoFinal / 20); y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = out[i] * k;
  }
  if (final) { const r = limitar(y, cfg.teto); y = r.y; reducaoDb = r.reducaoDb; }
  return { y, lay, total, ganhos: g, lufs: final ? loudness(y) : antes, picoDb: picoVerdadeiroDb(y), ganhoFinal, reducaoDb };
}

// palavras de cada take (tempo do arquivo original) → tempo da narração montada
export function palavrasNaLinha(takes, lay) {
  const out = [];
  for (const l of lay) {
    for (const w of l.t.palavras || []) {
      const a = mapearTempo(l.t.p.mapa, w.start), b = mapearTempo(l.t.p.mapa, w.end), mid = (a + b) / 2;
      if (mid < l.inn - 0.02 || mid > l.out + 0.02) continue; // ficou fora do que foi aparado
      out.push({ ...w, start: l.pos + Math.max(l.inn, a) - l.inn, end: l.pos + Math.min(l.out, Math.max(b, a + 0.03)) - l.inn, take: l.t.id });
    }
  }
  out.sort((x, y) => x.start - y.start);
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].start) out[i].start = out[i - 1].start;
  return out;
}

// ---------- ordem pelo roteiro ----------
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const tokens = s => norm(s).split(' ').filter(Boolean);
function parecido(a, b) {
  if (a === b) return 1;
  const la = a.length, lb = b.length; if (!la || !lb) return 0;
  if (Math.abs(la - lb) > Math.max(la, lb) * 0.5) return 0;
  const d = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= lb; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return 1 - d[lb] / Math.max(la, lb);
}
// alinhamento local (Smith-Waterman) das palavras do take contra as do roteiro: onde o take está no texto
export function acharNoRoteiro(tk, rt) {
  const n = tk.length, m = rt.length; if (!n || !m) return null;
  const H = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), S = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  let best = 0, bi = 0, bj = 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = parecido(tk[i - 1], rt[j - 1]), sc = s >= 0.75 ? 2 * s : -1;
    const d = H[i - 1][j - 1] + sc, u = H[i - 1][j] - 1, l = H[i][j - 1] - 1;
    let v = 0, st = j; // st = início no roteiro
    if (d > v) { v = d; st = H[i - 1][j - 1] > 0 ? S[i - 1][j - 1] : j - 1; }
    if (u > v) { v = u; st = S[i - 1][j]; }
    if (l > v) { v = l; st = S[i][j - 1]; }
    H[i][j] = v; S[i][j] = st;
    if (v > best) { best = v; bi = i; bj = j; }
  }
  if (best <= 0) return null;
  return { ini: S[bi][bj], fim: bj, cobertura: Math.min(1, best / (2 * n)) };
}
// ordena os takes pelo roteiro; takes que cobrem o mesmo trecho → fica o mais novo (regravação) e o outro sai
export function ordenarPeloRoteiro(takes, roteiro) {
  const rt = tokens(roteiro); const info = new Map();
  for (const t of takes) { const tk = tokens(t.texto); const r = tk.length ? acharNoRoteiro(tk, rt) : null; info.set(t, r && r.cobertura >= 0.35 ? r : null); }
  // take que o Whisper entendeu mal (ex.: "Charles Selho" por "shorts Celi"): procura só nos trechos do roteiro que
  // nenhum outro take cobriu, aceitando semelhança bem menor; se sobrar um trecho só, ele é desse take
  const lacunas = () => {
    const cob = new Uint8Array(rt.length);
    for (const t of takes) { const r = info.get(t); if (r && t.ativo !== false) for (let k = r.ini; k < r.fim; k++) cob[k] = 1; }
    const out = []; let a0 = -1;
    for (let k = 0; k <= rt.length; k++) { if (k < rt.length && !cob[k]) { if (a0 < 0) a0 = k; } else if (a0 >= 0) { if (k - a0 >= 2) out.push([a0, k]); a0 = -1; } }
    return out;
  };
  for (const t of takes.filter(x => !info.get(x))) {
    const tk = tokens(t.texto); if (!tk.length) continue;
    const gs = lacunas(); let best = null;
    for (const [a, b] of gs) {
      const r = acharNoRoteiro(tk, rt.slice(a, b));
      const nota = r ? r.cobertura : 0, cand = { ini: a + (r ? r.ini : 0), fim: a + (r ? r.fim : b - a), cobertura: nota, aproximado: true };
      if (!best || nota > best.cobertura) best = cand;
    }
    if (best && (best.cobertura >= 0.15 || gs.length === 1)) info.set(t, best);
  }
  const achados = takes.filter(t => info.get(t)), fora = takes.filter(t => !info.get(t));
  achados.sort((a, b) => info.get(a).ini - info.get(b).ini || info.get(a).fim - info.get(b).fim);
  const repetidos = [];
  for (let i = 0; i < achados.length; i++) for (let j = i + 1; j < achados.length; j++) {
    const A = info.get(achados[i]), B = info.get(achados[j]);
    const inter = Math.min(A.fim, B.fim) - Math.max(A.ini, B.ini), menor = Math.min(A.fim - A.ini, B.fim - B.ini);
    if (menor > 0 && inter / menor > 0.6) {
      const [velho, novo] = (achados[i].ordemArquivo < achados[j].ordemArquivo) ? [achados[i], achados[j]] : [achados[j], achados[i]];
      if (velho.ativo && novo.ativo) { velho.ativo = false; velho.repetidoDe = novo.id; repetidos.push(velho); }
    }
  }
  for (const t of takes) t.noRoteiro = info.get(t);
  return { ordem: [...achados, ...fora], repetidos, fora };
}

// ---------- WAV ----------
// 24 bits estéreo (a voz igual nos dois canais) — qualidade de estúdio; ou 16 bits com dither triangular
export function wav(x, { bits = 24, estereo = true } = {}) {
  const ch = estereo ? 2 : 1, bps = bits / 8, n = x.length, dataLen = n * ch * bps;
  const buf = new ArrayBuffer(44 + dataLen), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, SR, true);
  v.setUint32(28, SR * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true); w(36, 'data'); v.setUint32(40, dataLen, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    let s = clamp(x[i], -1, 1);
    if (bits === 16) {
      const d = (Math.random() - Math.random()) / 32768; // dither TPDF de 1 LSB
      const q = clamp(Math.round((s + d) * 32767), -32768, 32767);
      for (let c = 0; c < ch; c++) { v.setInt16(o, q, true); o += 2; }
    } else {
      const q = clamp(Math.round(s * 8388607), -8388608, 8388607);
      for (let c = 0; c < ch; c++) { v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255); o += 3; }
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}
