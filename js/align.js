// Alinhamento dos blocos do roteiro com as palavras transcritas (Whisper) + calibração CapCut + SRT.
// Diferença pro programa Python: alinhamento global (Needleman-Wunsch) entre o roteiro inteiro e a
// transcrição, em vez de procurar âncoras uma a uma — não "pula" bloco nem arrasta erro adiante.
import { matchTokens } from './text.js?v=103';

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}
export function similarity(a, b) {
  if (!a || !b) return 0;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

// words: [{word, start, end}] vindas da transcrição
// blocks: ['texto do bloco', ...]
// devolve [{text, start, end, wordStarts:[...], words:[{w,start,end,matched}]}] com tempos crus (sem calibração)
export function alignBlocks(blocks, words, audioDur) {
  // subtokens do roteiro
  const S = []; // {t, wi, bi, len}
  const scriptWords = [];
  blocks.forEach((b, bi) => {
    b.split(/\s+/).filter(Boolean).forEach(w => {
      const wi = scriptWords.length;
      scriptWords.push({ w, bi });
      const sub = matchTokens(w);
      if (!sub.length) S.push({ t: '', wi, bi, len: 1 });
      sub.forEach(t => S.push({ t, wi, bi, len: Math.max(1, t.length) }));
    });
  });
  // subtokens da transcrição, com tempo repartido por letras
  const A = [];
  for (const w of words) {
    const sub = matchTokens(w.word);
    if (!sub.length) continue;
    const tot = sub.reduce((s, t) => s + t.length, 0) || 1;
    let t0 = w.start;
    const dur = Math.max(0.02, w.end - w.start);
    for (const t of sub) { const d = dur * t.length / tot; A.push({ t, start: t0, end: t0 + d }); t0 += d; }
  }
  const n = S.length, m = A.length;
  const match = new Array(n).fill(-1);
  if (m && n) {
    const GAP = -0.7;
    const score = (i, j) => {
      const a = S[i].t, b = A[j].t;
      if (!a) return -0.2;
      if (a === b) return 2;
      const s = similarity(a, b);
      if (s >= 0.8) return 1.6;
      if (s >= 0.6) return 0.8;
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4)))) return 0.5;
      return -1;
    };
    const W = m + 1;
    const D = new Float32Array((n + 1) * W);
    const P = new Uint8Array((n + 1) * W);
    for (let i = 1; i <= n; i++) { D[i * W] = i * GAP; P[i * W] = 2; }
    for (let j = 1; j <= m; j++) { D[j] = j * GAP; P[j] = 3; }
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        let best = D[(i - 1) * W + j - 1] + score(i - 1, j - 1), bp = 1;
        const up = D[(i - 1) * W + j] + GAP; if (up > best) { best = up; bp = 2; }
        const lf = D[i * W + j - 1] + GAP; if (lf > best) { best = lf; bp = 3; }
        D[i * W + j] = best; P[i * W + j] = bp;
      }
    }
    let i = n, j = m;
    while (i > 0 || j > 0) {
      const bp = P[i * W + j];
      if (bp === 1) { if (score(i - 1, j - 1) > 0) match[i - 1] = j - 1; i--; j--; }
      else if (bp === 2) i--;
      else j--;
    }
  }
  // tempos por subtoken (interpolando os sem par)
  const st = new Array(n).fill(null), en = new Array(n).fill(null);
  for (let i = 0; i < n; i++) if (match[i] >= 0) { st[i] = A[match[i]].start; en[i] = A[match[i]].end; }
  const firstSpeech = m ? A[0].start : 0;
  const lastSpeech = m ? A[m - 1].end : audioDur;
  let i = 0;
  while (i < n) {
    if (st[i] !== null) { i++; continue; }
    let j = i; while (j < n && st[j] === null) j++;
    const t0 = i > 0 ? en[i - 1] : Math.min(firstSpeech, j < n ? st[j] : firstSpeech);
    const t1 = j < n ? st[j] : Math.max(t0, lastSpeech);
    const tot = S.slice(i, j).reduce((s, x) => s + x.len, 0) || 1;
    let t = t0;
    for (let k = i; k < j; k++) { const d = (t1 - t0) * S[k].len / tot; st[k] = t; en[k] = t + d; t += d; }
    i = j;
  }
  // palavras do roteiro
  const ws = scriptWords.map(() => ({ start: null, end: null, matched: false }));
  S.forEach((s, k) => {
    const x = ws[s.wi];
    if (x.start === null || st[k] < x.start) x.start = st[k];
    if (x.end === null || en[k] > x.end) x.end = en[k];
    if (match[k] >= 0) x.matched = true;
  });
  const out = blocks.map(text => ({ text, start: null, end: null, words: [] }));
  scriptWords.forEach((sw, k) => {
    const b = out[sw.bi];
    b.words.push({ w: sw.w, start: ws[k].start, end: ws[k].end, matched: ws[k].matched });
  });
  for (const b of out) {
    if (!b.words.length) continue;
    b.start = b.words[0].start; b.end = b.words[b.words.length - 1].end;
    b.matchedFrac = b.words.filter(w => w.matched).length / b.words.length;
  }
  // monotonicidade
  for (let k = 1; k < out.length; k++) if (out[k].start < out[k - 1].start) out[k].start = out[k - 1].start;
  const matchedCount = match.filter(x => x >= 0).length;
  return { blocks: out, cobertura: n ? matchedCount / n : 0 };
}

const q = (t, ms = 10) => Math.round(t * 1000 / ms) * ms / 1000;

// Mesma calibração do programa Python (calibrar_srt_para_capcut + colar_blocos), parâmetros iguais.
export function calibrateCapcut(blocks, audioDur, o = {}) {
  const adv = (o.advanceMs ?? -40) / 1000, pre = (o.prerollMs ?? 40) / 1000, post = (o.postrollMs ?? 25) / 1000;
  const minDur = (o.minDurMs ?? 190) / 1000, quant = o.quantizeMs ?? 10, joinGap = (o.joinGapMs ?? 0) / 1000;
  const perAdv = d => d <= 0.6 ? adv + 0.02 : (d >= 2.0 ? Math.max(0, adv - 0.015) : adv);
  let adj = blocks.map(b => {
    const d = Math.max(0, b.end - b.start), a = perAdv(d);
    const s = Math.max(0, b.start - a - pre);
    let e = b.end - a + post; if (e < s + minDur) e = s + minDur;
    return { ...b, start: s, end: e };
  });
  for (let i = 1; i < adj.length; i++) {
    if (adj[i].start < adj[i - 1].end - 1e9) adj[i].start = adj[i - 1].end; // (min_gap 0: colado depois)
    if (adj[i].start < adj[i - 1].start) adj[i].start = adj[i - 1].start;
  }
  adj = adj.map(b => ({ ...b, start: q(b.start, quant), end: q(b.end, quant) }));
  // colar: fim de cada bloco = início do próximo
  for (let i = 0; i < adj.length; i++) adj[i].end = i < adj.length - 1 ? Math.max(adj[i].start, adj[i + 1].start - joinGap) : audioDur;
  if (adj.length) adj[0].start = 0;
  for (let i = 1; i < adj.length; i++) adj[i].start = adj[i - 1].end;
  adj = adj.map(b => ({ ...b, start: q(b.start, quant), end: q(b.end, quant) }));
  if (adj.length) adj[adj.length - 1].end = audioDur;
  // tempo mínimo de leitura: um bloco curto demais empurra o início do próximo (se ele tiver folga)
  // ou puxa o próprio início para dentro do bloco anterior (se ele tiver folga)
  const minShow = (o.minShowMs ?? 200) / 1000;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < adj.length - 1; i++) {
      const d = adj[i].end - adj[i].start; if (d >= minShow) continue;
      const need = minShow - d, slackN = (adj[i + 1].end - adj[i + 1].start) - minShow;
      if (slackN > 0) { const m = Math.min(need, slackN); adj[i].end = q(adj[i].end + m); adj[i + 1].start = adj[i].end; }
    }
    for (let i = adj.length - 1; i > 0; i--) {
      const d = adj[i].end - adj[i].start; if (d >= minShow) continue;
      const need = minShow - d, slackP = (adj[i - 1].end - adj[i - 1].start) - minShow;
      if (slackP > 0) { const m = Math.min(need, slackP); adj[i].start = q(adj[i].start - m); adj[i - 1].end = adj[i].start; }
    }
  }
  for (let i = 0; i < adj.length - 1; i++) if (adj[i].end - adj[i].start < 0.05) { adj[i].end = q(adj[i].start + 0.05); adj[i + 1].start = adj[i].end; }
  return adj;
}

export function validateCoverage(blocks, audioDur) {
  const issues = [];
  if (!blocks.length) return ['Nenhum bloco.'];
  if (Math.abs(blocks[0].start) > 1e-3) issues.push('O primeiro bloco não começa em 0.');
  if (Math.abs(blocks[blocks.length - 1].end - audioDur) > 2e-3) issues.push('O último bloco não termina no fim do áudio.');
  for (let i = 0; i < blocks.length - 1; i++) {
    if (Math.abs(blocks[i].end - blocks[i + 1].start) > 1e-3) issues.push(`Buraco/sobreposição entre os blocos ${i + 1} e ${i + 2}.`);
    if (blocks[i].end - blocks[i].start <= 0) issues.push(`Bloco ${i + 1} sem duração.`);
  }
  return issues;
}

export function fmtSrtTime(t) {
  t = Math.max(0, t);
  let ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000); ms -= h * 3600000;
  const m = Math.floor(ms / 60000); ms -= m * 60000;
  const s = Math.floor(ms / 1000); ms -= s * 1000;
  const p = (x, n) => String(x).padStart(n, '0');
  return `${p(h, 2)}:${p(m, 2)}:${p(s, 2)},${p(ms, 3)}`;
}
export function toSrt(blocks) {
  return blocks.map((b, i) => `${i + 1}\n${fmtSrtTime(b.start)} --> ${fmtSrtTime(b.end)}\n${b.text.trim()}\n`).join('\n');
}
export function parseSrt(text) {
  const out = [];
  const parts = (text || '').replace(/\r/g, '').split(/\n\s*\n/);
  const tt = s => { const m = s.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0').slice(0, 3)) / 1000 : NaN; };
  for (const p of parts) {
    const lines = p.split('\n').filter(l => l.trim() !== '');
    const k = lines.findIndex(l => l.includes('-->'));
    if (k < 0) continue;
    const [a, b] = lines[k].split('-->');
    const text = lines.slice(k + 1).join(' ').trim();
    const s = tt(a), e = tt(b);
    if (isFinite(s) && isFinite(e) && text) out.push({ text, start: s, end: e });
  }
  return out;
}
