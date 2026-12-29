// Texto do roteiro: normalização, divisão em blocos de legenda e categorias de fala.
// Correção em relação ao programa Python: a divisão nunca muda a ordem das palavras.

export const WEAK_END = new Set([
  'não','só','sem','tá','e','a','o','do','da','dos','das','de','no','na','nos','nas','um','uma','uns','umas',
  'por','pelo','pela','pelos','pelas','para','pra','pro','pros','pras','em','com','ao','aos','à','às','num','numa',
  'que','se','mas','ou','como','quando','onde','até','é','os','as','me','te','já','também','né','tipo',
  'vai','vou','vão','vamos','são','está','estão','pode','podem','deve',
  'qualquer','nossa','nosso','nossos','nossas','seu','sua','seus','suas','meu','minha','esse','essa','este','esta'
]);

const STRONG = /[.!?]["'”)]*$/;
const SOFT = /[,;:]["'”)]*$/;

export function corePunct(tok) {
  return (tok || '').replace(/^[^\p{L}\p{N}$%]+|[^\p{L}\p{N}$%]+$/gu, '').toLowerCase();
}

export function normalizeScript(text) {
  return (text || '')
    .replace(/\r/g, '')
    .replace(/!+/g, '!').replace(/\?+/g, '?').replace(/\.{2,}/g, '…').replace(/…/g, '.')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.!?,;:])/g, '$1')
    .replace(/([.!?,;:])(?=[^\s\d.!?,;:"'”)])/g, '$1 ')
    .trim();
}

// Divide o roteiro em blocos curtos (1 linha = 1 bloco no SRT), escolhendo os cortes
// por programação dinâmica: nunca embaralha palavras.
// Regras: corta sempre depois de ! ? . ; até maxChars caracteres (com espaços) por bloco,
// salvo palavra única; evita terminar em palavra fraca/curta; "E"/"QUE" de preferência abrem bloco.
export function splitBlocks(text, { maxChars = 14, publico = 'M', respeitarLinhas = false } = {}) {
  const norm = normalizeScript(text);
  const lines = respeitarLinhas ? norm.split(/\n+/) : [norm.replace(/\n+/g, ' ')];
  let out = [];
  for (const line of lines) {
    const toks = line.split(/\s+/).filter(Boolean);
    if (toks.length) out = out.concat(splitTokens(toks, maxChars));
  }
  if (publico === 'H') out = out.map(s => s.toUpperCase());
  return out;
}

function blockCost(toks, i, j, maxChars, isLast, protectedBlock = false) {
  // toks[i..j-1]
  for (let k = i; k < j - 1; k++) if (STRONG.test(toks[k])) return Infinity; // pontuação forte só no fim
  const words = toks.slice(i, j);
  const L = words.join(' ').length;
  const n = j - i;
  let c = 0;
  if (L > maxChars && n > 1 && protectedBlock !== 'exato') c += 25 + (L - maxChars) * (protectedBlock ? 6 : 15);
  const last = words[n - 1];
  const lastCore = corePunct(last);
  const strongEnd = STRONG.test(last);
  if (!strongEnd && !SOFT.test(last)) {
    const isNum = /^[\d$%]/.test(lastCore);
    const prevCore = n > 1 ? corePunct(words[n - 2]) : '';
    const feitoEm = lastCore === 'em' && /^(feit|confeccionad|produzid|fabricad)/.test(prevCore);
    if (!feitoEm && (WEAK_END.has(lastCore) || (lastCore.length <= 2 && !isNum))) c += isLast ? 12 : 45;
    else if (lastCore.length <= 4 && !isNum) c += isLast ? 2 : 5;
  }
  if (!strongEnd) {
    // não separar expressões fixas: "saiba mais", "leve 3", "pague 2", "por apenas"
    if (['saiba', 'pague', 'leve', 'por', 'compre', 'clique', 'clica'].includes(lastCore)) c += 30;
  }
  if (SOFT.test(last)) c -= 3;
  for (let k = 0; k < n - 1; k++) if (SOFT.test(words[k])) c += 10;
  for (let k = 1; k < n; k++) {
    const w = corePunct(words[k]);
    if (w === 'e') c += 22;
    else if (w === 'é') c += 6;
    else if (w === 'que') c += 12;
    else if (w === 'mas' || w === 'ou') c += 8;
  }
  const fill = Math.min(1, L / maxChars);
  c += (1 - fill) * (1 - fill) * 10;
  if (n === 1 && L < 6 && !strongEnd) c += 8;
  return c;
}

// Trechos que nunca são partidos: "Clique em Saiba Mais", o preço falado ("noventa e quatro e 90",
// "R$ 94,90"), "50% de desconto", "leve 6 shorts".
const PECAS_RE = /^(calcas?|shorts?|bermudas?|pecas?|camisetas?|camisas?|blusas?|regatas?|cuecas?|calcinhas?|meias?|pijamas?|vestidos?|saias?|conjuntos?|unidades|kits?)$/;
function noCutMask(toks) {
  const N = toks.length, c = toks.map(t => stripAccents(corePunct(t)));
  const no = new Array(N + 1).fill(false);
  const lock = (a, b) => { for (let k = a + 1; k < b; k++) no[k] = true; };
  const isNum = k => k < N && (/^\d+([.,]\d+)?%?$/.test(c[k]) || W2N.has(c[k]) || c[k] === 'mil');
  for (let i = 0; i < N; i++) {
    // CTA
    if (/^(clique|clica|clicar|toque|toca)$/.test(c[i]) && /^(em|no|na)$/.test(c[i + 1] || '') && c[i + 2] === 'saiba' && c[i + 3] === 'mais') lock(i, i + 4);
    // preço / número composto falado
    if (isNum(i) && !STRONG.test(toks[i])) {
      let j = i + 1, nums = 1;
      while (j < N && ((c[j] === 'e' && isNum(j + 1) && !STRONG.test(toks[j])) || (isNum(j) && !STRONG.test(toks[j - 1])))) { if (isNum(j)) nums++; j++; }
      if (j < N && /^(reais|centavos)$/.test(c[j])) j++;
      if (i > 0 && c[i - 1] === 'r$') i--;
      if (nums >= 2 || /[.,]\d{2}$/.test(c[i + (c[i] === 'r$' ? 1 : 0)] || '')) lock(i, j);
    }
    // desconto
    if (isNum(i)) {
      let j = i + 1, ok = true;
      if (/%$/.test(c[i])) j = i + 1; else if (c[j] === 'por' && c[j + 1] === 'cento') j += 2; else ok = false;
      if (ok) { if (c[j] === 'de' && c[j + 1] === 'desconto') j += 2; else if (c[j] === 'off') j += 1; if (j > i + 1) lock(i, j); }
    }
    // oferta + quantidade + peça
    if (isNum(i) && PECAS_RE.test(c[i + 1] || '') && !STRONG.test(toks[i])) lock(/^(leve|compre|pague|ganhe|levar|leva)$/.test(c[i - 1] || '') && !STRONG.test(toks[i - 1]) ? i - 1 : i, i + 2);
  }
  return no;
}

function splitTokens(toks, maxChars) {
  const N = toks.length;
  const no = noCutMask(toks);
  const unitAt = j => j < N && no[j + 1] && !no[j]; // um trecho protegido começa em j
  const best = new Array(N + 1).fill(Infinity);
  const prev = new Array(N + 1).fill(-1);
  best[0] = 0;
  for (let j = 1; j <= N; j++) {
    if (no[j] && j < N) continue;
    for (let i = Math.max(0, j - 10); i < j; i++) {
      if (best[i] === Infinity || (no[i] && i > 0)) continue;
      let nProt = 0; for (let k = i + 1; k < j; k++) if (no[k]) nProt++;
      const prot = nProt === 0 ? false : nProt === j - i - 1 ? 'exato' : true; // 'exato': o bloco é só o trecho protegido
      let c = blockCost(toks, i, j, maxChars, j === N, prot);
      // palavra fraca antes de um trecho protegido grande ("Com | 50% de desconto", "Por apenas | 94,90") pode fechar bloco
      if (unitAt(j) && WEAK_END.has(corePunct(toks[j - 1])) && toks.slice(i, j).join(' ').length >= 3) c -= 37;
      if (best[i] + c < best[j]) { best[j] = best[i] + c; prev[j] = i; }
    }
  }
  const cuts = [];
  for (let j = N; j > 0; j = prev[j]) cuts.push([prev[j], j]);
  return cuts.reverse().map(([i, j]) => toks.slice(i, j).join(' '));
}

// ---------- números por extenso (pt-BR) ----------
const UNI = ['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
const DEZ = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
const CEN = ['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
export function numToWords(n) {
  n = parseInt(n, 10);
  if (!isFinite(n)) return '';
  if (n < 20) return UNI[n];
  if (n < 100) return DEZ[Math.floor(n / 10)] + (n % 10 ? ' e ' + UNI[n % 10] : '');
  if (n === 100) return 'cem';
  if (n < 1000) return CEN[Math.floor(n / 100)] + (n % 100 ? ' e ' + numToWords(n % 100) : '');
  if (n < 1000000) {
    const m = Math.floor(n / 1000), r = n % 1000;
    return (m === 1 ? 'mil' : numToWords(m) + ' mil') + (r ? (r < 100 || r % 100 === 0 ? ' e ' : ' ') + numToWords(r) : '');
  }
  return String(n).split('').map(d => UNI[+d]).join(' ');
}

export function stripAccents(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

// Token → lista de subtokens normalizados para casar com a transcrição.
export function matchTokens(tok) {
  let t = (tok || '').toLowerCase();
  t = t.replace(/r\$/g, ' reais ').replace(/%/g, ' por cento ');
  t = t.replace(/(\d+)[.,](\d+)/g, (m, a, b) => ` ${numToWords(a)} e ${numToWords(b)} `);
  t = t.replace(/\d+/g, m => ` ${numToWords(m)} `);
  t = stripAccents(t).replace(/[^a-z0-9 ]+/g, ' ');
  return t.split(/\s+/).filter(Boolean);
}

// ---------- categorias de fala → o que mostrar (padrão aprendido dos criativos) ----------
export const CATEGORIAS = {
  gancho:      { nome: 'Gancho / chamamento', mostrar: 'produto vestido de corpo inteiro, com movimento, cor mais forte; ou segurando o kit' },
  kit:         { nome: 'Kit / quantidade / cores', mostrar: 'várias peças juntas: segurando o kit, pilha ou cores lado a lado' },
  preco:       { nome: 'Preço', mostrar: 'produto vestido de frente, plano estável (espaço pro selo de preço)' },
  tecido:      { nome: 'Tecido / composição', mostrar: 'close no tecido, textura, mão tocando ou escovando' },
  toque:       { nome: 'Toque / maciez', mostrar: 'mão deslizando no tecido, close' },
  resistencia: { nome: 'Resistência / elasticidade', mostrar: 'mãos puxando ou esticando o tecido (prova de que não rasga), perna em ação' },
  amassar:     { nome: 'Não amassa', mostrar: 'mão amassando ou torcendo o tecido e ele voltando liso' },
  cintura:     { nome: 'Cintura / cós / ajuste', mostrar: 'cós, cordão, mãos na cintura, ajuste no corpo' },
  caimento:    { nome: 'Caimento / silhueta', mostrar: 'vista de trás ou lateral, girando ou andando' },
  detalhe:     { nome: 'Detalhe (bolso, fenda, botão, microfuros)', mostrar: 'close no detalhe citado: bolso, fenda, botões, costura, microfuros' },
  cor:         { nome: 'Cor / não desbota', mostrar: 'peça de cor forte, de frente e bem iluminada' },
  frescor:     { nome: 'Térmico / fresco / suor', mostrar: 'ambiente externo, sol, andando; efeito de ar/vapor no tecido' },
  forro:       { nome: 'Forro / interno', mostrar: 'parte interna da peça' },
  brinde:      { nome: 'Brinde', mostrar: 'close do brinde citado (relógio, óculos, bolsa, cinto…)' },
  acao:        { nome: 'Uso / ação / atitude', mostrar: 'movimento: andando, agachando, levantando a perna, atitude' },
  look:        { nome: 'Combina / look', mostrar: 'look completo com calçado, corpo inteiro' },
  tamanho:     { nome: 'Tamanhos (PP ao G2…)', mostrar: 'peça vestida de corpo inteiro, de frente' },
  urgencia:    { nome: 'Urgência / oferta', mostrar: 'troca rápida de cores, kit, movimento' },
  cta:         { nome: 'Chamada final (CTA)', mostrar: 'produto vestido de frente, melhor cor, plano estável' },
};

const KW = [
  ['gancho', /\b(amiga|mulher|olha so|olha|fala irmao|irmao|ei|atencao|voce sabia)\b/],
  ['kit', /\b(kits?|conjunto|pecas|leve \w+|pague \w+|leva|levar|compre (\d+|duas|dois|tres|quatro|cinco|seis))\b|\b(\d+|duas|tres|quatro|cinco|seis|sete|oito|dez|doze) (calcas|shorts|bermudas|regatas|pecas|camisetas|blusas|pijamas|camisolas|cores|conjuntos|sutias|calcinhas|cuecas|meias)\b/],
  ['preco', /\b(por apenas|apenas|por menos|menos de|reais|conto|contos|preco|desconto|off|centavos|noventa|oitenta|setenta|cem)\b/],
  ['tecido', /\b(feit[oa]s?|tecido|malha|algodao|nylon|nailon|poliester|poliamida|viscose|lycra|elastano|seda|linho|microfibra|liocel|lyocell|ice silk|dry|material|tatico|couro|camurca|nobuck|borracha)\b/],
  ['toque', /\b(toque|macio|macia|maciez|desliza|pele|suave|levinh[oa]|leve)\b/],
  ['resistencia', /\b(rasg\w*|resist\w*|aguent\w*|tranco|estic\w*|elasticidade|lace\w*|deform\w*|durav\w*)\b/],
  ['amassar', /\b(amass\w*|amarrot\w*|torce\w*)\b/],
  ['cintura', /\b(cintura|cos|elastico|cordao|ajust\w*|modela|abraca|aperta|apertar|franzido)\b/],
  ['caimento', /\b(caimento|valoriza|silhueta|corpo|alonga|solt[oa]|soltinh[oa]|bumbum|marca)\b/],
  ['detalhe', /\b(bolso|bolsos|fenda|fendinha|botao|botoes|costura|detalhe|decote|bordado|microfuros?|furinhos?|furos|solas?|solados?|tratorad\w*|antiderrapante|canos?|bicos?|biqueiras?|saltos?|palmilhas?|cadarc\w*|ziper|alcas?|bojos?|anatomic\w*)\b/],
  ['cor', /\b(desbot\w*|cor|cores)\b/],
  ['frescor', /\b(termic\w*|fresc\w*|calor|frio|suor|respira\w*|ventil\w*|odor|cheiro|sol)\b/],
  ['forro', /\b(forro|interno|forrad\w*)\b/],
  ['brinde', /\b(brinde|gratis|relogio|oculos|bolsa|cinto|presente|ganha|bone|carteira)\b/],
  ['acao', /\b(treino|trabalho|trampo|postura|fadiga|respeito|academia|corrida|dia a dia|rotina)\b/],
  ['look', /\b(combina|look|tenis|rasteirinha|sandalia|regata|cropped|sapato)\b/],
  ['tamanho', /\b(pp|gg|xg|g[1-4]|tamanhos?|numeracao|plus size)\b/],
  ['urgencia', /\b(promocao|oferta|domingo|acaba|termina|agora|sempre|ultima|ultimos|primeiros|(?<!\b(no|do|pro|nesse|nosso|seu|meu) )corre|ja era)\b/],
  ['cta', /\b(clique|clica|saiba mais|garanta|link|toque no botao|compre (agora|ja|aqui|o seu|a sua))\b/],
];

// Sem o Claude para revisar a transcrição, os termos de moda que o reconhecimento de fala costuma ouvir errado
// são consertados aqui (lista curta, só o que não tem outra leitura possível num anúncio de roupa).
const TERMOS = [
  [/\b(l[eiy]o ?c[eé][uúl]+|lioc[eé]l+|lyocel|l[eiy]o ?cel)(?![a-zà-ú])/gi, 'lyocell'],
  [/\b(poli[eé]ste[sr]?|bolh?e ?[eé]ster)(?![a-zà-ú])/gi, 'poliéster'],
  [/\bpolh?a,? ?-? ?mida(?![a-zà-ú])/gi, 'poliamida'],
  [/\banti ?- ?odora?(?![a-zà-ú])/gi, 'antiodor'],
  [/\b(n[aá]ilon|nailom|nyle)(?![a-zà-ú])/gi, 'nylon'],
  [/\bbiscose(?![a-zà-ú])/gi, 'viscose'],
  [/\bla[iy][ck]r?a(?![a-zà-ú])/gi, 'lycra'],
  [/\bcaímento(?![a-zà-ú])/gi, 'caimento'],
  [/\bcos(?= (com|de|alto|largo|el[aá]stic|franzid|ajust|que))/gi, 'cós'],
  [/\bceda ?gelo(?![a-zà-ú])/gi, 'seda gelo'],
  [/\bpajama(s?)(?![a-zà-ú])/gi, 'pijama$1'],
  [/\b(ca[çc]os|caussas|calsas)(?![a-zà-ú])/gi, 'calças'],
  [/\b(cli(?:que|ca) (?:em|no|na) ["“'«]?)(?:saiva|sai ba|saiba) mais/gi, '$1Saiba Mais'],
];
export function consertarTermos(texto) {
  let t = String(texto || ''); const trocas = [];
  for (const [re, para] of TERMOS) t = t.replace(re, (m, ...g) => {
    let novo = para.replace(/\$(\d)/g, (_, d) => g[+d - 1] ?? '');
    if (/^[A-ZÀ-Ú]/.test(m) && !/^Saiba|^\$1/.test(para) && !para.startsWith('$')) novo = novo[0].toUpperCase() + novo.slice(1);
    if (novo !== m) trocas.push([m, novo]);
    return novo;
  });
  return { texto: t, trocas };
}

// "Clica no botão", "botão abaixo": é o botão da tela (CTA), não o botão da peça
export const BOTAO_CTA = /\b(clica\w*|cliqu\w*|apert[ae]\w*|toc[ae]\w*|toque|pression\w*)( (agora|ja|logo|aqui|ai))?( (no|nesse|neste|ali no|aqui no|o|nos))? bot(ao|oes)\b|\bbot(ao|oes) (abaixo|aqui|ai|ali|de baixo|saiba mais|de comprar|comprar|de compra|azul|laranja|verde|do link|da oferta)\b|^\W*(no|nesse|neste|ali no|aqui no) bot(ao|oes)\b(?! (de pressao|dourad|metalic|de metal|frontal|lateral))/g;
export function categoriasDaFala(texto) {
  const t = stripAccents((texto || '').toLowerCase()).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').replace(BOTAO_CTA, ' clique ');
  const out = [];
  for (const [cat, re] of KW) if (re.test(t)) out.push(cat);
  return out;
}

// ---------- oferta escrita no roteiro: preço, desconto, "compre X leve Y", CTA ----------
// Lê número em algarismo ("R$ 94,90", "97 reais") e por extenso ("noventa e quatro e noventa").
const W2N = (() => {
  const m = new Map();
  UNI.forEach((w, i) => m.set(stripAccents(w), { v: i, l: i < 10 ? 1 : 1.5 }));
  m.set('catorze', { v: 14, l: 1.5 }); m.set('uma', { v: 1, l: 1 }); m.set('duas', { v: 2, l: 1 });
  DEZ.forEach((w, i) => w && m.set(stripAccents(w), { v: i * 10, l: 2 }));
  CEN.forEach((w, i) => w && m.set(stripAccents(w), { v: i * 100, l: 3 }));
  m.set('cem', { v: 100, l: 3.5 }); m.set('duzentas', { v: 200, l: 3 }); m.set('trezentas', { v: 300, l: 3 });
  return m;
})();
function readNumberWords(toks, i) { // → {v, j} (j = índice depois do número) ou null
  const f = W2N.get(toks[i]); if (!f) return null;
  let v = f.v, lvl = f.l, j = i + 1;
  if (toks[j] === 'mil') { v = (v || 1) * 1000; lvl = 4; j++; }
  for (;;) {
    let k = j; if (toks[k] === 'e') k++;
    const w = W2N.get(toks[k]);
    if (!w || w.l >= lvl || lvl <= 1.5 || (lvl === 2 && w.l !== 1) || (k === j && lvl < 4)) break;
    v += w.v; lvl = w.l; j = k + 1;
  }
  return { v, j };
}
function fmtPreco(re, ce) { return ce == null ? String(re) : `${re},${String(ce).padStart(2, '0')}`; }

export function detectOffer(roteiro) {
  const raw = (roteiro || '').replace(/\s+/g, ' ');
  const low = stripAccents(raw.toLowerCase());
  const out = { preco: '', precoTrecho: '', menosDe: '', desconto: '', descontoTrecho: '', oferta: null, ofertaTrecho: '', cta: false, ctaTrecho: '', avisos: [] };
  // 1) preço em algarismos
  const cands = [];
  for (const m of low.matchAll(/(r\$\s*)?(\d{1,4})(?:[.,](\d{2}))?(\s*reais)?/g)) {
    const [all, rs, re, ce, reais] = m; if (!rs && !ce && !reais) continue;
    const before = low.slice(Math.max(0, m.index - 14), m.index);
    if (/(menos|abaixo) de\s*$/.test(before)) continue;
    cands.push({ preco: fmtPreco(+re, ce != null ? +ce : null), pos: m.index, trecho: raw.substr(m.index, all.length).trim(), forte: /\b(por|apenas|so|só)\s*$/.test(before) ? 2 : /\bde\s*$/.test(before) ? 0 : 1 });
  }
  // 2) preço por extenso (a transcrição às vezes escreve "80 e 7 e 90": viro tudo em palavras antes)
  const low2 = low.replace(/(\d+)[.,](\d{2})\b/g, ' § ').replace(/\b\d{1,4}\b/g, m => ' ' + stripAccents(numToWords(m)) + ' ');
  const toks = [], pos = []; low2.replace(/[a-z0-9$§]+/g, (w, p) => { toks.push(w); pos.push(p); return w; });
  for (let i = 0; i < toks.length; i++) {
    const n = readNumberWords(toks, i); if (!n) continue;
    let ce = null, j = n.j;
    if (toks[j] === 'reais') j++;
    if (toks[j] === 'e' || toks[j] === 'com') { const c = readNumberWords(toks, j + 1); if (c && c.v > 0 && c.v < 100 && (c.v >= 10 || toks[c.j] === 'centavos')) { ce = c.v; j = c.j; if (toks[j] === 'centavos') j++; } }
    const reais = toks[n.j] === 'reais';
    const prev = toks.slice(Math.max(0, i - 2), i).join(' ');
    if (/(menos|abaixo) de$/.test(prev)) { i = j - 1; continue; }
    const ctx = /\b(por|apenas|so)$/.test(prev) || /por apenas$/.test(prev);
    if (ce != null || reais || (ctx && n.v >= 10)) {
      const preco = fmtPreco(n.v, ce);
      if (!cands.some(c => c.preco === preco)) cands.push({ preco, pos: pos[i] * low.length / Math.max(1, low2.length), trecho: toks.slice(i, j).join(' '), forte: ctx ? 2 : 1 });
    }
    i = n.j - 1;
  }
  const menos = /\b(menos de|abaixo de)\s+(cem|duzentos|\d+)\s*(reais)?/.exec(low);
  if (menos) { const v = /^\d+$/.test(menos[2]) ? +menos[2] : ({ cem: 100, duzentos: 200 }[menos[2]] || 0); if (v) out.menosDe = String(v); }
  cands.sort((x, y) => y.forte - x.forte || x.pos - y.pos);
  const best = cands.find(c => c.forte > 0);
  if (best) { out.preco = best.preco; out.precoTrecho = best.trecho; }
  else if (menos) out.avisos.push(`O roteiro fala "${raw.substr(menos.index, menos[0].length)}" mas não diz o preço exato: o selo de preço fica de fora (preencha à mão se quiser).`);
  // 3) desconto
  const d1 = /(\d{1,2})\s*(%|por cento)(\s*de desconto|\s*off)?/.exec(low);
  if (d1) { out.desconto = d1[1]; out.descontoTrecho = raw.substr(d1.index, d1[0].length); }
  else for (let i = 0; i < toks.length; i++) { const n = readNumberWords(toks, i); if (n && toks[n.j] === 'por' && toks[n.j + 1] === 'cento') { out.desconto = String(n.v); out.descontoTrecho = toks.slice(i, n.j + 2).join(' '); break; } if (n) i = n.j - 1; }
  // 4) compre X leve Y / pague X leve Y
  const numTok = s => /^\d+$/.test(s) ? +s : (W2N.get(s) || {}).v;
  const of = /\b(compre|pague|pag|leve|compra|paga)\s+(\w+)[\s,!.;:]+(?:e\s+)?(?:\w+\s+)?\b(leve|lev|ganhe|leva|ganha|pague|paga)\s+(\w+)/.exec(low)
    || /\b(compre|pague|compra|paga)\s+(\w+)\s+(?!e\b)[a-z]+[\s,!.;:]+(?:e\s+)?(?:\w+\s+)?\b(leve|ganhe|leva|ganha|recebe|receba)\s+(\w+)/.exec(low); // "paga uma capa e leva duas"
  // "leve duas capas pagando uma", "são duas capas pagando somente uma"
  const inv = /\b(?:leve|leva|levar|ganhe|recebe|receba|sao)\s+(\w+)\s+(?:[a-z]+\s+){0,2}?(?:e\s+)?(?:pagando|pague|paga|pelo preco de)\s+(?:so |somente |apenas )?(\w+)\b(?!\s*(?:reais|e\s+(?:noventa|\d)|[,.]\d))/.exec(low);
  if (of && numTok(of[2]) && numTok(of[4])) {
    const v = w => ({ recebe: 'LEVE', receba: 'LEVE', pag: 'PAGUE', lev: 'LEVE', compra: 'COMPRE', paga: 'PAGUE', leva: 'LEVE', ganha: 'GANHE' }[w] || w.toUpperCase());
    out.oferta = { top: `${v(of[1])} ${numTok(of[2])}`, big: `${v(of[3])} ${numTok(of[4])}` };
    out.ofertaTrecho = raw.substr(of.index, of[0].length);
  } else if (inv && numTok(inv[1]) > numTok(inv[2]) && numTok(inv[2]) <= 10) {
    out.oferta = { top: `PAGUE ${numTok(inv[2])}`, big: `LEVE ${numTok(inv[1])}` }; out.ofertaTrecho = raw.substr(inv.index, inv[0].length);
  } else if (/\bfrete gratis\b/.test(low)) { out.oferta = { top: 'HOJE TEM', big: 'FRETE GRÁTIS' }; out.ofertaTrecho = 'frete grátis'; }
  // 5) CTA
  const c = /\b(clique|clica|clicar|toque|toca|aperte|aperta)\s+(em|no|na)\s+(["“]?saiba mais|["“]?comprar|o link|no link|link)/.exec(low) || /\bsaiba mais\b/.exec(low)
    || /\b(clique|clica|clicar)\s+(em|no|na)\s+["“]?\w*\s?mais\b/.exec(low); // "clica em cybermais" (transcrição errada)
  if (c) { out.cta = true; out.ctaTrecho = raw.substr(c.index, c[0].length).replace(/["“”]/g, ''); out.ctaTop = /^cli(ca|car)\b/.test(c[0]) ? 'CLICA EM' : /^toc|^toque/.test(c[0]) ? 'TOQUE EM' : 'CLIQUE EM'; }
  else out.avisos.push('O roteiro não tem "Clique em Saiba Mais". O selo entra nos últimos segundos mesmo assim (dá pra desligar no Acabamento).');
  return out;
}
