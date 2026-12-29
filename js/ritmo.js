// Ritmo da fala igual ao dos criativos de referência (v102).
// Medido nos 10 vídeos de referência: 5,8 a 7,1 sílabas por segundo e 50 a 100 ms entre uma frase e outra.
// Com a transcrição pronta (sabe-se quantas sílabas há e onde cada frase acaba), a narração:
//  1. perde o silêncio que sobra: entre frases quase tudo; dentro da frase só o que passa de uma travadinha normal. Som de voz nunca sai;
//  2. acelera até o ritmo das referências sem mudar o tom. A vogal arrastada e o silêncio encolhem mais, a consoante quase não muda:
//     é assim que uma pessoa fala rápido, e por isso não soa "acelerado".
import { medirSom } from './audio.js?v=103';

export const RITMO = { alvo: 6.8, maxVel: 1.45, frase: 8, frasePlosiva: 35, longa: 30, dentro: 60 };

// ---------- quantas sílabas a pessoa fala ----------
const UNI = [1, 1, 2, 1, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 3, 2, 4, 4, 3, 4]; // zero…dezenove (como se fala)
const DEZ = [0, 0, 2, 2, 4, 4, 3, 3, 3, 3], CEM = [0, 2, 3, 3, 4, 4, 4, 4, 4, 4];
function silNumero(n) {
  if (n < 20) return UNI[n] || 1; if (n < 100) return DEZ[n / 10 | 0] + (n % 10 ? UNI[n % 10] : 0); // "e" emenda na vogal
  if (n === 100) return 1; if (n < 1000) return CEM[n / 100 | 0] + (n % 100 ? 1 + silNumero(n % 100) : 0);
  if (n < 1e6) return (n >= 2000 ? silNumero(n / 1000 | 0) : 0) + 1 + (n % 1000 ? 1 + silNumero(n % 1000) : 0); return 6;
}
export function silabas(palavra) {
  const w = String(palavra).toLowerCase(); let s = 0;
  for (const n of w.match(/\d+/g) || []) s += silNumero(+n);
  if (/\d,\d/.test(w) || /^,\d/.test(w.trim())) s += 1; if (/\$/.test(w)) s += 2; if (/%/.test(w)) s += 3;
  for (const t of w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[qg]u(?=[aeio])/g, 'k').match(/[a-z]+/g) || []) {
    if (t === 'r' && /\$/.test(w)) continue;
    s += Math.max(1, (t.replace(/(ao|oe|ai|ei|oi|ui|au|eu|ou|iu)/g, 'a').replace(/i(?=[ao]$|[ao]s$)/, '').match(/[aeiouy]/g) || []).length);
  }
  return s;
}
export const contarSilabas = (words) => words.reduce((s, w) => s + silabas(w.word ?? w.w), 0);

// Quando a transcrição pula um pedaço da fala, a conta por áudio inteiro fica baixa e a voz sairia rápida demais.
// O ritmo do meio (mediana de 8 em 8 palavras) não cai com isso: se ele passa muito da média, é ele que vale.
export function silabasFaladas(words, dur) {
  const n = words.map(w => silabas(w.word ?? w.w)), sil = n.reduce((s, v) => s + v, 0), v = [];
  for (let i = 0; i + 8 <= words.length; i++) { const t = (i + 8 < words.length ? words[i + 8].start : dur) - words[i].start; if (t > 0.3) { let s = 0; for (let k = 0; k < 8; k++) s += n[i + k]; v.push(s / t); } }
  v.sort((x, y) => x - y); const meio = v.length > 12 ? v[v.length >> 1] * dur : 0; return meio > sil * 1.06 ? meio : sil;
}

// ---------- silêncios ----------
const nomeDe = (w) => String(w.word ?? w.w).trim();
function acharSilencios(M, words, R) {
  const { db, per, agudo, topo, n } = M, r = (i) => db[i] - topo, ag = (i) => agudo ? agudo[i] : 0, cortes = [];
  const fim = []; for (let k = 0; k + 1 < words.length; k++) if (/[.,!?:;…]$/.test(nomeDe(words[k])) && !/^[,.%$\d]/.test(nomeDe(words[k + 1]))) fim.push({ t: (words[k].end + words[k + 1].start) * 50, prox: nomeDe(words[k + 1]) });
  let i = 0, ult = 0; while (i < n && r(i) <= -16) i++; // o silêncio do começo já saiu antes
  while (i < n) {
    if (r(i) > -16) { i++; continue; }
    let a = i, b = i; while (b < n && r(b) <= -16) b++; i = b + 1; if (b >= n) break;
    const f = fim.find(q => q.t > a - 16 && q.t < b + 16), L0 = b - a;
    if (f) { while (a > ult + 2 && r(a - 1) <= -13) a--; while (b < n - 1 && r(b) <= -13 && per[b] < 0.5) b++; }
    // o "s" que fecha a palavra e o "s", "f", "v", "m" que abre a seguinte são fala, mesmo baixinhos
    let k = 0; while (a < b && k < 8 && ag(a) >= 0.25 && r(a) > -34) { a++; k++; }
    k = 0; while (b > a && k < 14 && ag(b - 1) >= 0.2 && r(b - 1) > -36) { b--; k++; }
    k = 0; while (b > a && k < 6 && per[b - 1] >= 0.5 && r(b - 1) > -28) { b--; k++; }
    k = 0; while (a < b && k < 3 && per[a] >= 0.5 && r(a) > -26) { a++; k++; }
    const L = (b - a) * 10, plos = f && /^[ptkcqbdg]/i.test(f.prox);
    const fica = f ? (plos ? R.frasePlosiva : R.frase) : L0 >= 17 ? R.longa : R.dentro;
    if (L - fica >= 20) { cortes.push({ a, b, fica, frase: !!f || L0 >= 17 }); ult = b; } i = Math.max(i, b + 1);
  }
  return cortes;
}

// ---------- aceleração que respeita a fala ----------
// peso de cada quadro de 10 ms: quanto ele encolhe quando a fala acelera
export function pesosDaFala(db, per, agudo, topo) {
  const n = db.length, w = new Float32Array(n); let firme = 0;
  for (let i = 0; i < n; i++) {
    const r = db[i] - topo, d = (db[Math.min(n - 1, i + 2)] - db[Math.max(0, i - 2)]), g = agudo ? agudo[i] : 0;
    if (r <= -18) { w[i] = 1.4; firme = 0; }
    else if (d >= 7) { w[i] = 0.35; firme = 0; } // a consoante estoura aqui: quase não mexe
    else if (per[i] >= 0.6 && Math.abs(d) < 5 && r > -14) { firme++; w[i] = firme > 14 ? 1.9 : 1.15; } // vogal; a arrastada encolhe mais
    else { w[i] = g >= 0.25 ? 0.95 : 0.75; firme = Math.max(0, firme - 2); }
  }
  const s = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let k = -3; k <= 3; k++) if (i + k >= 0 && i + k < n) { const p = 4 - Math.abs(k); a += w[i + k] * p; c += p; } s[i] = a / c; }
  return s;
}
// velocidade de cada quadro para o total dar `vel`
export function curvaDeVelocidade(pesos, vel, teto = 2.1) {
  const n = pesos.length, alvo = n / vel, soma = (g) => { let s = 0; for (let i = 0; i < n; i++) s += 1 / Math.min(teto, 1 + g * pesos[i]); return s; };
  let lo = 0, hi = 6; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (soma(m) > alvo) lo = m; else hi = m; }
  return Float32Array.from(pesos, p => Math.min(teto, 1 + hi * p));
}
// WSOLA com velocidade variável: junta pedaços de 32 ms sempre no ponto em que a onda casa, então o tom e o timbre ficam
export function acelerar(x, sr, curva, H) {
  const N = Math.round(sr * 0.032) & ~1, Hs = N / 2, tol = Math.round(sr * 0.009), passo = Math.max(1, Math.round(sr / 9600)), nq = curva.length;
  const tempo = new Float64Array(nq + 1); for (let i = 0; i < nq; i++) tempo[i + 1] = tempo[i] + H / curva[i]; // tempo de saída de cada quadro
  const total = Math.ceil(tempo[nq]), y = new Float32Array(total + N), norma = new Float32Array(total + N);
  const jan = new Float32Array(N); for (let i = 0; i < N; i++) jan[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / N);
  let q = 0, ant = 0; const casa = (p, t, d) => { let c = 0, e = 1e-9; for (let i = 0; i < Hs; i += d) { c += x[p + i] * x[t + i]; e += x[p + i] * x[p + i]; } return c / Math.sqrt(e); };
  for (let o = 0; o < total; o += Hs) {
    while (q < nq - 1 && tempo[q + 1] <= o) q++;
    const nominal = Math.round((q + Math.min(1, (o - tempo[q]) / (tempo[q + 1] - tempo[q]))) * H); let p = Math.max(0, Math.min(x.length - N, nominal));
    if (o > 0 && x.length > 2 * N) {
      const alvo = Math.min(x.length - N, ant + Hs), a = Math.max(0, p - tol), b = Math.min(x.length - N, p + tol); let m = p, mc = -Infinity;
      if (alvo >= a && alvo <= b && Math.abs(alvo - p) < Hs * 0.02) m = alvo; // sem pressa nenhuma: segue o original
      else { for (let t = a; t <= b; t += passo) { const c = casa(t, alvo, passo); if (c > mc) { mc = c; m = t; } } const c0 = m; mc = -Infinity; for (let t = Math.max(a, c0 - passo); t <= Math.min(b, c0 + passo); t++) { const c = casa(t, alvo, 2); if (c > mc) { mc = c; m = t; } } }
      p = m;
    }
    for (let i = 0; i < N && p + i < x.length; i++) { y[o + i] += x[p + i] * jan[i]; norma[o + i] += jan[i]; } ant = p;
  }
  for (let i = 0; i < total; i++) if (norma[i] > 1e-3) y[i] /= norma[i];
  return { samples: y.subarray(0, total), tempo };
}

// ---------- tudo junto ----------
// → { samples, words, vel, antes, depois (sílabas/s), tirado (ms de silêncio), n (silêncios) } ou null se não há o que fazer
export function ritmoDeReferencia(x, sr, words, op = {}) {
  const R = { ...RITMO, ...op }; if (!words || words.length < 4) return null;
  const M = medirSom(x, sr); if (!M) return null; const { H } = M, dur = x.length / sr, sil = silabasFaladas(words, dur);
  const cortes = R.silencio === false ? [] : acharSilencios(M, words, R), pecas = [], juntas = [], idx = []; let de = 0, deQ = 0;
  const emenda = Math.round(sr * 0.006), pares = [[0, 0]]; let perdido = 0;
  for (const c of cortes) { // o meio do silêncio sai; metade do que fica de cada lado
    const lado = Math.round(c.fica * sr / 2000), a = c.a * H + lado, b = c.b * H - lado; if (b - a < sr * 0.015) continue;
    pecas.push(x.subarray(de, a)); juntas.push([a, b]); for (let q = deQ; q < Math.round(a / H); q++) idx.push(q); deQ = Math.round(b / H); de = b;
    pares.push([a, a - perdido]); perdido += b - a; pares.push([b, b - perdido]);
  }
  pecas.push(x.subarray(de)); for (let q = deQ; q < M.n; q++) idx.push(q); pares.push([x.length, x.length - perdido]);
  // junta com uma passagem curtinha dentro do silêncio (sem estalo)
  const y = new Float32Array(x.length - perdido); let o = 0;
  pecas.forEach((p, k) => { y.set(p, o); if (k) for (let i = 0; i < emenda; i++) { const g = i / emenda, s = juntas[k - 1][0] + i; y[o + i] = y[o + i] * g + x[s] * (1 - g); } o += p.length; });
  const m1 = (t) => { let k = 1; while (k < pares.length - 1 && t > pares[k][0]) k++; const [a, A] = pares[k - 1], [b, B] = pares[k]; return b > a ? A + (t - a) * (B - A) / (b - a) : A; };
  // quanto falta para o ritmo das referências
  const dur1 = y.length / sr, vel = R.velocidade ?? Math.max(1, Math.min(R.maxVel, R.alvo / (sil / dur1)));
  let z = y, m2 = (t) => t;
  if (vel > 1.02) {
    const pega = (v) => { const s = new Float32Array(Math.ceil(y.length / H)); for (let i = 0; i < s.length; i++) s[i] = v[idx[Math.min(idx.length - 1, i)]]; return s; };
    const curva = curvaDeVelocidade(pesosDaFala(pega(M.db), pega(M.per), M.agudo ? pega(M.agudo) : null, M.topo), vel), r = acelerar(y, sr, curva, H);
    z = r.samples; m2 = (t) => { const q = Math.max(0, Math.min(curva.length - 1, Math.floor(t / H))); return r.tempo[q] + (t - q * H) / curva[q]; };
  }
  if (!cortes.length && z === y) return null;
  const novo = (t) => Math.max(0, Math.min(z.length, m2(m1(t * sr)))) / sr;
  const ws = words.map(w => { const s = novo(w.start); return { ...w, start: s, end: Math.max(s + 0.03, novo(w.end)) }; });
  return { samples: z, words: ws, vel: +(vel > 1.02 ? vel : 1).toFixed(2), antes: sil / dur, depois: sil / (z.length / sr), tirado: Math.round(perdido / sr * 1000), n: cortes.length, frases: cortes.filter(c => c.frase).length, durAntes: dur, dur: z.length / sr };
}
