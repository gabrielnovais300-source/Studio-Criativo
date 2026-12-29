// Análise visual NO NAVEGADOR (quando o Claude não está disponível, ex.: site sem chave da Anthropic).
// Para cada take, o quadro do meio (3 recortes: inteiro, miolo e cintura) vira um vetor no modelo SigLIP;
// cada atributo (close no tecido, de costas, várias peças, bolso, cordão, cós, fenda, homem…) recebe uma nota
// que junta a comparação com frases-modelo (zero-shot) e uma sonda linear calibrada em criativos de moda.
// A nota é relativa ao projeto (z): "este take mostra o bolso mais que os outros". O planner usa essa nota
// contínua para dar a cada fala o take que mais mostra o que ela cita.
import { quadroNitido, quadroPronto, soltarQuadros } from './video.js?v=114';

import { PRODUTO } from './planner.js?v=114';
import { CONCEITOS, conceitoPor } from './conceitos.js?v=106';
import { ASPECTOS } from './produtos.js?v=114';
import { pesado, registrarModelo, modoLeve, dormir } from './vez.js?v=105';
import { lembrarLeitura, guardarLeitura } from './memoria.js?v=105';

const PARTES = new Set(['bolso', 'cordao', 'cos', 'fenda', 'tecido', 'barra']);
const NOME = { amassando: 'amassando/torcendo o tecido', cintura_cos: 'mãos na cintura', detalhe: 'detalhe de perto', acao: 'levantando o joelho', barra: 'barra', close_tecido: 'close no tecido', corpo_inteiro: 'corpo inteiro', meio_corpo: 'meio corpo', costas: 'de costas', lateral: 'de lado',
  segurando_peca: 'segurando a peça', kit_varias: 'várias peças', mao_no_tecido: 'mão na peça', esticando: 'esticando o tecido', calcado: 'pés/calçado na tela',
  bolso: 'bolso', cordao: 'cordão', cos: 'cós', fenda: 'fenda', tecido: 'textura do tecido' };

const NOME_FORA = { corpo_inteiro: 'o produto inteiro no lugar', meio_corpo: 'parte do produto', costas: 'por trás', lateral: 'de lado', segurando_peca: 'o produto na mão', kit_varias: 'vários juntos', mao_no_tecido: 'mão no produto', close_tecido: 'close no material' };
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
  const W = new Worker(new URL('./visao-worker.js?v=105', import.meta.url), { type: 'module' });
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
const callEm = (it, msg, dizer) => new Promise((res, rej) => { const id = ++seq; dizer && dizer(id); it.pend.set(id, { res, rej }); it.W.postMessage({ ...msg, id }); });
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
  const it = POOL[g]; try { it.W.terminate(); } catch {} POOL.splice(g, 1); for (const p of it.pend.values()) p.rej(new Error('placa de vídeo parou')); it.pend.clear(); return true; // v105: quem esperava por ela é avisado (antes ficava esperando para sempre)
}
// v92: terminada a análise, o modelo de visão sai da memória (volta do cache do navegador se precisar de novo)
export function soltarVisao() { for (const it of POOL.splice(0)) { try { it.W.terminate(); } catch {} } }
let lendo = 0; registrarModelo('visao', { aberto: () => POOL.length > 0, emUso: () => lendo > 0, soltar: soltarVisao });
// compat: quem chamava call() direto usa o 1º worker
const call = (msg) => callEm(POOL[0] || (POOL.push(novoWorker()), POOL[0]), msg);

// A peça do anúncio muda as frases-modelo: "segurando várias calças", "close no bolso da saia"… (o padrão é shorts)
const sa = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const PECAS = { shorts: /\b(shorts?|bermudas?|shortinhos?)\b/g, calca: /\b(calcas?|calcinha jeans|pantalonas?|jogger|wide leg|sarouel)\b/g, saia: /\bsaias?\b/g, vestido: /\bvestidos?\b/g,
  blusa: /\b(blusas?|blusinhas?|croppeds?|regatas?|tops?|body)\b/g, camiseta: /\b(camisetas?|camisas?|polos?|t-?shirts?)\b/g, conjunto: /\b(conjuntos?|conjuntinhos?)\b/g,
  legging: /\b(leggings?|legues?)\b/g, intima: /\b(cuecas?|calcinhas?|sutias?|lingeries?|boxers?)\b/g };
// v104: o que não é de vestir tem as frases dele (antes, a capa de sofá era procurada com frases de shorts)
const FORA = [['sofa', /\b(sofas?|estofad\w*|poltronas?)\b/], ['cama', /\b(camas?|lenco(l|is)|edredo(m|ns)|cobertor\w*|colchas?|fronhas?|colchao)\b/], ['casa', /\b(capas?|mantas?|cortinas?|tapetes?|toalhas?|almofadas?|travesseiros?)\b/], ['cozinha', /\b(panelas?|frigideiras?|airfryers?|facas?|cortador\w*|cozinh\w*|liquidificador\w*)\b/]];
export const PECAS_FORA = new Set(['sofa', 'cama', 'casa', 'cozinha', 'generico']);
export function pecaDaFala(texto) {
  // a peça anunciada: a citada primeiro, no "kit de N …" ou depois de "esse/essa"; peças do look ("combina com
  // regata, cropped") valem pouco
  const f = sa(texto); const pts = {}; let primeiro = null, pi = Infinity;
  if (PRODUTO.perfil === 'casa' || PRODUTO.perfil === 'outro') { const x = FORA.find(([, re]) => re.test(f)); return x ? x[0] : 'generico'; }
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
let outrosP = null, concP = null;
const outrosCfg = () => outrosP || (outrosP = fetch(new URL('../data/visao-outros.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
let prodP = null; const prodCfg = () => prodP || (prodP = fetch(new URL('../data/produtos.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
const concCfg = () => concP || (concP = fetch(new URL('../data/conceitos.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null));
async function promptsDaPeca(C, peca) {
  const P = C.prompts.map(v => Float32Array.from(v));
  if (!peca || peca === 'shorts') return P;
  const V = PECAS_FORA.has(peca) ? await outrosCfg() : await pecasCfg(); const d = V && V.pecas[peca]; if (!d) return P;
  const bin = atob(d.q), q = new Int8Array(bin.length); for (let i = 0; i < bin.length; i++) q[i] = (bin.charCodeAt(i) << 24) >> 24;
  const D = P[0].length;
  V.idx.forEach((pi, j) => { const v = new Float32Array(D); let n = 0; for (let k = 0; k < D; k++) { v[k] = q[j * D + k] * d.esc[j]; n += v[k] * v[k]; } n = Math.sqrt(n) || 1; for (let k = 0; k < D; k++) v[k] /= n; P[pi] = v; });
  return P;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const REF_FORA = new Set(['close_tecido', 'esticando', 'amassando', 'mao_no_tecido', 'kit_varias', 'detalhe', 'vapor', 'escova']);
const zs = (xs) => { const n = xs.length || 1; const m = xs.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / n) || 1; return xs.map(x => (x - m) / sd); };

export async function analisarNoNavegador(videos, { publico = 'M', peca = 'shorts', onStep = () => {}, onProgress = () => {}, signal } = {}) {
  const C = await config(), REF = await refCfg();
  const nomesCrop = C.entrada; const crops = nomesCrop.map(k => C.crops[k]);
  onProg = (m) => { if (m.stage === 'modelo') { onStep(`Baixando o modelo de visão (só na 1ª vez)… ${Math.round(100 * (m.frac || 0))}%`); onProgress(0.25 * (m.frac || 0)); } };
  onStep('Preparando a análise visual no navegador…');
  let host = null; try { host = localStorage.getItem('estudio-hf-host'); } catch {}
  const lista = videos.flatMap(v => v.shots.map(s => ({ v, s })));
  // v105: a leitura de cada take fica guardada no computador. Se algo parar no meio (ou se os mesmos vídeos voltarem em outra leva),
  // o que já foi lido não é lido de novo
  const chave = ({ v, s }) => ['v105', C.modelo, v.file ? v.name + '|' + v.file.size : v.id, s.start.toFixed(3), s.end.toFixed(3)].join('|');
  const ja = await lembrarLeitura(lista.map(chave)), emb = lista.map(x => ja.get(chave(x)) || null);
  let feitos = emb.filter(Boolean).length, prox = 0;
  lendo++; try {
  if (feitos < lista.length) await pesado('abrindo a leitura dos takes', () => prepararPool(C.modelo, host), { modelo: 'visao', prio: 1, limite: 60000, signal });
  const umTake = async (it, i) => {
    const { v, s } = lista[i];
    // v96: quadros nítidos do vídeo no tempo EXATO (20%, 50% e 80% do take). As miniaturas (108×192, uma a cada 0,5 s)
    // eram borradas e, num take curto, podiam ser da cena vizinha.
    // v104: eles já vêm guardados da separação dos takes (quadroPronto), e todos os do take vão num pedido só
    const dur = s.end - s.start, fr = (REF && REF.quadros) || [0.5];
    // MOMENTOS: num take longo a imagem muda (a mão só estica o tecido no fim, as peças juntas só aparecem no
    // começo). Um quadro a cada ~1,5 s diz EM QUE SEGUNDO do take cada coisa aparece; até 4,5 s os três já bastam.
    const nM = Math.max(1, Math.min(6, Math.round(dur / 1.5))), tQ = fr.map(f => s.start + dur * f), tM = nM <= 3 ? [] : Array.from({ length: nM }, (_, j) => s.start + dur * (j + 0.5) / nM);
    const comA = C.quadroA && !(dur < 1.6 && tQ.length > 1), tA = s.start + 0.15, itens = new Map(); // o mesmo quadro nunca é olhado duas vezes
    const pega = async (t) => { if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError'); const q = quadroPronto(v, t), k = q ? 'q' + q.t : 't' + t.toFixed(3); if (!itens.has(k)) { const x = { ordem: itens.size, crops }; itens.set(k, x); if (q) x.blob = q.blob; else x.url = await quadroNitido(v, +t.toFixed(3)); } return itens.get(k); };
    const iQ = await Promise.all(tQ.map(pega)), iM = await Promise.all(tM.map(pega)), iA = comA ? await pega(tA) : null; for (const x of iQ) x.sig = true;
    const L = [...itens.values()].filter(x => x.blob || x.url); if (!L.length) return null;
    let de = 0; await callEm(it, { cmd: 'preparar', modelo: C.modelo, host, quadros: L.map(({ blob, url, crops: c, sig }) => ({ blob, url, crops: c, sig: !!sig })) }, id => { de = id; });
    const gpu = it.device === 'webgpu', leve = modoLeve(), conta = () => callEm(it, { cmd: 'rodar', de, porcao: 3, respiro: !gpu ? 0 : leve ? 0.6 : 0.15 }); let r;
    const comPrazo = () => gpu ? Promise.race([conta(), dormir(120000).then(() => { throw new Error('a placa de vídeo não respondeu'); })]) : conta();
    try { r = (await pesado('leitura dos takes', comPrazo, { modelo: 'visao', prio: 1, juntos: gpu ? 1 : 8, signal })).r; } catch (e) { it.W.postMessage({ cmd: 'largar', de }); throw e; }
    L.forEach((x, k) => { x.r = r[k]; });
    const nomear = x => x && x.r && Object.fromEntries(nomesCrop.map((k, j) => [k, x.r.vecs[j]]));
    const q3 = iQ.map((x, k) => ({ t: tQ[k], e: nomear(x) })).filter(x => x.e); if (!q3.length) return null;
    const meio = q3[q3.length >> 1], e = { ...meio.e, q: q3.map(x => x.e) };
    // 1º quadro (início do take): é onde o kit/pilha de peças costuma aparecer
    if (C.quadroA) { if (!comA) { e.A = q3[0].e.full; e.Amid = q3[0].e.mid; } else { const a = nomear(iA); if (a) { e.A = a.full; e.Amid = a.mid; } } }
    e.mom = nM === 1 ? [meio] : nM <= 3 ? q3 : iM.map((x, k) => ({ t: tM[k], e: nomear(x) })).filter(x => x.e);
    const S = [...new Set(iQ)].map(x => x.r && x.r.sig).filter(Boolean); if (S.length) { const m = new Float32Array(S[0].length); for (const g of S) for (let k = 0; k < m.length; k++) m[k] += g[k]; e.sig = m; }
    return e;
  };
  // cada worker pega o próximo take da fila
  const quem = () => POOL[0] && POOL[0].device === 'webgpu' ? 'placa de vídeo' : `${POOL.length} núcleo${POOL.length > 1 ? 's' : ''}`;
  const tocar = async (it) => {
    while (prox < lista.length) {
      if (signal && signal.aborted) throw new DOMException('cancelado', 'AbortError');
      const i = prox++; if (emb[i]) continue;
      try { emb[i] = await umTake(it, i); if (emb[i]) guardarLeitura(chave(lista[i]), emb[i]); }
      catch (err) {
        if (signal && signal.aborted) throw err;
        if (it.device === 'webgpu' && !POOL.includes(it)) { prox = Math.min(prox, i); return; } // a outra metade já trocou a placa pelo processador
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
  // na placa de vídeo, dois takes por vez: enquanto um roda, o outro já está sendo preparado
  await Promise.all(POOL.slice().flatMap(it => it.device === 'webgpu' ? [tocar(it), tocar(it)] : [tocar(it)]));
  } finally { lendo--; }
  try { soltarQuadros(); } catch {}
  const ok = lista.map((x, i) => i).filter(i => emb[i]);
  // v96: o produto é lido da fala SÓ AGORA (a transcrição costuma terminar depois que a análise começa: calça era
  // analisada com as frases de "shorts")
  if (typeof peca === 'function') { onStep('Conferindo o produto pela fala…'); peca = await peca(); }
  const P = await promptsDaPeca(C, peca), fora = PECAS_FORA.has(peca);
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
      if (fora && !REF_FORA.has(a)) continue; // o que foi medido em gente vestida não serve para um sofá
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
  // CONCEITOS (a criança, o cachorro, a sala, a renda…): mesma conta dos brindes. "ok" = passa do limite medido em 900 fotos
  // legendadas; o z (posição dentro do projeto) serve de preferência leve quando nenhum take passa do limite
  const CO = await concCfg(), CON = {}, CZ = {};
  if (CO) {
    const T = vetores(CO), NEG = CO.neg.map(j => T[j]), ids = CONCEITOS.map(c => c.id).filter(id => CO.itens[id]), POS = Object.fromEntries(ids.map(id => [id, CO.itens[id].idx.map(j => T[j])])), IR = Object.fromEntries(ids.map(id => [id, new Set(CO.itens[id].irmaos)]));
    ok.forEach(i => {
      const vs = emb[i].q.flatMap(e => [e.full, e.mid]).filter(Boolean), n = vs.map(v => Math.max(...NEG.map(t => dot(v, t)))), p = vs.map(v => Object.fromEntries(ids.map(id => [id, Math.max(...POS[id].map(t => dot(v, t)))]))), c = {}, bruto = {};
      for (const id of ids) { let m = -9; bruto[id] = Math.max(...p.map(x => x[id])); vs.forEach((v, k) => { let o = n[k]; for (const j of ids) if (j !== id && !IR[id].has(j) && !CO.itens[j].solto && p[k][j] > o) o = p[k][j]; m = Math.max(m, p[k][id] - o); }); const lim = CO.itens[id].lim; if (m >= lim - 0.01) c[id] = { m: +m.toFixed(4), lim, ok: m >= lim, quase: m < lim }; }
      CON[i] = c; CZ[i] = bruto;
    });
    for (const id of ids) { const [m, d] = est(ok.map(i => CZ[i][id])); ok.forEach(i => { CZ[i][id] = +((CZ[i][id] - m) / d).toFixed(2); }); }
    // ninguém passou do limite, mas a ORDEM deste conceito é confiável (medida nas mesmas fotos): os até 3 que mais se aproximam servem
    // de melhor imagem disponível para a palavra (era assim que o Corte Seco casava tudo)
    if (fora) for (const id of ids) if (CO.itens[id].ordem && !ok.some(i => CON[i][id] && CON[i][id].ok)) ok.slice().sort((a, b) => CZ[b][id] - CZ[a][id]).slice(0, 3).forEach(i => { if (CZ[i][id] >= 1.6) CON[i][id] = { ...(CON[i][id] || { m: 0, lim: CO.itens[id].lim }), ok: false, perto: true }; });
    // água no produto: vale também o detector já calibrado de gotas/água no tecido
    ok.forEach(i => { if (DEM[i] && DEM[i].agua && !(CON[i].agua && CON[i].agua.ok)) CON[i].agua = { m: 0.012, lim: 0.012, ok: true }; });
  }
  // v114: O PRODUTO (js/produtos.js): quanto cada take, e cada momento dele, mostra cada produto do vocabulário, contra gente, lugar e
  // bicho. Fica guardado para todos (se o nome do produto mudar, a seleção já sabe sem olhar os vídeos de novo). 0 = no limite; 50 = claro
  const PR = await prodCfg(), PV = {}, PM = {};
  if (PR) {
    const T = vetores(PR), ords = [...PR.ordem.map(id => PR.itens[id]), PR.gen], n0 = PR.neg[0], n1 = PR.neg[1];
    const medir = e => { const o = new Array(ords.length).fill(-9); for (const v of [e.full, e.mid]) { if (!v) continue; let g = -9; for (let j = n0; j < n1; j++) { const x = dot(v, T[j]); if (x > g) g = x; } ords.forEach((it, k) => { for (const j of it.idx) { const x = dot(v, T[j]) - g; if (x > o[k]) o[k] = x; } }); } return o.map((x, k) => Math.max(-100, Math.min(100, Math.round(50 * (x - ords[k].lim) / 0.04)))); };
    // e se ele está DE PERTO ou na mão de alguém lá longe (o homem pescando no lago lembra carretilha, mas não mostra a carretilha)
    const P0 = matriz(PR, PR.dim), perto = e => PR.ordem.map((_, k) => Math.max(-100, Math.min(100, Math.round(1000 * (dot(e.full, P0[PR.perto + k]) + dot(e.mid, P0[PR.perto + k])) / 2))));
    const med = L => L[0].map((_, k) => Math.round(L.reduce((a, x) => a + x[k], 0) / L.length));
    ok.forEach(i => { const e = emb[i]; PV[i] = [med(e.q.map(medir)), med(e.q.map(perto))]; if (e.mom && e.mom.length > 1) PM[i] = e.mom.map(m => [medir(m.e), perto(m.e)]); });
    // as partes do produto (a manivela, o visor, a bateria…): os até 3 takes que mais mostram, na ordem do projeto
    if (fora) for (const a of ASPECTOS) {
      const ix = PR.asp[a.id]; if (!ix) continue; const k = 'a_' + a.id, nota = e => Math.max(...[e.full, e.mid].filter(Boolean).flatMap(v => ix.map(j => dot(v, T[j]))));
      const br = ok.map(i => Math.max(...emb[i].q.map(nota))), [m, d] = est(br); ok.forEach((i, j) => { Z[i][k] = +((br[j] - m) / d).toFixed(2); const M = emb[i].mom; if (M && M.length > 1) M.forEach((mo, q) => { ((ZM[i] = ZM[i] || [])[q] = ZM[i][q] || { t: +mo.t.toFixed(2), z: {} }).z[k] = +((nota(mo.e) - m) / d).toFixed(2); }); });
      ok.slice().sort((x, y) => Z[y][k] - Z[x][k]).slice(0, 3).forEach(i => { if (Z[i][k] >= 1.1) (CON[i] = CON[i] || {})[k] = { m: 0, lim: 0, ok: false, perto: true }; });
    }
  }
  let n = 0;
  ok.forEach(i => {
    const { s } = lista[i]; const z = Z[i]; if (PV[i]) [s.prodAll, s.pertoAll] = PV[i]; else { delete s.prodAll; delete s.pertoAll; }
    if (CON[i] && Object.keys(CON[i]).length) s.conc = CON[i]; else delete s.conc; if (CZ[i]) s.concZ = CZ[i]; if (emb[i].sig) s.sig = emb[i].sig;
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
    const oposto = !fora && genero !== 'nenhum' && (publico === 'H') !== (genero === 'homem');
    // brinde na tela: a nota do brinde entra no vis (b_relogio…); "só o brinde" = sem a peça vestida nem tecido de perto
    const b = BRI[i] || {}, bOk = Object.keys(b).filter(ch => b[ch].ok);
    for (const ch of Object.keys(b)) z['b_' + ch] = +(b[ch].m * 40).toFixed(3);
    // só o brinde: ninguém vestindo a peça e, se parecer "close", o brinde bem claro (um relógio de perto também é close)
    const mMax = Math.max(-9, ...bOk.map(ch => b[ch].m - BR.itens[ch].lim));
    // v94: brinde MUITO claro (relógio e óculos dos criativos: 0,03 ou mais acima do limite) vale mesmo com um resto de
    // "corpo" na nota (0,42 num close de relógio fazia ele entrar em "nylon tático"); brinde fraco com peça na mão é a peça
    const naMao = Math.max(z.segurando_peca || 0, z.kit_varias || 0);
    const semPeca = !fora && Math.max(z.corpo_inteiro || 0, z.meio_corpo || 0) < (mMax >= 0.03 ? 0.9 : 0.4) && ((z.close_tecido || 0) < 0.4 || mMax >= 0.03) && !(mMax < 0.02 && naMao >= 0.6);
    const nomesB = bOk.map(ch => BR.nomes && BR.nomes[ch] || ch);
    const desc = (bOk.length && semPeca ? ['brinde: ' + nomesB.join(', ')] : [...(bOk.length && !fora ? ['brinde: ' + nomesB.join(', ')] : []), ...[...tags, ...partes].map(a => (fora && NOME_FORA[a]) || NOME[a] || a), ...Object.keys(CON[i] || {}).filter(id => CON[i][id].ok).map(id => conceitoPor[id].nome)]).join(', ') || (fora ? 'o produto na tela' : 'peça vestida'), descAcao = RAW[i] && RAW[i].acao ? ', levantando o joelho' : '';
    if (bOk.length && semPeca) { tags.length = 0; partes.length = 0; }
    Object.assign(s, { vis: z, tags, partes, qtd: bOk.length && semPeca ? 0 : tags.includes('kit_varias') ? 2 : 1, genero, grau: !!REF, problemas: oposto ? ['pessoa_oposta'] : [], desc: `${desc}${descAcao} (análise no navegador)`, quadro: 0, local: true,
      kitT: +(kitNoInicio[i] ? s.start + 0.15 : (s.start + s.end) / 2).toFixed(2) });
    if (ZM[i] && ZM[i].length > 1 && !(bOk.length && semPeca)) { s.mom = ZM[i]; if (PM[i]) s.mom.forEach((m, q) => { if (PM[i][q]) [m.p, m.d] = PM[i][q]; }); } else delete s.mom;
    if (Object.keys(b).length) s.brinde = b; else delete s.brinde;
    const dm = { ...(DEM[i] || {}) }; for (const k of ['vapor', 'escova']) if (RAW[i] && RAW[i][k]) dm[k] = { m: RAW[i][k], ok: true };
    if (RAW[i] && RAW[i].acao) s.acaoCorpo = true; else delete s.acaoCorpo;
    if (Object.keys(dm).length) s.demo = dm; else delete s.demo;
    if (Object.keys(dm).length) s.desc = s.desc.replace(' (análise no navegador)', `, ${Object.keys(dm).map(k => ({ vapor: 'vapor/fumaça no tecido', agua: 'água no tecido', escova: 'escova no tecido' })[k]).join(', ')} (análise no navegador)`);
    if (bOk.length && semPeca) s.soBrinde = true; else delete s.soBrinde;
    delete s.semDesc; delete s.claude; delete s.leitura; delete s.ia; n++;
  });
  marcarIguais(videos);
  const comMom = lista.filter(({ s }) => s.mom);
  return { n, total: lista.length, longos: comMom.length, momentos: comMom.reduce((t, { s }) => t + s.mom.length, 0) };
}

// v104: A MESMA CENA em vídeos diferentes (recortada, com outra legenda por cima, com outro zoom): a comparação antiga (pontos
// claros e escuros) achava 4 em cada 10 repetições das referências; a assinatura do enquadramento acha 8 em cada 10, com 1 engano
// em mil pares. Precisa ter também a mesma cor: a mesma pose com OUTRA cor é corte casado, que os criativos usam de propósito.
export const IGUAL = 0.18; const SIG_D = 96;
const normSig = (s) => { if (s.sigN) return s.sigN; const n = s.sig.length / SIG_D, o = new Float32Array(s.sig.length); for (let r = 0; r < n; r++) { let q = 0; for (let j = 0; j < SIG_D; j++) q += s.sig[r * SIG_D + j] ** 2; q = Math.sqrt(q) || 1; for (let j = 0; j < SIG_D; j++) o[r * SIG_D + j] = s.sig[r * SIG_D + j] / q; } return (s.sigN = o); };
export function distCena(a, b) { if (!a.sig || !b.sig || a.sig.length !== b.sig.length) return 9; const x = normSig(a), y = normSig(b); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * y[i]; return 1 - s / (x.length / SIG_D); }
const meioCor = (s) => { const c = (s.corAm || []).filter(Boolean); return c.length ? c[c.length >> 1] : null; };
export function mesmaCena(a, b) { if (distCena(a, b) > IGUAL) return false; const x = meioCor(a), y = meioCor(b); return !x || !y || x.every((v, i) => Math.abs(v - y[i]) <= 40); }
export function marcarIguais(videos) {
  const all = videos.flatMap(v => v.shots).filter(s => s.sig); let n = 0;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const A = all[i], B = all[j]; if ((A.parecidos || []).includes(B.id) || !mesmaCena(A, B)) continue; (A.parecidos = A.parecidos || []).push(B.id); (B.parecidos = B.parecidos || []).push(A.id); n++; }
  return n;
}
