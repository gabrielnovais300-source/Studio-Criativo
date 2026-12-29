// Plano de takes: divide a narração em takes (sempre cortando no início de um bloco do SRT)
// e escolhe o trecho de vídeo de cada take, sem repetir trecho nenhum.
// Regras tiradas dos criativos de referência (ver "Padrão"): take ~1–1,6 s, corte em início de palavra,
// o take que ilustra uma palavra-chave entra no começo do bloco que a contém (0–0,35 s antes dela),
// gancho com o plano mais forte, CTA com o produto de frente.
import { categoriasDaFala, BOTAO_CTA } from './text.js?v=103';
import { janelasDosBrindes, fraseDoNome, reDaFrase } from './brindes.js?v=112';
import { CONCEITOS, conceitoPor, conceitosDaFala, descreveConceito } from './conceitos.js?v=106';
import { PRODUTOS, ASPECTOS, produtoPor, produtosDaFala, produtoDoNome, aspectosDaFala } from './produtos.js?v=114';
// v114: fora de roupa e calçado, a fala também pede as PARTES do produto (a manivela, o visor, a bateria…): entram como conceitos "a_…"
const ASP = ASPECTOS.map(a => ({ id: 'a_' + a.id, nome: a.nome, re: a.re, irmaos: [] }));
const concPor = { ...conceitoPor, ...Object.fromEntries(ASP.map(a => [a.id, a])) };
const falaConc = f => DE_VESTIR() ? conceitosDaFala(f) : [...conceitosDaFala(f), ...aspectosDaFala(f).map(a => 'a_' + a)];
const descConc = (shot, id) => id.startsWith('a_') ? !DE_VESTIR() && concPor[id].re.test(sa(shot.desc || '')) : descreveConceito(shot, id);

export const TAGS = {
  corpo_inteiro: 'corpo inteiro', meio_corpo: 'meio corpo', close_tecido: 'close no tecido/material', mao_no_tecido: 'mão no tecido/material',
  esticando: 'puxando/esticando', amassando: 'amassando/torcendo/dobrando o produto', cintura_cos: 'cintura/cós/cordão', costas: 'de costas', lateral: 'de lado', detalhe: 'detalhe de perto (bolso, fenda, botão, sola, lente, visor…)',
  andando: 'andando', movimento: 'movimento/ação', kit_varias: 'várias peças/cores', dobrado_pilha: 'dobrado/pilha', segurando_peca: 'segurando a peça',
  cabide: 'no cabide', brinde: 'brinde/acessório', calcado: 'calçado no pé/look', externo: 'externo/sol', forro: 'forro/interno',
};
export const PARTES = {
  cos: 'cós/elástico', cordao: 'cordão', bolso: 'bolso', fenda: 'fenda', botao: 'botão', costura: 'costura', ziper: 'zíper',
  barra: 'barra', microfuros: 'microfuros/furinhos', forro: 'forro/interno', etiqueta: 'etiqueta', tecido: 'textura do tecido',
  // v94: calçado (bota, tênis, sapato…) e roupa íntima (cueca, calcinha, sutiã)
  sola: 'sola/solado', cano: 'cano', bico: 'bico/biqueira', salto: 'salto', palmilha: 'palmilha/interno', cadarco: 'cadarço',
  frente: 'frente/bolsa anatômica', alca: 'alça', bojo: 'bojo',
};
export const PROBLEMAS = {
  texto_na_tela: 'texto na tela', marca_dagua: "marca d'água", borrado: 'borrado', escuro: 'escuro', transicao: 'transição', pessoa_oposta: 'pessoa do outro público',
};

const NEED = {
  // abertura dos 22 criativos: a peça vestida de frente (13) ou as peças na mão (9); nenhum abre com detalhe de perto
  gancho: { corpo_inteiro: 2, meio_corpo: 1.5, movimento: 2, andando: 1.5, kit_varias: 1.5, segurando_peca: 1.5 },
  kit: { kit_varias: 3, dobrado_pilha: 2.5, segurando_peca: 2, cabide: 1.5 },
  preco: { corpo_inteiro: 2, meio_corpo: 1.5, segurando_peca: 1, kit_varias: 1 },
  tecido: { close_tecido: 2.5, mao_no_tecido: 1.5, esticando: 1.5 },
  toque: { mao_no_tecido: 2.5, close_tecido: 2, esticando: 1 },
  resistencia: { esticando: 4, mao_no_tecido: 1.5, movimento: 1 },
  amassar: { amassando: 4, mao_no_tecido: 2, close_tecido: 1 },
  cintura: { cintura_cos: 3, mao_no_tecido: 1, meio_corpo: 1 },
  // "valoriza", "modela a silhueta", "caimento": nos criativos é a peça vestida de frente (2 em cada 3), de lado ou de costas
  caimento: { meio_corpo: 2, corpo_inteiro: 2, lateral: 2, costas: 1.5, andando: 1.5 },
  detalhe: { detalhe: 3, close_tecido: 1.5, cintura_cos: 1 },
  cor: { corpo_inteiro: 2, meio_corpo: 1.5 },
  // "regulação térmica", "fresca", "dias quentes": 33 de 35 takes são a peça vestida ou na mão; vapor só quando o vídeo cru tem
  frescor: { corpo_inteiro: 2, meio_corpo: 1.5, segurando_peca: 1, movimento: 1 },
  forro: { forro: 3, detalhe: 1.5, close_tecido: 1 },
  brinde: { brinde: 4 },
  acao: { movimento: 3, andando: 2, esticando: 1 },
  look: { calcado: 2.5, corpo_inteiro: 2.5, andando: 1 },
  tamanho: { corpo_inteiro: 2.5, andando: 1, kit_varias: 1 },
  urgencia: { kit_varias: 2, movimento: 2, andando: 1.5, corpo_inteiro: 1 },
  cta: { corpo_inteiro: 2.5, meio_corpo: 1.5, andando: 1 },
  _: { corpo_inteiro: 1, meio_corpo: 1, movimento: 1, andando: 1, lateral: 1, costas: 1 },
};
const STRONG_CUT = new Set(['brinde', 'kit', 'preco', 'detalhe', 'forro', 'tecido', 'resistencia', 'amassar', 'cta', 'toque', 'cintura']);
const PRIORITY = ['brinde', 'forro', 'kit', 'detalhe', 'tecido', 'resistencia', 'amassar', 'toque', 'cintura', 'frescor', 'look', 'caimento', 'preco', 'acao', 'cor', 'urgencia'];

export const RITMOS = {
  auto: { alvo: 1.1, min: 0.35, max: 2.6, nome: 'Igual aos seus criativos (pela fala e pelo tipo de peça)' },
  mov: { alvo: 1.0, min: 0.5, max: 1.9, nome: 'Igual ao seu criativo (.mov, ~1 s)' },
  rapido: { alvo: 0.95, min: 0.5, max: 1.7, nome: 'Rápido (~1,0 s)' },
  padrao: { alvo: 1.2, min: 0.55, max: 2.0, nome: 'Padrão das referências (~1,2 s)' },
  calmo: { alvo: 1.5, min: 0.7, max: 2.4, nome: 'Calmo (~1,5 s)' },
  bloco: { alvo: 0, min: 0.3, max: 99, nome: '1 take por bloco da legenda' },
};

// ---------- 1) takes (slots) ----------
// Itens que continuam na frase seguinte: "e uma fendinha | lateral", "cordão | pra ajustar" — o bloco sem item
// próprio herda o detalhe do anterior quando a frase não terminou (sem vírgula/ponto). Só detalhe, material,
// textura e caimento herdam (quantidade, cor e look valem só onde são ditos).
const HERDA = new Set(['parte', 'material', 'textura', 'caimento', 'prova', 'brinde']);
// a frase muda de assunto ("não laceia e | combina com | qualquer look", "… | mas corre"): não herda o item de antes
const IDEIA_NOVA = /\b(combina\w*|looks?|corre|promocao|oferta|clique|clica|garant\w*)\b/;
const PALAVRA_ITEM = { textura: 'tecido', caimento: 'caimento' };
export function itensHerdados(blocks) {
  const out = []; let ant = [], passos = 0, tempo = 0;
  const durB = b => Math.max(0, (+b.end || 0) - (+b.start || 0));
  blocks.forEach((b, i) => {
    const own = exigencia(b.text).itens;
    const prev = i > 0 ? String(blocks[i - 1].text || '').trim() : '';
    // até 2 blocos depois do item, enquanto a frase não terminou ("fendinha | lateral | que deixa tudo")
    // bloco-ponte ("e vai do | PP ao G2", "ou | rasterinha"): começa com conectivo e o PRÓXIMO bloco já traz o
    // seu item → pertence ao que vem, não ao que passou
    const prox = blocks[i + 1] ? exigencia(blocks[i + 1].text).itens : [];
    const txt = String(b.text || '').trim();
    const ponte = !own.length && prox.length && !/[.,!?;:…]$/.test(txt) && /^(e|ou|mas|que|com|pra|para|do|da|de)\b/.test(sa(txt));
    // nos seus criativos um detalhe fica ~1–1,6 s na tela: depois disso a frase segue com a peça vestida
    // ("e uma fendinha | lateral | que deixa tudo mais charmoso" → fenda, fenda, look)
    const herd = !own.length && !ponte && !IDEIA_NOVA.test(sa(txt)) && i > 0 && passos < 2 && tempo < 1.2 && !/[.,!?;:…]$/.test(prev) ? ant.filter(x => HERDA.has(x.tipo)) : [];
    out.push({ own, herd });
    if (own.length) { ant = own; passos = 0; tempo = durB(b); } else if (herd.length) { passos++; tempo += durB(b); } else { ant = []; passos = 0; tempo = 0; }
  });
  return out;
}
const textoHerdado = herd => herd.map(i => PALAVRA_ITEM[i.tipo] || i.chave).join(' ');

// Um bloco de legenda com DOIS itens ("algodão e lycra", "bolso e fenda", "preto e caramelo") vira dois
// trechos de corte, cada um começando na palavra do seu item (pelo tempo das palavras). A legenda não muda:
// só o corte, para cada material/parte/cor ganhar o seu take.
// "a lente é | polarizada", "quando você | agacha", "que ela | não": a palavra fica com a que ela puxa
const LIGA_ACENTO = /^(é|são|tá|está|estão|você|vocês|ele|ela|eles|elas|pode|podem|vai|vão|fica|ficam)$/;
const LIGA = new Set(['quando', 'enquanto', 'porque', 'pois', 'onde', 'se', 'ate', 'mesmo', 'nao', 'nem', 'sem', 'muito', 'muita', 'super', 'bem', 'mais', 'tao', 'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'com', 'pra', 'para', 'no', 'na', 'nos', 'nas', 'pelo', 'pela', 'ao', 'que', 'seu', 'sua', 'essa', 'esse', 'esta', 'este']);
const CONECTOR = new Set(['e', 'ou', 'com', 'de', 'em', 'a', 'o', 'as', 'os', 'no', 'na', 'nos', 'nas', 'do', 'da', 'um', 'uma', 'uns', 'umas', 'tambem', 'mais', 'tem', 'e']);
// a frase do bloco (do último ponto até o próximo) fala de brinde/ganhar/levar junto?
function ctxBrindeDe(blocks, i) {
  let a = i, z = i;
  while (a > 0 && !/[.!?…]\s*$/.test(String(blocks[a - 1].text || ''))) a--;
  while (z < blocks.length - 1 && !/[.!?…]\s*$/.test(String(blocks[z].text || ''))) z++;
  return CTX_BRINDE.test(sa(blocks.slice(a, z + 1).map(b => b.text).join(' ')));
}
export function dividirPorItens(blocks) {
  const out = [];
  blocks.forEach((b, i) => {
    const ws = (b.words || []).filter(w => w && w.start != null && w.ok !== false && w.w);
    const base = { ...b, orig: b.orig ?? i };
    const ctx = ctxBrindeDe(blocks, i) ? ' brinde' : '';
    if (ws.length < 2 || ws.length !== (b.words || []).length || exigencia(b.text + ctx).itens.length < 2) { out.push(base); return; }
    const itensDe = (w) => exigencia(w + ctx).itens.filter(it => ['material', 'parte', 'cor', 'look', 'textura', 'caimento', 'prova', 'brinde', 'termico', 'agua', 'conceito'].includes(it.tipo)).map(it => it.tipo + ':' + it.chave);
    const cortes = []; let atual = null;
    ws.forEach((w, j) => {
      const its = itensDe(w.w); if (!its.length) return;
      // corta só quando começa um item DIFERENTE ("toque macio" é um item só; "algodão | e lycra" são dois)
      if (atual && j > 0 && its.some(x => !atual.has(x))) { let c = j; const lim = cortes.length ? cortes[cortes.length - 1] : 0; while (c - 1 > lim && j - c < 2 && CONECTOR.has(sa(ws[c - 1].w).replace(/[^a-z]/g, ''))) c--; cortes.push(c); atual = new Set(its); }
      else atual = new Set([...(atual || []), ...its]);
    });
    let ini = [0, ...cortes.filter((c, k, a) => c > 0 && (k === 0 || c > a[k - 1]))];
    // cada item falado é um take, mesmo rápido ("poliéster | lyocell | e viscose"): a imagem pode entrar uma
    // fração antes da palavra (até 0,16 s) para o pedaço caber; só junta com o vizinho o que não cabe nem assim
    const MIN = 0.2;
    const tIni = (k, pre) => k === 0 ? b.start : +Math.max(ws[ini[k]].start - pre, (ws[ini[k] - 1].end ?? ws[ini[k]].start - pre) - (pre > 0.09 ? 0.06 : 0)).toFixed(3);
    const durs = (pre) => ini.map((c, k) => (k + 1 < ini.length ? tIni(k + 1, pre) : b.end) - tIni(k, pre));
    let pre = 0.09;
    if (durs(pre).some(d => d < MIN)) pre = 0.16;
    for (let guard = 0; guard < 8 && ini.length > 1; guard++) {
      const d = durs(pre); const k = d.findIndex(x => x < MIN); if (k < 0) break;
      ini.splice(k + 1 < ini.length ? k + 1 : k, 1); // junta o pedaço curto com o seguinte (ou o último com o anterior)
    }
    if (ini.length < 2) { out.push(base); return; }
    const partes = ini.map((c, k) => { const fim = k + 1 < ini.length ? ini[k + 1] : ws.length; return ws.slice(c, fim); });
    partes.forEach((ps, k) => out.push({ ...base, text: ps.map(w => w.w).join(' '), words: ps, start: tIni(k, pre), end: k + 1 < partes.length ? tIni(k + 1, pre) : b.end, pedaco: k + 1 }));
  });
  return out;
}

// v99: a janela de cada brinde (js/brindes.js): começa NA palavra dele e vai até a vírgula ou o "e"; o último, até o
// ponto. Aqui os blocos da legenda são cortados nessas palavras e marcados (brJ = nº da janela): cada janela é UM take.
// Sem o tempo de cada palavra (legenda editada à mão), o tempo é repartido pelo tamanho das palavras.
function palavrasDosBlocos(blocks) {
  const W = [];
  blocks.forEach((b, bi) => {
    const ws = (b.words || []).filter(w => w && w.w && w.start != null && w.ok !== false);
    if (ws.length && ws.length === (b.words || []).length) { ws.forEach((w, k) => W.push({ w: w.w, s: k ? +w.start : Math.min(+b.start, +w.start), e: +(w.end ?? w.start), bi, ref: w })); return; }
    const ps = String(b.text || '').split(/\s+/).filter(Boolean), tot = ps.reduce((a, x) => a + x.length + 1, 0) || 1; let c = 0;
    for (const x of ps) { const t0 = b.start + (b.end - b.start) * c / tot; c += x.length + 1; const t1 = b.start + (b.end - b.start) * c / tot; W.push({ w: x, s: +t0.toFixed(3), e: +t1.toFixed(3), bi, ref: { w: x, start: +t0.toFixed(3), end: +t1.toFixed(3) } }); }
  });
  return W;
}
function dividirPorBrindes(blocks) {
  if (!BRINDE.tem || !BRINDE.itens.length) return blocks;
  const W = palavrasDosBlocos(blocks), jan = janelasDosBrindes(W, BRINDE.itens); if (!jan.length) return blocks;
  const dono = W.map((x, i) => { const q = jan.findIndex(J => i >= J.a && i < J.b); return q + 1; });
  const out = [];
  blocks.forEach((b, bi) => {
    const ks = []; W.forEach((x, i) => { if (x.bi === bi) ks.push(i); });
    const base = { ...b, orig: b.orig ?? bi }; if (!ks.length) { out.push(base); return; }
    const grupos = []; for (const i of ks) { const u = grupos[grupos.length - 1]; if (u && u.d === dono[i]) u.ks.push(i); else grupos.push({ d: dono[i], ks: [i] }); }
    grupos.forEach((g, q) => {
      const t0 = q ? W[g.ks[0]].s : b.start, t1 = q + 1 < grupos.length ? W[grupos[q + 1].ks[0]].s : b.end;
      out.push({ ...base, start: t0, end: t1, ...(grupos.length > 1 ? { text: g.ks.map(i => W[i].w).join(' '), words: g.ks.map(i => W[i].ref), pedaco: q + 1 } : {}), ...(g.d ? { brJ: g.d, brId: jan[g.d - 1].id } : {}) });
    });
  });
  return out;
}
export function segmentSlots(blocks, audioDur, ritmoKey = 'mov', videos = null, opts = {}) {
  if (videos) { const L = videos.flatMap(v => v.shots || []).filter(sh => !ehBrinde(sh)); setFoco(L); setConceitos(L); }
  if (ritmoKey === 'auto') { const r = segmentarPorPalavra(blocks, audioDur, { ...opts, videos }); if (r) return r; ritmoKey = 'mov'; }
  blocks = dividirPorItens(dividirPorBrindes(blocks));
  const brJ = blocks.map(b => b.brJ || 0);   // janela do brinde de cada pedaço (0 = produto)
  const marcaBr = (sl, i) => { if (brJ[i]) { sl.brindeItem = blocks[i].brId; sl.brindeJanela = true; } return sl; };
  const R = RITMOS[ritmoKey] || RITMOS.mov;
  const n = blocks.length;
  const S = blocks.map(b => b.start).concat([audioDur]);
  const cats = blocks.map(b => catsFala(b.text)); // sempre da fala atual (o bloco pode ter sido editado)
  const ctaIdx = cats.findIndex(c => c.includes('cta'));
  const H = itensHerdados(blocks);
  // "com esse kit | de 6 shorts" é UMA coisa (as peças juntas): quantidade com ou sem número conta como o mesmo item
  const itens = H.map(h => (h.own.length ? h.own : h.herd).map(i => i.tipo === 'qtd' ? 'qtd' : i.tipo + ':' + i.chave));
  // sincronia com o que existe nos vídeos: um take que pede um item (fenda, nylon, 3 peças…) não pode ser mais
  // longo que os trechos que mostram esse item — senão nenhum cabe e entra outra coisa no lugar
  const shotsAll = videos ? videos.flatMap(v => v.shots || []).filter(sh => !(sh.problemas || []).includes('pessoa_oposta')) : [];
  const cacheDur = new Map();
  const durMaxItem = (i, j) => {
    if (!shotsAll.length || !itens.slice(i, j + 1).some(x => x.length)) return Infinity;
    const herd = H[i].own.length ? '' : textoHerdado(H[i].herd);
    const fala = (herd ? herd + ' ' : '') + blocks.slice(i, j + 1).map(b => b.text).join(' ');
    if (cacheDur.has(fala)) return cacheDur.get(fala);
    const sl = { fala };
    let best = -Infinity, dur = 0;
    for (const sh of shotsAll) { const l = literalScore(sh, sl); if (l > best + 1e-9) { best = l; dur = 0; } if (l >= best - 1e-9) dur = Math.max(dur, sh.end - sh.start); }
    // vale só quando existe trecho que mostra de verdade; abaixo disso (lit < 4) não há o que proteger
    let r = Infinity;
    if (best >= 4) { let m = 0; for (const sh of shotsAll) if (literalScore(sh, sl) >= Math.max(4, best - 2)) m = Math.max(m, sh.end - sh.start); r = m; }
    cacheDur.set(fala, r); return r;
  };
  if (ritmoKey === 'bloco') {
    const slots = []; let i = 0;
    while (i < n) { let j = i; while (j + 1 < n && (brJ[i] ? brJ[j + 1] === brJ[i] : S[j + 1] - S[i] < R.min && !brJ[j + 1])) j++; slots.push([i, j]); i = j + 1; }
    return slots.map(([i, j], k) => marcaBr(makeSlot(k, i, j, blocks, S, cats, H), i));
  }
  const best = new Array(n + 1).fill(Infinity), prev = new Array(n + 1).fill(-1);
  best[0] = 0;
  // janela de até 6 s por take; se um bloco sozinho passar disso (legenda colada sem tempo das palavras), aceita
  for (const janela of [6, Infinity]) {
  if (janela === Infinity) { if (best[n] < Infinity) break; best.fill(Infinity); prev.fill(-1); best[0] = 0; }
  for (let j = 0; j < n; j++) {
    for (let i = j; i >= 0 && S[j + 1] - S[i] <= janela; i--) {
      if (best[i] === Infinity) continue;
      const D = S[j + 1] - S[i];
      // v99: a janela do brinde é um take só, inteiro, por mais curto que seja; nenhum outro take entra nela
      if (brJ[i] || brJ[j]) {
        const certo = brJ[i] && brJ[i] === brJ[j] && brJ[i - 1] !== brJ[i] && brJ[j + 1] !== brJ[j];
        const c = certo ? 0 : 1000 * (1 + j - i); if (best[i] + c < best[j + 1]) { best[j + 1] = best[i] + c; prev[j + 1] = i; } continue;
      }
      const first = i === 0, last = j === n - 1;
      const isCta = ctaIdx >= 0 && i >= ctaIdx;
      const temPreco = cats.slice(i, j + 1).some(c => c.includes('preco'));
      const T = first ? Math.max(R.alvo, 1.4) : isCta ? Math.max(R.alvo, 1.5) : temPreco ? Math.max(R.alvo, 1.3) : R.alvo;
      const mx = first ? Math.max(R.max, 2.6) : (last || isCta ? Math.max(R.max, 3.2) : temPreco ? Math.max(R.max, 3.0) : R.max);
      let c = ((D - T) / T) ** 2 * 4;
      // bloco que cita um item (material, cor, parte, peça do look) pode ser curto: o take rápido também mostra
      const minimo = itens.slice(i, j + 1).some(x => x.length) ? (blocks.slice(i, j + 1).every(b => b.pedaco) ? 0.2 : Math.min(R.min, 0.4)) : R.min;
      if (D < minimo) c += 20 + (minimo - D) * 40;
      if (D > mx) c += 20 + (D - mx) * 12;
      const dItem = durMaxItem(i, j);
      if (D > dItem + 0.02) c += 6 + (D - dItem) * 12;
      for (let m = i + 1; m <= j; m++) {
        if (brJ[m]) c += 1000;
        const novo = cats[m].filter(x => STRONG_CUT.has(x) && !cats[m - 1].includes(x));
        if (novo.length) c += 1.5;
        if (m === ctaIdx) c += 6;
        // lista de itens ("nylon, algodão e lycra"): nunca dois itens diferentes no mesmo take
        if (itens[m].length && itens[m - 1].length && itens[m].some(x => !itens[m - 1].includes(x))) c += 14;
        else if (itens[m].length && itens.slice(i, m).some(x => x.length) && itens[m].some(x => !itens.slice(i, m).flat().includes(x))) c += 10;
      }
      if (best[i] + c < best[j + 1]) { best[j + 1] = best[i] + c; prev[j + 1] = i; }
    }
  }
  }
  const ranges = [];
  for (let j = n; j > 0; j = prev[j]) { if (prev[j] < 0) { ranges.push([0, j - 1]); break; } ranges.push([prev[j], j - 1]); }
  return ranges.reverse().map(([i, j], k) => marcaBr(makeSlot(k, i, j, blocks, S, cats, H), i));
}

// ---------- corte por PALAVRA, aprendido dos seus 22 criativos de referência ----------
// Medido nos criativos: 84% dos cortes caem no começo de uma palavra (mediana 0,00 s), mas só 54% no começo de
// um bloco da legenda — o editor corta no meio da frase. O ritmo vem do tipo de peça (regatas ~0,9 s por take,
// pijama/camisola ~1,05 s, bermuda/shorts ~1,2 s, calças ~1,4 s) e a chance de corte em cada palavra vem de um
// modelo treinado nos cortes reais: corta-se depois de "sem", "com", "e", "mas", "ainda", "você"… (a imagem troca
// na palavra que importa), quase nunca depois de "o", "em", "de"; pausa e fim de frase puxam o corte.
const CORTE_FUNC = ["e", "com", "sem", "pra", "para", "de", "em", "o", "a", "que", "do", "da", "no", "na", "um", "uma", "por", "mas", "ainda", "tem", "voce", "ja", "so", "vem", "mais", "esse", "essa", "sua", "seu", "te"];
const CORTE_W = [-1.174, 0.283, -0.063, 0.596, 0.175, -0.53, 0.074, 0.118, 0.074, -0.204, -0.267, 0.075, -0.046, -0.112, -0.386, -0.378, -0.345, -0.048, 0.435, 0.271, -0.119, -0.088, -0.665, -0.162, -0.192, -0.018, 0.105, 0.347, 0.01, -0.23, 0.773, -0.23, -0.23, 0.049, -0.533, -0.275, -0.152, -0.003, -0.168, -0.383, 0.12, 0.248, -0.079, -0.511, 0.023, -0.094, 0.154, -0.339, 0.456, -0.368, 0.181, 0.526, 0.614, 0.988, 0.133, 0.018, -0.518, -0.728, -0.943, -0.275, -0.287, -0.394, -0.252, -0.359, -0.497, 0.181, -0.05, 0.187, 0.555, 0.606, 0.51, 0.555, 0.494, 0.49, 0.226, 0.19, -0.39, -0.002, -0.079, -0.161, -0.205];
const CORTE_CONECT = new Set(['e', 'que', 'com', 'sem', 'pra', 'para', 'mas', 'ainda', 'tambem', 'nao', 'nem', 'se', 'ou', 'porque', 'quando', 'entao', 'alem', 'agora']);
const CORTE_PRENDE = new Set(['de', 'em', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'o', 'a', 'os', 'as', 'por', 'pelo', 'pela', 'seu', 'sua', 'te', 'e', 'que', 'com', 'sem', 'pra', 'para', 'mais', 'muito', 'tao', 'esse', 'essa', 'nesse', 'nessa', 'ao']);
const CORTE_NUMS = new Set(['um', 'uma', 'dois', 'duas', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'doze', 'cem', 'noventa', 'oitenta']);
const sw = t => sa(t).replace(/[^a-z0-9]+/g, '');
const fimOracao = w => /[.,!?;:…]$/.test(w);
// segundos por take medidos nos criativos, por tipo de peça
const RITMO_PECA = [[/\b(regatas?|blusas?|croppeds?|tops?|camisetas?|bodys?)\b/, 0.92], [/\b(pijamas?|pajamas?|camisolas?|baby ?dolls?|short ?dolls?)\b/, 1.07],
  [/\b(bermudas?|shorts?)\b/, 1.2], [/\b(calcas?|calsas?|caussas?|cacos|capris?|pantalonas?|leggings?|jeans|saias?|vestidos?|macacao|macacoes)\b/, 1.42]];
export function ritmoDaPeca(produto, fala = '') {
  const p = sa(produto); for (const [re, v] of RITMO_PECA) if (re.test(p)) return v;
  // sem o nome do produto (o campo não aparece na tela): a peça anunciada sai da narração. Vale mais a peça do
  // "kit de N …", a que vem depois de "esse/essa/dessa" e a citada primeiro; peça do look ("combina com regata") vale pouco.
  const f = sa(fala); const pts = new Map(); let primeiro = null, pi = Infinity;
  for (const [re, v] of RITMO_PECA) for (const m of f.matchAll(new RegExp(re.source, 'g'))) {
    const antes = f.slice(Math.max(0, m.index - 40), m.index);
    let w = 1;
    if (/\b(kit|combo|pack) (de|com) (\w+ )?$|\b(\d+|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|doze) (lind[oa]s? )?$|\b(d?ess[ea]s?|d?est[ea]s?|noss[ao]s?|nov[ao]s?) $/.test(antes)) w += 2;
    if (/\bcombina\w* com\b|\b(com|e|ou) $/.test(antes) && !/\bkit\b/.test(antes)) w -= 0.6;
    pts.set(v, (pts.get(v) || 0) + w);
    if (m.index < pi) { pi = m.index; primeiro = v; }
  }
  if (primeiro !== null) pts.set(primeiro, pts.get(primeiro) + 1.5);
  let best = 1.1, bv = 0; for (const [v, n] of pts) if (n > bv) { bv = n; best = v; }
  return best;
}
function chanceDeCorte(W, i, pesos = CORTE_W) {
  const w = W[i], p = W[i - 1];
  const tw = sw(w.w), tp = sw(p.w);
  const gap = Math.max(0, w.s - p.e);
  const jan = (a, b) => W.slice(Math.max(0, a), Math.min(W.length, b)).map(x => x.w).join(' ');
  const itensAqui = exigencia(jan(i, i + 2)).itens.map(x => x.tipo + x.chave);
  const itensAntes = new Set(exigencia(jan(i - 3, i)).itens.map(x => x.tipo + x.chave));
  const catAqui = catsFala(jan(i, i + 2)), catAntes = new Set(catsFala(jan(i - 3, i)));
  let a = 0; for (let k = i - 1; k >= 0 && !fimOracao(W[k].w); k--) a++;
  let b = 0; for (let k = i; k < W.length && !fimOracao(W[k].w); k++) b++;
  const f = [1, /[.!?…]$/.test(p.w) ? 1 : 0, /[,;:]$/.test(p.w) ? 1 : 0, Math.min(gap, 0.5) / 0.5, w.ini ? 1 : 0, CORTE_CONECT.has(tw) ? 1 : 0,
    CORTE_PRENDE.has(tp) && !fimOracao(p.w) ? 1 : 0, itensAqui.some(x => !itensAntes.has(x)) ? 1 : 0, catAqui.some(x => !catAntes.has(x)) ? 1 : 0,
    /^\d/.test(tw) || CORTE_NUMS.has(tw) ? 1 : 0, w.s < 2.5 ? 1 : 0, tw.length <= 2 ? 1 : 0, /^(nao|nem)$/.test(tw) ? 1 : 0,
    a === 1 ? 1 : 0, a === 2 ? 1 : 0, a === 3 ? 1 : 0, a >= 4 ? 1 : 0, b === 0 ? 1 : 0, b === 1 ? 1 : 0,
    tw.length >= 4 && !CORTE_FUNC.includes(tw) ? 1 : 0, tp.length >= 4 && !CORTE_FUNC.includes(tp) ? 1 : 0,
    ...CORTE_FUNC.map(x => tw === x ? 1 : 0), ...CORTE_FUNC.map(x => tp === x ? 1 : 0)];
  let z = 0; for (let j = 0; j < f.length; j++) z += pesos[j] * f[j];
  return z;
}
const ITEM_TIPOS = new Set(['material', 'parte', 'cor', 'look', 'textura', 'caimento', 'prova', 'brinde', 'termico', 'agua', 'conceito']);
// Ritmo medido nos 22 criativos de referência (653 takes). Cada take dividido pelo ritmo da peça do criativo
// (regata 0,92 · pijama 1,07 · shorts 1,2 · calça 1,42): a mediana real fica em 0,98 do ritmo da peça. O que a fala
// diz muda o tempo do take: caimento 1,36×, amassar 1,30×, look 1,21×, toque 1,17×, ação 1,13×, preço no começo
// 1,11×; CTA 0,85×, brinde 0,92×, "oito cores" 0,66–0,92×; sem categoria 0,94×. Os 10% mais curtos de cada
// categoria ficam em 0,65–0,85× nas falas de produto e em 0,5× nas outras.
const RITMO_CAT = { caimento: 1.36, amassar: 1.3, look: 1.21, toque: 1.17, detalhe: 1.15, acao: 1.13, preco: 1.11, gancho: 1.07, frescor: 1.05, tecido: 1.04, resistencia: 1.02, cintura: 1.0, kit: 1.0, urgencia: 1.0, tamanho: 1.0, brinde: 0.92, forro: 0.86, cta: 0.85, cor: 0.8 };
const CAT_LENTA = new Set(['caimento', 'amassar', 'look', 'toque', 'acao', 'frescor', 'tecido', 'resistencia', 'cintura', 'detalhe']);
const CAT_RAPIDA = new Set(['cor', 'preco', 'urgencia', 'kit']);
export function fatorDaFala(cats, pos = 0) {
  if (!cats.length) return 0.94;
  // média dos fatores do que a fala cita (o máximo puxaria os takes longos, que citam mais coisas)
  const f = c => c === 'cor' ? (pos < 0.5 ? 0.66 : 0.8) : c === 'preco' && pos >= 0.5 ? 1.0 : (RITMO_CAT[c] || 1);
  return cats.reduce((a, c) => a + f(c), 0) / cats.length;
}
// o mais curto que um take pode ser (em fração do ritmo da peça): 0,65 nas falas de produto, 0,5 nas outras e 0,4
// na oferta/urgência/cores da segunda metade, onde as referências cortam mais rápido
export function minimoDaFala(cats, pos = 0) {
  if (cats.some(c => CAT_LENTA.has(c))) return 0.65;
  if (cats.length && cats.every(c => c === 'cor')) return 0.3; // v94: "preta, | azul e | bege": cada cor um take rápido
  if (pos >= 0.5 && cats.some(c => CAT_RAPIDA.has(c))) return 0.4;
  return 0.5;
}
// velocidade escolhida pela pessoa (1 = igual às referências; 1,15 = 15% mais lento…)
export let VELOCIDADE = 1;
export const CAL_RITMO = 0.96;
export function setVelocidade(v) { VELOCIDADE = Math.min(1.6, Math.max(0.7, +v || 1)); }
export function segmentarPorPalavra(blocks, audioDur, { produto = '', videos = null, alvo = 0, lam = 1, pesos = CORTE_W } = {}) {
  if (!blocks.length) return null;
  const W = []; let total = 0;
  blocks.forEach((b, bi) => (b.words || []).forEach((w, k) => { total++; if (w && w.w && w.start != null && w.ok !== false && isFinite(w.start)) W.push({ w: w.w, s: +w.start, e: +(w.end ?? w.start), bi, k, ini: k === 0, ref: w }); }));
  // sem o tempo de cada palavra (legenda editada à mão, colada sem áudio) fica a divisão por bloco
  if (W.length < 4 || W.length < total * 0.9 || blocks.some(b => !(b.words || []).some(w => w && w.start != null && w.ok !== false))) return null;
  for (let i = 1; i < W.length; i++) if (W[i].s < W[i - 1].s) W[i].s = W[i - 1].s + 0.01; // alinhamento fora de ordem num ponto
  // CAL_RITMO: medido contra os 609 cortes dos 22 criativos de referência, o estúdio fazia takes ~4% mais longos
  // (menos takes) do que o editor; 0,96 zera esse desvio (erro no nº de takes de 9% para 6%).
  const T = (alvo || ritmoDaPeca(produto, W.map(x => x.w).join(' ')) * CAL_RITMO) * VELOCIDADE;
  const dur = Math.max(audioDur, W[W.length - 1].e);
  // candidatos: início do 1º bloco e o começo de cada palavra (no começo do bloco, o tempo do bloco)
  const tCand = (i) => W[i].ini ? +blocks[W[i].bi].start : W[i].s;
  const cand = [{ t: +blocks[0].start || 0, z: 0, i: 0 }];
  for (let i = 1; i < W.length; i++) cand.push({ t: Math.max(cand[cand.length - 1].t + 0.01, tCand(i)), z: chanceDeCorte(W, i, pesos), i });
  cand.push({ t: dur, z: 0, i: W.length, fim: true });
  // itens citados (material, parte, cor, brinde…): cada um com o seu take, como nos criativos
  const ctxB = blocks.map((b, i) => ctxBrindeDe(blocks, i) ? ' brinde' : '');
  // v94: o item de cada palavra é lido com as palavras de antes ("clica no botão" é o CTA, não o botão da peça; "à prova
  // d'água", "frente anatômica", "não escorrega" são um item só): marcado na 1ª palavra dele, e o corte não cai no meio
  const chavesDe = (a, b) => new Set(exigencia(W.slice(a, b + 1).map(x => x.w).join(' ') + ctxB[W[b].bi]).itens.filter(it => ITEM_TIPOS.has(it.tipo)).map(it => it.tipo + ':' + it.chave));
  const itemW = W.map(() => []);
  const spans = [];
  for (let i = 0; i < W.length; i++) {
    const com = chavesDe(Math.max(0, i - 3), i), sem = i > 0 ? chavesDe(Math.max(0, i - 3), i - 1) : new Set();
    for (const key of com) {
      if (sem.has(key) || itemW[i].includes(key)) continue;
      let j = i; while (j > Math.max(0, i - 3) && !chavesDe(j, i).has(key)) j--;
      if (!chavesDe(j, i).has(key) || W[j].bi !== W[i].bi) continue;
      if (!itemW[j].includes(key)) itemW[j].push(key);
      if (j < i) spans.push([j, i]);
    }
  }
  // v94: o que as descrições dos takes mostram também é item ("lente polarizada", "agachando", "armação de acetato",
  // "estojo"…): a palavra que cita algo que um take mostra puxa o corte para ela, como um material ou uma parte
  const shotsVoc = videos ? videos.flatMap(v => v.shots || []).filter(sh => !ehBrinde(sh)) : [];
  if (shotsVoc.length) { setVocab(shotsVoc); if (VOC) W.forEach((x, i) => { if (itemW[i].length) return; for (const t of termosFala(x.w)) if (VOC.some(b => casaT(t, b))) { itemW[i].push('termo:' + t); break; } }); }
  // v84: palavras do brinde (o nome digitado, um brinde conhecido citado como brinde, "de brinde / de presente…"):
  // o take do brinde começa com a palavra (no máximo ~0,4 s antes, o artigo), nunca segundos antes dela
  const Wt = W.map(x => tokensDe(x.w)[0] || '');
  // v99: as janelas dos brindes citados (na palavra, até a vírgula/"e"; o último até o ponto)
  const jan = BRINDE.tem && BRINDE.itens.length ? janelasDosBrindes(W, BRINDE.itens, dur) : [];
  const brW = BRINDE.tem && !jan.length ? W.map((x, i) => (BRINDE.re && BRINDE.re.test(sa(x.w))) || itemW[i].some(t => t.startsWith('brinde:')) || (Wt[i] === 'gratis' ? !/^(frete|entrega)$/.test(Wt[i - 1] || '') : BRINDE_FORTE.test(Wt[i])) || (Wt[i] === 'presente' && Wt[i - 1] === 'de')) : null;
  // a frase escolhida: o corte cai exatamente na 1ª palavra dela
  let fr = null; if (BRINDE.tem) for (const P of BRINDE.frases || []) { fr = acharFrase(Wt, P); if (fr) break; }
  // v93: qual brinde da lista cada palavra cita; o take de cada um não passa do maior take que existe dele
  const brI = BRINDE.tem && BRINDE.itens.length && !jan.length ? W.map(x => { const it = itemDaFala(x.w); return it ? it.id : null; }) : null;
  const durBr = new Map(); if (brI && videos) for (const v of videos) for (const sh of v.shots || []) if (sh.pool === 'brinde') { const id = itemDoTake(sh); if (id) durBr.set(id, Math.max(durBr.get(id) || 0, sh.end - sh.start)); }
  const kF = fr ? fr[0] : -1;
  const shotsAll = videos ? videos.flatMap(v => v.shots || []).filter(sh => !(sh.problemas || []).includes('pessoa_oposta')) : [];
  const cacheDur = new Map();
  const durMaxItem = (a, b) => {
    if (!shotsAll.length) return Infinity;
    const fala = W.slice(a, b).map(x => x.w).join(' ');
    if (cacheDur.has(fala)) return cacheDur.get(fala);
    const sl = { fala }; let best = -Infinity;
    for (const sh of shotsAll) best = Math.max(best, literalScore(sh, sl));
    let r = Infinity;
    if (best >= 4) { let m = 0; for (const sh of shotsAll) if (literalScore(sh, sl) >= Math.max(4, best - 2)) m = Math.max(m, sh.end - sh.start); r = m; }
    cacheDur.set(fala, r); return r;
  };
  // um take mostra todos os itens destas palavras (cada um pela sua palavra, com a vizinha para dar o contexto)
  const litW = new Map(), cacheUm = new Map();
  const mostraW = (sh, k) => { const kk = sh.id + '|' + k; if (!litW.has(kk)) { const f = W.slice(Math.max(0, k - 1), k + 2).map(x => x.w).join(' ') + ctxB[W[k].bi]; litW.set(kk, literalScore(sh, { fala: f }) >= (exigencia(f).itens.length ? 3 : 2)); } return litW.get(kk); };
  const umTakeMostra = ks => { if (!shotsAll.length) return true; const key = ks.join(','); if (!cacheUm.has(key)) cacheUm.set(key, shotsAll.some(sh => ks.every(k => mostraW(sh, k)))); return cacheUm.get(key); };
  const cacheCat = new Map();
  const catsDe = (wa, wb) => { const k = wa * 4096 + wb; if (!cacheCat.has(k)) cacheCat.set(k, catsFala(W.slice(wa, wb).map(x => x.w).join(' '))); return cacheCat.get(k); };
  const custo = (ci, cj) => {
    const a = cand[ci], b = cand[cj], D = b.t - a.t;
    const pri = ci === 0, ult = !!b.fim;
    const mx = pri || ult ? 3.5 : 2.6;
    const wa = a.i, wb = b.i; // palavras [wa, wb)
    for (const J of jan) if (wa < J.b && wb > J.a) return wa === J.a && wb === J.b ? 0 : 1000 * (1 + wb - wa);
    const cats = catsDe(wa, wb), pos = a.t / dur;
    // o alvo deste take vem do que a fala diz (referências): produto devagar, oferta/urgência/cores rápido no fim
    const Tl = T * fatorDaFala(cats, pos);
    let c = lam * ((D - Tl) / Tl) ** 2 - (b.fim ? 0 : b.z);
    const its = new Map(); for (let k = wa; k < wb; k++) for (const x of itemW[k]) if (!its.has(x)) its.set(x, k);
    const soCor = its.size > 0 && [...its.keys()].every(x => x.startsWith('cor:')) && !cats.some(c => CAT_LENTA.has(c));
    const minimo = Math.max(0.35, T * (soCor ? 0.3 : minimoDaFala(cats, pos))); // v94: "preta, | azul e | bege" — cada cor um take rápido
    if (D < minimo) c += 30 + (minimo - D) * 40;
    if (D > mx) c += 30 + (D - mx) * 10;
    // itens diferentes no mesmo take: nas referências "tecnologia anti-odor, regulação térmica e decote em V" é um take
    // só de ~1,4 s; a separação é só um empurrão, o ritmo manda
    if (its.size >= 2) {
      // v94: um take que mostra tudo o que a fala cita ("a lente é polarizada": o close da lente) não precisa de corte;
      // se nenhum take mostra todos os itens juntos, cada um pede a sua imagem
      const um = umTakeMostra([...its.values()]);
      const ks = [...its.values()].sort((x, y) => x - y); for (let q = 1; q < ks.length; q++) c += (W[ks[q]].s - W[ks[q - 1]].s < 0.9 ? 0.5 : 2.5) + (um ? 0 : 0.5);
    }
    // v94: cores em lista ("preto, azul e bege") são imagens diferentes (cada cor com a peça dela), como nas referências
    { let nc = 0; for (const x of its.keys()) if (x.startsWith('cor:')) nc++; if (nc >= 2 && !umTakeMostra([...its].filter(([x]) => x.startsWith("cor:")).map(([, k]) => k))) c += 9 * (nc - 1); }
    if (its.size) { const k0 = Math.min(...its.values()); const atraso = W[k0].s - a.t; if (atraso > 0.8) c += 2 * (atraso - 0.8); } // o take do item entra com a palavra
    // v94: o corte não separa uma palavra da que ela puxa ("que não | escorrega", "o cano | alto", "de | couro")
    if (!b.fim && wb > wa && (LIGA.has(sa(W[wb - 1].w).replace(/[^a-z]/g, '')) || LIGA_ACENTO.test(String(W[wb - 1].w).toLowerCase())) && !(brI && brI[wb])) c += 1.5; // o brinde corta NA palavra dele
    if (kF > 0 && wa < kF && kF < wb) c += 1000; // nenhum take atravessa o começo da frase do brinde
    for (const [j, i] of spans) if ((wa > j && wa <= i) || (wb > j && wb <= i)) c += 3; // "à prova | d'água" não
    if (brI) { // v93: cada brinde citado com o seu take, que começa na palavra dele (no máximo o artigo antes)
      let k0 = -1; const vis = new Set(); for (let k = wa; k < wb; k++) if (brI[k]) { if (k0 < 0) k0 = k; vis.add(brI[k]); }
      if (vis.size >= 2) c += 1000;
      if (k0 >= 0) { const at = W[k0].s - a.t; if (at > 0.45) c += 30 + 40 * (at - 0.45); const dB = durBr.get(brI[k0]); if (dB && D > Math.max(dB, minimo) + 0.02) c += 6 + (D - dB) * 10; }
    }
    // v96: brinde citado sem ninguém ter cadastrado ("relógio tático e óculos de sol"): cada um na sua palavra também
    if (!brI) { const bk = [...its].filter(([x]) => x.startsWith('brinde:')).map(([, k]) => k); if (bk.length) { c += 6 * (bk.length - 1); const at = W[Math.min(...bk)].s - a.t; if (at > 0.45) c += 6 + 12 * (at - 0.45); } }
    if (brW && kF < 0) { let kb = -1; for (let k = wa; k < wb; k++) if (brW[k]) { kb = k; break; } if (kb >= 0) { const at = W[kb].s - a.t; if (at > 0.45) c += 6 + 12 * (at - 0.45); for (let k = kb; k < wb - 1; k++) if (/[.!?…]$/.test(W[k].w)) { c += 5; break; } } } // o brinde não segue na frase seguinte ("…para completar. | Mas corre")
    // o take do item cabe no trecho que mostra o item — mas nunca abaixo do ritmo das referências (um close curto
    // não acelera o vídeo: entra outra imagem que caiba)
    if (its.size) { const dI = Math.max(durMaxItem(wa, wb), Tl); if (D > dI + 0.02) c += 4 + (D - dI) * 8; }
    return c;
  };
  const n = cand.length, N = Math.max(2, Math.round(dur / T));
  const K = N + 3 + jan.length, INF = 1e18;
  const best = Array.from({ length: n }, () => new Float64Array(K + 1).fill(INF)), prev = Array.from({ length: n }, () => new Int32Array(K + 1).fill(-1));
  best[0][0] = 0;
  for (let j = 1; j < n; j++) for (let i = j - 1; i >= 0; i--) {
    if (cand[j].t - cand[i].t > 6.5 && !jan.some(J => J.a === cand[i].i && J.b === cand[j].i)) { if (cand[j].t - cand[i].t > 14) break; continue; }
    let c = null;
    for (let k = 0; k < K; k++) { if (best[i][k] >= INF) continue; if (c === null) c = custo(i, j); const v = best[i][k] + c; if (v < best[j][k + 1]) { best[j][k + 1] = v; prev[j][k + 1] = i; } }
  }
  // número de takes: o do ritmo da peça, com folga de até 3 para cima ou para baixo quando a fala pede
  let kBest = -1, vBest = INF;
  for (let k = 1; k <= K; k++) { const v = best[n - 1][k] + 0.8 * Math.abs(k - N); if (v < vBest) { vBest = v; kBest = k; } }
  if (kBest < 0) return null;
  const idx = []; for (let j = n - 1, k = kBest; k > 0; k--) { const i = prev[j][k]; idx.push(i); j = i; }
  idx.reverse(); // índices de candidato no início de cada take
  const inicioTake = new Set(idx.filter(c => c > 0).map(c => cand[c].i));
  // pedaços: trechos de palavras do mesmo bloco dentro do mesmo take (a legenda não muda)
  const pecas = []; const takeDaPeca = [];
  let take = -1;
  W.forEach((x, i) => {
    const novoTake = i === 0 || inicioTake.has(i);
    if (novoTake) take++;
    const ult = pecas[pecas.length - 1];
    if (!ult || novoTake || ult._bi !== x.bi) { pecas.push({ _bi: x.bi, _w: [] }); takeDaPeca.push(take); }
    pecas[pecas.length - 1]._w.push(x);
  });
  const nPorBloco = new Map(); pecas.forEach(p => nPorBloco.set(p._bi, (nPorBloco.get(p._bi) || 0) + 1));
  const contador = new Map();
  const blocos2 = pecas.map((p, k) => {
    const b = blocks[p._bi]; const n2 = nPorBloco.get(p._bi); const q = (contador.get(p._bi) || 0) + 1; contador.set(p._bi, q);
    const ws = p._w.map(x => x.ref);
    const start = q === 1 ? +b.start : p._w[0].s;
    const prox = pecas[k + 1];
    const end = q === n2 ? +b.end : (prox ? prox._w[0].s : +b.end);
    const o = { ...b, text: n2 > 1 ? p._w.map(x => x.w).join(' ') : b.text, words: n2 > 1 ? ws : b.words, start, end, orig: b.orig ?? p._bi };
    if (n2 > 1) o.pedaco = q; else delete o.pedaco;
    return o;
  });
  const S = blocos2.map(b => b.start).concat([audioDur]);
  const cats = blocos2.map(b => catsFala(b.text));
  const H = itensHerdados(blocos2);
  const ranges = []; let a0 = 0;
  for (let k = 1; k <= blocos2.length; k++) if (k === blocos2.length || takeDaPeca[k] !== takeDaPeca[k - 1]) { ranges.push([a0, k - 1]); a0 = k; }
  const out = ranges.map(([i, j], k) => makeSlot(k, i, j, blocos2, S, cats, H));
  if (jan.length) out.forEach((sl, k) => { const J = idx[k] === undefined ? null : jan.find(J => J.a === cand[idx[k]].i); if (J) { sl.brindeItem = J.id; sl.brindeJanela = true; } });
  if (fr) { // os trechos com a frase do brinde (do começo dela até a última palavra)
    const ti = tCand(fr[0]), tf = W[fr[1]].e;
    for (const sl of out) if (Math.min(sl.t1, tf) - Math.max(sl.t0, ti) > 0.15 || (sl.t0 <= ti + 0.02 && sl.t1 > ti + 0.05)) { sl.brindeFrase = true; sl.brindeDesde = +ti.toFixed(3); }
  }
  return out;
}

function makeSlot(k, i, j, blocks, S, cats, H) {
  const fala = blocks.slice(i, j + 1).map(b => b.text).join(' ');
  const c = []; for (let m = i; m <= j; m++) for (const x of cats[m]) if (!c.includes(x)) c.push(x);
  if (!DE_VESTIR()) for (const x of catsFala(fala)) if (!c.includes(x)) c.push(x); // "você paga | uma capa": a frase inteira, não só cada bloco da legenda
  const herda = H && H[i] && !H[i].own.length && H[i].herd.length ? textoHerdado(H[i].herd) : '';
  const w0 = (blocks[i].words || []).find(w => w && w.start != null && w.ok !== false);
  // b0/b1 = blocos da LEGENDA (um bloco dividido por itens continua sendo um bloco só na legenda)
  const ctxB = ctxBrindeDe(blocks, i) || ctxBrindeDe(blocks, j);
  // onde começa cada palavra do trecho (se for preciso dividi-lo depois, o corte cai no começo de uma)
  const ws = []; for (let m = i; m <= j; m++) for (const w of blocks[m].words || []) if (w && w.start != null && w.ok !== false && +w.start > S[i] + 0.05) ws.push(+(+w.start).toFixed(3));
  return { k, ...(ws.length ? { ws } : {}), b0: blocks[i].orig ?? i, b1: blocks[j].orig ?? j, t0: +S[i].toFixed(3), t1: +S[j + 1].toFixed(3), dur: +(S[j + 1] - S[i]).toFixed(3), fala, cats: c, catsInicio: cats[i], ...(w0 ? { tFala: w0.start } : {}), ...(herda ? { herda } : {}), ...(ctxB ? { ctxBrinde: true } : {}) };
}

// ---------- 2) escolha dos trechos ----------
function needWeights(slot, isFirst, isLast) {
  const w = {};
  const add = (cat, f) => { for (const [t, v] of Object.entries(NEED[cat] || {})) w[t] = (w[t] || 0) + v * f; };
  const list = slot.cats.length ? slot.cats : ['_'];
  for (const c of list) add(c, slot.catsInicio.includes(c) ? 1 : 0.6);
  if (isFirst) add('gancho', 1.2);
  if (isLast) add('cta', 0.8);
  return w;
}

// DOIS CRIATIVOS DO MESMO PRODUTO (C1 e C2): os trechos que já entraram no outro criativo ficam fora deste, e o
// take que já apareceu lá perde pontos (só volta, em outro pedaço, quando é o único que mostra o item da fala).
let EVITAR = {}, EVITAR_SHOTS = new Set();
export function evitarTrechos(porVideo = null, shots = null) { EVITAR = porVideo || {}; EVITAR_SHOTS = new Set(shots || []); }
export const trechosEvitados = () => ({ porVideo: EVITAR, shots: EVITAR_SHOTS });
// v101: escrita na tela (legenda chinesa, letreiro): shot.letreiro.trechos diz em que pedaços do take ela aparece. A janela de
// um take sai sempre de um pedaço limpo, se houver um que caiba; só sem nenhum vale a janela com escrita (aí a IA apaga).
export const temEscrita = (shot, a, b) => { const L = shot.letreiro; return !!(L && L.trechos && L.trechos.some(([x, y]) => a < y - 0.02 && b > x + 0.02)); };
export function soComEscrita(shot, D) {
  const L = shot.letreiro; if (!L || !L.trechos || !L.trechos.length) return false; let x = shot.start;
  for (const [a, b] of L.trechos) { if (a + 0.02 - x >= D) return false; x = Math.max(x, b - 0.02); } return shot.end - x < D;
}
const limpasPrimeiro = (shot, out, D) => { if (!shot.letreiro || !shot.letreiro.trechos) return out; const l = out.filter(x => !temEscrita(shot, x, x + D)); return l.length ? l : out; };
// janelas livres SEM contar os trechos dos outros criativos (só os deste)
function janelasSoDeste(shot, used, D, margin) {
  const out = [], iv = (used[shot.videoId] || []);
  for (let x = shot.start; x + D <= shot.end + 1e-6; x += 0.1) { const a = x - margin, b = x + D + margin; if (!iv.some(([u0, u1]) => a < u1 && b > u0)) out.push(+x.toFixed(3)); }
  return limpasPrimeiro(shot, out, D);
}
const sobrepoe = (iv, a, b) => iv.reduce((s, [u0, u1]) => s + Math.max(0, Math.min(b, u1) - Math.max(a, u0)), 0);
export function freeWindows(shot, used, D, margin = 0.25) {
  const out = [];
  const iv = (used[shot.videoId] || []).concat(EVITAR[shot.videoId] || []).sort((a, b) => a[0] - b[0]);
  for (let x = shot.start; x + D <= shot.end + 1e-6; x += 0.1) {
    const a = x - margin, b = x + D + margin;
    if (!iv.some(([u0, u1]) => a < u1 && b > u0)) out.push(+x.toFixed(3));
  }
  return limpasPrimeiro(shot, out, D);
}

// correspondência literal fala ↔ imagem: quantidade de peças, cor e parte da peça citadas
const sa = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// o que a imagem precisa mostrar (o resto de uma fala de brinde, depois do take rápido do brinde, não exige nada)
export const falaVisual = slot => slot.continua ? '' : ((slot.herda ? slot.herda + ' ' : '') + (slot.fala || '') + (slot.ctxBrinde ? ' brinde' : '')).trim();
const fala0 = falaVisual;
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
// "esse kit", "o combo", "todas as cores" sem número: várias peças juntas na tela
const KIT_SEM_N = /\b(kits?|combos?|packs?|todas as cores|varias cores|varias pecas)\b/;
const PECA = '(calcas?|shorts?|bermudas?|pecas?|camisetas?|camisas?|blusas?|regatas?|cuecas?|calcinhas?|meias?|pijamas?|vestidos?|saias?|conjuntos?|cores|modelos?|unidades|pares|botas?|tenis|sapatos?|sandalias?|chinelos?|leggings?|tops?|sutias?|bodys?|boxers?|jaquetas?|moletons?|polos?|macacoes?|itens|produtos?)';
export function quantidadeDaFala(fala) {
  const f = sa(fala);
  const N = `(\\d{1,2}|${Object.keys(NUM).join('|')})`;
  let m = new RegExp(`\\b${N}\\s+(lindas?\\s+|lindos?\\s+)?${PECA}\\b`).exec(f) || /\bkit (?:de|com) (\d{1,2}|uma|duas|dois|tres|quatro|cinco|seis|oito|dez|doze)\b/.exec(f)
    || new RegExp(`\\b(?:compre|compra|leve|leva|pague|paga|ganhe|ganha|levando)\\s+${N}\\b`).exec(f); // oferta "compre 3, leve 6"
  if (!m && !DE_VESTIR()) m = new RegExp(`\\b${N}\\s+(lindas?\\s+|lindos?\\s+)?${PECA_FORA}\\b`).exec(f);
  if (!m) return null; const v = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]]; return v > 1 ? v : null;
}
const CORES = [['preto', /\bpret[oa]s?\b/], ['branco', /\bbranc[oa]s?\b/], ['azul', /\bazu(l|is)\b|\bjeans\b/], ['verde', /\bverdes?\b/], ['vermelho', /\bvermelh[oa]s?\b/], ['rosa', /\brosas?\b/], ['cinza', /\bcinzas?\b/], ['bege', /\bbeges?\b|\bnude\b|\bcaqui\b/], ['marrom', /\bmarro(m|ns)\b|\bcaramelo\b/], ['amarelo', /\bamarel[oa]s?\b/], ['laranja', /\blaranjas?\b/], ['vinho', /\bvinho\b|\bbordo\b/]];
const PARTE_RE = { microfuros: /\b(microfuros?|furinhos?|furadinh\w*|furos|respir(a|am|ando|avel|aveis|acao)|ventilad\w*|ventilac\w*|transpir\w*)\b/, cos: /\b(cos|elastico|cintura|franzido)\b/, cordao: /\bcordao|cordinha\b/, bolso: /\bbolsos?\b/, fenda: /\bfend(a|inha)\b/, botao: /\bbot(ao|oes)\b/, costura: /\bcostura/, ziper: /\bziper\b/, barra: /\bbarra\b/, forro: /\bforr(o|ad)/, etiqueta: /\betiqueta\b/, tecido: /\b(tecido|malha|textura|toque)\b/,
  // v94: calçado e roupa íntima ("solado antiderrapante", "cano alto", "palmilha macia", "bolsa anatômica")
  sola: /\b(solas?|solados?|tratorad\w*|antiderrapante\w*|escorreg\w*|deslizant\w*|aderencia|grip)\b/, cano: /\bcanos?\b/, bico: /\b(bicos?|biqueiras?)\b/,
  salto: /\b(saltos?|saltinhos?)\b/, palmilha: /\b(palmilhas?|amortec\w*|acolchoad\w*)\b/, cadarco: /\b(cadarc(o|os|inho|inhos))\b/,
  frente: /\b(bolsa|frente|parte da frente) anatomic\w*|\bsuporte (anatomico|frontal)\b/, alca: /\b(alcas?|alcinhas?)\b/, bojo: /\bbojos?\b/ };
// ---------- o que a fala manda mostrar ----------
// Padrão dos criativos de referência: cada item citado ganha o SEU take (3 calças → as 3; "nylon, algodão e lycra"
// → um take para cada material, sempre num ângulo mais fechado); ritmo igual para qualquer público.
const MATERIAIS = { nylon: /\bn(y|a|ai|ei)lon\b/, algodao: /\balgod(ao|oes)\b/, lycra: /\b(l[iy]?[ck]ra|laicra|laikra|laycra|likra|lycras|elastano|spandex)\b/, poliester: /\b(poli[eé]ster|polyester|poliest)\b/, poliamida: /\bpoliamida\b/,
  viscose: /\b(viscose|biscose|viscolycra|viscolaycra)\b/, lyocell: /\b(lyocell|liocel+|lyocel|lioce|tencel)\b/, modal: /\bmodal\b/, linho: /\blinho\b/, crepe: /\bcrepe\b/, cetim: /\bcetim\b/, veludo: /\bveludo\b/, sarja: /\bsarja\b/, moletinho: /\bmoletinho\b/, canelado: /\bcanelad[oa]\b/, seda: /\bseda\b/, malha: /\bmalha\b/, jeans: /\b(jeans|denim)\b/, couro: /\bcouro\b/, tactel: /\btactel\b/, dryfit: /\bdry ?fit\b/, microfibra: /\bmicrofibra\b/, suplex: /\bsuplex\b/, moletom: /\bmolet(om|on)\b/, tricot: /\btric(o|ot)\b/,
  camurca: /\bcamurc\w*/, nobuck: /\bnob(uck|uk)\b/, borracha: /\bborrachas?\b/, eva: /\beva\b/ };
// v106: PRODUTO QUE NÃO É DE VESTIR (capa de sofá, roupa de cama, panela…). As palavras que mandam mostrar cada coisa vinham dos anúncios de
// roupa: em 16 roteiros de capa de sofá, 1 fala em cada 5 não dizia nada para o programa ("em chenille supermacia", "você paga uma e", "nas
// versões…", "deixa tudo lindo") e o take saía só pela variedade. Só valem quando o produto anunciado não é roupa, calçado nem acessório
const MAT_FORA = { chenille: /\b(ch|x|sh)en+[ei]l+(e|es|ha|i)?\b/, matelasse: /\bmatelass\w*/, percal: /\bpercal\b|\b\d{3} fios\b/, pelucia: /\bpeluci\w*|\bplush\b/, jacquard: /\b(jacquard|jacar)\b/, gorgurao: /\bgorgur\w*/, suede: /\bsued(e|ine)\b/, inox: /\b(aco )?inox\w*/, silicone: /\bsilicones?\b/, ceramica: /\bceramic\w*/, vidro: /\bvidros?\b/, madeira: /\bmadeiras?\b|\bbambu\b/, aluminio: /\baluminio\b/ };
const TEXTURA_FORA = /\b((super|ultra|extra) ?)?(maci[oa]s?|fofinh[oa]s?|fof[oa]s?|aveludad[oa]s?|felpud[oa]s?|delicad[oa]s?|suaves?)\b|\bde pertinho\b|\bpode (reparar|passar a mao)\b/;
const INTEIRO_FORA = /\b(lind\w*|bonit\w*|beleza|belissim\w*|elegan\w*|sofisticad\w*|sofisticacao|charm\w*|enfeit\w*|visual|cantinho|cara (nova|de novela)|vida nova|renov\w*|transform\w*|arraso|estilos?|aconcheg\w*|confort\w*|proteg\w*)\b/;
const KIT_FORA = /\b(pag(a|ue|ar|ando|ou) (so |somente |apenas )?(um|uma|1|dois|duas|2)|(duas|dois|tres|quatro|cinco|seis|\d{1,2}) (capas?|almofadas?|mantas?|toalhas?|lencois|fronhas?|cortinas?|tapetes?|panelas?|unidades|jogos))\b/;
const PECA_FORA = '(capas?|almofadas?|mantas?|toalhas?|lencois|fronhas?|cortinas?|tapetes?|panelas?|potes?|jogos)';
const KW_FORA = [['kit', KIT_FORA], ['preco', /\b(\d{1,3} (reais|com|por cento)|metade do preco|sete e \d+|e (noventa|oitenta) com)\b/], ['tecido', { test: t => Object.values(MAT_FORA).some(re => re.test(t)) }], ['toque', TEXTURA_FORA],
  ['resistencia', /\b(abrasao|encolh\w*|desgaste|protegid\w*|proteg\w*|protecao|risc[ao]\w*|arranh\w*)\b/], ['cor', /\b(versao|versoes|opcoes|estampas?|modelos|tons|tonalidades?)\b/], ['caimento', INTEIRO_FORA], ['detalhe', /\b(acabament\w*|detalhes?|capricho|rendas?|rendad\w*|babados?|costuras?)\b/]];
const _catFora = new Map();
export function catsFala(texto) {
  const base = categoriasDaFala(texto); if (DE_VESTIR()) return base; const k = String(texto || ''); let e = _catFora.get(k);
  if (!e) { const t = sa(k).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' '); e = base.includes('cta') ? [] : KW_FORA.filter(([, re]) => re.test(t)).map(([c]) => c); if (_catFora.size > 4000) _catFora.clear(); _catFora.set(k, e); }
  return [...new Set([...base, ...e])];
}
const TEXTURA = /\b(tecido|textura|toque|macio|maciez|levinho|levissim|geladinh|fresquinh|respiravel|material|composicao)\b/;
const SINTETICOS = new Set(['nylon', 'poliester', 'poliamida', 'tactel', 'dryfit', 'microfibra', 'suplex']);
const NATURAIS = new Set(['algodao', 'linho', 'viscose', 'lyocell', 'modal', 'seda', 'malha', 'canelado', 'tricot', 'moletinho', 'moletom', 'sarja', 'jeans', 'crepe', 'cetim', 'veludo']);
const LOOK = { regata: /\bregatas?\b/, cropped: /\bcroppeds?\b/, camiseta: /\bcamisetas?\b/, blusa: /\bblusas?\b/, camisa: /\bcamisas?\b/, jaqueta: /\bjaquetas?\b/,
  tenis: /\btenis\b/, rasteirinha: /\brast[ei]{1,2}rinhas?\b/, sandalia: /\bsandalias?\b/, salto: /\bsaltos?\b/, bota: /\bbotas?\b/, chinelo: /\bchinelos?\b/, sapato: /\bsapat(o|enis)s?\b/ };
const CALCADOS = new Set(['tenis', 'rasteirinha', 'sandalia', 'salto', 'bota', 'chinelo', 'sapato']);
const NOME_PARTE = { microfuros: 'nos microfuros', cos: 'no cós/elástico', cordao: 'no cordão', bolso: 'no bolso', fenda: 'na fenda', botao: 'no botão', costura: 'na costura', ziper: 'no zíper', barra: 'na barra', forro: 'no forro', etiqueta: 'na etiqueta', tecido: 'no tecido',
  sola: 'na sola', cano: 'no cano', bico: 'no bico', salto: 'no salto', palmilha: 'na palmilha', cadarco: 'no cadarço', frente: 'na frente anatômica', alca: 'na alça', bojo: 'no bojo' };
const NOME_MAT = { algodao: 'algodão', poliester: 'poliéster', dryfit: 'dry fit', tricot: 'tricô', camurca: 'camurça' };
const NOME_LOOK = { tenis: 'tênis', sandalia: 'sandália', sapato: 'sapato/sapatênis' };
const _exCache = new Map();
// v94: o tipo do produto anunciado (pelo nome que você digita; sem nome, pela fala). Muda o que cada palavra pede:
// num anúncio de bota, "salto" é o salto da bota (close), e "bota" é o próprio produto, não um acessório do look.
const FAMILIAS = {
  calcado: { re: /\b(botas?|botinhas?|botinas?|coturnos?|tenis|sapat(o|enis)s?|sandalias?|chinelos?|slides?|rasteir\w*|mocassi\w*|scarpins?|tamancos?|papetes?|galochas?|mules?|crocs|calcados?)\b/, look: ['tenis', 'rasteirinha', 'sandalia', 'bota', 'chinelo', 'sapato'], brinde: ['chinelo'] },
  intima: { re: /\b(cuecas?|boxers?|calcinhas?|sutias?|lingeries?|samba ?cancao|tangas?|bodys?|meias?)\b/, look: [], brinde: ['meia'] },
  roupa: { re: /\b(bermudas?|shorts?|calcas?|leggings?|camisetas?|camisas?|blusas?|regatas?|croppeds?|vestidos?|saias?|jaquetas?|moletons?|conjuntos?|macacoes?|polos?|pijamas?|tops?)\b/, look: [], brinde: [] },
  acessorio: { re: /\b(relogios?|oculos|bolsas?|carteiras?|cintos?|bones?|mochilas?|pochetes?|colares?|pulseiras?|brincos?|aneis|anel|chapeus?)\b/, look: [], brinde: [] },
  // v104: casa (capa de sofá, roupa de cama, tapete…) e os outros produtos (cozinha, beleza, eletrônico, carro, ferramenta)
  casa: { re: /\b(capas? (de|para|pra|pro) (o |seu )?(sofa|estofado|poltrona|cadeira|colchao|almofada)s?|capas?|sofas?|almofadas?|lenco(l|is)|jogos? de cama|edredo(m|ns)|cobertor(es)?|mantas?|colchas?|fronhas?|travesseiros?|cortinas?|tapetes?|toalhas?|colcho(es)?|colchao|luminarias?)\b/, look: [], brinde: [] },
  outro: { re: /\b(panelas?|frigideiras?|airfryers?|liquidificador(es)?|cortador(es)?|facas?|aspirador(es)?|escovas?|secador(es)?|chapinhas?|serum|cremes?|shampoos?|maquiagem|perfumes?|fones?|carregador(es)?|smartwatch\w*|cameras?|caixas? de som|suportes?|furadeiras?|parafusadeiras?|ferramentas?|brinquedos?|garrafas?|organizador(es)?|massageador(es)?|joelheiras?|palmilhas?)\b/, look: [], brinde: [] },
};
const PARTE_FORA = new Set(['costura', 'ziper', 'etiqueta', 'forro', 'botao', 'alca', 'bolso']); // partes que existem num produto que não é de vestir ("antiderrapante" numa capa não é sola)
export const DE_VESTIR = () => PRODUTO.perfil !== 'casa' && PRODUTO.perfil !== 'outro';
export const PRODUTO = { nome: '', perfil: 'roupa', vid: '', familia: new Set() };
const COISA_DE_ROUPA = /\b(tecidos?|vest(e|ir|indo|em|iu)|caimento|tamanhos?|do p ao|look|looks|roupas?|pecas?|cintura|bumbum|forro|elastano|modela\w*|armario|guarda ?roupa)\b/;
// v96: o produto lido da própria narração: tipo ("calça") e nome ("Aurora"), sem ninguém digitar nada
const TIPO_NOME = [[/^bermud/, 'Bermuda'], [/^short/, 'Shorts'], [/^calca/, 'Calça'], [/^legg/, 'Legging'], [/^camiset/, 'Camiseta'], [/^camis/, 'Camisa'], [/^blus/, 'Blusa'], [/^regat/, 'Regata'], [/^cropped/, 'Cropped'], [/^vestid/, 'Vestido'], [/^sai/, 'Saia'],
  [/^jaquet/, 'Jaqueta'], [/^moleto/, 'Moletom'], [/^conjunt/, 'Conjunto'], [/^macac/, 'Macacão'], [/^polo/, 'Polo'], [/^pijam/, 'Pijama'], [/^top/, 'Top'], [/^coturn/, 'Coturno'], [/^bot/, 'Bota'], [/^teni/, 'Tênis'], [/^sapat/, 'Sapato'], [/^sandal/, 'Sandália'],
  [/^chinel/, 'Chinelo'], [/^slide/, 'Slide'], [/^rasteir/, 'Rasteirinha'], [/^cuec|^boxer/, 'Cueca'], [/^calcinh/, 'Calcinha'], [/^suti/, 'Sutiã'], [/^body/, 'Body'], [/^mei/, 'Meia'], [/^lingerie/, 'Lingerie'], [/^relogi/, 'Relógio'], [/^oculos/, 'Óculos'], [/^bolsa/, 'Bolsa'],
  [/^carteir/, 'Carteira'], [/^cint/, 'Cinto'], [/^bone/, 'Boné'], [/^mochil/, 'Mochila'], [/^pochet/, 'Pochete'],
  [/^capa/, 'Capa'], [/^sofa/, 'Sofá'], [/^almofad/, 'Almofada'], [/^lenco|^jogos? de cama/, 'Roupa de cama'], [/^edredo/, 'Edredom'], [/^cobertor/, 'Cobertor'], [/^manta/, 'Manta'], [/^colcha\b/, 'Colcha'], [/^cortina/, 'Cortina'], [/^tapete/, 'Tapete'], [/^toalha/, 'Toalha'], [/^travesseir/, 'Travesseiro'],
  [/^panela/, 'Panela'], [/^frigideir/, 'Frigideira'], [/^airfry/, 'Airfryer'], [/^aspirador/, 'Aspirador'], [/^escova/, 'Escova'], [/^secador/, 'Secador'], [/^creme/, 'Creme'], [/^serum/, 'Sérum'], [/^fone/, 'Fone'], [/^massage/, 'Massageador']];
const NAO_NOME = /^(que|com|sem|por|pra|para|mais|muito|super|boa|bom|fraca|fraco|linda|lindo|lindas|lindos|nova|novo|novas|novos|de|da|do|das|dos|e|ou|em|no|na|nao|sao|tem|vem|esta|essa|esse|sua|seu|toda|todo|completo|completa|perfeit\w*|masculin\w*|feminin\w*|premium|elite|tatic\w*|saiba|mais|agora|gratis|apenas|menos|clique|clica|flash\w*|kit|pecas?|cores|jeans|cargo|jogger|wide|slim|social|esportiv\w*|unica|incrivel|maravilhos\w*)$/;
export function produtoDaFala(texto) {
  const orig = String(texto || '').replace(/\s+/g, ' '), t = sa(orig); if (!t) return { tipo: '', nome: '', completo: '' };
  const pts = {};
  for (const F of Object.values(FAMILIAS)) for (const m of t.matchAll(new RegExp(F.re.source, 'g'))) {
    const antes = t.slice(Math.max(0, m.index - 24), m.index), T = TIPO_NOME.find(([re]) => re.test(m[0])); if (!T) continue;
    if (/\b(com|e|ou|ate|tipo|ganha\w*|brinde|rola|vem) $/.test(antes) || /\b(brinde|ganh\w*|gratis|de presente)\b/.test(t.slice(m.index, m.index + 40)) && !/\d+ $/.test(antes)) continue;
    pts[T[1]] = (pts[T[1]] || 0) + (/\b(ess[ae]s?|n?oss[ao]s?|\d+|dois|duas|tres|quatro|cinco|seis|kit de|as?|os?) $/.test(antes) ? 3 : 1);
  }
  if (pts.Capa) { delete pts['Sofá']; delete pts.Almofada; } // "capa de sofá": o produto é a capa
  let tipo = Object.entries(pts).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || '';
  { const v = produtosDaFala(orig)[0]; if (v && v.pontos >= 3 && v.pontos > 1.6 * Math.max(0, ...Object.values(pts))) tipo = produtoPor[v.id].nome; } // v114: carretilha, fone, furadeira…
  // o nome: depois do tipo ou de "kit" ("calças Aurora", "o kit Titan"), ou "a Bravox tem"; vale maiúscula, repetição ou verbo em seguida
  const W = orig.split(' ').map(w => ({ o: w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, ''), fim: /[.!?]$/.test(w) })), nota = {}, forma = {};
  const material = w => Object.values(MATERIAIS).some(re => re.test(w)), ehTipo = w => Object.values(FAMILIAS).some(F => new RegExp('^' + F.re.source.replace(/\\b/g, '') + '$').test(w));
  // (numa frase toda em maiúsculas, a maiúscula não diz que é nome)
  W.forEach((x, i) => { const w = sa(x.o); if (w.length < 4 || i === 0 || W[i - 1].fim || NAO_NOME.test(w) || material(w) || ehTipo(w) || /\d/.test(w)) return;
    const pv = sa(W[i - 1].o), nx = W[i + 1] ? sa(W[i + 1].o) : '', grito = z => !!z && z.o.length > 1 && /\p{L}/u.test(z.o) && z.o === z.o.toUpperCase(), mai = /^\p{Lu}/u.test(x.o) && !(grito(x) && (grito(W[i - 1]) || grito(W[i + 1]))), dep = ehTipo(pv) || pv === 'kit', verbo = /^(sao|nao|tem|e|vem|esta|ta|chegou|chegaram)$/.test(nx);
    if (!dep && !(mai && /^(a|o|as|os|da|do)$/.test(pv))) return;
    const k = w.replace(/s$/, ''); nota[k] = (nota[k] || 0) + (mai ? 2 : 0) + (dep ? 1 : 0) + (dep && verbo ? 1.5 : 0) + 0.5; if (!forma[k] || mai) forma[k] = x.o; });
  // a mesma palavra dita de novo ("calças solenas… a solena não amassa") confirma que é o nome
  for (const k of Object.keys(nota)) { const n = (t.match(new RegExp('\\b' + k + 's?\\b', 'g')) || []).length; if (n > 1) nota[k] += n - 1; }
  const [k, v] = Object.entries(nota).sort((a, b) => b[1] - a[1])[0] || []; const nome = k && v >= 2.5 ? forma[k].replace(/s$/, '').replace(/^./, c => c.toUpperCase()) : '';
  return { tipo, nome, completo: [tipo, nome].filter(Boolean).join(' ') };
}
export function setProduto(nome = '', texto = '') {
  const n = sa(nome), t = sa(texto);
  let perfil = Object.keys(FAMILIAS).find(k => FAMILIAS[k].re.test(n)), melhorF = 0; const noFamilia = !!perfil;
  if (!perfil && t) {
    // sem nome: vale a palavra que a fala trata como O produto ("essa bota", "a cueca"), não a do look
    // ("combina com tênis", "e chinelo") nem a do brinde ("ganha um relógio")
    let best = 0;
    for (const [k, F] of Object.entries(FAMILIAS)) {
      let m = 0; const re = new RegExp(F.re.source, 'g'); let r;
      while ((r = re.exec(t))) {
        const antes = t.slice(Math.max(0, r.index - 24), r.index);
        if (/\b(com|e|ou|ate|tipo|ganha\w*|brinde|leva|mais|um|uma) $/.test(antes) || /\b(brinde|ganh\w*|gratis|de presente)\b/.test(t.slice(r.index, r.index + 40))) continue;
        m += /\b(ess[ae]s?|dess[ae]s?|ness[ae]s?|nossa?s?|minha?s?|meus?|sua?s?|seus?)( \w+)? $/.test(antes) ? 3 : 1;
      }
      if (m > best) { best = m; perfil = k; melhorF = m; }
    }
  }
  // v114: O PRODUTO, qualquer um. O nome digitado manda; sem ele, o que a fala trata como O produto. Quem não é de nenhuma lista só é
  // roupa se a fala tiver algo de roupa ("tecido", "veste", "tamanho"); senão é "outro": mostra o produto, não a pessoa
  const noNome = nome && !/^[\d\s._-]*$/.test(n) ? produtoDoNome(n) : '', daFala = t ? produtosDaFala(t) : [], topo = daFala[0];
  if (!perfil && noNome) perfil = produtoPor[noNome].perfil;
  if (topo && topo.pontos >= 3 && (!perfil || (!noFamilia && topo.pontos > 1.6 * melhorF))) perfil = produtoPor[topo.id].perfil;
  if (!perfil) perfil = t && !COISA_DE_ROUPA.test(t) && !Object.values(MATERIAIS).some(re => re.test(t)) ? 'outro' : 'roupa';
  const vid = perfil === 'outro' || perfil === 'acessorio' ? (noNome && produtoPor[noNome].perfil === perfil ? noNome : (daFala.find(x => produtoPor[x.id].perfil === perfil) || {}).id || '') : '';
  const fam = new Set();
  // as palavras do próprio produto que também são look/brinde ("bota", "chinelo", "relógio"…) deixam de ser look/brinde
  const fonte = n || t;
  for (const [k, re] of Object.entries(LOOK)) if (re.test(fonte) && FAMILIAS.calcado.look.includes(k) && perfil === 'calcado') fam.add(k);
  // brinde que é o próprio produto: só quando o produto é dessa família (bermuda com relógio de brinde: o relógio continua brinde)
  if (n) for (const [k, B] of Object.entries(BRINDES)) if (B.re.test(n) && (perfil === 'acessorio' || (FAMILIAS[perfil].brinde || []).includes(k))) {
    const m = n.match(B.re); const dep = m ? n.slice(m.index, m.index + 40) : '';
    if (!/\b(brinde|gratis|de presente)\b/.test(dep) && !/\b(brinde|ganh\w*|gratis)\b/.test(n.slice(0, m ? m.index : 0).slice(-20))) fam.add(k);
  }
  // termos do produto (não ajudam a escolher o take: todo take mostra o produto): os do nome + as palavras da família
  // que a fala usa para o produto ("cueca", "boxer", "bota", "coturno"), mesmo sem nome digitado
  const termos = new Set(termosDe(nome));
  const reF = new RegExp(FAMILIAS[perfil].re.source, 'g'); let mf;
  while ((mf = reF.exec(t))) for (const w of termosDe(mf[0])) termos.add(w);
  if (vid) for (const w of termosDe(produtoPor[vid].nome)) termos.add(w);
  const mudou = PRODUTO.vid !== vid || PRODUTO.nome !== nome || PRODUTO.perfil !== perfil || [...fam].join() !== [...PRODUTO.familia].join() || [...termos].join() !== [...(PRODUTO.termos || [])].join();
  Object.assign(PRODUTO, { nome, perfil, vid, familia: fam, termos, texto });
  if (mudou) { _exCache.clear(); _pedCache.clear(); _tfCache.clear(); }
  return PRODUTO;
}
export function exigencia(fala) {
  const key = String(fala || ''); const c = _exCache.get(key); if (c) return c;
  const r = exigencia0(key); if (_exCache.size > 4000) _exCache.clear(); _exCache.set(key, r); return r;
}
function exigencia0(fala) {
  const f = sa(fala).replace(BOTAO_CTA, ' clique '), itens = []; // v94: "clica no botão" é o CTA, não o botão da peça
  const q = quantidadeDaFala(f); if (q) itens.push({ tipo: 'qtd', chave: 'qtd' + q, rotulo: `as ${q} peças juntas` });
  else if (KIT_SEM_N.test(f)) itens.push({ tipo: 'qtd', chave: 'qtdN', rotulo: 'as peças do kit juntas' });
  // "bolsa de couro", "cinto de couro": o couro é do BRINDE (o take mostra o brinde, não um close de tecido)
  const couroDoBrinde = /\b(bolsas?|cintos?|carteiras?|pulseiras?|relogios?|mochilas?|necessaires?) (em|de) couro\b/.test(f);
  for (const [k, re] of Object.entries(MATERIAIS)) if (re.test(f) && !(k === 'couro' && couroDoBrinde)) itens.push({ tipo: 'material', chave: k, rotulo: `close no tecido · ${NOME_MAT[k] || k}` });
  const fora = !DE_VESTIR(), cta = fora && CTA_FALA.test(f);
  if (fora) for (const [k, re] of Object.entries(MAT_FORA)) if (re.test(f)) itens.push({ tipo: 'material', chave: k, rotulo: `close no material · ${k}` });
  const calc = PRODUTO.perfil === 'calcado';
  for (const [k, re] of Object.entries(PARTE_RE)) if (k !== 'tecido' && re.test(f) && (DE_VESTIR() || PARTE_FORA.has(k)) && !(k === 'salto' && !calc && LOOK.salto.test(f))) itens.push({ tipo: 'parte', chave: k, rotulo: `close ${NOME_PARTE[k]}` });
  for (const [c, re] of CORES) if (re.test(f)) itens.push({ tipo: 'cor', chave: c, rotulo: `peça ${c}` });
  // o próprio produto não é "look" (anúncio de bota: "essa bota…" mostra a bota, não um look com bota)
  for (const [k, re] of Object.entries(LOOK)) if (re.test(f) && !PRODUTO.familia.has(k) && !(calc && k === 'salto')) itens.push({ tipo: 'look', chave: k, rotulo: CALCADOS.has(k) ? `look com ${NOME_LOOK[k] || k} (pés na tela)` : `look com ${k}` });
  const textura = TEXTURA.test(f) || (fora && !cta && TEXTURA_FORA.test(f));
  // textura/toque e caimento também são "itens": cada um ganha o seu take ("toque macio" | "e caimento soltinho")
  if (textura && !itens.some(i => i.tipo === 'material')) itens.push({ tipo: 'textura', chave: 'textura', rotulo: 'close no tecido · mão tocando' });
  if (CAIMENTO.test(f) || (fora && !cta && !itens.length && !textura && INTEIRO_FORA.test(f))) itens.push({ tipo: 'caimento', chave: 'caimento', rotulo: DE_VESTIR() ? 'peça vestida · de frente, de lado ou de costas' : 'o produto inteiro, no lugar onde é usado' });
  if (APERTA.test(f)) itens.push({ tipo: 'caimento', chave: 'aperta', rotulo: 'peça vestida de lado/costas · mãos no quadril' });
  if (TAMANHO.test(f)) itens.push({ tipo: 'tamanho', chave: 'tamanho', rotulo: DE_VESTIR() ? 'corpo inteiro · peça vestida' : 'o produto inteiro na tela' });
  // prova na tela (o "teste do puxão" dos seus criativos): estica/não rasga/não laceia = mãos puxando o tecido
  // ou o cós; não amassa = mão amassando e alisando. Cada prova é um item com o seu take.
  // v94: "aguenta impacto, pode bater que não quebra" (relógio, bota, óculos…) é o produto batendo/caindo, não tecido
  // esticado; "resistente" num produto que não é de tecido também
  const impacto = PROVA_IMPACTO.test(f), esticaDeVerdade = /\b(estica\w*|estic[ao]|elasticidade|lace\w*|rasga\w*|deforma\w*|cede)\b/.test(f);
  const semTecido = PRODUTO.perfil === 'acessorio' || PRODUTO.perfil === 'calcado' || PRODUTO.perfil === 'outro';
  if (impacto || (semTecido && !esticaDeVerdade && PROVA_ESTICA.test(f))) itens.push({ tipo: 'prova', chave: 'impacto', rotulo: 'o produto batendo/caindo/sendo pisado (resistência)' });
  if (PROVA_ESTICA.test(f) && (esticaDeVerdade || (!impacto && !semTecido))) itens.push({ tipo: 'prova', chave: 'estica', rotulo: 'mãos puxando/esticando o tecido' });
  if (PROVA_AMASSA.test(f)) itens.push({ tipo: 'prova', chave: 'amassa', rotulo: 'mão amassando/alisando o tecido' });
  if (PROVA_FLEX.test(f)) itens.push({ tipo: 'prova', chave: 'flexivel', rotulo: 'mãos dobrando/torcendo o produto' });
  if (PROVA_ODOR.test(f)) { // "tecido antiodor" é UM take só (o tecido de perto com as mãos), não dois
    const ti = itens.findIndex(i => i.tipo === 'textura'); if (ti >= 0) itens.splice(ti, 1);
    itens.push({ tipo: 'prova', chave: 'odor', rotulo: 'antiodor: close no tecido · mãos esticando a barra' });
  }
  if (TERMICO.test(f)) itens.push({ tipo: 'termico', chave: 'termico', rotulo: 'regulação térmica: a demonstração (vapor saindo do tecido) ou a peça vestida em movimento' });
  if (AGUA.test(f)) itens.push({ tipo: 'agua', chave: 'agua', rotulo: 'água/gotas no tecido' });
  const ctxB = CTX_BRINDE.test(f);
  // produto que é acessório (relógio, bolsa…): "pulseira", "alça", "carteira" são parte dele; brinde só quando a frase diz brinde
  for (const [k, B] of Object.entries(BRINDES)) if (B.re.test(f) && (!(B.ctx || PRODUTO.perfil === 'acessorio') || ctxB) && !PRODUTO.familia.has(k)) itens.push({ tipo: 'brinde', chave: k, rotulo: `o brinde na tela: ${B.nome}` });
  // v104: o resto do que a fala cita e ALGUM take deste projeto mostra (a criança, o cachorro, a água, a sala, a renda…)
  if (CONC.size) for (const id of falaConc(f)) if (CONC.has(id) && !(id === 'agua' && itens.some(i => i.tipo === 'agua')) && !((id === 'detalhe' || id === 'renda') && itens.some(i => i.tipo === 'parte')) && !(itens.some(i => i.tipo === 'brinde' && i.chave === id))) itens.push({ tipo: 'conceito', chave: id, rotulo: 'na tela: ' + concPor[id].nome });
  const close = itens.some(i => i.tipo === 'material' || i.tipo === 'parte' || i.tipo === 'brinde') || textura;
  const angulo = close ? 'close' : itens.some(i => (i.tipo === 'look' && CALCADOS.has(i.chave)) || i.tipo === 'tamanho') ? 'aberto' : itens.some(i => i.tipo === 'qtd') ? 'médio' : null;
  return { itens, close, textura, angulo };
}
// BRINDES (relógio, óculos, boné…): cada brinde citado ganha um take que mostra ELE, mesmo rápido ("Você ainda leva
// relógio tático | e óculos de sol de BRINDE"). Palavras com outro sentido (meia, colar, copo…) só contam como brinde
// quando a frase fala de brinde/ganhar/levar junto.
// v104: CONCEITOS que este projeto mostra (js/conceitos.js). Só contam como item da fala os que ALGUM take mostra com certeza
// (limite medido em fotos legendadas) e que ajudam a escolher: o que aparece em quase todo take (o sofá, num anúncio de capa de
// sofá) não separa um take do outro. Em roupa, calçado e acessório valem só os que as regras medidas nas referências não cobrem.
const CONC_MODA = new Set(['praia', 'crianca', 'bicho', 'carro', 'moto', 'viagem', 'dormindo', 'renda', 'floral', 'chuva', 'pacote', 'lavar', 'planta', 'familia']);
let CONC = new Set();
export function mostraConceito(shot, id) {
  if (!shot) return false; const c = shot.conc && shot.conc[id];
  return !!(c && c.ok) || !!(shot.claude && descConc(shot, id));
}
export function setConceitos(shots) {
  const L = (shots || []).filter(s => s && (s.conc || s.claude)), n = new Map(); CENA = cenaDoProduto(); CENA_TEM = !!CENA && L.filter(s => mostraCena(s)).length >= 2; for (const s of L) for (const c of DE_VESTIR() ? CONCEITOS : [...CONCEITOS, ...ASP]) if (mostraConceito(s, c.id) || (s.conc && s.conc[c.id] && s.conc[c.id].perto && !DE_VESTIR() && !semOProduto(s, c.id))) n.set(c.id, (n.get(c.id) || 0) + 1);
  const S = new Set(); for (const [id, k] of n) if (k <= Math.max(2, 0.6 * L.length) && (!DE_VESTIR() || CONC_MODA.has(id))) S.add(id);
  if ([...S].sort().join() !== [...CONC].sort().join()) { CONC = S; _exCache.clear(); _pedCache.clear(); }
}
export const conceitosAtivos = () => [...CONC];
// v115: a parte do produto (a manivela, "na mão"…) só conta num take que mostra o produto; no homem lá longe, não
const semOProduto = (shot, id) => id.startsWith('a_') && id !== 'a_peixe' && emFoco() && (produtoVisivel(shot) ?? 1) < 0.35;
const notaConceito = (shot, id) => { if (semOProduto(shot, id)) return -2; const c = shot.conc && shot.conc[id]; return mostraConceito(shot, id) ? 6 + (c && c.ok ? Math.min(2, 40 * Math.max(0, c.m - c.lim)) : 0) : c && c.perto ? 3.5 : c && c.quase ? 1 : -2; };
// preferência leve, mesmo quando nenhum take passa do limite: o que mais se aproxima do que a fala diz (z dentro do projeto)
function conceitoLeve(shot, slot) {
  if (!shot.concZ || DE_VESTIR()) return 0; const ids = falaConc(falaVisual(slot)); let m = 0; for (const id of ids) if (!CONC.has(id) && shot.concZ[id] !== undefined) m = Math.max(m, Math.min(3, Math.max(-2, shot.concZ[id])));
  return ids.length ? 1.3 * m : 0;
}
// v106: O PRODUTO EM CENA. Num anúncio de capa de sofá, a fala que não cita nada ("sabe o melhor?", "a Capa Mirela tem") ou só elogia
// ("lindo e protegido!") tem que mostrar o sofá, não a primeira imagem variada que sobrou. A cena do produto sai do que ele é: capa → sofá
// (ou cama, cadeira…, o que o roteiro mais cita), panela → panela. Só com take que mostra o produto com certeza, e só fora de roupa
const CENAS_CASA = ['sofa', 'cama', 'cortina', 'tapete', 'mesa', 'almofada', 'luz'], CENAS_OUTRO = ['panela', 'cozinha', 'banheiro', 'carro', 'cabelo', 'pele', 'planta', 'tela', 'luz'];
let CENA = '', CENA_TEM = false;
export function cenaDoProduto() {
  if (DE_VESTIR()) return ''; const casa = PRODUTO.perfil === 'casa', nome = sa(PRODUTO.nome), t = sa(PRODUTO.texto || ''); let m = '', n = casa ? 0 : 1; // fora da casa, uma palavra solta ("no carro") não basta
  for (const id of casa ? CENAS_CASA : CENAS_OUTRO) {
    const c = concPor[id]; let k = (t.match(new RegExp(c.re.source, 'g')) || []).length + (c.re.test(nome) ? 3 : 0);
    if (id === 'almofada' && /\b(brinde|ganh\w*|presente|gratis)\b/.test(t)) k -= 3; if (k > n) { m = id; n = k; }
  }
  return m || (casa && /\bcapas?\b/.test(nome + ' ' + t) ? 'sofa' : '');
}
const outraCena = (shot, ids = []) => Object.keys(shot.conc || {}).some(id => id !== CENA && !ids.includes(id) && shot.conc[id].ok && FORA_DA_CENA.has(id) && !(concPor[CENA].irmaos || []).includes(id));
const mostraCena = shot => mostraConceito(shot, CENA) || ((concPor[CENA].irmaos || []).includes('sala') && mostraConceito(shot, 'sala') && !outraCena(shot));
// o take é COM CERTEZA outra coisa, que esta fala não pediu: um prato de comida de perto não é "o tecido de perto"
const naoEProduto = (shot, f) => !!CENA && CENA_TEM && !DE_VESTIR() && !mostraCena(shot) && outraCena(shot, falaConc(f)) && !exigencia(f).itens.some(i => i.tipo === 'brinde');
// + quando o take mostra o produto em cena; − quando mostra com certeza outra coisa que a fala não pediu (um cachorro, uma panela)
function produtoEmCena(shot, slot) {
  if (!CENA || !CENA_TEM || soBrinde(shot)) return 0; const f = falaVisual(slot), ex = exigencia(f), ids = falaConc(f);
  if (ex.itens.some(i => i.tipo === 'brinde') || slot.brindeJanela) return 0;
  const pedidos = ids.filter(id => id !== CENA && id !== 'sala' && id !== 'antes' && id !== 'arrumar' && CONC.has(id)), c = shot.conc || {};
  if (pedidos.some(id => mostraConceito(shot, id) || (c[id] && c[id].perto && !outraCena(shot, ids)))) return 0;
  const close = pedidos.length || ex.close || ex.itens.some(i => i.tipo === 'prova' || i.tipo === 'agua' || i.tipo === 'cor' || i.tipo === 'qtd');
  return mostraCena(shot) ? (close ? 1 : 2.2) : outraCena(shot, ids) ? -3.5 : 0;
}
const FORA_DA_CENA = new Set(['banheiro', 'cozinha', 'comida', 'panela', 'bebida', 'crianca', 'bicho', 'brinquedo', 'carro', 'moto', 'viagem', 'cabelo', 'praia', 'ferramenta', 'chuva']); // só o que o modelo reconhece bem e não se confunde com a casa
export const BRINDES = {
  relogio: { re: /\brelogios?\b|\bsmartwatch\w*/, nome: 'relógio' },
  oculos: { re: /\boculos\b/, nome: 'óculos' },
  bone: { re: /\bbones?\b/, nome: 'boné' },
  chapeu: { re: /\bchapeus?\b|\bbucket\b/, nome: 'chapéu' },
  carteira: { re: /\bcarteiras?\b|\bporta[ -]?(cartao|cartoes|moedas?|documentos?)\b/, nome: 'carteira' },
  cinto: { re: /\bcintos?\b/, nome: 'cinto' },
  bolsa: { re: /\bbolsas?\b(?! anatomic)|\bbolsinhas?\b/, nome: 'bolsa' },
  mochila: { re: /\bmochilas?\b/, nome: 'mochila' },
  pochete: { re: /\bpochetes?\b/, nome: 'pochete' },
  necessaire: { re: /\bnecessaires?\b/, nome: 'nécessaire' },
  meia: { re: /\bmeias?\b/, nome: 'meia', ctx: true },
  chinelo: { re: /\bchinelos?\b/, nome: 'chinelo' },
  pulseira: { re: /\bpulseiras?\b/, nome: 'pulseira' },
  colar: { re: /\bcolares\b|\bcolar\b|\bcorrentes?\b|\bcorrentinhas?\b/, nome: 'colar', ctx: true },
  brinco: { re: /\bbrincos?\b/, nome: 'brinco' },
  anel: { re: /\baneis\b|\banel\b/, nome: 'anel', ctx: true },
  chaveiro: { re: /\bchaveiros?\b/, nome: 'chaveiro' },
  garrafa: { re: /\bgarrafas?\b|\bgarrafinhas?\b|\bsqueezes?\b|\bcoqueteleiras?\b/, nome: 'garrafa' },
  copo: { re: /\bcopos?\b|\bcanecas?\b/, nome: 'copo', ctx: true },
  toalha: { re: /\btoalhas?\b/, nome: 'toalha', ctx: true },
  perfume: { re: /\bperfumes?\b|\bcolonias?\b/, nome: 'perfume' },
  canivete: { re: /\bcanivetes?\b/, nome: 'canivete' },
  lanterna: { re: /\blanternas?\b/, nome: 'lanterna' },
  fone: { re: /\bfones?\b/, nome: 'fone de ouvido' },
  luva: { re: /\bluvas?\b/, nome: 'luva', ctx: true },
  touca: { re: /\btoucas?\b|\bgorros?\b/, nome: 'touca' },
  lenco: { re: /\blencos?\b|\bbandanas?\b/, nome: 'lenço', ctx: true },
  cachecol: { re: /\bcachecois\b|\bcachecol\b/, nome: 'cachecol' },
  cabelo: { re: /\bxuxinhas?\b|\bscrunchies?\b|\bpresilhas?\b|\btiaras?\b|\bpiranhas?\b/, nome: 'acessório de cabelo' },
  capinha: { re: /\bcapinhas?\b/, nome: 'capinha de celular' },
  ecobag: { re: /\becobags?\b|\bsacolas?\b/, nome: 'ecobag', ctx: true },
  mascara: { re: /\bmascaras?\b/, nome: 'máscara', ctx: true },
  cosmetico: { re: /\bsabonetes?\b|\bhidratantes?\b|\bcremes?\b|\bbody splash\b/, nome: 'cosmético', ctx: true },
};
const CTX_BRINDE = /\b(brindes?|presentes?|presentinhos?|gratis|bonus|ganha|ganhe|ganham|ganhar|ainda leva|leva junto|levam|vem com|vem junto|acompanha|acompanham|mimos?)\b/;
// o take mostra o brinde? Claude: lista de objetos/descrição; navegador: detector de brindes acima do limiar
export function mostraBrinde(shot, chave) {
  const B = BRINDES[chave]; if (!shot || !B) return false;
  const D2 = duasLeituras(shot); if (D2) return mostraBrinde(D2.r, chave) || mostraBrinde(D2.i, chave);
  if (shot.claude || !shot.vis) return (shot.objetos || []).some(o => B.re.test(sa(o))) || B.re.test(sa(shot.desc || ''));
  return !!(shot.brinde && shot.brinde[chave] && shot.brinde[chave].ok);
}
// take que mostra SÓ o brinde (sem a peça anunciada): não entra em fala do produto
export function soBrinde(shot) {
  if (!shot) return false;
  const D2 = duasLeituras(shot); if (D2) return (soBrinde(D2.r) && D2.i.qtd === 0) || (soBrinde(D2.i) && !!(shot.soBrinde || shot.brinde)); // as duas têm que concordar: um engano tiraria o take do produto
  if (shot.claude || !shot.vis) return (shot.qtd === 0) && (shot.objetos || []).some(o => Object.values(BRINDES).some(B => B.re.test(sa(o))));
  return !!shot.soBrinde;
}
const brindeFora = (shot, slot) => soBrinde(shot) && !slot.brindeExtra && !exigencia(falaVisual(slot)).itens.some(i => i.tipo === 'brinde');
const CAIMENTO = /\b(caimento|soltinh[oa]s?|solt[oa]s?|nao marca|nao (enrola|sobe|embola)\w*|valoriza\w*|modela\w*|bumbum|silhueta|veste bem|calca bem|fica bem no pe)\b/;
// v94: calçado flexível ("dobra", "maleável"): as mãos dobrando/torcendo o calçado
const PROVA_IMPACTO = /\b(impactos?|inquebrave\w*|(nao|sem) (quebra\w*|trinca\w*|risca\w*|arranha\w*)|quebr(a|ar|ou)\b|pode (bater|derrubar|cair|pisar|jogar)|quedas?|pancadas?|tombos?|aguenta (queda|pancada|impacto|tranco|porrada|tombo)\w*)/;
const PROVA_FLEX = /\b(flexive\w*|flexibilidade|malea?ve\w*|dobra(vel|veis)?|dobrando|molinh[oa]s?)\b/;
// "não aperta / sem apertar": nos seus criativos = peça vestida de lado/costas com as mãos no quadril/cintura
const APERTA = /\b(nao|sem) apert\w*/;
const PROVA_ESTICA = /\b(estica\w*|estic[ao]|elasticidade|(nao|sem) (rasga\w*|lace\w*|deforma\w*|cede)|rasga\w*|lacei\w*|resistentes?|resistencia|aguenta\w*)\b/;
const PROVA_AMASSA = /\b(amass\w*|amarrot\w*|enrug\w*)\b/;
// ANTIODOR / antibacteriano: nos criativos de referência = mãos esticando a barra/o tecido de perto (nunca corpo inteiro)
const PROVA_ODOR = /\b(anti ?-?odor\w*|antibacterian\w*|anti ?-?bacteri\w*|(sem|nao (fica com|pega)) (cheiro|odor|chule)|cheiro de suor|suor)\b/;
// REGULAÇÃO TÉRMICA / frescor: nos seus criativos = a demonstração (fumaça/vapor saindo do tecido) quando existe;
// senão, a peça vestida em movimento — e nunca o mesmo take/movimento já usado nos materiais
const TERMICO = /\b(termic[oa]s?|temperatura|respira\w*|ventila\w*|nao esquenta|estufa|calor|quentes?|fresc[oa]s?|fresquinh[oa]s?)\b/;
// IMPERMEÁVEL: gotas/água no tecido
const AGUA = /\b(impermeave\w*|repele\w* (a )?agua|nao molha|(a )?prova d\W?\s?agua|a prova de agua|seca rapid\w*|secagem)\b/;
// demonstrações na tela: o take mostra isso? (descrição do Claude ou detector do navegador)
const DEMO_RE = { vapor: /\b(fumaca|vapor|fumacinha|ventilador|vento|ar quente)\b/, agua: /\b(agua|gotas?|molhad\w*|borrif\w*)\b/, escova: /\b(escova\w*|lixa\w*|raspa\w*)\b/ };
export function mostraDemo(shot, chave) {
  if (!shot) return false;
  const D2 = duasLeituras(shot); if (D2) return mostraDemo(D2.r, chave) || mostraDemo(D2.i, chave);
  if (shot.claude || !shot.vis) return DEMO_RE[chave].test(sa(shot.desc || '') + ' ' + (shot.objetos || []).map(sa).join(' '));
  return !!(shot.demo && shot.demo[chave] && shot.demo[chave].ok);
}
const TAMANHO = /\b(pp|p ao|ao g\d?|g[1-4]|gg|xg|xgg|tamanhos?|numeracao|plus size|do 3[4-8] ao)\b/;
const ehClose = sh => { const t = sh.tags || []; return t.includes('close_tecido') || t.includes('mao_no_tecido') || t.includes('detalhe') || (sh.partes || []).includes('tecido'); };
// o corpo em ação: joelho levantado, agachando, pulando, correndo (o teste de resistência em uso)
const emAcao = sh => /\b(joelhos?|agach\w*|pul(a|ando)|corr(e|endo)|chut\w*|along\w*|exercici\w*|treinando)\b|\b(levant\w*|ergu\w*) a perna|perna (levantada|erguida)/.test(sa(sh.desc || ''));
const ehAberto = sh => { const t = sh.tags || []; return t.includes('corpo_inteiro') || t.includes('andando'); };
export function anguloDoTake(sh) { const t = sh.tags || []; return ehClose(sh) ? 'close' : ehAberto(sh) ? 'aberto' : t.includes('meio_corpo') || t.includes('segurando_peca') || t.includes('kit_varias') || t.includes('dobrado_pilha') ? 'médio' : '—'; }
// O quanto o take mostra o TECIDO em si (material/textura). Close de bolso ou cordão mostra a parte, não o
// tecido: vale menos; mão no bolso enquanto a fala diz "nylon" é o erro clássico (mostra outra coisa).
function mostraTecido(sh) {
  const t = sh.tags || [], pt = sh.partes || [];
  const outraParte = pt.some(p => p !== 'tecido') && !pt.includes('tecido');
  let s = 0;
  if (pt.includes('tecido')) s += 3;
  if (t.includes('close_tecido')) s += outraParte ? 2.5 : 3;
  if (t.includes('esticando') || t.includes('amassando')) s += 2;
  if (t.includes('mao_no_tecido')) s += outraParte ? 0 : t.includes('meio_corpo') && !t.includes('esticando') ? 0.75 : 1.5;
  if (outraParte && !t.includes('close_tecido')) s -= 2;          // mostra bolso/cordão/cós, não o tecido
  if (ehAberto(sh)) s -= 3;
  return Math.min(s, 6.5);
}
// O quanto o take mostra a peça VESTIDA com caimento (de lado/costas, andando, girando)
function mostraCaimento(sh) {
  const t = sh.tags || []; let s = 0;
  if (t.includes('costas') || t.includes('lateral')) s += 2;
  else if (t.includes('meio_corpo') || t.includes('corpo_inteiro')) s += 1.6;   // vestida de frente: o mais comum nos criativos
  if (t.includes('andando') || t.includes('movimento')) s += 1.5;
  if (t.includes('corpo_inteiro')) s += 1;
  if (t.includes('close_tecido') || t.includes('segurando_peca')) s -= 2;
  if ((sh.partes || []).length && t.includes('mao_no_tecido')) s -= 1;   // mão no bolso/cordão: mostra a parte, não o caimento
  return s;
}

// o que a fala pede, calculado uma vez por texto (a mesma fala é comparada com centenas de takes)
const _pedCache = new Map();
export function pedidoDe(texto) {
  let r = _pedCache.get(texto); if (r) return r;
  const f = sa(texto).replace(BOTAO_CTA, ' clique ');
  r = { q: quantidadeDaFala(f) || (KIT_SEM_N.test(f) ? 2 : null), cores: CORES.filter(([, re]) => re.test(f)).map(([c]) => c),
    partes: Object.entries(PARTE_RE).filter(([p, re]) => p !== 'tecido' && re.test(f) && (DE_VESTIR() || PARTE_FORA.has(p))).map(([p]) => p), ex: exigencia(texto) };
  if (_pedCache.size > 4000) _pedCache.clear(); _pedCache.set(texto, r); return r;
}
// Take analisado só no navegador (sem chave do Claude): em vez de etiquetas sim/não, cada atributo tem uma nota z
// (quanto este take mostra aquilo, comparado aos outros takes do projeto). A fala pede um item → ganha o take
// que mais mostra esse item. Pesos menores que os da descrição do Claude (a análise local erra mais).
const zc = (v, lo = -1.5, hi = 2.5) => Math.max(lo, Math.min(hi, v || 0));
function literalLocal(shot, P) {
  const z = shot.vis || {}; let s = 0;
  // quantidade: o que separa "várias peças" de "uma peça na mão" é o kit (pilha, leque de cores); segurar só ajuda
  if (P.q) s += 2.0 * zc(z.kit_varias, -1.5, 4) + 1.2 * Math.max(0, zc(z.segurando_peca)) - (zc(z.kit_varias) < 0.5 ? 1.5 : 0) - ((z.segurando_peca || 0) < 0 ? 1 : 0) + (kitLocal(shot) ? 1.5 : 0);
  // parte citada: a parte E a mão/close nela (bolso com a mão dentro, cordão sendo amarrado)
  const notaParte = p => p === 'cos' && z.cintura_cos !== undefined ? 0.5 * (z.cos || 0) + 0.7 * z.cintura_cos : z[p] ?? (z.detalhe !== undefined ? 0.6 * z.detalhe : 0);
  for (const p of P.partes) s += 2.2 * zc(notaParte(p)) + 0.4 * Math.max(0, Math.min(zc(z[p]), Math.max(zc(z.mao_no_tecido), zc(z.close_tecido))));
  const ex = P.ex;
  if (ex.itens.some(i => i.tipo === 'material') || ex.textura) {
    // material/toque = o TECIDO na tela; mão no bolso, cordão e corpo inteiro mostram outra coisa
    s += 1.6 * Math.max(zc(z.close_tecido), 0.85 * zc(z.tecido), 0.85 * zc(z.esticando), 0.6 * zc(z.mao_no_tecido))
      - 0.8 * Math.max(0, zc(z.corpo_inteiro)) - 0.9 * Math.max(0, zc(z.bolso) - 0.5) - 0.5 * Math.max(0, zc(z.cordao) - 0.5);
  }
  if (ex.itens.some(i => i.chave === 'lycra')) s += 0.8 * zc(z.esticando);
  if (ex.itens.some(i => i.tipo === 'caimento')) s += 1.4 * Math.max(zc(z.costas), zc(z.lateral), 0.8 * zc(z.meio_corpo), 0.8 * zc(z.corpo_inteiro)) - 0.6 * Math.max(0, zc(z.close_tecido)) - 0.4 * Math.max(0, zc(z.segurando_peca));
  if (ex.itens.some(i => i.chave === 'aperta')) s += 0.6 * Math.max(0, zc(z.cos));
  if (ex.itens.some(i => i.tipo === 'tamanho')) s += 1.4 * zc(z.corpo_inteiro) - 0.6 * Math.max(0, zc(z.close_tecido));
  for (const it of ex.itens) if (it.tipo === 'termico') s += mostraDemo(shot, 'vapor') ? 6 : 0.5 * Math.max(zc(z.corpo_inteiro), zc(z.meio_corpo), 0) - 0.4 * Math.max(0, zc(z.close_tecido));
  for (const it of ex.itens) if (it.tipo === 'agua') s += mostraDemo(shot, 'agua') ? 6 : 0.6 * Math.max(0, zc(z.close_tecido));
  if (ex.itens.some(i => i.tipo === 'prova' && i.chave === 'estica') && mostraDemo(shot, 'escova')) s += 5;
  for (const it of ex.itens) if (it.tipo === 'conceito') s += notaConceito(shot, it.chave) + (z[it.chave] !== undefined ? 0.8 * zc(z[it.chave]) : 0); // a parte do produto: o momento em que ela aparece
  // brinde: acima do limiar = mostra; perto do limiar (quase) ainda vale se nenhum outro take mostrar
  for (const it of ex.itens) if (it.tipo === 'brinde') s += mostraBrinde(shot, it.chave) ? 6 + Math.min(2, Math.max(0, zc(z['b_' + it.chave]))) : shot.brinde && shot.brinde[it.chave] ? 1.5 : -2;
  for (const it of ex.itens) if (it.tipo === 'prova') s += it.chave === 'impacto' ? 0 : it.chave === 'estica' ? 1.8 * zc(z.esticando) + 0.4 * zc(z.mao_no_tecido) - 0.6 * Math.max(0, zc(z.corpo_inteiro))
    : it.chave === 'amassa' && z.amassando !== undefined ? 1.8 * zc(z.amassando) + 0.4 * zc(z.close_tecido) - 0.6 * Math.max(0, zc(z.corpo_inteiro))
    : 1.2 * Math.max(zc(z.mao_no_tecido), 0.8 * zc(z.close_tecido)) + 0.5 * zc(z.esticando) - 0.6 * Math.max(0, zc(z.corpo_inteiro));
  for (const it of ex.itens) if (it.tipo === 'look') s += CALCADOS.has(it.chave) ? 1.4 * Math.max(zc(z.calcado), 0.8 * zc(z.corpo_inteiro)) - 0.8 * Math.max(0, zc(z.segurando_peca) - 0.5) : 1.0 * Math.max(zc(z.corpo_inteiro), 0.6 * zc(z.meio_corpo));
  return s;
}
// Nota do item da fala NUM TRECHO do take (análise do navegador por momentos): o momento mais perto do meio do trecho.
export function literalNoTrecho(shot, slot, x) {
  const D2 = duasLeituras(shot); if (D2) { const r = literalNoTrecho(D2.r, slot, x); const w = pesoIA(); return r == null ? null : (1 - w) * r + w * literalUma(D2.i, slot); }
  const P = pedidoDe(falaVisual(slot));
  if (!shot.mom || !shot.vis || shot.claude) return null;
  // o que fica na tela durante o trecho: três instantes dele (25%, 50%, 75%), cada um entre os dois momentos vizinhos
  let s = 0; for (const f of [0.25, 0.5, 0.75]) s += literalLocal({ ...shot, vis: { ...shot.vis, ...visNoInstante(shot, x + slot.dur * f) } }, P);
  return s / 3;
}
// A análise num instante do take: interpolada entre o momento de antes e o de depois (nas pontas, o mais perto).
export function visNoInstante(shot, t) {
  const M = shot.mom; if (!M || !M.length) return shot.vis || {};
  if (t <= M[0].t) return M[0].z; if (t >= M[M.length - 1].t) return M[M.length - 1].z;
  let i = 1; while (M[i].t < t) i++;
  const a = M[i - 1], b = M[i], f = (t - a.t) / ((b.t - a.t) || 1); const z = {};
  for (const k of Object.keys(b.z)) z[k] = (a.z[k] ?? 0) * (1 - f) + b.z[k] * f;
  return z;
}
// De onde a imagem sai quando a fala cita um item: o trecho livre cujo momento mais mostra o item; no empate, o
// mais perto do que o movimento e o corte casado escolheram. Sem momentos: o quadro em que o kit apareceu.
export function entradaNoMomento(shot, wins, slot, x) {
  const D2 = duasLeituras(shot); if (D2) return entradaNoMomento(D2.r, wins, slot, x); // em que segundo do take o item aparece: a leitura rápida olha vários momentos
  const P = pedidoDe(falaVisual(slot));
  if (!(P.q || P.partes.length || P.ex.itens.length || P.ex.textura) || wins.length < 2) { // sem item na fala: o pedaço em que o produto está mais claro
    if (!emFoco() || wins.length < 2 || !shot.prodAll || produtoNoTrecho(shot, x, slot.dur) == null) return x;
    let b = x, m = -9; for (const w of wins) { const n = 3 * produtoNoTrecho(shot, w, slot.dur) - 0.15 * Math.abs(w - x); if (n > m + 1e-9) { m = n; b = w; } } return b;
  }
  if (!shot.mom || !shot.vis || shot.claude) {
    if (shot.kitT != null && P.q && multiPecas(shot)) { const alvo = shot.kitT - slot.dur / 2; return wins.reduce((a, b) => Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a); }
    return x;
  }
  let best = x, bs = -Infinity;
  for (const w of wins) { const sc = literalNoTrecho(shot, slot, w) - 0.15 * Math.abs(w - x); if (sc > bs + 1e-9) { bs = sc; best = w; } }
  return best;
}
// A nota do take vale pelo melhor momento dele; se o trecho que sobrou livre não é esse momento, a diferença sai
// da nota (o take não ganha a fala por um momento que não vai para a tela).
function ajusteDoTrecho(shot, slot, x) {
  // o take tem pedaço limpo, mas ele já foi usado: a janela que sobrou tem escrita e paga por isso
  return (temEscrita(shot, x, x + slot.dur) && !soComEscrita(shot, slot.dur) ? -4.5 : 0) + ajusteDoItem(shot, slot, x) + ajusteDoFoco(shot, slot, x);
}
function ajusteDoFoco(shot, slot, x) { // o pedaço que sobrou do take mostra menos o produto do que o take inteiro?
  if (!emFoco() || slot.brindeJanela || !shot.prodAll) return 0; const t = produtoNoTrecho(shot, x, slot.dur); if (t == null) return 0;
  return Math.max(-4, Math.min(1, pesoFoco(t, false) - pesoFoco(doVetor(shot.prodAll, shot.pertoAll), false)));
}
function ajusteDoItem(shot, slot, x) {
  const lt = literalNoTrecho(shot, slot, x); if (lt == null) return 0;
  const P = pedidoDe(falaVisual(slot)); if (!(P.q || P.partes.length || P.ex.itens.length || P.ex.textura)) return 0;
  return 1.3 * Math.max(-6, Math.min(1, lt - literalScore(shot, slot)));
}
// Última passada: qualquer que tenha sido a etapa que pôs o take na fala (troca, borda, corte casado), o trecho
// usado volta para o momento em que o item aparece, se houver trecho livre que mostre claramente melhor.
// Take mais curto que a fala: passa mais devagar até o fim da fala (js/render.js e js/preview.js leem "ate" = onde a cena acaba).
// Antes, no take curto, os últimos quadros já eram da cena seguinte do vídeo cru
export const LENTO = 0.85;
function acertarCurtos(plan, slots, byId) {
  plan.forEach((p, k) => {
    if (!p || p.faltou || p.brinde || !slots[k]) return; const sh = byId.get(p.shotId); if (!sh) return; const D = slots[k].dur;
    if (sh.end - sh.start >= D - 1e-3) { if (p.ate !== undefined) { const q = { ...p }; delete q.ate; plan[k] = q; } return; }
    plan[k] = { ...p, in: sh.start, out: sh.end, ate: sh.end };
  });
}
function ajustarMomentos(plan, slots, byId, { margem = 0.25 } = {}) {
  for (let k = 0; k < slots.length; k++) {
    const p = plan[k], slot = slots[k]; if (!p || p.faltou || p.fonte !== 'regras' || p.travado || slot.rajada) continue;
    const shot = byId.get(p.shotId); if (!shot || !shot.mom) continue;
    const atual = literalNoTrecho(shot, slot, p.in); if (atual == null) continue;
    const used = {}; plan.forEach((q, j) => { if (q && !q.faltou && j !== k) (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); });
    const wins = freeWindows(shot, used, slot.dur, margem); if (!wins.length) continue;
    const x = entradaNoMomento(shot, wins.concat([p.in]), slot, p.in);
    const foco = emFoco() && !exigencia(falaVisual(slot)).itens.length && (produtoNoTrecho(shot, x, slot.dur) ?? 0) > (produtoNoTrecho(shot, p.in, slot.dur) ?? 1) + 0.12;
    if (Math.abs(x - p.in) > 1e-3 && (foco || literalNoTrecho(shot, slot, x) > atual + 0.5)) plan[k] = { ...p, in: x, out: +(x + slot.dur).toFixed(3) };
  }
}
// ---------- v94: o que a fala diz × o que a IA descreveu no take (qualquer produto) ----------
// "solado de borracha" casa com o take descrito como "close na sola de borracha da bota"; "palmilha macia" com
// "mão apertando a palmilha". Ficam de fora as palavras de venda, as do próprio produto (todo take mostra o
// produto) e as cores (que têm a regra delas).
const PARAR_T = new Set(('para pela pelo pelas pelos como mais menos muito muita muitos muitas super esse essa esses essas isso este esta isto aqui agora hoje ainda tambem porque quando onde voce voces seus suas nosso nossa minha todo toda todos todas tudo nada cada outro outra outros outras mesmo mesma entao assim tipo cara gente olha olhe veja vem vai fica ficar ficam pode podem temos tenho estar estao foi era sera vale valer ganha ganhe ganhar leva leve levar levando compre comprar compra garanta garantir aproveite aproveita clica clique clicar link botao abaixo acima site loja promocao desconto oferta preco precos reais apenas somente frete gratis entrega envio estoque unidade unidades ultima ultimas acaba acabando corre corra rapido rapida qualidade perfeito perfeita lindo linda lindos lindas incrivel maravilhoso maravilhosa melhor melhores novo nova novos novas produto produtos modelo modelos peca pecas item itens kits cores vezes coisa coisas forma jeito parte partes lado lados usar usando brinde brindes presente agora sempre nunca dela dele delas deles mesmo pessoa pessoas homem homens mulher mulheres close detalhe imagem video mostrando segurando vestindo vestido mao maos frente fundo cena quadro trecho voce sua seu ' +
  'preto preta branco branca azul verde vermelho vermelha rosa cinza bege nude caqui marrom caramelo amarelo amarela laranja vinho bordo').split(' '));
// plural fora; gerúndio e particípio viram o verbo ("batendo" → "bater", "dobrada" → "dobrar"), nas duas pontas
// e o diminutivo vira a palavra ("perninha" → "perna", "fendinha" → "fenda", "bolsinho" → "bolso")
const raizT = w => { w = w.replace(/(oes|aes)$/, 'ao').replace(/s$/, ''); if (w.length >= 7) { const d = w.replace(/z?inh([oa])$/, '$1'); if (d.length >= 4) w = d; } return w.length >= 6 ? w.replace(/([aei])ndo$/, '$1r').replace(/ad[oa]$/, 'ar') : w; };
// "leve 3" / "leve já" é a oferta (fora); "super leve", "levinho" é o produto (vira "levez", que casa com a descrição)
const normT = txt => sa(txt).replace(/\bleve(m)?\s+(?=(\d|um\b|uma\b|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|o\b|a\b|os\b|as\b|mais\b|ja\b|agora|junto|seu\b|sua\b|tambem|de brinde|gratis|pra casa))/g, ' ').replace(/\b(leves?|levinh[oa]s?|levissim[oa]s?)\b/g, 'levez');
function termosDe(txt) { return [...new Set(normT(txt).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^\d+$/.test(w)).map(raizT).filter(w => w.length >= 4 && !PARAR_T.has(w)))]; }
// mesma raiz: uma começa com a outra ("sola"/"solado", "costura"/"costurado") ou 5+ letras iguais no começo cobrindo
// 3/4 da menor ("reforçada"/"reforçado"); "barra"/"barriga" e "pulso"/"pulseira" não casam
const casaT = (a, b) => { if (a === b) return true; let i = 0; const n = Math.min(a.length, b.length); while (i < n && a[i] === b[i]) i++; return (i === n && n >= 4) || (i >= 5 && i >= 0.75 * n); };
const _tfCache = new Map(), _ttCache = new Map();
function termosFala(texto) { let r = _tfCache.get(texto); if (!r) { r = termosDe(texto).filter(w => ![...(PRODUTO.termos || [])].some(p => casaT(p, w))); if (_tfCache.size > 4000) _tfCache.clear(); _tfCache.set(texto, r); } return r; }
function termosTake(sh) {
  if (sh.vis && !sh.claude) return []; // análise do navegador: a "descrição" são só os nomes das etiquetas, que já têm nota própria
  const k = `${sh.id}|${sh.desc || ''}|${(sh.objetos || []).join(',')}|${(sh.partes || []).join(',')}`; let r = _ttCache.get(k);
  if (!r) { r = termosDe([sh.desc || '', ...(sh.objetos || []), ...(sh.partes || []).map(p => PARTES[p] || p)].join(' ')); if (_ttCache.size > 8000) _ttCache.clear(); _ttCache.set(k, r); }
  return r;
}
let VOC = null; // os termos de todos os takes do projeto (para saber se a fala cita algo que algum take mostra)
export function setVocab(shots) { const v = new Set(); for (const sh of shots || []) if (sh.desc) for (const t of termosTake(sh)) v.add(t); VOC = v.size ? [...v] : null; }
// a fala cita algo que algum take do projeto mostra (pela descrição): conta como item da fala
export function temTermoVisivel(slot) { if (!VOC) return false; const TF = termosFala(falaVisual(slot)); return TF.some(a => VOC.some(b => casaT(a, b))); }
export function casaDescricao(shot, slot) {
  if (!shot || !shot.desc) return { m: 0, termos: [], citaVisivel: false };
  const TF = termosFala(falaVisual(slot)); if (!TF.length) return { m: 0, termos: [], citaVisivel: false };
  const TT = termosTake(shot), termos = TF.filter(a => TT.some(b => casaT(a, b)));
  return { m: termos.length, termos, citaVisivel: !termos.length && !!VOC && TF.some(a => VOC.some(b => casaT(a, b))) };
}
// OFERTA/URGÊNCIA ("mas corre, a promoção acaba nesse domingo", "levar 3 pagando só 2"): em 8 dos 10 criativos medidos
// em dezembro o kit volta para a tela aqui; e fora de kit, preço e oferta ele quase não aparece (1 de 46 takes)
const PROMO = /\b(mas corre|corre (amiga|irmao|mulher|gente|que|porque|a promocao)|promoc\w*|promo|oferta|pagando|(acaba|termina|so ate|ate) (n?esse |n?este |no |hoje|amanha)?(domingo|sabado|segunda|terca|quarta|quinta|sexta|hoje|amanha))\b/;
const CTA_FALA = /\b(clique|clica|saiba mais|garant\w+ (ja )?(o|a|os|as) s(eu|ua)s?|antes que acabe)\b/;
export const ehPromo = slot => { const f = sa(slot.fala || ''); return !slot.continua && PROMO.test(f) && !CTA_FALA.test(f); };
export const mostraKit = shot => { const t = shot.tags || []; return !soBrinde(shot) && (shot.qtd || 1) >= 2 && (t.includes('kit_varias') || t.includes('segurando_peca') || t.includes('dobrado_pilha')); };
const KIT_OK = new Set(['kit', 'preco', 'urgencia', 'gancho', 'cta', 'cor']);
// v106: AS DUAS LEITURAS SOMADAS. Na IA do computador, o take conferido tem a leitura rápida (números, de todos os takes) e a descrição do
// Ollama. Antes a descrição ENTRAVA NO LUGAR da leitura rápida. Medido com o Qwen de verdade em 47 takes e 67 falas dos criativos de
// referência, com o produto fora do treino (1 = perfeito, 0,5 = chute): só a descrição 0,72 (o primeiro da lista mostra o item em 67% das
// falas); só a leitura rápida 0,86 (90%); as duas, com 10% de descrição, 0,86 (87%), e com 50%, 0,84 (75%). Em roupa a descrição só
// desempata. Fora de roupa a leitura rápida não foi treinada: meio a meio (não medido)
export const PESO_IA = 0.1; const pesoIA = () => (DE_VESTIR() ? PESO_IA : 0.5);
// v114: O PRODUTO EM DESTAQUE (fora de roupa e calçado). Numa carretilha, numa panela, num fone, a fala que cita o produto (ou
// qualquer coisa dele) pede o PRODUTO na tela: de perto, nas mãos, em uso. A pessoa em volta sem o produto não serve. Quanto
// o take mostra o produto sai da descrição (caixa do produto, qtd, o nome dele no texto) e da leitura rápida (close de parte)
const IDX = Object.fromEntries(PRODUTOS.map((p, i) => [p.id, i])), GEN = PRODUTOS.length;
export const emFoco = () => PRODUTO.perfil === 'outro' || PRODUTO.perfil === 'acessorio';
let PELO_NOME = false, BOM_PERTO = 20; // o produto do anúncio foi reconhecido nos vídeos? senão vale "um produto na tela", qualquer que seja
const claro = x => x >= 0 ? Math.min(1, 0.35 + 0.65 * x / 50) : Math.max(0, 0.35 + 0.5 * x / 50); // 0,35 = no limite; 1 = claro
// d = de perto (+) ou com uma pessoa, de longe (−): o homem pescando no lago vale bem menos que a carretilha na mão
const doVetor = (v, d) => { const g = 0.85 * claro(v[GEN]); if (!PELO_NOME) return g; const i = IDX[PRODUTO.vid], f = d ? Math.max(0.15, Math.min(1, 1 + (d[i] - BOM_PERTO) / 50)) : 1; return f * Math.max(claro(v[i]), 0.35 * g); };
export function setFoco(shots) { const i = IDX[PRODUTO.vid]; PELO_NOME = i !== undefined && emFoco() && (shots || []).filter(s => s && s.prodAll && s.prodAll[i] > 0).length >= 2;
  if (PELO_NOME) { const L = shots.filter(s => s && s.pertoAll && s.prodAll[i] > 0).map(s => s.pertoAll[i]).sort((a, b) => b - a); BOM_PERTO = L.length ? Math.max(-25, Math.min(20, L[Math.floor(L.length * 0.2)])) : 20; } }
export function produtoVisivel(shot) { // 0 (não aparece) … 1 (em destaque), ou null quando nada diz
  if (!shot || soBrinde(shot)) return 0; let v = null;
  if (shot.claude || shot.ia) { // a descrição de uma IA (Ollama, Claude): a caixa do produto e o nome dele no texto
    const q = shot.ia ? { ...shot, ...shot.ia } : shot; if (q.qtd === 0) v = 0;
    if (Array.isArray(q.caixa) && q.caixa.length === 4) { const [a, b, c, d] = q.caixa, ar = Math.max(0, c - a) * Math.max(0, d - b); v = Math.max(v || 0, Math.min(1, ar / 0.3)); }
    else if (q.caixa === null) v = Math.min(v ?? 0.1, 0.1);
    const TT = termosTake({ ...q, claude: true }); if (TT.length && [...(PRODUTO.termos || [])].some(p => TT.some(b => casaT(p, b)))) v = Math.max(v || 0, 0.75);
  }
  if (shot.prodAll) { const l = doVetor(shot.prodAll, shot.pertoAll); v = v == null ? l : 0.35 * v + 0.65 * l; }
  return v;
}
// o mesmo, no trecho [x, x+dur] do take: num take que começa na pessoa e termina no produto, vale o pedaço do produto
export function produtoNoTrecho(shot, x, dur) {
  const M = (shot.mom || []).filter(m => m.p); if (M.length < 2) return null;
  const em = t => { if (t <= M[0].t) return doVetor(M[0].p, M[0].d); const u = M[M.length - 1]; if (t >= u.t) return doVetor(u.p, u.d); let i = 1; while (M[i].t < t) i++; const a = M[i - 1], b = M[i], f = (t - a.t) / ((b.t - a.t) || 1); return doVetor(a.p, a.d) * (1 - f) + doVetor(b.p, b.d) * f; };
  return (em(x + dur * 0.2) + em(x + dur * 0.5) + em(x + dur * 0.8)) / 3;
}
export const citaProduto = f => { const p = produtoPor[PRODUTO.vid], x = sa(f); return !!(p && p.re.test(x)) || termosDe(PRODUTO.nome).some(w => x.includes(w)); };
// v115: a frase que diz o nome do produto ("essa carretilha…") escolhe primeiro: fica com um dos takes em que ele está mais claro
const pesoFoco = (pv, cita) => pv == null ? 0 : (pv >= 0.35 ? 0.4 + 6 * (pv - 0.35) : -(3.5 - 7 * pv) + 0.4) * (cita ? 2.2 : 1);
function produtoEmDestaque(shot, slot) {
  if (!emFoco() || slot.brindeJanela) return 0; const f = falaVisual(slot), ex = exigencia(f);
  if (ex.itens.some(i => i.tipo === 'brinde')) return 0;
  const ids = falaConc(f).filter(id => !id.startsWith('a_') && !['sala', 'detalhe', 'arrumar', 'antes'].includes(id) && CONC.has(id)), c = shot.conc || {};
  const pv = produtoVisivel(shot), p = pesoFoco(pv, citaProduto(slot.fala || ''));
  // a fala pediu outra coisa (o peixe, a criança, o carro) e o take mostra: vale por ela, e o produto só ajuda
  if (p < 0 && (ids.some(id => mostraConceito(shot, id) || (c[id] && c[id].perto)) || (falaConc(f).includes('a_peixe') && c.a_peixe && c.a_peixe.perto))) return 0;
  return p;
}
const _duas = new WeakMap();
export function duasLeituras(shot) { // → { r: o take visto só pela leitura rápida, i: só pela descrição } ou null
  if (!shot || !shot.leitura || !shot.ia || !shot.vis) return null; let d = _duas.get(shot);
  if (!d) { d = { r: { ...shot, ...shot.leitura, claude: false, leitura: null, ia: null }, i: { ...shot, ...shot.ia, vis: null, mom: null, grau: false, leitura: null, ia: null } }; _duas.set(shot, d); } return d;
}
export function literalScore(shot, slot) {
  const D2 = duasLeituras(shot); if (D2) { const w = pesoIA(); return (1 - w) * literalUma(D2.r, slot) + w * literalUma(D2.i, slot); }
  return literalUma(shot, slot);
}
function literalUma(shot, slot) {
  if (CENA && naoEProduto(shot, falaVisual(slot))) return -3;
  const P = pedidoDe(falaVisual(slot));
  const D = casaDescricao(shot, slot);
  const sDesc = D.m ? Math.min(3, D.m) * 2.2 : D.citaVisivel ? -1.2 : 0;
  // take só do brinde não mostra nada do produto (tecido, bolso, kit…)
  if (soBrinde(shot) && !P.ex.itens.some(i => i.tipo === 'brinde')) return -4;
  if (shot.vis && !shot.claude) {
    // v96: notas calibradas (shot.grau): metade pelas etiquetas, como a descrição da IA, metade pela nota de cada coisa
    const base = shot.grau && !P.ex.itens.some(i => i.tipo === 'brinde') ? 0.6 * literalEtiquetas(shot, slot, P, sDesc) + 0.8 * literalLocal(shot, P) : literalLocal(shot, P) + sDesc;
    // take longo: vale o MOMENTO em que o item aparece (um pouco menos que o take inteiro, para o take comprido
    // não ganhar só por ter mais quadros)
    if (!shot.mom || !(P.q || P.partes.length || P.ex.itens.length || P.ex.textura)) return base;
    let melhor = -Infinity; for (const mo of shot.mom) melhor = Math.max(melhor, literalLocal({ ...shot, vis: { ...shot.vis, ...mo.z } }, P));
    return Math.max(base, 0.9 * melhor);
  }
  return literalEtiquetas(shot, slot, P, sDesc);
}
// v104: as DUAS leituras do take dizem que ele mostra o que a fala pede? (a descrição da IA e a leitura rápida do navegador, que
// erram por motivos diferentes), e nenhuma das outras opções mostra mais. Aí não precisa de uma terceira conferência
export function leiturasConcordam(shot, slot, outras = []) {
  if (!shot || !shot.claude || !shot.vis) return false; const P = pedidoDe(falaVisual(slot)); if (!P.ex.itens.length && !P.q) return false;
  const D2 = duasLeituras(shot), a = literalScore(shot, slot); if (!D2) return false;
  return literalUma(D2.i, slot) >= 4 && literalUma(D2.r, slot) >= 3 && !outras.some(o => o && literalScore(o, slot) > a + 1);
}
// a nota pelas etiquetas do take (descrição do Claude/Ollama ou, no navegador, as etiquetas calibradas)
function literalEtiquetas(shot, slot, P, sDesc) {
  let s = sDesc;
  const t = shot.tags || [], pt = shot.partes || [];
  const q = P.q;
  // quantidade: "3 calças" / "compre 3, leve 6" = as peças juntas na tela; 1 peça só não mostra a oferta
  if (q) {
    const n = shot.grau && !shot.claude && (shot.qtd || 1) >= 2 ? q + 1 : shot.qtd || (t.includes('kit_varias') || t.includes('dobrado_pilha') ? 2 : 1);
    s += n === q ? 8 : n > q ? 5 : n >= 2 ? 3 + Math.min(2, n / q * 2) : -4;
    if (t.includes('dobrado_pilha') && q >= 4) s += 1.5;
    // 1º a pessoa SEGURANDO as peças na mão (todas juntas), depois a pilha/peças sobre a mesa
    if (n >= 2 && t.includes('segurando_peca')) s += 1.5;
  }
  if (P.cores.length) {
    const cores = (shot.cores && shot.cores.length ? shot.cores : [shot.cor]).map(sa).join(' ');
    for (const c of P.cores) s += cores.includes(c) || (c === 'azul' && cores.includes('jeans')) ? 3 : -0.5;
  }
  // parte citada (bolso, cós, cordão, fenda…): o take TEM que mostrar essa parte; mostrar outra parte é erro
  const partesFala = P.partes, dsa = sa(shot.desc || '');
  if (partesFala.length) {
    // v94: a parte vale também pela descrição ("close no solado", "mão na alça"), não só pela lista de partes
    const tem = partesFala.filter(p => pt.includes(p) || (dsa && PARTE_RE[p] && PARTE_RE[p].test(dsa))).length;
    if (tem) s += 5 + 1.5 * (tem - 1) + (t.includes('close_tecido') || t.includes('detalhe') || t.includes('mao_no_tecido') ? 1.5 : 0) - (ehAberto(shot) ? 2 : 0);
    else s += pt.some(p => p !== 'tecido') ? -2.5 : ehAberto(shot) ? -2 : -0.5;
  }
  // material e textura: close no TECIDO (mão tocando, esticando), nunca corpo inteiro nem mão no bolso
  const ex = P.ex;
  const nMat = ex.itens.filter(i => i.tipo === 'material').length;
  if (nMat || ex.textura) s += 1.4 * mostraTecido(shot);
  // v94: a descrição diz o material ("solado de borracha", "couro legítimo de perto"): é ele na tela, mesmo sem ser tecido
  if (dsa) for (const it of ex.itens) if (it.tipo === 'material' && MATERIAIS[it.chave] && MATERIAIS[it.chave].test(dsa)) s += 4;
  // lycra/elastano = elasticidade: mãos esticando o tecido (ou puxando o cós) mostram o material melhor que qualquer close
  if (ex.itens.some(i => i.chave === 'lycra')) s += t.includes('esticando') ? 3.5 + (pt.includes('cos') || t.includes('cintura_cos') ? 0.5 : 0) : 0;
  // sintético (nylon, poliéster…): mãos esticando o tecido; natural (algodão, linho, viscose…): a textura de perto
  if (ex.itens.some(i => i.tipo === 'material' && SINTETICOS.has(i.chave))) s += t.includes('esticando') ? 1.5 : 0;
  if (ex.itens.some(i => i.tipo === 'material' && NATURAIS.has(i.chave))) s += t.includes('close_tecido') && !t.includes('meio_corpo') && !t.includes('corpo_inteiro') ? 1.2 : 0;
  if (ex.itens.some(i => i.tipo === 'caimento')) s += 1.2 * mostraCaimento(shot);
  if (ex.itens.some(i => i.chave === 'aperta')) s += (t.includes('cintura_cos') || pt.includes('cos') || /quadril|cintura/.test(sa(shot.desc))) && !t.includes('close_tecido') && !t.includes('detalhe') ? 2.5 : 0;
  if (ex.itens.some(i => i.tipo === 'tamanho')) s += t.includes('corpo_inteiro') ? 2.5 : t.includes('meio_corpo') ? 0.5 : ehClose(shot) ? -2 : 0;
  for (const it of ex.itens) if (it.tipo === 'conceito' && !(shot.vis && !shot.claude)) s += notaConceito(shot, it.chave);
  for (const it of ex.itens) if (it.tipo === 'brinde') s += mostraBrinde(shot, it.chave) ? 8 + (ehClose(shot) || t.includes('segurando_peca') ? 0.5 : 0) : -3;
  // brinde com o nome que a pessoa digitou (sem vídeo próprio do brinde): o take que a análise descreve com esse nome
  if (BRINDE.re && !ehBrinde(shot) && falaDoBrinde(slot)) s += BRINDE.re.test(sa((shot.desc || '') + ' ' + (shot.objetos || []).join(' '))) ? 8 : -3;
  for (const it of ex.itens) if (it.tipo === 'termico') s += mostraDemo(shot, 'vapor') ? 8 : t.includes('corpo_inteiro') || t.includes('meio_corpo') ? 2.5 : t.includes('segurando_peca') ? 1.5 : t.includes('close_tecido') ? 0 : 0.5;
  for (const it of ex.itens) if (it.tipo === 'agua') s += mostraDemo(shot, 'agua') ? 8 : t.includes('close_tecido') ? 1.5 : -0.5;
  // resistência com a escova/lixa passando no tecido (teste de resistência dos seus criativos)
  // (nos criativos "não rasga" é a mão puxando e "aguenta o tranco" é o corpo em ação, joelho levantado; a escova
  // aparece em "poliamida de elite": vale para a resistência, mas atrás desses dois)
  if (ex.itens.some(i => i.tipo === 'prova' && i.chave === 'estica')) {
    if (mostraDemo(shot, 'escova')) s += 3;
    if (/\b(tranco|aguenta\w*|resist\w*|rasg\w*)\b/.test(sa(slot.fala)) && emAcao(shot)) s += /\b(tranco|aguenta\w*)\b/.test(sa(slot.fala)) ? 9 : 6;
  }
  for (const it of ex.itens) if (it.tipo === 'prova') {
    if (it.chave === 'estica') s += t.includes('esticando') ? 6 + (pt.includes('cos') || t.includes('cintura_cos') ? 0.5 : 0) : t.includes('mao_no_tecido') ? 1.5 : ehAberto(shot) ? -1.5 : -0.5;
    else if (it.chave === 'odor') s += t.includes('esticando') && !ehAberto(shot) ? 5 : t.includes('mao_no_tecido') ? 3 : t.includes('close_tecido') ? 1.5 : ehAberto(shot) ? -1.5 : -0.5;
    else if (it.chave === 'flexivel') s += t.includes('amassando') || /\b(dobr|torc|flexion|entort)\w*/.test(sa(shot.desc)) ? 6 : t.includes('segurando_peca') ? 1 : -0.5;
    else if (it.chave === 'impacto') s += /\b(sent(a|am|ando|ou|ar|ado|ada) (em )?cima|pis(a|ando|ou) (em )?cima|bat(e|em|endo|er|ida|ido|eu)|ca(i|iu|indo|ir|em)|caid[ao]s?|quedas?|derrub\w*|impact\w*|martel\w*|pis(a|am|ando|ado|ada|ar|ou)|pancad\w*|jog(a|am|ando|ado|ada|ar|ou)|arremess\w*|atira\w*)\b/.test(sa(shot.desc)) ? 6 : t.includes('amassando') || /\b(dobr|torc)\w*/.test(sa(shot.desc)) ? 1.5 : t.includes('segurando_peca') ? 0.5 : -0.5;
    else s += t.includes('amassando') ? 6 : Math.max(-1.5, 0.6 * mostraTecido(shot)); // sem take amassando: o tecido de perto, com a mão
  }
  for (const it of ex.itens) if (it.tipo === 'look') {
    if (CALCADOS.has(it.chave)) s += t.includes('calcado') ? 4 : ehAberto(shot) ? 2.5 : ehClose(shot) ? -2.5 : -0.5;
    else s += t.includes('corpo_inteiro') ? 2 : t.includes('meio_corpo') ? 1.5 : ehClose(shot) ? -2 : 0;
  }
  return s;
}

// ---------- corte casado (fluxo) ----------
// O criativo de referência corta trocando a COR da peça no MESMO enquadramento/pose (a pessoa continua o
// movimento e o shorts muda de cor). Mede isso com o descritor de pose (bordas, indiferente à cor) de cada
// take, centrado pela média de todos os vídeos do projeto, e a diferença de cor no miolo do quadro.
// Calibrado no .mov: cortes do usuário ≈ 0,27 (mediana), pares aleatórios ≈ -0,05, mesmo take ≈ 0,55.
export function prepararFluxo(shots) {
  const soma = new Float64Array(192); let n = 0;
  for (const sh of shots) for (const v of sh.pose || []) if (v) { for (let i = 0; i < 192; i++) soma[i] += v[i]; n++; }
  if (n < 10) return null;
  const media = Float32Array.from(soma, x => x / n);
  const cache = new Map();
  const vec = (v) => { if (!v) return null; let z = cache.get(v); if (z) return z; z = new Float32Array(192); let q = 0; for (let i = 0; i < 192; i++) { z[i] = v[i] - media[i]; q += z[i] * z[i]; } q = Math.sqrt(q) || 1; for (let i = 0; i < 192; i++) z[i] /= q; cache.set(v, z); return z; };
  return { vec };
}
function amostra(arr, shot, t) { if (!arr || !arr.length) return null; const i = Math.max(0, Math.min(arr.length - 1, Math.round((t - shot.start) * 10))); return arr[i]; }
// casamento entre o fim do take A (tA) e o começo do take B (tB)
export function fluxo(F, A, tA, B, tB) {
  if (!F || !A || !B) return null;
  const a = F.vec(amostra(A.pose, A, tA - 0.05)), b = F.vec(amostra(B.pose, B, tB + 0.03));
  if (!a || !b) return null;
  let pose = 0; for (let i = 0; i < 192; i++) pose += a[i] * b[i];
  const ca = amostra(A.corAm, A, tA - 0.05), cb = amostra(B.corAm, B, tB + 0.03);
  const dc = ca && cb ? Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]) : 0;
  return { pose, dc };
}
const casaDe = f => f ? Math.max(0, Math.min(1, (f.pose - 0.05) / 0.35)) : 0;
const trocaDe = f => f ? Math.max(0, Math.min(1, (f.dc - 15) / 35)) : 0;
export function bonusFluxo(f, mesmoVideo) {
  if (!f) return 0;
  const casa = casaDe(f), troca = trocaDe(f);
  let b = casa * (0.15 + 1.0 * troca);                         // mesmo ângulo trocando a cor: o corte do .mov
  if (mesmoVideo && casa > 0.6 && troca < 0.3) b -= 1.0;        // mesmo vídeo, mesma pose e mesma cor: parece engasgo
  return b;
}
export function descreverFluxo(f) {
  if (!f) return '';
  const casa = casaDe(f), troca = trocaDe(f);
  if (casa >= 0.6) return troca >= 0.5 ? 'corte casado: mesmo ângulo, troca de cor' : 'corte casado: continua o movimento';
  if (casa >= 0.3) return troca >= 0.5 ? 'ângulo parecido, troca de cor' : 'ângulo parecido';
  return 'troca de ângulo';
}

// Pontuação de um take para um bloco, separada nas partes que explicam a escolha (pontos brutos):
//   fala      = mostra o que a narração diz (quantidade, cor, parte da peça, ação/categoria)
//   visual    = força visual para anúncio (nota do Claude, nitidez, sem problemas, exposição)
//   vida      = movimento real (prende mais, principalmente no gancho)
//   variedade = não repetir vídeo, cor, enquadramento quase igual nem trecho já usado
const TEXTO = new Set(['texto_na_tela', 'marca_dagua']);
// quanto a escrita na tela tira da nota: mais do que qualquer preferência de variedade ou corte bonito (um take parecido sem
// escrita sempre ganha), e menos do que mostrar o item que a fala cita (se só ele mostra, entra, e a escrita é apagada)
export function custoLetreiro(sh, D = 0) {
  const L = sh.letreiro; if (!L) return 2;
  return L.tipo === 'nenhum' ? 0.4 : !soComEscrita(sh, D) ? 0.2 : L.z ? 0.3 + 5 * Math.max(0, L.z - 1.14) : L.pequena ? 0.8 : L.z === 0 ? 7 : 4.5 + Math.min(1.5, 8 * (L.area || 0)); // v114: sai pelo corte limpo (quanto menos aproxima, melhor); só a que nenhum corte tira custa caro
}
export function scoreParts(shot, slot, ctx) {
  const w = needWeights(slot, ctx.isFirst, ctx.isLast); const tags0 = shot.tags || [];
  // v94: anúncio de calçado: o calçado no pé é a "peça vestida" (abre, fecha e mostra o caimento)
  const tags = PRODUTO.perfil === 'calcado' && tags0.includes('calcado') && !tags0.includes('corpo_inteiro') ? [...tags0, 'corpo_inteiro'] : tags0;
  // fala que cita item (material, parte, cor, quantidade…): mostrar o item pesa mais que corte casado e variedade
  const temItem = exigencia(falaVisual(slot)).itens.length > 0 || temTermoVisivel(slot), lit = literalScore(shot, slot);
  let fala = lit * (temItem ? 1.3 : 1);
  // o take que MOSTRA o item citado sempre passa na frente de um escolhido por variedade ou corte bonito
  if (temItem) fala += lit >= 3 ? 2.5 : lit <= 0 ? -1 : 0;
  // v94: o kit na oferta/urgência; numa fala que não é de kit, preço nem oferta, a peça vestida
  if (mostraKit(shot)) {
    if (ehPromo(slot)) fala += 3;
    else if (temItem) { const its = exigencia(falaVisual(slot)).itens; if (lit < 3 && its.length && !its.some(i => i.tipo === 'qtd' || i.tipo === 'termico' || i.tipo === 'cor')) fala -= 1.5; }
    else if (!temItem && !ctx.isFirst && !(slot.cats || []).some(c => KIT_OK.has(c))) fala -= 3;
  }
  if (slot.continua && slot.brindeExtra && mostraBrinde(shot, slot.brindeExtra)) fala += 3;   // o resto da fala do brinde: outro take dele é bem-vindo
  else if (soBrinde(shot) && !exigencia(falaVisual(slot)).itens.some(i => i.tipo === 'brinde')) fala -= 6;
  for (const t of tags) fala += w[t] || 0;
  fala += conceitoLeve(shot, slot) + produtoEmCena(shot, slot) + produtoEmDestaque(shot, slot);
  const nota = shot.nota ?? (shot.sharp > 14 ? 3.5 : 3);
  let visual = 0.7 * (nota - 3);
  // escrita na tela (legenda chinesa, letreiro): pesa quando nenhum pedaço limpo do take cabe nesta fala; sem o detector
  // (shot.letreiro ausente), vale o que a IA que descreveu os takes disse
  for (const p of shot.problemas || []) visual -= p === 'pessoa_oposta' ? 12 : p === 'borrado' ? 3 : p === 'transicao' ? 4 : TEXTO.has(p) ? custoLetreiro(shot, slot.dur) : 2;
  if (!(shot.problemas || []).some(p => TEXTO.has(p)) && shot.letreiro && shot.letreiro.tipo !== 'nenhum') visual -= custoLetreiro(shot, slot.dur);
  if (shot.exposicao && shot.exposicao !== 'ok') visual -= 1.5;                    // escuro ou estourado
  if (shot.semDesc) visual -= 4; // o Claude não descreveu: pode ser pessoa do outro público ou ter letreiro
  if (ctx.isFirst) {
    // abertura limpa: escrita na tela pesa mais aqui
    visual += (nota - 3) * 1.2; if ((shot.problemas || []).filter(p => !(TEXTO.has(p) && shot.letreiro)).length) visual -= 3;
    if (soComEscrita(shot, slot.dur) && !(shot.letreiro && (shot.letreiro.pequena || (shot.letreiro.z && shot.letreiro.z <= 1.4)))) visual -= 3;
    // nenhum dos 22 criativos abre com detalhe de perto: a abertura é a peça inteira (vestida ou na mão)
    if ((tags.includes('close_tecido') || tags.includes('detalhe')) && !tags.includes('corpo_inteiro') && !tags.includes('meio_corpo') && !tags.includes('kit_varias')) visual -= 2.5;
  }
  const mv = Math.min(1, (shot.motion || 0) / 0.1);
  let vida = (ctx.isFirst ? 0.8 : 0.25) * mv;
  if (!tags.length) vida += 0.3 * (shot.motion > 0.08 ? 1 : 0);                   // sem IA: viés por planos com vida
  let variedade = 0;
  if (ctx.prev) {
    if (ctx.prev.videoId === shot.videoId) variedade -= 2.5;
    if (ctx.prev.cor && shot.cor && ctx.prev.cor === shot.cor) variedade -= 0.6;
    if (ctx.prev2 && ctx.prev2.cor && ctx.prev2.cor === shot.cor && ctx.prev.cor === shot.cor) variedade -= 1.2; // 3 seguidos da mesma cor
  }
  if (ctx.next && ctx.next.cor && shot.cor && ctx.next.cor === shot.cor) variedade -= 0.4;
  if (ctx.next && ctx.next.videoId === shot.videoId) variedade -= 2.5;
  if ((ctx.prev && (shot.parecidos || []).includes(ctx.prev.id)) || (ctx.next && (shot.parecidos || []).includes(ctx.next.id))) variedade -= 2.5; // quase igual ao vizinho
  if (ctx.near && ctx.near.includes(shot.videoId)) variedade -= 1.2;               // mesmo vídeo 2 takes antes/depois
  if (ctx.usedShots && (shot.parecidos || []).some(id => ctx.usedShots.has(id))) variedade -= 6; // a mesma cena já apareceu
  // o MESMO MOVIMENTO: outro pedaço da MESMA tomada contínua (sem corte de câmera no meio) que já entrou em outra
  // parte do roteiro — ex.: o mesmo gesto mostrando a bermuda nos materiais e de novo na regulação térmica
  if (mesmaTomada(shot, ctx.usadosVideo, ctx.cortes)) variedade -= 4;
  const QUADRO = ['meio_corpo', 'corpo_inteiro', 'costas', 'lateral'];   // closes seguidos são normais nos criativos (lista de materiais, provas)
  if (ctx.prev && QUADRO.some(q => (shot.tags || []).includes(q) && (ctx.prev.tags || []).includes(q))) variedade -= 0.6; // mesmo enquadramento seguido
  if (ctx.usedShots && ctx.usedShots.has(shot.id)) variedade -= 1.2;
  if (EVITAR_SHOTS.has(shot.id)) variedade -= 6;                                   // já apareceu no outro criativo: takes separados
  const uso = ctx.videoUse ? (ctx.videoUse[shot.videoId] || 0) : 0;               // espalha o uso entre os vídeos
  variedade -= 0.7 * uso; if (ctx.videoUse && !uso) variedade += 0.4;
  return { fala, visual, vida, variedade };
}
// O MESMO MOVIMENTO: o trecho [x0, x1] do vídeo cru continua (ou antecede) um trecho já usado — mesma tomada
// contínua (nenhum corte de câmera entre os dois) e a menos de 4 s de distância no vídeo cru
export function mesmoMovimento(videoId, x0, x1, usados, cortes) {
  if (!usados || !cortes) return false;
  const cs = cortes[videoId] || [];
  return (usados[videoId] || []).some(([a, b]) => {
    const g0 = Math.min(b, x1), g1 = Math.max(a, x0);            // o intervalo entre os dois (g1 < g0 se encostam)
    if (g1 - g0 >= 4) return false;
    const lo = Math.min(g0, g1), hi = Math.max(g0, g1);
    return !cs.some(c => c > lo - 0.05 && c < hi + 0.05);
  });
}
export const mesmaTomada = (shot, usados, cortes) => mesmoMovimento(shot.videoId, shot.start, shot.end, usados, cortes);
export const cortesDe = videos => Object.fromEntries(videos.map(v => [v.id, (v.cuts || []).map(c => typeof c === 'number' ? c : c && (c.t ?? c.time ?? c.at)).filter(Number.isFinite)]));
export function scoreShot(shot, slot, ctx) { const p = scoreParts(shot, slot, ctx); return p.fala + p.visual + p.vida + p.variedade; }
// nota de 0 a 100 = 50 + 6 × pontos (as partes somam exatamente a nota mostrada)
export const PESO_NOTA = 6;
export function notaDe(raw) { return Math.max(1, Math.min(99, Math.round(50 + PESO_NOTA * raw))); }
export function temPistaLiteral(slot) {
  const f = sa(falaVisual(slot));
  return !!quantidadeDaFala(f) || CORES.some(([, re]) => re.test(f)) || Object.values(PARTE_RE).some(re => re.test(f));
}

// De onde a imagem sai dentro do take: na fala de AÇÃO (toque, esticar, amassar, andar, gancho) a janela
// começa quando o movimento acontece, para a mão tocar o tecido junto com a palavra; na fala de PREÇO,
// DETALHE ou CTA, o trecho mais estável (o selo e o detalhe ficam legíveis). Sem curva de movimento:
// começa logo depois do início do take (ação recém-começada).
const ACAO = new Set(['gancho', 'toque', 'resistencia', 'amassar', 'acao', 'caimento', 'urgencia', 'frescor', 'look', 'tecido', 'cintura']);
const ESTAVEL = new Set(['preco', 'cta', 'detalhe', 'kit']);
export function escolherEntrada(shot, wins, slot) {
  const pad = wins.find(w => w >= shot.start + 0.1) ?? wins[0];
  const c = shot.curva; if (!c || !c.length || wins.length < 2) return pad;
  const cats = slot.catsInicio && slot.catsInicio.length ? slot.catsInicio : slot.cats || [];
  const quer = cats.some(x => ACAO.has(x)) ? 1 : cats.some(x => ESTAVEL.has(x)) ? -1 : 0;
  if (!quer) return pad;
  const janela = Math.min(slot.dur, 1.0);
  const media = (x) => { const i0 = Math.max(0, Math.round((x - shot.start) * 10)), i1 = Math.min(c.length, i0 + Math.max(1, Math.round(janela * 10))); let m = 0; for (let i = i0; i < i1; i++) m += c[i]; return i1 > i0 ? m / (i1 - i0) : 0; };
  let best = pad, bs = -Infinity;
  for (const x of wins) {
    const m = media(x); const sc = (quer > 0 ? m : -Math.abs(m - 0.03)) - 0.004 * Math.max(0, x - shot.start); // empate: o mais perto do começo
    if (sc > bs) { bs = sc; best = x; }
  }
  return best;
}

// entrada que combina o movimento (escolherEntrada) com o casamento com o take anterior e o próximo
export function escolherEntradaFluxo(shot, wins, slot, F, prev, next) {
  // fala com pista literal (quantidade, cor, parte) que este take cumpre: a janela precisa conter um dos quadros
  // que o Claude viu ao descrever o take (início+0,15 s ou o meio) — o resto do take pode já mostrar outra coisa
  if (literalScore(shot, slot) >= 3) {
    const f1 = shot.start + 0.15, f2 = (shot.start + shot.end) / 2, q = shot.quadro || 0;
    const ok = wins.filter(x => (q !== 2 && x <= f1 + 0.05 && x + slot.dur >= f1) || (q !== 1 && x <= f2 && x + slot.dur >= f2));
    if (ok.length) wins = ok;
  }
  const base = escolherEntrada(shot, wins, slot);
  if (!F || (!prev && !next) || !shot.pose || wins.length < 2) return base;
  let best = base, bs = -Infinity;
  for (const x of wins) {
    let c = 0;
    if (prev) c += bonusFluxo(fluxo(F, prev.shot, prev.out, shot, x), prev.shot.videoId === shot.videoId);
    if (next) c += bonusFluxo(fluxo(F, shot, x + slot.dur, next.shot, next.in), next.shot.videoId === shot.videoId);
    const sc = c - 0.25 * Math.abs(x - base) - (x === base ? -0.05 : 0); // prefere ficar perto da entrada pelo movimento
    if (sc > bs) { bs = sc; best = x; }
  }
  return best;
}
function fluxoTotal(F, plan, k, shot, x, dur, byId) {
  const pp = plan[k - 1], nx = plan[k + 1]; let b = 0;
  if (pp && !pp.faltou) { const A = byId.get(pp.shotId); if (A) b += bonusFluxo(fluxo(F, A, pp.out, shot, x), A.videoId === shot.videoId); }
  if (nx && !nx.faltou) { const B = byId.get(nx.shotId); if (B) b += bonusFluxo(fluxo(F, shot, x + dur, B, nx.in), B.videoId === shot.videoId); }
  return Math.min(2, b);
}

// Atribuição ótima (método húngaro, maximiza a soma): linhas = trechos que citam um item, colunas = takes.
function atribuirMax(V) {
  const n = V.length, m = n ? V[0].length : 0; if (!n || !m) return [];
  const N = Math.max(n, m), INF = 1e18, big = 1e6;
  const a = (i, j) => (i < n && j < m ? big - V[i][j] : big); // custo (quadrado, colunas/linhas fictícias)
  const u = new Float64Array(N + 1), v = new Float64Array(N + 1), p = new Int32Array(N + 1), way = new Int32Array(N + 1);
  for (let i = 1; i <= N; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(N + 1).fill(INF), usado = new Uint8Array(N + 1);
    do {
      usado[j0] = 1; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= N; j++) if (!usado[j]) {
        const cur = a(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= N; j++) if (usado[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const r = new Array(n).fill(-1); for (let j = 1; j <= N; j++) if (p[j] && p[j] - 1 < n && j - 1 < m) r[p[j] - 1] = j - 1;
  return r;
}
// Cada trecho que cita um item (tecido, bolso, fenda, kit…) disputa os poucos takes que mostram aquilo. Em vez
// de o primeiro trecho levar o melhor take e o seguinte ficar sem nada, a divisão é feita de uma vez, para o
// MAIOR número de falas mostrar o que dizem (e, entre empates, o take que mostra melhor).
export function reservarItens(slots, shots, locked) {
  const promo = k => ehPromo(slots[k]) && !exigencia(falaVisual(slots[k])).itens.length;
  const ks = slots.map((sl, k) => k).filter(k => !locked[k] && (exigencia(falaVisual(slots[k])).itens.length || promo(k) || temTermoVisivel(slots[k])));
  const cols = shots.filter(sh => !(sh.problemas || []).includes('pessoa_oposta') && !sh.semDesc);
  if (!ks.length || !cols.length) return new Map();
  const V = ks.map(k => {
    if (promo(k)) return cols.map(sh => sh.end - sh.start < slots[k].dur - 0.01 ? -50 : mostraKit(sh) ? 5 + 0.4 * (1 - k / slots.length) : 0); // vale metade de um item dito
    const sl = slots[k], peso = sl.herda ? 0.6 : 1, lim = exigencia(falaVisual(sl)).itens.length ? 3 : 2; // só pela descrição: 1 palavra em comum já vale
    return cols.map(sh => {
      if (sh.end - sh.start < sl.dur - 0.01) return -50; // não cabe
      const l = literalScore(sh, sl);
      // empate: a 1ª vez que a fala cita o item (o gancho "kit de 6") vale um pouco mais que as repetições
      return peso * ((l >= lim ? 10 : 0) + Math.max(-4, Math.min(l, 9))) + 0.4 * (1 - k / slots.length) - (soComEscrita(sh, sl.dur) ? 2 : 0); // dois mostram: o sem escrita
    });
  });
  const r = atribuirMax(V), res = new Map();
  r.forEach((j, i) => { if (j >= 0 && V[i][j] >= (promo(ks[i]) ? 5 : 10 * (slots[ks[i]].herda ? 0.6 : 1))) res.set(cols[j].id, ks[i]); });
  return res;
}

// BRINDE com take mais curto que a fala: o brinde entra rápido (o tempo que o take dele tem) e o resto da fala
// segue com o produto ou com outro take do mesmo brinde — cortes dentro do mesmo bloco da legenda
// ---- Brinde (sessão "Este produto tem brinde?") ----
// Os vídeos do brinde formam um grupo à parte (shot.pool === 'brinde'). Eles só entram nos trechos em que a fala
// cita o brinde (o nome que a pessoa digitou, ou "de brinde/grátis/ganha/leva junto" com um brinde conhecido); se a
// fala nunca cita, o brinde entra sozinho perto do fim, antes do CTA (último quinto do vídeo, nunca na 1ª metade),
// ou nos trechos que a pessoa marcou à mão. Takes do brinde nunca entram nas falas do produto.
export const BRINDE = { tem: false, nome: '', re: null, modo: 'auto', marcados: new Set(), desmarcados: new Set(), usar: null, frac: null, frase: '', frases: [], itens: [], semVideo: [] };
// v84: de cada brinde do nome ("relógio tático e óculos de sol") vale só o substantivo, a 1ª palavra ("relógio",
// "óculos"): "tático" e "sol" casavam com a fala do produto ("nylon tático", "proteção do sol") e o brinde entrava ali
const PARAR_BR = /^(com|para|das|dos|que|uma|uns|umas|mais|por|sem|seu|sua|seus|suas|the|and|kit|brinde|brindes|gratis|presente|mini|super|novo|nova)$/;
const SEP_BR = /\s*(?:,|\+|&|\/|;|\be\b|\bmais\b)\s*/;
// "relógio tático" → relogio(s), tatic…; palavras curtas ("sol", "boné") só inteiras, para "sol" não casar com "soltinho"
const raizBr = w => w.length >= 6 ? w.replace(/s$/, '') + '\\w*' : w.replace(/s$/, '') + 's?';
export function chaveDoNome(nome) {
  const pal = sa(nome || '').split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !PARAR_BR.test(w));
  return pal.find(w => w.length >= 4) || pal[0] || '';
}
// v93: um brinde da lista → o que a fala diz quando cita ELE (o substantivo do nome e, se for um brinde conhecido,
// as outras formas: "relógio"/"relógios"/"smartwatch", "óculos", "boné"/"bonés")
// v112: cartão com frase: se a 1ª palavra é verbo ou palavra solta ("ganha 11", "leva junto"), só a frase inteira vale; "ganha" sozinha
// aparece em "ganha frete grátis"
const SEM_COISA = /^(ganh|lev|receb|vem|vao|acompanh|compr|pag|aproveit|garant|cheg|hoje|ainda|junto|gratis|tudo|isso|voce|agora|mais|olha|veja|sabe)/;
export function reDoBrinde(nome) {
  const P = fraseDoNome(nome); if (P && SEM_COISA.test(chaveDoNome(nome) || P[0])) return reDaFrase(P);
  const s = sa(nome || ''), w = chaveDoNome(nome);
  const fontes = Object.values(BRINDES).filter(B => B.re.test(s) && (!w || B.re.test(w))).map(B => B.re.source);
  if (w) fontes.push('\\b(' + raizBr(w) + ')\\b');
  return fontes.length ? new RegExp(fontes.join('|')) : null;
}
export function setBrinde(cfg = {}) {
  Object.assign(BRINDE, cfg);
  // v84: "o brinde entra quando a fala disser…" (opcional). Várias frases separadas por ";" (uma por roteiro): vale a
  // primeira que aparece na fala do áudio aberto
  BRINDE.frases = String(BRINDE.frase || '').split(/[;\n|]+/).map(tokensDe).filter(p => p.length);
  // v93: vários brindes, cada um com o nome e os vídeos dele
  BRINDE.itens = (cfg.itens || []).map(i => ({ id: i.id, nome: String(i.nome || '').trim(), re: reDoBrinde(i.nome) })).filter(i => i.nome && i.re);
  if (BRINDE.itens.length) { BRINDE.re = new RegExp(BRINDE.itens.map(i => i.re.source).join('|')); return; }
  const ws = [...new Set(sa(BRINDE.nome || '').split(SEP_BR).map(chaveDoNome).filter(Boolean))];
  BRINDE.re = ws.length ? new RegExp('\\b(' + ws.map(raizBr).join('|') + ')\\b') : null;
}
// o brinde da lista que a fala cita primeiro (pelo nome); null se não cita nenhum
export function itemDaFala(texto) {
  if (!BRINDE.itens.length) return null;
  const f = sa(texto || ''); let best = null;
  for (const it of BRINDE.itens) { const m = it.re.exec(f); if (m && (!best || m.index < best.i)) best = { it, i: m.index }; }
  return best ? best.it : null;
}
// de que brinde é este take: o do vídeo em que ele veio (ou, nos vídeos antigos sem dono, o nome na descrição)
export function itemDoTake(sh) {
  if (!sh) return null;
  if (sh.brindeItem) return sh.brindeItem;
  const it = itemDaFala([...(sh.objetos || []), sh.desc || ''].join(' ')); return it ? it.id : null;
}
export const ehBrinde = sh => !!(sh && sh.pool === 'brinde');
// ---- v84: frase do roteiro onde o brinde entra ----
function tokensDe(t) { return sa(t).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean); }
// a transcrição erra a ponta das palavras ("relógio"/"relógios", "tático"/"tática"): as 4 primeiras letras bastam
const tokIgual = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4) && Math.abs(a.length - b.length) <= 3);
// acha a frase P (tokens) nas palavras T (tokens): [índice da 1ª palavra, índice da última] da 1ª vez que ela aparece.
// Tolera uma palavra a mais ou a menos na transcrição; precisa casar ~70% da frase (frase de 1–2 palavras: todas).
export function acharFrase(T, P) {
  if (!P || !P.length || !T || !T.length) return null;
  const precisa = P.length <= 2 ? P.length : Math.ceil(P.length * 0.7);
  for (let i = 0; i < T.length; i++) {
    let j = 0, k = i, n = 0, ini = -1, fim = -1;
    while (j < P.length && k < T.length && k - i < P.length + 3) {
      if (tokIgual(T[k], P[j])) { if (ini < 0) ini = k; fim = k; n++; j++; k++; }
      else if (j + 1 < P.length && tokIgual(T[k], P[j + 1])) j++; // palavra da frase que a transcrição não tem
      else { if (ini < 0) break; k++; }                            // palavra a mais na transcrição
    }
    if (ini === i && n >= precisa) return [ini, fim];
  }
  return null;
}
// palavras que só aparecem quando a fala é do brinde (vale com o brinde ligado; "frete grátis" não conta)
const BRINDE_FORTE = /\b(brindes?|de presente|presentinhos?|mimos?|levam? junto|vem junto|de graca)\b|(?<!(frete|entrega) )\bgratis\b/;
// a fala deste trecho é do brinde?
export function falaDoBrinde(slot) {
  if (!slot) return false;
  if (BRINDE.desmarcados.has(slot.k)) return false;
  if (BRINDE.marcados.has(slot.k)) return true;
  if (slot.brindeFrase) return true;
  const f = sa(falaVisual(slot));
  if (BRINDE.re && BRINDE.re.test(f)) return true;
  if (BRINDE.tem && BRINDE_FORTE.test(sa(slot.fala || ''))) return true;
  return exigencia(falaVisual(slot)).itens.some(i => i.tipo === 'brinde');
}
// quais trechos recebem o brinde: os que falam dele; se nenhum fala, 1–2 trechos antes do CTA (último quinto)
export function trechosDoBrinde(slots, nTakesBrinde, dur) {
  const naPalavra = slots.filter(sl => sl.brindeJanela && !BRINDE.desmarcados.has(sl.k)).map(sl => sl.k); // v99: citados na fala: só nas janelas deles
  if (naPalavra.length) return new Set([...naPalavra, ...[...BRINDE.marcados].filter(k => slots[k])]);
  // a frase que a pessoa escolheu foi achada na fala: o brinde entra só ali (e nos trechos marcados à mão)
  const daFrase = slots.filter(sl => sl.brindeFrase && !BRINDE.desmarcados.has(sl.k)).map(sl => sl.k);
  if (daFrase.length) return new Set([...daFrase, ...[...BRINDE.marcados].filter(k => slots[k]), ...slots.filter(sl => sl.brindeItem && !BRINDE.desmarcados.has(sl.k)).map(sl => sl.k)]);
  const out = new Set(slots.filter(sl => falaDoBrinde(sl)).map(sl => sl.k));
  if (out.size || !nTakesBrinde || !slots.length) return out;
  if (BRINDE.frac && BRINDE.frac.length) { // mesma posição do 1º criativo da série
    for (const fr of BRINDE.frac) { let best = -1, bd = Infinity; slots.forEach(sl => { const d = Math.abs(sl.t0 / dur - fr); if (d < bd && sl.t0 / dur >= 0.5 && !BRINDE.desmarcados.has(sl.k)) { bd = d; best = sl.k; } }); if (best >= 0) out.add(best); }
    if (out.size) return out;
  }
  // o bloco final de urgência + CTA ("mas corre, a promoção acaba… clique em saiba mais"): o brinde entra logo
  // antes dele, como nas referências ("leve bolsa e cinto de couro grátis | mas corre!")
  const fimCat = k => { const c = (slots[k].cats || []).concat(slots[k].catsInicio || []); return c.includes('cta') || c.includes('urgencia'); };
  let fim = slots.length - 1;
  for (let k = slots.length - 1; k >= 0 && slots[k].t0 / dur >= 0.6; k--) { if (fimCat(k)) fim = k; else if (k < slots.length - 1 && !fimCat(k + 1)) break; }
  if (fim === slots.length - 1 && slots.length > 2) fim = slots.length - 1; // sem bloco de urgência/CTA: antes do último trecho
  const n = Math.min(2, Math.max(1, nTakesBrinde));
  for (let k = fim - 1; k >= 0 && out.size < n; k--) {
    const sl = slots[k]; if (sl.t0 / dur < 0.5 || BRINDE.desmarcados.has(sl.k)) break;
    if (sl.t0 / dur < 0.78 && out.size) break;
    const ex = exigencia(falaVisual(sl)); if (ex.itens.some(i => i.tipo === 'qtd' || i.tipo === 'material' || i.tipo === 'parte')) continue; // fala de item do produto fica com o produto
    out.add(sl.k);
  }
  if (!out.size && fim - 1 >= 0 && slots[fim - 1].t0 / dur >= 0.5) out.add(fim - 1);
  return out;
}
function partirBrindes(slots, shots) {
  let mudou = false;
  for (let k = slots.length - 1; k >= 0; k--) {
    const sl = slots[k]; if (sl.brindeParte || sl.brindeJanela || sl.continua || sl.rajada) continue;
    const its = exigencia(falaVisual(sl)).itens.filter(i => i.tipo === 'brinde'); if (its.length !== 1) continue;
    const ch = its[0].chave;
    const cands = shots.filter(sh => mostraBrinde(sh, ch) && !(sh.problemas || []).includes('pessoa_oposta'));
    if (!cands.length || cands.some(sh => sh.end - sh.start >= sl.dur - 0.01)) continue;   // sem take do brinde, ou um cabe inteiro
    const dmax = Math.max(...cands.map(sh => sh.end - sh.start)) - 0.02;
    if (dmax < 0.45) continue;
    const r = +(sl.dur - dmax).toFixed(3);
    if (r < 0.2) {
      // falta pouco: a fala anterior segura a imagem até ~0,1 s a mais e a seguinte entra um tiquinho antes
      const pv = slots[k - 1], nx = slots[k + 1];
      if ((pv && pv.brindeJanela) || (nx && nx.brindeJanela)) continue;
      const a1 = pv ? Math.min(r, 0.1) : 0, a2 = nx ? +(r - a1).toFixed(3) : 0;
      if (a1 + a2 < r - 1e-3) continue;
      if (a1) { pv.t1 = +(pv.t1 + a1).toFixed(3); pv.dur = +(pv.t1 - pv.t0).toFixed(3); sl.t0 = +(sl.t0 + a1).toFixed(3); }
      if (a2) { nx.t0 = +(nx.t0 - a2).toFixed(3); nx.dur = +(nx.t1 - nx.t0).toFixed(3); sl.t1 = +(sl.t1 - a2).toFixed(3); }
      sl.dur = +(sl.t1 - sl.t0).toFixed(3); sl.brindeParte = ch; mudou = true; continue;
    }
    const t = +(sl.t0 + dmax).toFixed(3);
    const a = { ...sl, t1: t, dur: +(t - sl.t0).toFixed(3), brindeParte: ch };
    const b = { ...sl, t0: t, dur: +(sl.t1 - t).toFixed(3), continua: true, brindeExtra: ch, interno: true }; delete b.tFala; delete b.herda; delete b.ajuste;
    slots.splice(k, 1, a, b); mudou = true;
  }
  if (mudou) slots.forEach((s2, i) => { s2.k = i; });
}
// v94: a fala cita um item (sola, cós, palmilha…) e o único take que mostra é mais curto que o trecho: o take do
// item entra pelo tempo que ele tem, na palavra, e o resto da fala segue com outro take (em vez de entrar uma
// imagem que não mostra o item). Mesma ideia do brinde com take curto.
function partirItensCurtos(slots, shots) {
  let mudou = false;
  for (let k = slots.length - 1; k >= 0; k--) {
    const sl = slots[k]; if (sl.brindeParte || sl.continua || sl.rajada || sl.brindeItem || sl.dur < 1) continue;
    if (!(exigencia(falaVisual(sl)).itens.length || temTermoVisivel(sl))) continue;
    const cands = shots.filter(sh => !(sh.problemas || []).includes('pessoa_oposta') && literalScore(sh, sl) >= 3);
    if (!cands.length || cands.some(sh => sh.end - sh.start >= sl.dur - 0.01)) continue; // nenhum, ou um cabe inteiro
    const dmax = Math.max(...cands.map(sh => sh.end - sh.start)) - 0.02;
    if (dmax < 0.5) continue;
    const r = +(sl.dur - dmax).toFixed(3);
    if (r < 0.25) { // falta pouco (o take do kit tem 1,20 s e a fala 1,28 s): os vizinhos cobrem a diferença
      const pv = slots[k - 1], nx = slots[k + 1], livre = x => x && !x.brindeParte && !x.brindeItem && !x.rajada;
      const a1 = livre(pv) ? Math.min(r, 0.1) : 0, a2 = +(r - a1).toFixed(3); if (a2 > 0.001 && !(livre(nx) && a2 <= 0.16)) continue;
      if (a1) { pv.t1 = +(pv.t1 + a1).toFixed(3); pv.dur = +(pv.t1 - pv.t0).toFixed(3); sl.t0 = +(sl.t0 + a1).toFixed(3); }
      if (a2 > 0.001) { nx.t0 = +(nx.t0 - a2).toFixed(3); nx.dur = +(nx.t1 - nx.t0).toFixed(3); sl.t1 = +(sl.t1 - a2).toFixed(3); }
      sl.dur = +(sl.t1 - sl.t0).toFixed(3); mudou = true; continue;
    }
    const t = +(sl.t0 + dmax).toFixed(3);
    const a = { ...sl, t1: t, dur: +(t - sl.t0).toFixed(3) };
    const b = { ...sl, t0: t, dur: +(sl.t1 - t).toFixed(3), continua: true, interno: true }; delete b.tFala; delete b.herda; delete b.ajuste;
    slots.splice(k, 1, a, b); mudou = true;
  }
  if (mudou) slots.forEach((s2, i) => { s2.k = i; });
}
// v94: takes crus curtos (vídeos do Douyin já cortados): quando não há take novo que cubra a fala inteira, mas sobram
// takes curtos, a fala vira dois takes (corte no começo de uma palavra) em vez de repetir um pedaço que já passou
function partirPorFalta(slots, shots, ehBr) {
  const base = []; const vistos = new Set();
  for (const sh of [...shots].sort((a, b) => (b.end - b.start) - (a.end - a.start))) {
    if ((sh.problemas || []).includes('pessoa_oposta') || sh.semDesc || (sh.parecidos || []).some(id => vistos.has(id))) continue;
    vistos.add(sh.id); base.push(sh.end - sh.start);
  }
  if (!base.length) return;
  let mudou = false;
  for (let volta = 0; volta < 24; volta++) {
    const livres = [...base].sort((a, b) => a - b), sem = [];
    // cada fala leva o take mais curto que a cobre, da mais longa para a mais curta
    for (const sl of slots.filter(x => !ehBr(x)).sort((a, b) => b.dur - a.dur)) { const i = livres.findIndex(d => d >= sl.dur - 0.01); if (i >= 0) livres.splice(i, 1); else sem.push(sl); }
    if (!sem.length || livres.length < 2) break;
    let feito = false;
    for (const sl of sem) {
      if (sl.dur < 1.05 || sl.rajada) continue;
      const cand = (sl.ws || []).filter(t => t - sl.t0 >= 0.5 && sl.t1 - t >= 0.5).sort((a, b) => Math.abs(a - (sl.t0 + sl.t1) / 2) - Math.abs(b - (sl.t0 + sl.t1) / 2));
      const t = cand.find(x => { const m = Math.max(x - sl.t0, sl.t1 - x), n = Math.min(x - sl.t0, sl.t1 - x); return livres.filter(d => d >= m - 0.01).length >= 1 && livres.filter(d => d >= n - 0.01).length >= 2; });
      if (t === undefined) continue;
      const k = slots.indexOf(sl), a = { ...sl, t1: t, dur: +(t - sl.t0).toFixed(3), ws: sl.ws.filter(x => x < t - 0.01) };
      const b = { ...sl, t0: t, dur: +(sl.t1 - t).toFixed(3), ws: sl.ws.filter(x => x > t + 0.05), continua: true, interno: true }; delete b.tFala; delete b.herda; delete b.ajuste;
      slots.splice(k, 1, a, b); mudou = feito = true; break;
    }
    if (!feito) break;
  }
  if (mudou) slots.forEach((s2, i) => { s2.k = i; });
}
// v94: duas falas vizinhas pedem o mesmo item ("tem bolso | com zíper", "e cós | com cordão", "de nylon | com
// elastano") e só há um take que mostra: em vez de uma delas ficar com uma imagem que não mostra nada, as duas viram
// um trecho só com esse take (sem corte no meio). E se um take liberado assim serve a outra fala que ficou sem nada,
// ela passa a mostrar o que diz. Só quando falta take do item; nunca com escolha travada.
function juntarItensVizinhos(slots, shots) {
  const cols = shots.filter(sh => !(sh.problemas || []).includes('pessoa_oposta') && !sh.semDesc);
  if (!cols.length) return;
  const byId = new Map(cols.map(sh => [sh.id, sh]));
  const pede = sl => sl && !sl.brindeItem && !sl.brindeParte && !sl.brindeExtra && !sl.rajada && !sl.continua && (exigencia(falaVisual(sl)).itens.length || temTermoVisivel(sl));
  const serve = (sh, sl) => literalScore(sh, sl) >= (exigencia(falaVisual(sl)).itens.length ? 3 : 2);
  const juntar = a => {
    const A = slots[a], B = slots[a + 1];
    slots.splice(a, 2, { ...A, t1: B.t1, dur: +(B.t1 - A.t0).toFixed(3), ...(B.b1 !== undefined ? { b1: B.b1 } : {}), fala: `${A.fala || ''} ${B.fala || ''}`.replace(/\s+/g, ' ').trim(), cats: [...new Set([...(A.cats || []), ...(B.cats || [])])], juntou: true });
    slots.forEach((s2, i) => { s2.k = i; });
  };
  const cabe = (X, a, b) => { const D = slots[b].t1 - slots[a].t0; return D <= 4 && X.end - X.start >= D + 0.02; };
  for (let volta = 0; volta < 6; volta++) {
    const deK = new Map(); for (const [id, k] of reservarItens(slots, cols, {})) if (byId.has(id)) deK.set(k, byId.get(id));
    const sem = slots.map((sl, k) => k).filter(k => pede(slots[k]) && !deK.has(k)); // falas do item que ficaram sem take
    let feito = -1;
    for (const u of sem) {
      for (const v of [u - 1, u + 1]) { const X = deK.get(v); if (X && pede(slots[v]) && cabe(X, Math.min(u, v), Math.max(u, v)) && serve(X, slots[u])) { feito = Math.min(u, v); break; } }
      if (feito >= 0) break;
      for (const [v, X] of deK) {
        for (const w of [v - 1, v + 1]) { const Y = deK.get(w); if (Y && w !== u && v !== u && serve(Y, slots[u]) && Y.end - Y.start >= slots[u].dur - 0.01 && cabe(X, Math.min(v, w), Math.max(v, w)) && serve(X, slots[w])) { feito = Math.min(v, w); break; } }
        if (feito >= 0) break;
      }
      if (feito >= 0) break;
    }
    if (feito < 0) break;
    juntar(feito);
  }
}
// v99: o take de cada janela de brinde.
// 1) takes DESTE brinde (o vídeo dele, ou o pedaço/recorte que o detector achou num vídeo com vários brindes): o que
//    cobre a janela, com o melhor momento do brinde no meio; se nenhum cobre, o mais longo, sem passar do ponto em que
//    aparece outro brinde (segura o último quadro).
// 2) sem take dele: o vídeo que já está na tela segue até o fim (um vídeo só mostrando todos os brindes); se ele é o
//    primeiro da lista, começa o vídeo do próximo.
let GIRO_BR = 0;                                            // muda a cada variação: alterna os takes do mesmo brinde
export function girarBrindes(n) { GIRO_BR = Math.max(0, n | 0); }
function takesDosBrindes(slots, ks, shotsBr, videos, excluir) {
  const out = new Map(), usados = new Set(), falta = [];
  const nInteiro = v => (v.shots || []).find(sh => sh.inteiro) || null; // só o vídeo enviado em "todos" tem: o do cartão de um brinde (v112) nunca aparece no lugar de outro
  const porVideo = new Map(); for (const v of videos) if (v.pool === 'brinde') { const sh = nInteiro(v), s = sh && shotsBr.find(x => x.id === sh.id); if (s) porVideo.set(v.id, s); }
  const nomeDe = id => { const i = BRINDE.itens.find(x => x.id === id); return i ? i.nome : 'o brinde'; };
  for (const k of ks) {
    const sl = slots[k], D = sl.dur, id = sl.brindeItem;
    const deste = shotsBr.filter(sh => !sh.inteiro && itemDoTake(sh) === id && !(excluir[k] || []).includes(sh.id)); if (!deste.length) { falta.push(k); continue; }
    const nota = sh => (sh.end - sh.start >= D - 0.01 ? 10 : 6 * (sh.end - sh.start) / D) + (sh.det || 0) * 6 + (sh.sharp || 0) / 20 - (usados.has(sh.id) ? 4 : 0);
    const ord = [...deste].sort((a, b) => nota(b) - nota(a)), topo = nota(ord[0]), bons = ord.filter(sh => nota(sh) >= topo - 1.5 && sh.end - sh.start >= D - 0.01);
    const sh = bons.length > 1 ? bons[GIRO_BR % bons.length] : ord[0]; usados.add(sh.id);
    const cabe = sh.end - sh.start >= D - 0.01, seguir = porVideo.get(sh.videoId), so = !sh.recorte && !sh.dividido; // vídeo só deste brinde: pode seguir para o take seguinte dele
    let x = sh.start;
    if (cabe && sh.pico != null) x = Math.max(sh.start, Math.min(sh.end - D, sh.pico - D / 2));
    const motivo = `A fala diz ${nomeDe(id)}: ${sh.dividido ? 'a parte do vídeo que mostra' : 'o vídeo de'} ${nomeDe(id)}, na palavra.`;
    if (cabe) { out.set(k, { sh, x: +x.toFixed(3), motivo }); continue; }
    if (so && seguir && seguir.end - seguir.start > sh.end - sh.start + 0.05) { x = Math.max(0, Math.min(sh.start, seguir.end - D)); out.set(k, { sh: seguir, x: +x.toFixed(3), motivo, ...(seguir.end - x < D - 0.01 ? { curto: true, ate: seguir.end } : {}) }); continue; }
    out.set(k, { sh, x: sh.start, motivo, curto: true, ate: sh.end });
  }
  if (porVideo.size) for (const k of falta) { // sem vídeo deste, com um vídeo de todos: o anterior (colado) segue; senão o do próximo começa antes
    const sl = slots[k], D = sl.dur, ant = slots[k - 1] && Math.abs(slots[k - 1].t1 - sl.t0) < 0.01 ? out.get(k - 1) : null;
    if (ant && porVideo.has(ant.sh.videoId)) { const v = porVideo.get(ant.sh.videoId) || ant.sh, x = ant.x + slots[k - 1].dur, resta = v.end - x; // continua de onde parou
      const x2 = resta >= 0.1 ? x : Math.max(v.start, v.end - 0.1);
      out.set(k, { sh: v, x: +x2.toFixed(3), motivo: `Sem vídeo de ${nomeDe(sl.brindeItem)}: o vídeo dos brindes segue na tela.`, ...(v.end - x2 < D - 0.01 ? { curto: true, ate: v.end } : {}) }); continue; }
    const prox = ks.find(q => q > k && out.has(q)); let v = null, x = 0;
    if (prox !== undefined && porVideo.has(out.get(prox).sh.videoId) && Math.abs(slots[prox].t0 - sl.t1) < 0.01) { const e = out.get(prox); v = porVideo.get(e.sh.videoId) || e.sh; x = Math.max(v.start, e.x - D); if (e.x - D < v.start - 0.01) { const folga = v.end - v.start - D - slots[prox].dur; if (folga >= 0 && !e.sh.recorte && !e.sh.dividido) { out.set(prox, { ...e, sh: v, x: +(v.start + D).toFixed(3) }); delete out.get(prox).curto; delete out.get(prox).ate; } x = v.start; } }
    else { v = [...porVideo.values()][0]; x = v.start; }
    if (v) out.set(k, { sh: v, x: +x.toFixed(3), motivo: `Sem vídeo de ${nomeDe(sl.brindeItem)}: entra o vídeo dos brindes.`, ...(v.end - x < D - 0.01 ? { curto: true, ate: v.end } : {}) });
  }
  // o mesmo vídeo em janelas coladas nunca volta ao começo: segue de onde estava
  for (const k of ks) {
    const e = out.get(k), an = out.get(k - 1); if (!e || !an || e.sh.dividido || e.sh.recorte || e.sh.videoId !== an.sh.videoId || Math.abs(slots[k - 1].t1 - slots[k].t0) > 0.01) continue;
    const v = porVideo.get(e.sh.videoId), x = an.x + slots[k - 1].dur; if (!v || Math.abs(e.x - x) < 0.02 || v.end - x < slots[k].dur - 0.01) continue;
    out.set(k, { sh: v, x: +x.toFixed(3), motivo: e.motivo });
  }
  for (const k of falta) if (!BRINDE.semVideo.includes(slots[k].brindeItem)) BRINDE.semVideo.push(slots[k].brindeItem);
  return out;
}
function partirPorBrindes(slots) {
  let mudou = false;
  for (let k = slots.length - 1; k >= 0; k--) {
    const sl = slots[k], f = sa(sl.fala || ''), pos = [];
    for (const it of BRINDE.itens) { const m = it.re.exec(f); if (m) pos.push({ i: m.index, it }); }
    if (pos.length < 2) continue;
    pos.sort((a, b) => a.i - b.i);
    const cortes = pos.slice(1).map(x => +(sl.t0 + sl.dur * x.i / Math.max(1, f.length)).toFixed(3)).filter(t => t > sl.t0 + 0.3 && t < sl.t1 - 0.3);
    if (!cortes.length) continue;
    const ts = [sl.t0, ...cortes, sl.t1], txt = [0, ...pos.slice(1).map(x => x.i), f.length];
    const novos = ts.slice(0, -1).map((t0, q) => ({ ...sl, t0, t1: ts[q + 1], dur: +(ts[q + 1] - t0).toFixed(3), fala: String(sl.fala).slice(txt[q], txt[q + 1]).trim() || sl.fala, ...(q ? { continua: true, interno: true } : {}) }));
    slots.splice(k, 1, ...novos); mudou = true;
  }
  if (mudou) slots.forEach((s2, i) => { s2.k = i; });
}
export function planDeterministic(slots, videos, { locked = {}, margem = 0.25, excluir = {}, semBuraco = true } = {}) {
  const todos = videos.flatMap(v => v.shots.map(s => ({ ...s, videoId: v.id, videoName: v.name })));
  // grupo do brinde à parte: só entra nos trechos do brinde; os trechos do produto só veem os takes do produto
  const shotsBr = BRINDE.tem ? todos.filter(sh => ehBrinde(sh) && (!BRINDE.usar || BRINDE.usar.has(sh.id))) : []; // brinde desligado: os vídeos dele não entram
  const shots = todos.filter(sh => !ehBrinde(sh));
  setVocab(shots); setFoco(shots); setConceitos(shots); // v94: o que os takes deste projeto mostram (pela descrição da IA)
  const durTot = slots.length ? slots[slots.length - 1].t1 : 0;
  // v93: o trecho que cita um brinde da lista pelo nome sabe qual é (o take vem do vídeo DELE). Sem o tempo de cada
  // palavra (legenda editada à mão), a frase que cita dois brindes é dividida pela posição de cada nome no texto
  // v99: quando os trechos já vêm com as janelas dos brindes (na palavra), só elas são do brinde
  const comJanela = BRINDE.tem && slots.some(sl => sl.brindeJanela && BRINDE.itens.some(i => i.id === sl.brindeItem));
  if (!comJanela) {
    if (BRINDE.tem && BRINDE.itens.length > 1 && !Object.keys(locked).length) partirPorBrindes(slots);
    for (const sl of slots) { delete sl.brindeJanela; const it = BRINDE.tem ? itemDaFala(sl.fala) : null; if (it) sl.brindeItem = it.id; else delete sl.brindeItem; }
  }
  BRINDE.semVideo = [];
  const byId = new Map(todos.map(s => [s.id, s])); const F = prepararFluxo(shots);
  if (!Object.keys(locked).length) { partirBrindes(slots, shots); if (!BRINDE.marcados.size && !BRINDE.desmarcados.size) { partirItensCurtos(slots, shots); juntarItensVizinhos(slots, shots); partirPorFalta(slots, shots, sl => !!shotsBr.length && falaDoBrinde(sl)); } }
  // os trechos do brinde só são contados DEPOIS de dividir/juntar os trechos (antes, o número deles ficava velho e o
  // take do relógio podia cair em outra fala)
  const brindeK = shotsBr.length ? trechosDoBrinde(slots, shotsBr.length, durTot) : new Set();
  const cortes = cortesDe(videos);
  const used = {}; const usedShots = new Set(); const plan = new Array(slots.length).fill(null); const videoUse = {};
  const usoK = new Map(); // take → trechos onde já entrou (outro trecho do mesmo take só longe e no máximo 2 vezes)
  const reserva = reservarItens(slots, shots, locked);
  // abertura: se o kit é citado logo em seguida ("Mulher, você vai ficar… | com esse kit de 6"), o 1º take é a
  // peça VESTIDA com movimento e os takes do kit ficam para quando a fala diz "kit" (como nos seus C2/C1_1)
  const kitLogo = slots.length > 1 && !pedidoDe(falaVisual(slots[0])).q && slots.slice(1, 3).some(sl => sl.t0 < 4.5 && pedidoDe(falaVisual(sl)).q);
  const take = (k, shot, x, fonte, motivo, extra = {}) => {
    plan[k] = { slot: k, shotId: shot.id, videoId: shot.videoId, videoName: shot.videoName, in: x, out: +(x + slots[k].dur).toFixed(3), fonte, motivo, ...extra };
    const fimU = extra.ate > x && !extra.brinde ? Math.min(x + slots[k].dur, extra.ate) : x + slots[k].dur; if (fimU < x + slots[k].dur) plan[k].out = +fimU.toFixed(3);
    (used[shot.videoId] = used[shot.videoId] || []).push([x, fimU]); usedShots.add(shot.id);
    usoK.set(shot.id, [...(usoK.get(shot.id) || []), k]);
    videoUse[shot.videoId] = (videoUse[shot.videoId] || 0) + 1;
  };
  // trechos travados (escolha manual ou da IA já validada)
  for (const [k, l] of Object.entries(locked)) {
    const shot = shots.find(s => s.id === l.shotId); if (!shot || !slots[k]) continue;
    const extra = {}; for (const f of ['confClaude', 'travado', 'rejeitados', 'motivoRegras', 'preenchido', 'repetido', 'deOutro', 'brinde', 'brindeItem', 'ate']) if (l[f] !== undefined) extra[f] = l[f];
    // o take travado fica dentro do trecho limpo; se ele é mais curto que a fala, segura o último quadro (aviso, não erro)
    const D = slots[k].dur; let x = +l.in;
    if (shot.end - shot.start < D - 1e-3) { x = shot.start; if (shot.end - shot.start < LENTO * D) extra.preenchido = extra.preenchido || 'curto'; }
    else if (!(x >= shot.start - 1e-3) || x + D > shot.end + 1e-3) x = +Math.max(shot.start, Math.min(isFinite(x) ? x : shot.start, shot.end - D)).toFixed(3);
    take(+k, shot, x, l.fonte || 'manual', l.motivo || 'Escolhido à mão', extra);
  }
  // ordem: fala que cita quantidade ("leve 6 shorts") primeiro, depois necessidades específicas, gancho e CTA
  const prio = slots.map(s => {
    const p = PRIORITY.findIndex(c => s.catsInicio.includes(c));
    const soHerda = s.herda && !exigencia(s.fala || '').itens.length; // v94: quem DIZ o item escolhe antes de quem só o herda
    const visivel = p < 0 && temTermoVisivel(s); // e quem cita algo que um take mostra escolhe antes da fala genérica
    return { k: s.k, p: pedidoDe(falaVisual(s)).q ? -3 : s.k === 0 ? -2 : s.k === slots.length - 1 ? -1 : emFoco() && !s.brindeJanela && citaProduto(s.fala || '') ? -0.5 : soHerda ? 150 : visivel ? 50 : (p < 0 ? 99 : p) };
  }).sort((a, b) => a.p - b.p || a.k - b.k);
  // trechos do brinde: o melhor take do grupo do brinde (o que ainda não entrou; cabe inteiro de preferência)
  const itensUsados = new Set();
  if (shotsBr.length) for (const [k, e] of takesDosBrindes(slots, [...brindeK].filter(k => slots[k] && slots[k].brindeJanela && !plan[k]).sort((a, b) => a - b), shotsBr, videos, excluir)) {
    take(k, e.sh, e.x, 'regras', e.motivo, { brinde: true, brindeItem: slots[k].brindeItem, ...(e.ate ? { ate: e.ate } : {}), ...(e.curto ? { preenchido: 'curto' } : {}) }); itensUsados.add(slots[k].brindeItem);
  }
  for (const k of [...brindeK].sort((a, b) => a - b)) {
    if (plan[k] || !slots[k]) continue;
    const slot = slots[k]; let best = null;
    // v93: a fala cita o brinde X pelo nome → só takes do vídeo de X (vídeos antigos sem dono, se não houver);
    // sem nenhum vídeo de X, o trecho fica com o produto e o aviso diz qual brinde falta
    let pool = shotsBr;
    if (slot.brindeItem) {
      const deste = shotsBr.filter(sh => itemDoTake(sh) === slot.brindeItem);
      pool = deste.length ? deste : shotsBr.filter(sh => !itemDoTake(sh));
      if (!pool.length) { if (!BRINDE.semVideo.includes(slot.brindeItem)) BRINDE.semVideo.push(slot.brindeItem); continue; }
    }
    for (const reuso of [false, true]) {
      for (const sh of pool) {
        if (!reuso && usedShots.has(sh.id)) continue;
        if ((excluir[k] || []).includes(sh.id)) continue;
        const wins = freeWindows(sh, used, slot.dur, margem); const cabe = wins.length > 0;
        const x = cabe ? wins[0] : sh.start;
        if (sh.inteiro) continue; const sc = (cabe ? 10 : 0) + (sh.sharp || 0) / 10 + (sh.end - sh.start) * 0.2 - (reuso ? 5 : 0) + (!slot.brindeItem && itemDoTake(sh) && !itensUsados.has(itemDoTake(sh)) ? 3 : 0); // sem nome na fala: um brinde diferente em cada trecho
        if (!best || sc > best.sc) best = { sh, x, sc, cabe };
      }
      if (best) break;
    }
    if (!best) continue;
    // só há um take deste brinde e ele acabou de passar inteiro: a fala seguinte ("…pra completar") volta para o produto
    if (!best.cabe && usedShots.has(best.sh.id) && plan[k - 1] && plan[k - 1].shotId === best.sh.id && !BRINDE.marcados.has(k)) continue;
    const cita = falaDoBrinde(slot), idB = slot.brindeItem || itemDoTake(best.sh), itB = BRINDE.itens.find(i => i.id === idB), nomeB = itB ? itB.nome : BRINDE.nome;
    if (idB) itensUsados.add(idB);
    take(k, best.sh, best.x, 'regras', slot.brindeItem ? `A fala cita ${nomeB}: take do vídeo de ${nomeB}, começando na palavra.` : cita ? `A fala cita o brinde${nomeB ? ' (' + nomeB + ')' : ''}: take do vídeo do brinde.` : `Brinde${nomeB ? ' (' + nomeB + ')' : ''} perto do fim, antes da urgência/CTA (a fala não cita o brinde; dá para mudar na Sincronia).`, { brinde: true, ...(idB ? { brindeItem: idB } : {}), ...(best.cabe ? {} : { preenchido: 'curto' }) });
  }
  // v94: fala sem item que só acharia um take guardado para outra fala (que vai mostrar o item dele) espera: escolhe
  // por último, quando essas falas já têm o take delas (e repete um take, se for o caso, em vez de tirar o take certo)
  const fila = prio.map(p => p.k), adiou = new Set();
  for (let qi = 0; qi < fila.length; qi++) {
    const k = fila[qi];
    if (plan[k]) continue;
    const slot = slots[k];
    let best = null;
    // 1ª tentativa: só takes que ainda não entraram no vídeo (nenhum take se repete);
    // 2ª, só se não sobrar nenhum: aceita outro trecho de um take já usado, marcado como repetido
    // item citado (as 6 peças, o tecido, o bolso…) e só um take mostra isso de verdade: pode usar OUTRO trecho
    // desse mesmo take (sem repetir imagem), em vez de pôr na tela algo que não é o que a fala diz
    const itemK = exigencia(falaVisual(slot)).itens.length > 0 || temTermoVisivel(slot);
    // outro trecho de um take já usado: só se NENHUM take ainda livre (e que não seja a mesma cena de um já usado)
    // mostra o item, longe (9+ trechos) do outro uso e no máximo 2 vezes — os seus criativos nunca repetem perto
    const temLivre = itemK && shots.some(sh => !usedShots.has(sh.id) && !(sh.problemas || []).includes('pessoa_oposta') && !(sh.parecidos || []).some(id => usedShots.has(id)) && sh.end - sh.start >= slot.dur - 0.01 && literalScore(sh, slot) >= 3 && !(reserva.has(sh.id) && reserva.get(sh.id) !== k && !plan[reserva.get(sh.id)]));
    const recentes = []; for (let j = k - 6; j <= k + 6; j++) if (j !== k && plan[j] && !plan[j].faltou) recentes.push({ d: Math.abs(j - k), p: plan[j], s: byId.get(plan[j].shotId) });
    // 1ª passada: take inédito e que NÃO é o mesmo movimento de um já usado (mesma tomada contínua ou cena quase
    // igual) — a não ser que seja o take que mostra o item que a fala cita; 2ª: aceita o mesmo movimento; 3ª: reuso
    // v104 (do Corte Seco): antes de repetir imagem, um take NOVO até 15% mais curto que a fala, passando um pouco mais devagar
    for (const [reuso, relaxa, semReserva, lento] of [[false, false, false], [false, true, false], [false, true, false, true], [true, true, false], [true, true, true]]) {
      if (semReserva && !itemK && !adiou.has(k) && [...reserva.values()].some(rk => rk !== k && !plan[rk])) { adiou.add(k); fila.push(k); best = 'adiou'; break; }
      for (const shot of shots) {
        if (excluir[k] && excluir[k].includes(shot.id)) continue;
        if (brindeFora(shot, slot)) continue; // v96: relógio e óculos nunca tapam buraco de fala do produto
        // cada parte do roteiro com um take DIFERENTE: um take já usado (mesmo que outro pedaço dele) só volta na
        // última passada, quando nenhum take novo cabe nesta fala
        // v94: a fala cita um item e NENHUM take livre mostra isso: outro trecho (sem sobrepor) do take que mostra,
        // longe (3+ trechos) do primeiro uso e no máximo 2 vezes, em vez de uma imagem que não é o que a fala diz
        const usos = usoK.get(shot.id) || [];
        const outroTrecho = !reuso && usedShots.has(shot.id) && itemK && !temLivre && usos.length < 2 && usos.every(j => Math.abs(j - k) >= 3) && literalScore(shot, slot) >= 3;
        if (!reuso && usedShots.has(shot.id) && !outroTrecho) continue;
        if (reuso && !semReserva && usos.some(j => Math.abs(j - k) < 3)) continue; // repetir, só longe do primeiro uso
        if (reuso && usos.some(j => Math.abs(j - k) < 2) && shots.some(sh => sh.id !== shot.id && sh.end - sh.start >= slot.dur && !(usoK.get(sh.id) || []).some(j => Math.abs(j - k) < 2))) continue; // nunca colado, se houver outro
        const doItem = itemK && literalScore(shot, slot) >= 3;
        if (!relaxa && !doItem && (shot.parecidos || []).some(id => usedShots.has(id))) continue;
        // v94: o take guardado para a fala que cita o item dele não vai para outra fala que não mostra nada dele
        // (nem na repetição: antes repete outro take do que tira o take de uma fala que ainda vai mostrar o item dele)
        { const rk0 = reserva.get(shot.id); if (!semReserva && rk0 !== undefined && rk0 !== k && !plan[rk0]) continue; }
        const L = shot.end - shot.start, cabe = L >= slot.dur - 1e-3; if (lento && (cabe || L < LENTO * slot.dur || slot.dur - L > 0.35)) continue;
        let wins = lento ? (usedShots.has(shot.id) || sobrepoe(used[shot.videoId] || [], shot.start - 0.05, shot.end + 0.05) > 2e-3 || sobrepoe(EVITAR[shot.videoId] || [], shot.start, shot.end) > 2e-3 ? [] : [shot.start]) : freeWindows(shot, used, slot.dur, margem);
        // 1ª passada: só janelas que não continuam o movimento de um trecho já usado (o take do item citado passa)
        if (!relaxa && !doItem) wins = wins.filter(x => !mesmoMovimento(shot.videoId, x, x + slot.dur, used, cortes));
        if (!wins.length) continue;
        const near = [plan[k - 2], plan[k + 2]].filter(p => p && !p.faltou).map(p => p.videoId);
        const ctx = { usadosVideo: used, cortes, isFirst: k === 0, isLast: k === slots.length - 1, prev: plan[k - 1] && shots.find(s => s.id === plan[k - 1].shotId), prev2: plan[k - 2] && !plan[k - 2].faltou && byId.get(plan[k - 2].shotId), next: plan[k + 1] && shots.find(s => s.id === plan[k + 1].shotId), usedShots, near, videoUse };
        const pv = plan[k - 1] && !plan[k - 1].faltou ? { shot: byId.get(plan[k - 1].shotId), out: plan[k - 1].out } : null;
        const nv = plan[k + 1] && !plan[k + 1].faltou ? { shot: byId.get(plan[k + 1].shotId), in: plan[k + 1].in } : null;
        let x = escolherEntradaFluxo(shot, wins, slot, F, pv && pv.shot ? pv : null, nv && nv.shot ? nv : null);
        // fala de kit/quantidade: o trecho usado é o do momento em que as peças juntas aparecem no take
        x = entradaNoMomento(shot, wins, slot, x);
        let sc = scoreShot(shot, slot, ctx) + ajusteDoTrecho(shot, slot, x) + (F ? fluxoTotal(F, plan, k, shot, x, slot.dur, byId) : 0) - (outroTrecho ? 4 : 0);
        // reserva da divisão ótima: o take que mostra o item desta fala ganha; o reservado para OUTRA fala perde
        const rk = reserva.get(shot.id);
        if (rk === k) sc += 3; else if (rk !== undefined && !plan[rk]) sc -= 6;
        // linha dos takes: o mesmo vídeo/cor perto (até 6 trechos) fica repetitivo, mesmo em trecho diferente
        for (const r of recentes) {
          if (r.p.videoId === shot.videoId && r.d >= 3) sc -= r.d <= 4 ? 0.9 : 0.5;
          if (r.s && r.s.cor && shot.cor && r.s.cor === shot.cor && r.p.videoId === shot.videoId) sc -= r.d <= 3 ? 1.2 : 0.6;
        }
        if (k === 0 && kitLogo) { const t = shot.tags || []; if ((shot.qtd || 1) > 1 || t.includes('kit_varias') || t.includes('segurando_peca') || t.includes('dobrado_pilha')) sc -= 4; }
        if (!best || sc > best.sc) best = { shot, x, sc, reuso, outroTrecho, lento };
      }
      if (best) break;
    }
    if (best === 'adiou') continue;
    if (!best) { plan[k] = { slot: k, faltou: true, motivo: 'Não sobrou trecho limpo longo o bastante — adicione mais vídeos ou escolha à mão.' }; continue; }
    const extra = excluir[k] ? { rejeitados: excluir[k].slice() } : {};
    if (best.reuso) extra.repetido = true;
    if (best.outroTrecho) extra.outroTrecho = true;
    if (best.lento) extra.ate = best.shot.end;
    take(k, best.shot, best.x, 'regras', explain(best.shot, slot, k, slots.length) + (best.reuso ? ' · faltaram takes novos: reusa outro trecho deste take' : best.lento ? ' · passa um pouco mais devagar para caber na fala' : ''), extra);
  }
  // SEM BURACO: nenhum trecho fica sem imagem. Quando não sobra take novo e limpo: (1) um trecho que já entrou em
  // OUTRO criativo (o que menos se repete com ele), (2) outro pedaço de um take já usado neste criativo, o mais
  // longe possível do primeiro uso, (3) um pedaço do vídeo cru do tamanho da fala, mesmo passando a borda do take.
  if (semBuraco) for (let k = 0; k < slots.length; k++) {
    if (plan[k] && !plan[k].faltou) continue;
    const slot = slots[k], D = slot.dur; let best = null;
    const ctx = { usadosVideo: used, cortes, isFirst: k === 0, isLast: k === slots.length - 1, prev: plan[k - 1] && !plan[k - 1].faltou ? byId.get(plan[k - 1].shotId) : null, prev2: plan[k - 2] && !plan[k - 2].faltou ? byId.get(plan[k - 2].shotId) : null, next: plan[k + 1] && !plan[k + 1].faltou ? byId.get(plan[k + 1].shotId) : null, usedShots, near: [], videoUse };
    const usosDe = (vid, a, b) => plan.map((q, j) => (q && !q.faltou && q.videoId === vid && a < q.out && b > q.in ? Math.abs(j - k) : null)).filter(d => d !== null);
    // 1) só evita o que já está neste criativo
    for (const shot of shots) {
      if ((excluir[k] || []).includes(shot.id) || usedShots.has(shot.id) && usoK.get(shot.id).length >= 2 || brindeFora(shot, slot)) continue;
      const wins = janelasSoDeste(shot, used, D, 0.05); if (!wins.length) continue;
      const ev = EVITAR[shot.videoId] || []; let x = wins[0], ov = Infinity;
      for (const w of wins) { const o = sobrepoe(ev, w, w + D); if (o < ov - 1e-6) { ov = o; x = w; } }
      const sc = scoreShot(shot, slot, ctx) - ov * 3 - (usedShots.has(shot.id) ? 2 : 0);
      if (!best || sc > best.sc) best = { shot, x, sc, tipo: ov > 0.05 ? 'outro' : 'novo' };
    }
    // 2) repete um pedaço deste criativo, longe de onde ele já entrou
    if (!best) for (const shot of shots) {
      if ((excluir[k] || []).includes(shot.id) || brindeFora(shot, slot)) continue;
      if (shot.end - shot.start < D - 1e-6) continue;
      let x = null, longe = -1;
      for (let w = shot.start; w + D <= shot.end + 1e-6; w += 0.2) { const d = usosDe(shot.videoId, w, w + D); const l = d.length ? Math.min(...d) : 99; if (l > longe) { longe = l; x = +w.toFixed(3); } }
      if (x === null || longe < 2) continue;
      const sc = scoreShot(shot, slot, ctx) + Math.min(longe, 12) * 0.4;
      if (!best || sc > best.sc) best = { shot, x, sc, tipo: 'repete' };
    }
    // 3) a fala é mais longa que qualquer take: o take mais longo (de preferência ainda não usado) e o último quadro
    //    fica parado no fim (o gravador segura o quadro)
    if (!best) for (const shot of shots) {
      if ((excluir[k] || []).includes(shot.id)) continue;
      const sc = (shot.end - shot.start) * 2 + scoreShot(shot, slot, ctx) * 0.3 - (usedShots.has(shot.id) ? 3 : 0) - (brindeFora(shot, slot) ? 50 : 0);
      if (!best || sc > best.sc) best = { shot, x: shot.start, sc, tipo: 'curto' };
    }
    if (!best) continue;
    const motivo = { novo: explain(best.shot, slot, k, slots.length), outro: 'Faltou imagem nova: usa um trecho que já entrou em outro criativo (o que menos se repete).', repete: 'Faltou imagem nova: repete um pedaço deste vídeo, longe de onde ele já apareceu.', curto: 'A fala é mais longa que os takes: usa o take mais longo, um pouco mais devagar.' }[best.tipo];
    take(k, best.shot, best.x, 'regras', motivo, best.tipo === 'novo' ? {} : { repetido: best.tipo === 'repete', deOutro: best.tipo === 'outro', preenchido: best.tipo, ...(best.tipo === 'curto' ? { ate: best.shot.end } : {}) });
  }
  if (F) refinarFluxo(plan, slots, shots, byId, F, { margem, excluir, cortes });
  trocarPorConteudo(plan, slots, shots, byId, F, { margem, excluir, cortes });
  ajustarBordas(plan, slots, shots, byId, { margem });
  rajadaDeVariantes(plan, slots, shots, byId, { margem, excluir, cortes });
  ajustarMomentos(plan, slots, byId, { margem });
  acertarCurtos(plan, slots, byId);
  return plan;
}

// ENCAIXE FINO: a fala pede um item e o único take que mostra esse item é um pouquinho mais curto que o trecho
// ("e uma fendinha" tem 0,80 s, o close da fenda tem 0,77 s). Em vez de pôr outra coisa na tela, o corte com o
// vizinho anda até 0,16 s (a imagem entra/sai uma fração antes ou depois da palavra) e o take certo cabe inteiro.
// KIT DE X PEÇAS: 1º a pessoa segurando todas as peças, 2º a pilha/peças juntas; se nenhum take LIVRE mostra as
// peças juntas, a fala ganha uma SEQUÊNCIA RÁPIDA de peças/cores diferentes (uma peça na mão de cada cor, ou a
// peça vestida em cores diferentes), com cortes dentro do mesmo bloco da legenda — a legenda não muda.
const RAJADA_MIN = 0.55; // sequência rápida de variantes: cada corte com ~0,55 s ou mais ("garante oito | cores | incríveis" nas referências: 0,55–0,8 s)
// quantas peças do produto o take mostra
// Análise do navegador: "as peças juntas" = nota alta de VÁRIAS PEÇAS e de PEÇA NA MÃO. Só a primeira dá falso com
// a peça vestida ou o close do cordão; as duas juntas pegam o leque/a pilha de cores na mão. Não dá para contar
// quantas peças são: um take claro do kit vale como "o kit".
export function kitLocal(sh) {
  const z = sh && sh.vis || {}; const k = z.kit_varias || 0, m = Math.max(0, z.segurando_peca || 0);
  if (sh && sh.grau) return k >= 1.0; // v96: a nota calibrada nas referências separa o kit quase sem erro
  return k >= 1.0 && k + 0.5 * m >= 2.0;
}
export function nPecas(sh) {
  if (!sh) return 0;
  if (sh.vis && !sh.claude) return kitLocal(sh) ? 2 : 1;
  const t = sh.tags || [];
  return Math.max(sh.qtd || 1, t.includes('kit_varias') || t.includes('dobrado_pilha') ? 2 : 1);
}
export function multiPecas(sh) {
  if (!sh) return false;
  if (sh.vis && !sh.claude) return kitLocal(sh);
  const t = sh.tags || [];
  return (sh.qtd || 1) >= 2 || t.includes('kit_varias') || t.includes('dobrado_pilha');
}
// cor da peça: a da descrição; na análise local, uma faixa de cor do miolo do quadro (onde a peça costuma estar)
function corLocal(sh) {
  const a = (sh.corAm || []).filter(Boolean); if (!a.length) return 'v:' + sh.videoId;
  const med = [0, 1, 2].map(c => { const xs = a.map(x => x[c]).sort((p, q) => p - q); return xs[xs.length >> 1] / 255; });
  const [r, g, b] = med, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.2) return 'escuro'; if (sat < 0.15) return l > 0.75 ? 'claro' : 'cinza';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  return h < 15 || h >= 330 ? 'vermelho' : h < 45 ? (l < 0.45 ? 'marrom' : 'caramelo') : h < 70 ? 'mostarda' : h < 170 ? 'verde' : h < 260 ? 'azul' : 'roxo';
}
const corDe = (sh) => sa((sh.cores && sh.cores[0]) || sh.cor || '') || corLocal(sh);
function variante(sh) {
  // uma peça por vez: segurando a peça na mão > peça vestida de frente/inteira > close
  if (sh.vis && !sh.claude) { const z = sh.vis; return 1 + Math.max(0, z.segurando_peca || 0) + 0.5 * Math.max(0, z.corpo_inteiro || 0, z.meio_corpo || 0) - Math.max(0, z.close_tecido || 0) - (sh.problemas || []).length; }
  const t = sh.tags || [];
  let v = 0;
  if (t.includes('segurando_peca')) v += 3;
  if (t.includes('corpo_inteiro') || t.includes('meio_corpo')) v += 1.5;
  if (t.includes('close_tecido') || t.includes('detalhe')) v -= 1;
  if (t.includes('costas')) v -= 0.5;
  return v + 0.3 * ((sh.nota ?? 3) - 3) - 2 * (sh.problemas || []).length;
}
function rajadaDeVariantes(plan, slots, shots, byId, { margem = 0.25, excluir = {}, cortes = {} } = {}) {
  let mudou = false;
  for (let k = slots.length - 1; k >= 0; k--) {           // de trás para a frente: os índices anteriores não mudam
    const sl = slots[k], p = plan[k];
    if (!p || p.faltou || p.travado || p.brinde || p.fonte !== 'regras' || sl.rajada) continue;
    const q = pedidoDe(falaVisual(sl)).q; if (!q || q < 2) continue;
    // "seis bermudas" = SEIS na tela: se o take escolhido mostra menos peças do que a fala diz, completa com outros
    // takes de peças juntas (cores diferentes) e, se ainda faltar, com variantes de uma peça
    const sh0 = byId.get(p.shotId); if (!sh0 || nPecas(sh0) >= q) continue;
    // análise do navegador não conta peças: o take que mostra o kit fica o tempo todo da fala
    const kit0 = multiPecas(sh0);
    if (kit0 && sh0.vis && !sh0.claude) continue;
    const m = Math.min(q, kit0 ? 3 : 4, Math.floor(sl.dur / (kit0 ? 0.6 : RAJADA_MIN))); if (m < 2) continue;
    const d = sl.dur / m;
    const usedShots = new Set(plan.filter((x, j) => x && !x.faltou && j !== k).map(x => x.shotId));
    const used = {}; plan.forEach((x, j) => { if (x && !x.faltou && j !== k) (used[x.videoId] = used[x.videoId] || []).push([x.in, x.out]); });
    // v94: a sequência é de PEÇAS (vestidas ou na mão); close de barra, cós ou tecido não mostra "o kit"
    const pecaNaTela = sh => { const t = sh.tags || []; return !(t.includes('detalhe') || t.includes('close_tecido')) || ['corpo_inteiro', 'meio_corpo', 'kit_varias', 'segurando_peca', 'dobrado_pilha'].some(x => t.includes(x)); };
    const esc = pecaNaTela(sh0) ? [sh0] : [], cores = new Set(esc.map(corDe)), vids = new Set(esc.map(x => x.videoId));
    // variante nunca é o mesmo movimento de um take já usado (mesma tomada contínua ou cena quase igual)
    const cand = shots.filter(sh => sh.id !== sh0.id && !usedShots.has(sh.id) && !(sh.problemas || []).includes('pessoa_oposta') && !sh.semDesc && !soBrinde(sh) && pecaNaTela(sh)
      && !(sh.parecidos || []).some(id => usedShots.has(id)) && !mesmaTomada(sh, used, cortes)
      && sh.end - sh.start >= d - 0.01 && !(excluir[k] || []).includes(sh.id)).map(sh => ({ sh, v: variante(sh) + 4 * Math.min(nPecas(sh) - 1, q - 1) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    let soma = esc.length ? nPecas(sh0) : 0;
    for (const { sh } of cand) {
      if (esc.length >= m || (soma >= q && esc.length >= 2)) break;
      const c = corDe(sh); if (cores.has(c) || vids.has(sh.videoId)) continue;
      if (kit0 && !multiPecas(sh)) continue;                  // o take do kit só divide a fala com OUTRO take de peças juntas
      if (!freeWindows(sh, used, d - 0.01, margem).length) continue;
      esc.push(sh); cores.add(c); vids.add(sh.videoId); soma += nPecas(sh);
    }
    if (esc.length < 2) continue;
    const n = esc.length, dd = sl.dur / n, novosS = [], novosP = [];
    for (let i = 0; i < n; i++) {
      const t0 = +(sl.t0 + dd * i).toFixed(3), t1 = i === n - 1 ? sl.t1 : +(sl.t0 + dd * (i + 1)).toFixed(3);
      const s2 = { ...sl, t0, t1, dur: +(t1 - t0).toFixed(3), rajada: { i, n, q } };
      if (i > 0) { delete s2.tFala; delete s2.ajuste; s2.interno = true; }
      novosS.push(s2);
      const sh = esc[i];
      let x = p.in;
      if (sh !== sh0) { const w = freeWindows(sh, used, s2.dur - 0.01, margem); x = w.length ? w[0] : sh.start; }
      (used[sh.videoId] = used[sh.videoId] || []).push([x, x + s2.dur]);
      novosP.push({ ...(i === 0 ? p : {}), shotId: sh.id, videoId: sh.videoId, videoName: sh.videoName, in: +x.toFixed(3), out: +(x + s2.dur).toFixed(3), fonte: 'regras',
        motivo: `Fala de ${q} peças: nenhum take livre mostra as ${q} juntas, então a fala é completada com ${n} takes de peças/cores diferentes (${i + 1}/${n}, ${nPecas(sh)} peça${nPecas(sh) > 1 ? 's' : ''} neste)${sh.desc ? ': ' + sh.desc : ''}` });
    }
    slots.splice(k, 1, ...novosS); plan.splice(k, 1, ...novosP); mudou = true;
  }
  if (mudou) slots.forEach((s2, i) => { s2.k = i; });
}

const DESLOCA_MAX = 0.16;
// o corte que anda continua dentro da regra da Sincronia: a imagem entra até ~0,1 s antes da 1ª palavra do
// trecho e nunca depois dela
const entraDepois = (sl, s) => sl.tFala == null || +(sl.t0 + s - sl.tFala).toFixed(3) <= 0.012;   // corte atrasa s
const entraAntes = (sl, s) => sl.tFala == null || +(sl.t0 - s - sl.tFala).toFixed(3) >= -0.11;    // corte adianta s
function ajustarBordas(plan, slots, shots, byId, { margem = 0.25 } = {}) {
  const em = (q) => q && !q.faltou;
  const usadosDe = (fora) => { const used = {}; plan.forEach((q, j) => { if (em(q) && !fora.includes(j)) (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); }); return used; };
  for (let k = 0; k < slots.length; k++) {
    const p = plan[k], sl = slots[k];
    if (!em(p) || p.travado || p.fonte !== 'regras' || !exigencia(falaVisual(sl)).itens.length) continue;
    const atual = literalScore(byId.get(p.shotId), sl); if (atual >= 3) continue;
    const used = usadosDe([k]);
    const usados = new Set(plan.filter((q, j) => em(q) && j !== k).map(q => q.shotId));
    let best = null;
    for (const sh of shots) {
      if ((sh.problemas || []).includes('pessoa_oposta')) continue;
      const L = literalScore(sh, sl); if (L < Math.max(4, atual + 3)) continue;
      const d = +(sh.end - sh.start).toFixed(3), falta = +(sl.dur - d + 0.01).toFixed(3);
      if (falta > DESLOCA_MAX || d < 0.3) continue;
      if (usados.has(sh.id)) {
        // PEÇAS SEGUIDAS DO MESMO ITEM ("e uma fendinha | lateral"): o take certo deste trecho está no vizinho e
        // lá cabe outro take certo (mais curto) → troca os dois e, se precisar, o corte entre eles anda um pouco
        const j = [k + 1, k - 1].find(x => em(plan[x]) && plan[x].shotId === sh.id && !plan[x].travado && plan[x].fonte === 'regras');
        if (j === undefined) continue;
        const slj = slots[j], extra = Math.max(0, falta), durJ = +(slj.dur + extra).toFixed(3), Lj = literalScore(sh, slj);
        const usedJ = usadosDe([k, j]);
        let sh2 = null, L2 = -1e9;
        for (const o of shots) {
          if (o.id === sh.id || o.id === p.shotId || usados.has(o.id) || (o.problemas || []).includes('pessoa_oposta')) continue;
          if (o.end - o.start < durJ - 0.01 || o.videoId === sh.videoId) continue;
          const l2 = literalScore(o, slj); if (l2 < Math.max(4, Lj - 2.5) || l2 <= L2) continue;
          if (!freeWindows(o, usedJ, durJ - 0.01, margem).length) continue;
          sh2 = o; L2 = l2;
        }
        if (!sh2) continue;
        if (extra > 0 && !(j === k + 1 ? entraAntes(slj, extra) : entraDepois(sl, extra))) continue;
        const cand = { sh, L: L + L2 - Lj, falta: extra, lado: extra > 0 ? (j === k + 1 ? 'depois' : 'antes') : null, troca: { j, sh: sh2 } };
        if (!best || cand.L > best.L) best = cand;
        continue;
      }
      if (falta <= 0) continue;
      if (!freeWindows(sh, used, d - 0.01, margem).length) continue;
      // quem cede o tempo: o take anterior estica o fim, ou o próximo começa antes
      const pv = plan[k - 1], nx = plan[k + 1], A = em(pv) ? byId.get(pv.shotId) : null, B = em(nx) ? byId.get(nx.shotId) : null;
      const livre = (vid, a, b, j) => !(used[vid] || []).some(([u0, u1], i) => !(plan[j] && plan[j].videoId === vid && Math.abs(plan[j].in - u0) < 1e-6) && a < u1 + margem && b > u0 - margem);
      let lado = null;
      if (A && !pv.travado && pv.out + falta <= A.end + 1e-6 && slots[k - 1] && entraDepois(sl, falta) && livre(A.videoId, pv.out, pv.out + falta, k - 1) && !(A.videoId === sh.videoId)) lado = 'antes';
      else if (B && !nx.travado && nx.in - falta >= B.start - 1e-6 && slots[k + 1] && entraAntes(slots[k + 1], falta) && livre(B.videoId, nx.in - falta, nx.in, k + 1) && !(B.videoId === sh.videoId)) lado = 'depois';
      if (!lado) continue;
      if (!best || L > best.L) best = { sh, L, falta, lado };
    }
    if (!best) continue;
    const { sh, falta, lado, troca } = best;
    if (troca) {
      // o vizinho ganha o outro take certo, já com o tempo novo
      const j = troca.j, slj = slots[j];
      if (lado === 'depois') { slj.t0 = +(slj.t0 - falta).toFixed(3); sl.t1 = +(sl.t1 - falta).toFixed(3); }
      else if (lado === 'antes') { slj.t1 = +(slj.t1 + falta).toFixed(3); sl.t0 = +(sl.t0 + falta).toFixed(3); }
      slj.dur = +(slj.t1 - slj.t0).toFixed(3);
      const o = troca.sh, w = freeWindows(o, usadosDe([k, j]), slj.dur - 0.01, margem), xo = w.length ? w[0] : o.start;
      plan[j] = { ...plan[j], shotId: o.id, videoId: o.videoId, videoName: o.videoName, in: +xo.toFixed(3), out: +(xo + slj.dur).toFixed(3),
        motivo: explain(o, slj, j, slots.length) + ' · trocou com o take vizinho para os dois trechos mostrarem o que a fala diz' };
      if (falta) slj.ajuste = { lado: lado === 'depois' ? 'antes' : 'depois', s: falta };
    } else if (lado === 'antes') {
      const a = slots[k - 1]; a.t1 = +(a.t1 + falta).toFixed(3); a.dur = +(a.dur + falta).toFixed(3); plan[k - 1].out = +(plan[k - 1].out + falta).toFixed(3);
      sl.t0 = +(sl.t0 + falta).toFixed(3);
    } else {
      const b = slots[k + 1]; b.t0 = +(b.t0 - falta).toFixed(3); b.dur = +(b.dur + falta).toFixed(3); plan[k + 1].in = +(plan[k + 1].in - falta).toFixed(3);
      sl.t1 = +(sl.t1 - falta).toFixed(3);
    }
    sl.dur = +(sl.t1 - sl.t0).toFixed(3); if (falta) sl.ajuste = { lado: lado || 'antes', s: falta };
    const usedK = usadosDe([k]);
    const wk = freeWindows(sh, usedK, sl.dur - 0.01, margem);
    const x = +(wk.length ? wk[0] : Math.max(sh.start, Math.min(sh.end - sl.dur, sh.start))).toFixed(3);
    plan[k] = { ...p, shotId: sh.id, videoId: sh.videoId, videoName: sh.videoName, in: x, out: +(x + sl.dur).toFixed(3),
      motivo: explain(sh, sl, k, slots.length) + (troca ? ' · trocou com o take vizinho para os dois trechos mostrarem o que a fala diz' : '') + (falta ? ` · o corte ${lado === 'antes' ? 'de entrada' : 'de saída'} andou ${Math.round(falta * 1000)} ms para caber o take que mostra o que a fala diz` : '') };
  }
}

// Passada de SENTIDO: a escolha em ordem de prioridade pode dar um take raro (o único close do tecido, a única
// pilha de peças) para uma fala que precisava menos dele. Aqui dois takes trocam de lugar quando, juntos,
// mostram melhor o que as duas falas dizem — o conteúdo manda, o resto (casamento, variedade) só desempata.
function trocarPorConteudo(plan, slots, shots, byId, F, { margem = 0.25, excluir = {}, cortes = {} } = {}) {
  const livre = (k) => { const p = plan[k]; return p && !p.faltou && p.fonte === 'regras' && !p.travado && !p.brinde; };
  const itemSlot = slots.map(sl => exigencia(falaVisual(sl)).itens.length > 0);
  const ctxDe = (k, usedShots, videoUse, used) => ({ usadosVideo: used, cortes, isFirst: k === 0, isLast: k === slots.length - 1, prev: plan[k - 1] && !plan[k - 1].faltou ? byId.get(plan[k - 1].shotId) : null, prev2: plan[k - 2] && !plan[k - 2].faltou ? byId.get(plan[k - 2].shotId) : null, next: plan[k + 1] && !plan[k + 1].faltou ? byId.get(plan[k + 1].shotId) : null, usedShots, near: [plan[k - 2], plan[k + 2]].filter(q => q && !q.faltou).map(q => q.videoId), videoUse });
  const estado = (excl) => { const used = {}, usedShots = new Set(), videoUse = {}; plan.forEach((q, j) => { if (q && !q.faltou && !excl.includes(j)) { (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); usedShots.add(q.shotId); videoUse[q.videoId] = (videoUse[q.videoId] || 0) + 1; } }); return { used, usedShots, videoUse }; };
  const val = (k, sh, x, E) => scoreShot(sh, slots[k], ctxDe(k, E.usedShots, E.videoUse, E.used)) + (F ? fluxoTotal(F, plan, k, sh, x, slots[k].dur, byId) : 0);
  for (let volta = 0; volta < 2; volta++) {
    let mudou = false;
    for (let i = 0; i < slots.length; i++) {
      if (!livre(i) || !itemSlot[i]) continue;
      for (let j = 0; j < slots.length; j++) {
        if (j === i || !livre(j)) continue;
        const A = byId.get(plan[i].shotId), B = byId.get(plan[j].shotId); if (!A || !B || A.id === B.id) continue;
        if ((excluir[i] || []).includes(B.id) || (excluir[j] || []).includes(A.id)) continue;
        const ai = literalScore(A, slots[i]), bj = literalScore(B, slots[j]), bi = literalScore(B, slots[i]), aj = literalScore(A, slots[j]);
        if (bi + aj < ai + bj + 1.5) continue;                       // só troca se mostrar CLARAMENTE melhor
        // v94: a troca nunca tira o take que mostra o item de uma fala, a não ser que as duas passem a mostrar
        // (o vapor saindo do tecido saía da "regulação térmica" para uma fala que ele mostrava pela metade)
        const mostra = v => v >= 3, nA = mostra(ai) + (itemSlot[j] && mostra(bj)), nD = mostra(bi) + (itemSlot[j] && mostra(aj));
        if (nD < nA || (nD === nA && ((mostra(ai) && !mostra(bi)) || (itemSlot[j] && mostra(bj) && !mostra(aj))))) continue;
        // nem deixa o mesmo take colado nele mesmo
        const cola = (k, id, o) => [k - 1, k + 1].some(q => q !== o && plan[q] && !plan[q].faltou && plan[q].shotId === id);
        if (cola(i, B.id, j) || cola(j, A.id, i)) continue;
        const E = estado([i, j]);
        const wB = freeWindows(B, E.used, slots[i].dur, margem), wA = freeWindows(A, E.used, slots[j].dur, margem);
        if (!wB.length || !wA.length) continue;
        const xB = escolherEntrada(B, wB, slots[i]), xA = escolherEntrada(A, wA, slots[j]);
        const antes = val(i, A, plan[i].in, E) + val(j, B, plan[j].in, E);
        const pi = plan[i], pj = plan[j];
        plan[i] = { ...pi, shotId: B.id, videoId: B.videoId, videoName: B.videoName, in: xB, out: +(xB + slots[i].dur).toFixed(3), motivo: explain(B, slots[i], i, slots.length) };
        plan[j] = { ...pj, shotId: A.id, videoId: A.videoId, videoName: A.videoName, in: xA, out: +(xA + slots[j].dur).toFixed(3), motivo: explain(A, slots[j], j, slots.length) };
        const depois = val(i, B, xB, E) + val(j, A, xA, E);
        if (depois > antes + 0.5) { mudou = true; continue; }
        plan[i] = pi; plan[j] = pj;                                   // não compensou: desfaz
      }
    }
    if (!mudou) break;
  }
}

// 2ª passada, em ordem de tempo: com os vizinhos já definidos, troca a entrada (e, se valer, o take) para o
// corte casar com o anterior e o próximo — sem mexer em take travado, manual ou escolhido pelo Claude, e sem
// perder o que a fala pede (a nota da fala continua dentro da soma).
function refinarFluxo(plan, slots, shots, byId, F, { margem = 0.25, excluir = {}, cortes = {} } = {}) {
  for (let volta = 0; volta < 2; volta++) {
    for (let k = 0; k < slots.length; k++) {
      const p = plan[k]; if (!p || p.faltou || p.fonte !== 'regras' || p.travado || p.brinde) continue;
      const slot = slots[k];
      const used = {}; const usedShots = new Set(); const videoUse = {};
      plan.forEach((q, j) => { if (q && !q.faltou && j !== k) { (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); usedShots.add(q.shotId); videoUse[q.videoId] = (videoUse[q.videoId] || 0) + 1; } });
      const near = [plan[k - 2], plan[k + 2]].filter(q => q && !q.faltou).map(q => q.videoId);
      const ctx = { usadosVideo: used, cortes, isFirst: k === 0, isLast: k === slots.length - 1, prev: plan[k - 1] && !plan[k - 1].faltou ? byId.get(plan[k - 1].shotId) : null, prev2: plan[k - 2] && !plan[k - 2].faltou ? byId.get(plan[k - 2].shotId) : null, next: plan[k + 1] && !plan[k + 1].faltou ? byId.get(plan[k + 1].shotId) : null, usedShots, near, videoUse };
      const pv = ctx.prev ? { shot: ctx.prev, out: plan[k - 1].out } : null, nv = ctx.next ? { shot: ctx.next, in: plan[k + 1].in } : null;
      const avalia = (shot) => {
        const wins = shot.id === p.shotId ? freeWindows(shot, used, slot.dur, margem).concat([p.in]) : freeWindows(shot, used, slot.dur, margem);
        if (!wins.length) return null;
        const x = entradaNoMomento(shot, wins, slot, escolherEntradaFluxo(shot, wins, slot, F, pv, nv));
        return { shot, x, sc: scoreShot(shot, slot, ctx) + ajusteDoTrecho(shot, slot, x) + fluxoTotal(F, plan, k, shot, x, slot.dur, byId) };
      };
      const atual = avalia(byId.get(p.shotId)); if (!atual) continue;
      // v94: a fluidez nunca troca o take que mostra o que a fala diz por um que não mostra
      const litAtual = literalScore(byId.get(p.shotId), slot);
      const cands = shots.filter(s => s.id !== p.shotId && !usedShots.has(s.id) && !(excluir[k] || []).includes(s.id) && !(litAtual >= 3 && literalScore(s, slot) < litAtual - 1))
        .map(s => ({ s, b: scoreShot(s, slot, ctx) })).sort((a, b) => b.b - a.b).slice(0, 8).map(c => avalia(c.s)).filter(Boolean);
      let best = atual; for (const c of cands) if (c.sc > best.sc + 0.3) best = c;
      if (best.shot.id !== p.shotId || Math.abs(best.x - p.in) > 1e-3) {
        const extra = {}; for (const f of best.shot.id === p.shotId ? ['rejeitados', 'repetido'] : ['rejeitados']) if (p[f] !== undefined) extra[f] = p[f];
        plan[k] = { slot: k, shotId: best.shot.id, videoId: best.shot.videoId, videoName: best.shot.videoName, in: best.x, out: +(best.x + slot.dur).toFixed(3), fonte: 'regras', motivo: best.shot.id === p.shotId ? p.motivo : explain(best.shot, slot, k, slots.length), ...extra };
      }
    }
  }
}

function explain(shot, slot, k, n) {
  const what = (shot.tags || []).slice(0, 3).map(t => TAGS[t] || t).join(', ');
  const lit = [];
  const q = quantidadeDaFala(slot.fala), pq = pedidoDe(falaVisual(slot)).q;
  if (q && shot.qtd === q) lit.push(`mostra as ${q} peças citadas`);
  else if (pq && multiPecas(shot)) lit.push('mostra as peças do kit juntas');
  else if (pq && !slot.rajada) lit.push('não sobrou take com as peças juntas, entrou o mais próximo');
  for (const [c, re] of CORES) if (re.test(sa(slot.fala)) && (shot.cores || [shot.cor]).map(sa).join(' ').includes(c)) lit.push(`peça ${c} citada`);
  for (const [p, re] of Object.entries(PARTE_RE)) if (re.test(sa(slot.fala)) && (shot.partes || []).includes(p)) lit.push(`close de ${PARTES[p]}`);
  { const P = pedidoDe(falaVisual(slot)); if (shot.mom && !shot.claude && !lit.length && (P.q || P.partes.length || P.ex.itens.length || P.ex.textura) && literalScore(shot, slot) >= 1.5) lit.push('entra o momento do take em que isso aparece'); }
  const why = lit.length ? `A fala diz "${slot.fala}": ${lit.join(', ')}` : k === 0 ? 'Abertura: plano mais forte disponível' : k === n - 1 ? 'Fechamento/CTA: produto em destaque' : (slot.catsInicio[0] ? `Fala sobre ${slot.catsInicio.join(', ')}` : 'Variação de plano');
  return what ? `${why} → ${what}${shot.desc ? ' (' + shot.desc + ')' : ''}` : why;
}

// Para cada take do plano final: nota 0–100 com as partes, confiança e as 3 melhores alternativas
// que cabem sem repetir trecho de outro take. É isso que a tela de seleção mostra e o Claude revisa.
function irmaosRajada(slots, k) {
  const r = slots[k].rajada, g = new Set();
  for (let j = k - r.i; j < k - r.i + r.n; j++) { const x = slots[j]; if (x && x.rajada && x.rajada.n === r.n && x.rajada.i === j - (k - r.i)) g.add(j); }
  g.delete(k); return g;
}
// so = só estes takes (troca à mão: o take trocado e os vizinhos na hora; o resto logo depois, sem travar a tela)
export function enrichPlan(plan, slots, videos, { margem = 0.25, so = null } = {}) {
  const shots = videos.flatMap(v => v.shots.map(s => ({ ...s, videoId: v.id, videoName: v.name })));
  const byId = new Map(shots.map(s => [s.id, s])); const F = prepararFluxo(shots); const cortes = cortesDe(videos);
  const videoUse = {}; plan.forEach(p => { if (p && !p.faltou) videoUse[p.videoId] = (videoUse[p.videoId] || 0) + 1; });
  plan.forEach((p, k) => {
    if (!p || p.faltou || (so && !so.has(k))) return;
    const slot = slots[k]; const used = {};
    plan.forEach((q, j) => { if (q && !q.faltou && j !== k) (used[q.videoId] = used[q.videoId] || []).push([q.in, q.out]); });
    const usedAll = new Set(plan.filter((q, j) => q && !q.faltou && j !== k).map(q => q.shotId));
    // sequência de variantes ("seis shorts" em cortes rápidos): as peças da mesma sequência são parecidas DE PROPÓSITO
    // (outra cor, outra peça na mão), então não contam como "cena repetida" nem como vizinho quase igual na nota
    const grupo = slot.rajada ? irmaosRajada(slots, k) : null, fora = j => !grupo || !grupo.has(j);
    const usedShots = grupo ? new Set(plan.filter((q, j) => q && !q.faltou && j !== k && fora(j)).map(q => q.shotId)) : usedAll;
    const vu = { ...videoUse }; vu[p.videoId] = Math.max(0, (vu[p.videoId] || 1) - 1);
    const near = [k - 2, k + 2].filter(j => fora(j) && plan[j] && !plan[j].faltou).map(j => plan[j].videoId);
    const tk = j => fora(j) && plan[j] && !plan[j].faltou ? byId.get(plan[j].shotId) : null;
    const ctx = { usadosVideo: used, cortes, isFirst: k === 0, isLast: k === slots.length - 1, prev: tk(k - 1), prev2: tk(k - 2), next: tk(k + 1), usedShots, near, videoUse: vu };
    const cand = [];
    for (const sh of shots) {
      if ((p.rejeitados || []).includes(sh.id)) continue;
      if (ehBrinde(sh) !== !!p.brinde) continue; // brinde só troca por brinde; produto só por produto
      if (p.brindeItem && itemDoTake(sh) !== p.brindeItem) continue; // e o relógio só pelo relógio
      if (sh.id !== p.shotId && usedAll.has(sh.id)) continue; // alternativa nunca é um take que já está no vídeo
      const wins = sh.id === p.shotId ? [p.in] : freeWindows(sh, used, slot.dur, margem);
      if (!wins.length) continue;
      const pv = ctx.prev ? { shot: ctx.prev, out: plan[k - 1].out } : null, nv = ctx.next ? { shot: ctx.next, in: plan[k + 1].in } : null;
      const x = sh.id === p.shotId ? p.in : escolherEntradaFluxo(sh, wins, slot, F, pv, nv);
      const parts = scoreParts(sh, slot, ctx); parts.fluxo = F ? +fluxoTotal(F, plan, k, sh, x, slot.dur, byId).toFixed(3) : 0;
      // peça de uma sequência de variantes: a fala conta pelo que a peça soma às outras (outra peça/cor na mão),
      // não por mostrar sozinha as X peças
      if (grupo) parts.fala = +Math.max(parts.fala, Math.min(3, variante(sh)) + Math.min(nPecas(sh) - 1, 2) + 1).toFixed(3);
      const raw = parts.fala + parts.visual + parts.vida + parts.variedade + parts.fluxo;
      cand.push({ shotId: sh.id, videoId: sh.videoId, in: x, raw, nota: notaDe(raw), parts, lit: literalScore(sh, slot) });
    }
    cand.sort((a, b) => b.raw - a.raw);
    const me = cand.find(c => c.shotId === p.shotId) || { raw: 0, nota: 50, parts: { fala: 0, visual: 0, vida: 0, variedade: 0, fluxo: 0 }, lit: 0 };
    const outros = cand.filter(c => c.shotId !== p.shotId);
    const melhorOutro = outros[0];
    // confiança: folga sobre a melhor alternativa + a fala cita algo e o take mostra (ou não)
    const margin = me.raw - (melhorOutro ? melhorOutro.raw : me.raw - 3);
    let conf = 100 / (1 + Math.exp(-(margin - 0.6) / 0.75));
    const pista = temPistaLiteral(slot);
    if (pista && me.lit >= 3) conf += 12;
    if (pista && me.lit < 1) conf = Math.min(conf, 38);
    if (typeof p.confClaude === 'number') conf = 0.45 * conf + 0.55 * p.confClaude;
    if (p.fonte === 'manual') conf = Math.max(conf, 80);
    if (grupo && p.fonte !== 'manual') conf = Math.max(conf, 60); // peça escolhida pela regra da quantidade (cor/peça diferente)
    p.nota = me.nota; p.parts = me.parts; p.lit = me.lit; p.pista = pista;
    const fz = ctx.prev && F ? fluxo(F, ctx.prev, plan[k - 1].out, byId.get(p.shotId), p.in) : null;
    p.fluxo = fz ? { pose: +fz.pose.toFixed(3), dc: Math.round(fz.dc), txt: descreverFluxo(fz) } : null;
    p.conf = Math.max(3, Math.min(99, Math.round(conf)));
    // fala que cita item: as alternativas priorizam o que MOSTRA o item (é o que o Claude e você vão comparar)
    let alts = outros.slice(0, 3);
    if (exigencia(falaVisual(slot)).itens.length) {
      const conteudo = outros.filter(c => c.lit >= 3).sort((a, b) => b.lit - a.lit || b.raw - a.raw).slice(0, 2);
      alts = [...conteudo, ...outros.filter(c => !conteudo.includes(c))].slice(0, 3);
    }
    p.alts = alts.map(c => ({ shotId: c.shotId, videoId: c.videoId, in: +c.in.toFixed(3), nota: c.nota, parts: c.parts }));
  });
  return plan;
}
export function nivelConfianca(c) { return c >= 75 ? 'alta' : c >= 50 ? 'media' : 'baixa'; }

// ---------- 3) validação ----------
export function validatePlan(plan, slots, videos, audioDur) {
  const issues = [];
  const shotsById = new Map(videos.flatMap(v => v.shots.map(s => [s.id, { ...s, videoId: v.id }])));
  const iv = {};
  plan.forEach((p, k) => {
    const s = slots[k];
    if (!p || p.faltou) { issues.push({ k, tipo: 'erro', msg: `Take ${k + 1} sem vídeo.` }); return; }
    const sh = shotsById.get(p.shotId);
    if (!sh) { issues.push({ k, tipo: 'erro', msg: `Take ${k + 1}: plano inexistente.` }); return; }
    if (p.ate && !p.preenchido && sh.end - sh.start >= LENTO * s.dur - 1e-3 && Math.abs(p.in - sh.start) < 2e-3) { /* até 15% mais devagar: não dá para notar */ }
    else if (p.in < sh.start - 1e-3 || p.in + s.dur > sh.end + 1e-3) issues.push(p.preenchido === 'curto' ? { k, tipo: 'aviso', msg: `Take ${k + 1}: a fala é mais longa que o take; ele passa mais devagar.` } : { k, tipo: 'erro', msg: `Take ${k + 1}: passa do trecho limpo (pode pegar transição).` });
    (iv[p.videoId] = iv[p.videoId] || []).push([p.in, p.ate ? Math.min(p.in + s.dur, p.ate) : p.in + s.dur, k]);
    if (p.brinde) { iv[p.videoId].pop(); return; }
    if (k > 0 && plan[k - 1] && plan[k - 1].videoId === p.videoId && Math.abs(plan[k - 1].out - p.in) < 0.05 && !((videos.find(v => v.id === p.videoId) || {}).cuts || []).some(c => Math.abs((c.t ?? c) - p.in) < 0.12)) issues.push({ k, tipo: 'aviso', msg: `Takes ${k} e ${k + 1} são contínuos do mesmo vídeo (parece que não cortou).` });
  });
  for (const list of Object.values(iv)) {
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < list.length; i++) if (list[i][0] < list[i - 1][1] - 1e-3) { const a = list[i - 1][2], b = list[i][2], forcado = (plan[a] && plan[a].preenchido) || (plan[b] && plan[b].preenchido); issues.push({ k: b, tipo: forcado ? 'aviso' : 'erro', msg: forcado ? `Takes ${a + 1} e ${b + 1} repetem o mesmo trecho porque faltou vídeo novo.` : `Takes ${a + 1} e ${b + 1} repetem o mesmo trecho.` }); }
  }
  const vistos = new Map(); plan.forEach((p, k) => { if (!p || p.faltou || p.brinde) return; if (vistos.has(p.shotId) && !p.outroTrecho) issues.push({ k, tipo: 'aviso', repetido: true, msg: `Takes ${vistos.get(p.shotId) + 1} e ${k + 1} usam o mesmo take (${p.shotId}): faltaram takes novos.` }); else vistos.set(p.shotId, k); });
  const cov = slots.length ? slots[slots.length - 1].t1 : 0;
  if (Math.abs(cov - audioDur) > 0.02) issues.push({ k: -1, tipo: 'erro', msg: 'Os takes não cobrem a narração inteira.' });
  for (let k = 1; k < slots.length; k++) if (Math.abs(slots[k].t0 - slots[k - 1].t1) > 1e-3) issues.push({ k, tipo: 'erro', msg: `Buraco entre os takes ${k} e ${k + 1}.` });
  return issues;
}

export function fmt(t) { return (Math.round(t * 1000) / 1000).toFixed(2).replace('.', ',') + 's'; }
