// Análise visual NO NAVEGADOR (quando o Claude não está disponível, ex.: site sem chave da Anthropic).
// Para cada take, o quadro do meio (3 recortes: inteiro, miolo e cintura) vira um vetor no modelo SigLIP;
// cada atributo (close no tecido, de costas, várias peças, bolso, cordão, cós, fenda, homem…) recebe uma nota
// que junta a comparação com frases-modelo (zero-shot) e uma sonda linear calibrada em criativos de moda.
// A nota é relativa ao projeto (z): "este take mostra o bolso mais que os outros". O planner usa essa nota
// contínua para dar a cada fala o take que mais mostra o que ela cita.
import { quadroNitido, soltarQuadros } from './video.js?v=101';

const PARTES = new Set(['bolso', 'cordao', 'cos', 'fenda', 'tecido', 'barra']);
const NOME = { amassando: 'amassando/torcendo o tecido', cintura_cos: 'mãos na cintura', detalhe: 'detalhe de perto', acao: 'levantando o joelho', barra: 'barra', close_tecido: 'close no tecido', corpo_inteiro: 'corpo inteiro', meio_corpo: 'meio corpo', costas: 'de costas', lateral: 'de lado',
  segurando_peca: 'segurando a peça', kit_varias: 'várias peças', mao_no_tecido: 'mão na peça', esticando: 'esticando o tecido', calcado: 'pés/calçado na tela',
  bolso: 'bolso', cordao: 'cordão', cos: 'cós', fenda: 'fenda', tecido: 'textura do tecido' };

let cfgP = null;
const config = () => cfgP || (cfgP = fetch(new URL('../data/visao.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('config da análise visual não encontrada'); return r.json(); }));

// v96: sondas calibradas nas 235 cenas dos 10 criativos de referência (bermuda, shorts e calças). Num produto que a
// calibração não viu, "close no tecido" foi de 0,56 para 0,85 (1 = perfeito, 0,5 = chute), "meio corpo" de 0,58 para 0,84,
// "mão no tecido" de 0,77 para 0,90 e "várias peças" de 0,88 para 0,99
let refP = null;
const refCfg = () => refP || (refP = fetch(new URL('../data/visao-ref.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
function matriz(d, dim) {
  const bin = atob(d.q), q = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
  return d.esc.map((e, j) => { const v = new Float32Array(dim); for (let k = 0; k < dim; k++) v[k] = q[j * dim + k] * e; return v; });
}

// v86: vários workers ao mesmo tempo (a página não tem várias "threads" no motor: cada worker usa 1 núcleo, então
// 4 workers ≈ 4× mais rápido num Mac de 8+ núcleos) e, se a página tiver placa de vídeo, o 1º tenta o WebGPU
// (bem mais rápido; aí ele trabalha sozinho). Se a placa falhar, volta para os workers no processador.
let seq = 0; let onProg = () => {};
const POOL = [];  // { W, pend, device }
function novoWorker() {
  const W = new Worker(new URL('./visao-worker.js?v=86', import.meta.url), { type: 'module' });
  const it = { W, pend: new Map(), device: 'wasm' };
  W.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'progress') { onProg(m); return; }
    const p = it.pend.get(m.id); if (!p) return; it.pend.delete(m.id);
    if (m.type === 'error') p.rej(new Error(m.message)); else p.res(m);
  };
  W.onerror = (e) => { for (const p of it.pend.values()) p.rej(new Error(e.message || 'falha na análise visual')); it.pend.clear(); };
  return it;
}
const callEm = (it, msg) => new Promise((res, rej) => { const id = ++seq; it.pend.set(id, { res, rej }); it.W.postMessage({ ...msg, id }); });
const nucleos = () => { try { return navigator.hardwareConcurrency || 2; } catch { return 2; } };
const quantosWasm = () => (self.crossOriginIsolated ? 1 : nucleos() >= 8 ? 4 : nucleos() >= 4 ? 2 : 1);
async function prepararPool(modelo, host) {
  if (POOL.length) return POOL;
  const temGpu = await (async () => { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; } })();
  const um = novoWorker();
  const r = await callEm(um, { cmd: 'load', modelo, host, device: temGpu ? 'webgpu' : 'wasm' });
  um.device = r.device || 'wasm'; POOL.push(um);
  if (um.device !== 'webgpu') { // processador: mais workers (o modelo já está no cache do navegador)
    const mais = []; for (let k = 1; k < quantosWasm(); k++) mais.push(novoWorker());
    await Promise.all(mais.map(it => callEm(it, { cmd: 'load', modelo, host, device: 'wasm' }).then(() => POOL.push(it)).catch(() => it.W.terminate())));
  }
  return POOL;
}
function placaFalhou() { // a placa de vídeo deu erro no meio: troca por workers no processador
  const g = POOL.findIndex(it => it.device === 'webgpu'); if (g < 0) return false;
  try { POOL[g].W.terminate(); } catch {} POOL.splice(g, 1); return true;
}
// v92: terminada a análise, o modelo de visão sai da memória (volta do cache do navegador se precisar de novo)
export function soltarVisao() { for (const it of POOL.splice(0)) { try { it.W.terminate(); } catch {} } }
// compat: quem chamava call() direto usa o 1º worker
const call = (msg) => callEm(POOL[0] || (POOL.push(novoWorker()), POOL[0]), msg);

// A peça do anúncio muda as frases-modelo: "segurando várias calças", "close no bolso da saia"… (o padrão é shorts)
const sa = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const PECAS = { shorts: /\b(shorts?|bermudas?|shortinhos?)\b/g, calca: /\b(calcas?|calcinha jeans|pantalonas?|jogger|wide leg|sarouel)\b/g, saia: /\bsaias?\b/g, vestido: /\bvestidos?\b/g,
  blusa: /\b(blusas?|blusinhas?|croppeds?|regatas?|tops?|body)\b/g, camiseta: /\b(camisetas?|camisas?|polos?|t-?shirts?)\b/g, conjunto: /\b(conjuntos?|conjuntinhos?)\b/g,
  legging: /\b(leggings?|legues?)\b/g, intima: /\b(cuecas?|calcinhas?|sutias?|lingeries?|boxers?)\b/g };
export function pecaDaFala(texto) {
  // a peça anunciada: a citada primeiro, no "kit de N …" ou depois de "esse/essa"; peças do look ("combina com
  // regata, cropped") valem pouco
  const f = sa(texto); const pts = {}; let primeiro = null, pi = Infinity;
  for (const [k, re] of Object.entries(PECAS)) for (const m of f.matchAll(re)) {
    const antes = f.slice(Math.max(0, m.index - 40), m.index);
    let w = 1;
    if (/\b(kit|combo|pack) (de|com) \d+ ?$|\b(\d+|dois|duas|tres|quatro|cinco|seis) (lindos?|lindas?)? ?$|\b(ess[ea]s?|est[ea]s?|noss[ao]s?|nov[ao]s?|o|a|os|as) $/.test(antes)) w += 2;
    if (/\bcombina\w* com\b|\b(com|e|ou) $/.test(antes) && !/\bkit\b/.test(antes)) w -= 0.6;
    pts[k] = (pts[k] || 0) + w;
    if (m.index < pi) { pi = m.index; primeiro = k; }
  }
  if (primeiro) pts[primeiro] += 1.5;
  let best = 'shorts', bv = 0; for (const [k, v] of Object.entries(pts)) if (v > bv) { bv = v; best = k; }
  return best;
}
// BRINDES (relógio, óculos, boné…): frases-modelo em inglês, já transformadas em vetores do mesmo SigLIP. Roda em
// toda análise: se a narração citar um brinde, o take dele já está identificado.
let brP = null;
const brindesCfg = () => brP || (brP = fetch(new URL('../data/brindes.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
function vetores(d) {
  const bin = atob(d.q), q = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
  return d.esc.map((e, j) => { const v = new Float32Array(d.dim); let n = 0; for (let k = 0; k < d.dim; k++) { v[k] = q[j * d.dim + k] * e; n += v[k] * v[k]; } n = Math.sqrt(n) || 1; for (let k = 0; k < d.dim; k++) v[k] /= n; return v; });
}
let pecasP = null;
const pecasCfg = () => pecasP || (pecasP = fetch(new URL('../data/visao-pecas.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
async function promptsDaPeca(C, peca) {
  const P = C.prompts.map(v => Float32Array.from(v));
  if (!peca || peca === 'shorts') return P;
  const V = await pecasCfg(); const d = V && V.pecas[peca]; if (!d) return P;
  const bin = atob(d.q), q = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
  const D = P[0].length;
  V.idx.forEach((pi, j) => { const v = new Float32Array(D); let n = 0; for (let k = 0; k < D; k++) { v[k] = q[j * D + k] * d.esc[j]; n += v[k] * v[k]; } n = Math.sqrt(n) || 1; for (let k = 0; k < D; k++) v[k] /= n; P[pi] = v; });
  return P;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const zs = (xs) => { const n = xs.length || 1; const m = xs.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / n) || 1; return xs.map(x => (x - m) / sd); };

export async function analisarNoNavegador(videos, { publico = 'M', peca = 'shorts', onStep = () => {}, onProgress = () => {}, signal } = {}) {
  const C = await config(), REF = await refCfg();
  const nomesCrop = C.entrada; const crops = nomesCrop.map(k => C.crops[k]);
  onProg = (m) => { if (m.stage === 'modelo') { onStep(`Baixando o modelo de visão (só na 1ª vez)… ${Math.round(100 * (m.frac || 0))}%`); onProgress(0.25 * (m.frac || 0)); } };
  onStep('Preparando a análise visual no navegador…');
  let host = null; try { host = localStorage.getItem('estudio-hf-host'); } catch {}
  await prepararPool(C.modelo, host);
  const lista = videos.flatMap(v => v.shots.map(s => ({ v, s })));
  const emb = new Array(lista.length).fill(null);
  let feitos = 0, prox = 0;
  const umTake = async (it, i) => {
    const call = (msg) => callEm(it, msg);
    const { v, s } = lista[i];
    // v96: quadros nítidos do vídeo no tempo EXATO (20%, 50% e 80% do take). As miniaturas (108×192, uma a cada 0,5 s)
    // eram borradas e, num take curto, podiam ser da cena vizinha
    const dur = s.end - s.start, vetor = async (t, cs = crops) => { const url = await quadroNitido(v, +t.toFixed(3)); if (!url) return null; return (await call({ cmd: 'embed', modelo: C.modelo, host, url, crops: cs })).vecs; };
    const nomear = r => r && Object.fromEntries(nomesCrop.map((k, j) => [k, r[j]]));
    const q3 = []; for (const f of (REF && REF.quadros) || [0.5]) { if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError'); const x = nomear(await vetor(s.start + dur * f)); if (x) q3.push({ t: s.start + dur * f, e: x }); }
    if (!q3.length) return null;
    const meio = q3[q3.length >> 1], e = { ...meio.e, q: q3.map(x => x.e) };
    // 1º quadro (início do take): é onde o kit/pilha de peças costuma aparecer
    if (C.quadroA) { if (dur < 1.6 && q3.length > 1) { e.A = q3[0].e.full; e.Amid = q3[0].e.mid; } else { const ra = await vetor(s.start + 0.15, [C.crops.full, C.crops.mid]); if (ra) { e.A = ra[0]; e.Amid = ra[1]; } } }
    // MOMENTOS: num take longo a imagem muda (a mão só estica o tecido no fim, as peças juntas só aparecem no
    // começo). Um quadro a cada ~1,5 s diz EM QUE SEGUNDO do take cada coisa aparece; até 4,5 s os três já bastam.
    const nM = Math.max(1, Math.min(6, Math.round(dur / 1.5)));
    if (nM <= 3) e.mom = nM === 1 ? [meio] : q3;
    else { e.mom = []; for (let j = 0; j < nM; j++) { if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError'); const t = s.start + dur * (j + 0.5) / nM, x = nomear(await vetor(t)); if (x) e.mom.push({ t, e: x }); } }
    return e;
  };
  // cada worker pega o próximo take da fila
  const quem = () => POOL[0] && POOL[0].device === 'webgpu' ? 'placa de vídeo' : `${POOL.length} núcleo${POOL.length > 1 ? 's' : ''}`;
  const tocar = async (it) => {
    while (prox < lista.length) {
      if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError');
      const i = prox++;
      try { emb[i] = await umTake(it, i); }
      catch (err) {
        if (it.device === 'webgpu' && placaFalhou()) { // placa falhou: refaz este take e segue no processador
          prox = Math.min(prox, i); const novos = [];
          for (let k = 0; k < quantosWasm(); k++) { const w = novoWorker(); novos.push(callEm(w, { cmd: 'load', modelo: C.modelo, host, device: 'wasm' }).then(() => { POOL.push(w); return w; })); }
          const prontos = (await Promise.allSettled(novos)).filter(x => x.status === 'fulfilled').map(x => x.value);
          if (!prontos.length) throw err;
          await Promise.all(prontos.map(tocar)); return;
        }
        throw err;
      }
      feitos++;
      onStep(`Olhando os takes no navegador (${quem()}): ${feitos} de ${lista.length}…`); onProgress(0.25 + 0.75 * feitos / lista.length);
    }
  };
  await Promise.all(POOL.slice().map(tocar));
  try { soltarQuadros(); } catch {}
  const ok = lista.map((x, i) => i).filter(i => emb[i]);
  // v96: o produto é lido da fala SÓ AGORA (a transcrição costuma terminar depois que a análise começa: calça era
  // analisada com as frases de "shorts")
  if (typeof peca === 'function') { onStep('Conferindo o produto pela fala…'); peca = await peca(); }
  const P = await promptsDaPeca(C, peca);
  // nota de cada atributo: frases-modelo (zero-shot) + sonda, as duas em z dentro do projeto
  const Z = {}, homem = {}, kitNoInicio = {}, ZM = {};
  const est = (xs) => { const n = xs.length || 1; const m = xs.reduce((a, b) => a + b, 0) / n; return [m, Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / n) || 1]; };
  for (const [a, cfg] of Object.entries(C.atributos)) {
    const comA = (C.quadroA || []).includes(a);
    const marg = (vs) => { let p = -9, n = -9; for (const v of vs) { for (const k of cfg.pos) p = Math.max(p, dot(v, P[k])); for (const k of cfg.neg) n = Math.max(n, dot(v, P[k])); } return p - n; };
    // 1º quadro do take: o inteiro e, se o atributo olha o miolo, o miolo também (a pilha de peças costuma estar ali)
    const zero = ok.map(i => { const e = emb[i]; const m = marg(cfg.crops.map(c => e[c])); if (!(comA && e.A)) return m; const vA = [e.A]; if (e.Amid && cfg.crops.includes('mid')) vA.push(e.Amid); const mA = marg(vA);
      if (a === 'kit_varias') kitNoInicio[i] = mA > m;       // em que quadro as peças juntas aparecem melhor: no começo do take ou no meio
      return Math.max(m, mA); });
    const son = cfg.sonda ? ok.map(i => { const e = emb[i]; let s = cfg.sonda.b, o = 0; for (const c of nomesCrop) { const v = e[c]; for (let j = 0; j < v.length; j++) s += cfg.sonda.w[o + j] * v[j]; o += v.length; } return s; }) : null;
    if (a === 'homem') { ok.forEach((i, j) => { homem[i] = { sonda: son ? son[j] : 0, zero: zero[j] }; }); continue; }
    const [wz, wp] = cfg.peso || [1, 0];
    const zz = zs(zero), zp = son && wp ? zs(son) : null;
    const bruto = ok.map((i, j) => wz * zz[j] + (zp ? wp * zp[j] : 0));
    const comb = zs(bruto);
    ok.forEach((i, j) => { (Z[i] = Z[i] || {})[a] = +comb[j].toFixed(3); });
    // a mesma nota em cada momento do take, na mesma régua dos takes inteiros (mesma média e desvio)
    const [m0, d0] = est(zero), [mp, dp] = son && wp ? est(son) : [0, 1], [mc, dc] = est(bruto);
    ok.forEach((i) => { const e = emb[i]; if (!e.mom || e.mom.length < 2) return;
      e.mom.forEach((mo, q) => { const x = mo.e; const z0 = (marg(cfg.crops.map(c => x[c])) - m0) / d0;
        let zs1 = 0; if (son && wp) { let sv = cfg.sonda.b, o = 0; for (const c of nomesCrop) { const vv = x[c]; for (let k = 0; k < vv.length; k++) sv += cfg.sonda.w[o + k] * vv[k]; o += vv.length; } zs1 = (sv - mp) / dp; }
        ((ZM[i] = ZM[i] || [])[q] = ZM[i][q] || { t: +mo.t.toFixed(2), z: {} }).z[a] = +(((wz * z0 + wp * zs1) - mc) / dc).toFixed(2); }); });
  }
  // v96: as notas calibradas nas referências entram no lugar das antigas (na mesma régua: z dentro do projeto)
  const RAW = {};
  if (REF) {
    const nc = REF.entrada, WS = matriz(REF.sonda, REF.dim * nc.length), FS = matriz(REF.frase, REF.dim);
    const sonda = (w, e) => { let s = 0, o = 0; for (const c of nc) { const v = e[c]; for (let j = 0; j < v.length; j++) s += w[o + j] * v[j]; o += v.length; } return s; };
    const frase = (f, e) => { let s = 0; for (const c of REF.frase.crops) s += dot(f, e[c]); return s / REF.frase.crops.length; };
    const media = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    for (const [a, [wp, wf]] of Object.entries(REF.peso)) {
      const js = REF.sonda.at.indexOf(a), jf = REF.frase.at.indexOf(a), partes2 = [];
      if (js >= 0 && wp) partes2.push([wp, e => sonda(WS[js], e)]); if (jf >= 0 && wf) partes2.push([wf, e => frase(FS[jf], e)]);
      if (!partes2.length) continue;
      const st = partes2.map(([w, f]) => { const xs = ok.map(i => media(emb[i].q.map(f))); return [w, f, xs, ...est(xs)]; });
      const br = ok.map((i, j) => st.reduce((x, [w, , xs, m, d]) => x + w * (xs[j] - m) / d, 0)), [mb, db] = est(br);
      ok.forEach((i, j) => { Z[i][a] = +((br[j] - mb) / db).toFixed(3);
        const M = emb[i].mom; if (M && M.length > 1) M.forEach((mo, q) => { const x = st.reduce((y, [w, f, , m, d]) => y + w * (f(mo.e) - m) / d, 0); ((ZM[i] = ZM[i] || [])[q] = ZM[i][q] || { t: +mo.t.toFixed(2), z: {} }).z[a] = +((x - mb) / db).toFixed(2); }); });
    }
    const TD = matriz(REF.demos, REF.dim);
    ok.forEach(i => { RAW[i] = {}; for (const [a, d] of Object.entries(REF.demos.itens)) { let m = -9; for (const e of emb[i].q) for (const c of ['full', 'mid']) { let p = -9, n = -9; for (const k of d.pos) p = Math.max(p, dot(TD[k], e[c])); for (const k of d.neg) n = Math.max(n, dot(TD[k], e[c])); m = Math.max(m, p - n); } if (m >= d.lim && (Z[i][a] || 0) >= d.z) RAW[i][a] = +m.toFixed(4); } });
  }
  // brindes: margem = a frase do brinde contra as de roupa E as dos outros brindes (relógio ≠ pulseira), no melhor recorte
  const BR = await brindesCfg(), BRI = {};
  if (BR) {
    const T = vetores(BR), NEG = BR.neg.map(j => T[j]), chaves = Object.keys(BR.itens);
    const POS = Object.fromEntries(chaves.map(ch => [ch, BR.itens[ch].idx.map(j => T[j])]));
    ok.forEach((i, j) => {
      const e = emb[i], vs = [e.full, e.mid, e.top, e.A, e.Amid].filter(Boolean), b = {};
      const melhor = vs.map(v => Object.fromEntries(chaves.map(ch => [ch, Math.max(...POS[ch].map(t => dot(v, t)))])));
      const negv = vs.map(v => Math.max(...NEG.map(t => dot(v, t))));
      for (const ch of chaves) {
        let m = -9;
        const irm = new Set(BR.itens[ch].irmaos || []);   // boné × chapéu, bolsa × ecobag… não competem entre si
        vs.forEach((v, c) => { let o = negv[c]; for (const k of chaves) if (k !== ch && !irm.has(k) && melhor[c][k] > o) o = melhor[c][k]; m = Math.max(m, melhor[c][ch] - o); });
        const lim = BR.itens[ch].lim;
        if (m >= lim - 0.015) b[ch] = { m: +m.toFixed(4), ok: m >= lim };
      }
      BRI[i] = b;
    });
  }
  // demonstrações (vapor saindo do tecido, gotas de água, escova no tecido): mesma conta, sem virar "só brinde"
  const DEM = {};
  if (BR && BR.demos) {
    const Dm = BR.demos, T = vetores(Dm), NEG = Dm.neg.map(j => T[j]), chaves = Object.keys(Dm.itens);
    const POS = Object.fromEntries(chaves.map(ch => [ch, Dm.itens[ch].idx.map(j => T[j])]));
    ok.forEach((i) => {
      const e = emb[i], vs = [e.full, e.mid, e.top, e.A, e.Amid].filter(Boolean), d = {};
      const melhor = vs.map(v => Object.fromEntries(chaves.map(ch => [ch, Math.max(...POS[ch].map(t => dot(v, t)))])));
      const negv = vs.map(v => Math.max(...NEG.map(t => dot(v, t))));
      for (const ch of chaves) {
        let m = -9;
        vs.forEach((v, c) => { let o = negv[c]; for (const k of chaves) if (k !== ch && melhor[c][k] > o) o = melhor[c][k]; m = Math.max(m, melhor[c][ch] - o); });
        if (m >= Dm.itens[ch].lim) d[ch] = { m: +m.toFixed(4), ok: true };
      }
      DEM[i] = d;
    });
  }
  let n = 0;
  ok.forEach(i => {
    const { s } = lista[i]; const z = Z[i];
    const LIM = { kit_varias: 1, segurando_peca: 1, corpo_inteiro: 0.5, meio_corpo: 0.3, mao_no_tecido: 0.5, amassando: 2, barra: 1.5 };
    const corte = a => REF && REF.peso[a] ? LIM[a] ?? 0.7 : C.atributos[a] ? C.atributos[a].z : 9;
    const tags = Object.keys(z).filter(a => a !== 'acao' && a !== 'vapor' && a !== 'escova' && !PARTES.has(a) && z[a] >= corte(a));
    const partes = Object.keys(z).filter(a => PARTES.has(a) && z[a] >= corte(a));
    if (tags.includes('esticando') && !tags.includes('mao_no_tecido')) tags.push('mao_no_tecido');
    // homem só quando a sonda E a comparação com as frases concordam; close sem pessoa = ninguém
    const h = homem[i] || { sonda: -1, zero: -1 };
    const semPessoa = z.close_tecido >= 1.5 && (z.corpo_inteiro || 0) < 0.5 && h.zero < 0.02;
    // v94: e mulher também só quando as duas concordam; na dúvida, ninguém (antes a dúvida virava "mulher" e, no público
    // masculino, 19 dos 61 takes dos criativos de bermuda eram descartados como "pessoa do outro público")
    const genero = semPessoa ? 'nenhum' : h.sonda >= 0 && h.zero >= -0.005 ? 'homem' : h.sonda < 0 && h.zero < -0.005 ? 'mulher' : 'nenhum';
    const oposto = genero !== 'nenhum' && (publico === 'H') !== (genero === 'homem');
    // brinde na tela: a nota do brinde entra no vis (b_relogio…); "só o brinde" = sem a peça vestida nem tecido de perto
    const b = BRI[i] || {}, bOk = Object.keys(b).filter(ch => b[ch].ok);
    for (const ch of Object.keys(b)) z['b_' + ch] = +(b[ch].m * 40).toFixed(3);
    // só o brinde: ninguém vestindo a peça e, se parecer "close", o brinde bem claro (um relógio de perto também é close)
    const mMax = Math.max(-9, ...bOk.map(ch => b[ch].m - BR.itens[ch].lim));
    // v94: brinde MUITO claro (relógio e óculos dos criativos: 0,03 ou mais acima do limite) vale mesmo com um resto de
    // "corpo" na nota (0,42 num close de relógio fazia ele entrar em "nylon tático"); brinde fraco com peça na mão é a peça
    const naMao = Math.max(z.segurando_peca || 0, z.kit_varias || 0);
    const semPeca = Math.max(z.corpo_inteiro || 0, z.meio_corpo || 0) < (mMax >= 0.03 ? 0.9 : 0.4) && ((z.close_tecido || 0) < 0.4 || mMax >= 0.03) && !(mMax < 0.02 && naMao >= 0.6);
    const nomesB = bOk.map(ch => BR.nomes && BR.nomes[ch] || ch);
    const desc = (bOk.length && semPeca ? ['brinde: ' + nomesB.join(', ')] : [...(bOk.length ? ['brinde: ' + nomesB.join(', ')] : []), ...[...tags, ...partes].map(a => NOME[a] || a)]).join(', ') || 'peça vestida', descAcao = RAW[i] && RAW[i].acao ? ', levantando o joelho' : '';
    if (bOk.length && semPeca) { tags.length = 0; partes.length = 0; }
    Object.assign(s, { vis: z, tags, partes, qtd: bOk.length && semPeca ? 0 : tags.includes('kit_varias') ? 2 : 1, genero, grau: !!REF, problemas: oposto ? ['pessoa_oposta'] : [], desc: `${desc}${descAcao} (análise no navegador)`, quadro: 0, local: true,
      kitT: +(kitNoInicio[i] ? s.start + 0.15 : (s.start + s.end) / 2).toFixed(2) });
    if (ZM[i] && ZM[i].length > 1 && !(bOk.length && semPeca)) s.mom = ZM[i]; else delete s.mom;
    if (Object.keys(b).length) s.brinde = b; else delete s.brinde;
    const dm = { ...(DEM[i] || {}) }; for (const k of ['vapor', 'escova']) if (RAW[i] && RAW[i][k]) dm[k] = { m: RAW[i][k], ok: true };
    if (RAW[i] && RAW[i].acao) s.acaoCorpo = true; else delete s.acaoCorpo;
    if (Object.keys(dm).length) s.demo = dm; else delete s.demo;
    if (Object.keys(dm).length) s.desc = s.desc.replace(' (análise no navegador)', `, ${Object.keys(dm).map(k => ({ vapor: 'vapor/fumaça no tecido', agua: 'água no tecido', escova: 'escova no tecido' })[k]).join(', ')} (análise no navegador)`);
    if (bOk.length && semPeca) s.soBrinde = true; else delete s.soBrinde;
    delete s.semDesc; delete s.claude; n++;
  });
  const comMom = lista.filter(({ s }) => s.mom);
  return { n, total: lista.length, longos: comMom.length, momentos: comMom.reduce((t, { s }) => t + s.mom.length, 0) };
}
