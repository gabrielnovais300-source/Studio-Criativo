// v99: os brindes na palavra exata.
// 1) brindesDaFala(texto): lê a narração e devolve o nome de cada brinde citado ("Cinto de couro, camisa e relógio
//    tático de brinde!" → cinto de couro, camisa, relógio tático).
// 2) janelasDosBrindes(W, itens): em que palavras cada brinde fica na tela. Começa na palavra dele e vai até a
//    vírgula ou o "e" (o "e" ainda é do anterior); o último vai até a vírgula/ponto/exclamação. Mesmo que dê um take
//    bem rápido.
// 3) nomeEmIngles(nome): o nome para o detector de objetos (OWL-ViT), que só entende inglês.
// Arquivo puro (sem DOM): é usado pelo planner, pela tela e pelos testes.
const sa = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const pal = t => sa(t).replace(/[^a-z0-9%$]+/g, '');

// substantivos que costumam ser brinde: [como a fala diz, em inglês]
const NOMES = [
  [/^relogios?$|^smartwatch(es)?$/, 'wrist watch'], [/^oculos$/, 'sunglasses'], [/^cintos?$/, 'leather belt'], [/^carteiras?$/, 'wallet'], [/^porta[- ]?cart(ao|oes)$/, 'card holder'],
  [/^bones?$/, 'baseball cap'], [/^chapeus?$|^bucket$/, 'hat'], [/^bolsas?$|^bolsinhas?$/, 'handbag'], [/^mochilas?$/, 'backpack'], [/^pochetes?$/, 'belt bag'], [/^necessaires?$/, 'toiletry bag'],
  [/^meias?$/, 'socks'], [/^chinelos?$/, 'slippers'], [/^tenis$/, 'sneakers'], [/^sapatos?$/, 'shoes'], [/^botas?$/, 'boots'], [/^sandalias?$/, 'sandals'],
  [/^camisas?$/, 'shirt'], [/^camisetas?$/, 't-shirt'], [/^polos?$/, 'polo shirt'], [/^blusas?$/, 'blouse'], [/^regatas?$/, 'tank top'], [/^moletom$|^moletons$/, 'hoodie'], [/^jaquetas?$/, 'jacket'], [/^casacos?$/, 'coat'],
  [/^calcas?$/, 'pants'], [/^bermudas?$|^shorts?$/, 'shorts'], [/^saias?$/, 'skirt'], [/^vestidos?$/, 'dress'], [/^cuecas?$/, 'boxer briefs'], [/^calcinhas?$/, 'panties'], [/^sutias?$|^sutien$/, 'bra'], [/^tops?$/, 'crop top'], [/^leggings?$/, 'leggings'],
  [/^pijamas?$/, 'pajamas'], [/^gravatas?$/, 'necktie'], [/^luvas?$/, 'gloves'], [/^toucas?$|^gorros?$/, 'beanie'], [/^cachecol$|^cachecois$/, 'scarf'], [/^lencos?$|^bandanas?$/, 'bandana'],
  [/^pulseiras?$/, 'bracelet'], [/^colar(es)?$|^correntes?$|^correntinhas?$|^cordao$/, 'necklace'], [/^brincos?$/, 'earrings'], [/^anel$|^aneis$/, 'ring'], [/^chaveiros?$/, 'keychain'],
  [/^garrafas?$|^garrafinhas?$|^squeezes?$|^coqueteleiras?$/, 'water bottle'], [/^copos?$/, 'cup'], [/^canecas?$/, 'mug'], [/^toalhas?$/, 'towel'], [/^perfumes?$|^colonias?$/, 'perfume bottle'],
  [/^canivetes?$/, 'pocket knife'], [/^lanternas?$/, 'flashlight'], [/^fones?$/, 'earphones'], [/^capinhas?$/, 'phone case'], [/^carregador(es)?$/, 'phone charger'], [/^ecobags?$|^sacolas?$/, 'tote bag'],
  [/^mascaras?$/, 'face mask'], [/^sabonetes?$/, 'soap'], [/^hidratantes?$|^cremes?$/, 'cream jar'], [/^xuxinhas?$|^scrunchies?$/, 'hair scrunchie'], [/^presilhas?$|^piranhas?$/, 'hair clip'], [/^tiaras?$/, 'headband'],
  [/^caixas?$|^caixinhas?$/, 'gift box'], [/^guarda[- ]?chuvas?$/, 'umbrella'], [/^cadernos?$|^agendas?$/, 'notebook'], [/^canetas?$/, 'pen'], [/^travesseiros?$|^almofadas?$/, 'pillow'], [/^cobertor(es)?$|^mantas?$/, 'blanket'],
  [/^palmilhas?$/, 'shoe insoles'], [/^cadarcos?$/, 'shoelaces'], [/^estojos?$/, 'glasses case'], [/^ferramentas?$/, 'tool'], [/^drones?$/, 'drone'], [/^suportes?$/, 'phone holder'], [/^cadeados?$/, 'padlock'], [/^facas?$/, 'knife'],
];
const ehNome = w => { const p = pal(w); return !!p && NOMES.some(([re]) => re.test(p)); };
const COR_EN = { preto: 'black', preta: 'black', branco: 'white', branca: 'white', marrom: 'brown', dourado: 'gold', dourada: 'gold', prata: 'silver', prateado: 'silver', azul: 'blue', vermelho: 'red', vermelha: 'red', verde: 'green', cinza: 'gray', bege: 'beige', rosa: 'pink' };
export function nomeEmIngles(nome) {
  const ps = String(nome || '').split(/[\s,]+/).filter(Boolean);
  for (const w of ps) { const p = pal(w), n = NOMES.find(([re]) => re.test(p)); if (n) { const cor = ps.map(x => COR_EN[pal(x)]).find(Boolean); return (cor ? cor + ' ' : '') + n[1]; } }
  return sa(nome).trim(); // sem tradução: o detector tenta com a própria palavra
}

const LIXO = /\b(desconto|frete|entrega|cupom|parcel\w*|garantia|pix|reais|cashback|conforto|qualidade|estilo|elegancia|promocao|oferta|dinheiro|economia|praticidade|liberdade|beleza|autoestima|devolucao|troca|tempo|tudo|nada|isso|voce|hoje)\b|%|\br\$/;
const PRODUTO_RE = /\b(kits?|combos?|pecas?|unidades?|pares|par)\b/;
const COMECO = /^(?:e|sao|junto|hoje|agora|mais|ainda|tambem|voce|com|a|o|as|os|um|uma|uns|umas|dois|duas|tres|quatro|cinco|\d+|seu|sua|seus|suas|esse|essa|este|esta|lind[oa]s?|super|novo|nova|de|do|da|ate|por|brindes?|presentes?|exclusiv[oa]s?|incrive(?:l|is)|maravilhos[oa]s?|belissim[oa]s?)\s+/;
const FIM = /\s+(?:de (?:brinde|presente|graca)|como (?:brinde|presente)|gratis|gratuit[oa]s?|exclusiv[oa]s?|incrive(?:l|is)|pra (?:voce|completar)|para (?:voce|completar)|junto|tambem|vao|vai|vem|sao|sai|saem|hoje|agora|lind[oa]s?|maravilhos[oa]s?|top|de)$/;
const COR_SO = /^(pret[oa]|branc[oa]|marrom|dourad[oa]|pratead[oa]|prata|azul|vermelh[oa]|verde|cinza|bege|rosa|vinho|nude)s?$/;
const MARCA = /\b(?:de|como) (?:brindes?|presentes?)\b|\bde graca\b|(?<!\b(?:frete|entrega) )\bgratis\b|\bbrindes?\b/;
const VERBO = /\b(?:ganh(?:a|e|am|ar|ando|ara)|(?:ainda|tambem|voce) lev(?:a|am|e)|lev(?:a|am|e|ando) (?:junto|de brinde|tambem)|vem(?: junto)? com|acompanham?|receb(?:e|a|er))\b/g;
const LEVE = /\b(?:lev(?:a|e|am|ar|ando)|receb(?:e|a)|inclui|traz|rola|rolam|vem|vai|vao|tem|sai|saem|mando|mandamos)\b/g;
const ARTIGO = /^\s*(?:e\s+)?(?:mais\s+)?(?:um|uma|uns|umas|dois|duas|tres|quatro|\d+|seus?|suas?|os?|as?)\s+/;
// palavras que nunca fazem parte do nome de um brinde (a transcrição às vezes não põe os pontos)
const FRASE = /\b(foi|sao|era|exige|impoe|vive|garant\w*|que|quem|porque|quando|feit[oa]s?|voce|voces|nao|corre|promocao|acaba|clique|clica|apenas|preco|primeir[oa]s?|minut[oa]s?|segund[oa]s?|sempre|todo|todos|toda|dia|homem|homens|mulher\w*)\b/;

function limparItem(txt, orig) { // corta o texto original (com acentos) nos mesmos limites do texto normalizado
  let a = 0, b = txt.length;
  const t = () => txt.slice(a, b);
  for (let g = 0; g < 8; g++) { const ini = t().search(/\S/); if (ini > 0) a += ini; const m = COMECO.exec(t()); if (!m) break; a += m[0].length; }
  b = a + t().replace(/[\s.,!?;:…]+$/, '').length;
  for (let g = 0; g < 4; g++) { const m = FIM.exec(t()); if (!m) break; b = a + m.index; }
  { const m = /\s+(?:com|para|pra|que|em|no|na|nos|nas|por|feit[oa]s?|personalizad[oa]s?)\s/.exec(t() + ' '); if (m && m.index > 0) b = a + m.index; }
  return orig.slice(a, b).trim();
}
function itensDaLista(txt, orig) {
  const out = []; const re = /\s*[,;+&/]\s*(?:e\s+)?|\s+e\s+(?:mais\s+|ainda\s+)?|\s+mais\s+/g; let a = 0, m; const partes = [];
  while ((m = re.exec(txt))) { partes.push([a, m.index]); a = m.index + m[0].length; } partes.push([a, txt.length]);
  for (const [i, j] of partes) {
    let t = txt.slice(i, j), o = orig.slice(i, j);
    // a transcrição às vezes engole a vírgula ("cinto de couro camisa e relógio"): divide em cada nome conhecido
    const pos = [...t.matchAll(/[a-z0-9-]+/g)].filter(x => ehNome(x[0]) && !/\b(?:de|do|da|para|pra|com)\s+$/.test(t.slice(0, x.index))).map(x => x.index);
    const cortes = pos.length > 1 ? [0, ...pos.slice(1), t.length] : [0, t.length];
    for (let q = 0; q < cortes.length - 1; q++) {
      const cru = t.slice(cortes[q], cortes[q + 1]), nome = limparItem(cru, o.slice(cortes[q], cortes[q + 1])), n = sa(nome), ps = n.split(/\s+/).filter(Boolean);
      if (!nome || FRASE.test(n) || ps.length > 5 || n.length < 3 || LIXO.test(n) || PRODUTO_RE.test(n) || COR_SO.test(n) || !/[a-z]{3}/.test(n)) { out.push(null); continue; }
      out.push({ nome: nome.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), conhecido: ps.some(ehNome), artigo: ARTIGO.test(cru), varios: /^\s*(?:\d+|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze)\s/.test(cru) });
    }
  }
  return out;
}
// os brindes citados na narração, na ordem da fala (sem repetir). Só frases que falam de brinde contam.
export function brindesDaFala(texto) {
  const T = String(texto || '').normalize('NFC').replace(/\s+/g, ' '); const out = [], vistos = new Set();
  for (const m of T.matchAll(/[^.!?;…\n]+/g)) {
    const orig = m[0], f = [...orig].map(c => sa(c)[0] || ' ').join(''); // mesmo comprimento, sem acento
    if (f.length !== orig.length) continue;
    const marca = MARCA.exec(f); const verbos = [...f.matchAll(VERBO)];
    if (!marca && !verbos.length) continue;
    let a = 0, b = f.length;
    const v = verbos[verbos.length - 1];
    if (marca) {
      const antes = f.slice(0, marca.index), lv = [...antes.matchAll(LEVE), ...antes.matchAll(VERBO)].filter(x => /[a-z]{3}/.test(antes.slice(x.index + x[0].length))).sort((x, y) => x.index - y.index).pop();
      const temAntes = antes.replace(/\b(?:e|ainda|voce|mais|tambem|de|como|os|as|o|a|seus?|suas?|ganh\w+|lev\w+|comprando|hoje|agora|so)\b|[\s,:]+/g, '').length >= 3;
      if (temAntes) { a = lv ? lv.index + lv[0].length : 0; b = marca.index; }
      else { a = marca.index + marca[0].length; const v2 = verbos.find(x => x.index >= a - 1); if (v2) a = v2.index + v2[0].length; const dp = f.slice(a).search(/:/); if (dp >= 0 && dp < 14) a += dp + 1; }
    } else a = v.index + v[0].length;
    // antes de "de brinde" a lista é lida de trás para a frente, e depois de "você ganha", da frente para trás: para no
    // primeiro pedaço que não é nome de coisa. O que não está na lista de brindes comuns só entra com artigo ("um pano
    // de limpeza") ou logo depois de "leva/ganha"; sem dizer "brinde", só o que costuma ser brinde
    const todos = itensDaLista(f.slice(a, b), orig.slice(a, b)), antesDaMarca = !!marca && b === marca.index, its = [];
    const serve = (it, i) => it && (marca || !it.varios) && (it.conhecido || (!!marca && (it.artigo || (i === 0 && a > 0))));
    if (antesDaMarca) { for (let i = todos.length - 1; i >= 0; i--) { if (!serve(todos[i], i)) break; its.unshift(todos[i]); } }
    else for (let i = 0; i < todos.length; i++) { if (!todos[i]) continue; if (!serve(todos[i], i)) break; its.push(todos[i]); }
    for (const it of its) { const k = sa(it.nome); if (vistos.has(k)) continue; vistos.add(k); out.push({ nome: it.nome }); }
  }
  return out.slice(0, 8);
}

const CTX = /\b(brindes?|presentes?|presentinhos?|gratis|bonus|ganha|ganhe|ganham|ganhar|ganhando|leva|levam|leve|recebe|receba|acompanha|acompanham|mimos?)\b/;
const MIUDA = /^(um|uma|uns|umas|o|a|os|as|seu|sua|dois|duas|tres|esse|essa|mais|ainda|tambem|lindo|linda|de|com)$/;
const JUNTA = /^(e|mais)$/;
const PONTO = /[,.!?;:…]["”')\]]*$/;
// W: [{ w, s, e }] · itens: [{ id, re }] → [{ id, a, b, t0, t1 }] (palavras [a, b), a tela do brinde). [] se a fala não cita
export function janelasDosBrindes(W, itens, fimAudio = null) {
  if (!W.length || !itens.length) return [];
  const id = W.map(x => { const p = sa(x.w); let best = null; for (const it of itens) { const m = it.re && it.re.exec(p); if (m && (!best || m.index < best.i)) best = { id: it.id, i: m.index }; } return best ? best.id : null; });
  // dois brindes com o mesmo substantivo ("cinto de couro" e "cinto de lona"): o que casa mais palavras, na ordem
  const chave = it => sa(it.nome || '').split(/[^a-z0-9]+/).filter(w => w.length > 3);
  for (let i = 0; i < W.length; i++) if (id[i]) {
    const iguais = itens.filter(it => it.re && it.re.test(sa(W[i].w))); if (iguais.length < 2) continue;
    const perto = sa(W.slice(i, i + 4).map(x => x.w).join(' ')); let bs = -1;
    for (const it of iguais) { const n = chave(it).filter(w => perto.includes(w)).length; if (n > bs) { bs = n; id[i] = it.id; } }
  }
  const frase = []; { let f = 0; W.forEach((x, i) => { frase[i] = f; if (/[.!?…]["”')\]]*$/.test(x.w)) f++; }); }
  const m = []; W.forEach((x, i) => { if (!id[i]) return; const u = m[m.length - 1]; if (u && u.id === id[i] && i - u.i <= 4 && frase[u.i] === frase[i] && !PONTO.test(W[i - 1].w)) return; m.push({ i, id: id[i] }); });
  if (!m.length) return [];
  // só as menções numa frase que fala de brinde ("…de brinde", "você ganha…"); se nenhuma frase fala, valem todas.
  // A frase vizinha também conta ("Cinto, camisa e relógio. Tudo isso de brinde!")
  const txtF = []; W.forEach((x, i) => { txtF[frase[i]] = (txtF[frase[i]] || '') + ' ' + sa(x.w).replace(/[^a-z0-9 ]/g, ' '); });
  const semFrete = t => (t || '').replace(/\b(frete|entrega)\s+gratis\b/g, ' ');
  const forte = f => CTX.test(semFrete(txtF[f]));
  const viz = f => { const t = semFrete(txtF[f + 1]).trim(); return /^(e )?(tudo|isso tudo|esses|estes|de brinde|gratis|como brinde)\b/.test(t) && /\b(brindes?|gratis|presentes?)\b/.test(t); };
  const diretas = m.filter(x => forte(frase[x.i])), idsD = new Set(diretas.map(x => x.id));
  const comCtx = m.filter(x => diretas.includes(x) || (!idsD.has(x.id) && viz(frase[x.i]))), idsCtx = new Set(comCtx.map(x => x.id));
  const uso = comCtx.length ? m.filter(x => comCtx.includes(x) || (!idsCtx.has(x.id) && comCtx.some(c => Math.abs(frase[c.i] - frase[x.i]) <= 1))) : m;
  const out = [];
  const depois = i => { let j = i; while (j < W.length && !PONTO.test(W[j].w)) { if (j > i && W[j].s - W[j - 1].e > 0.45) return j; if (j - i > 12) return j; j++; } return Math.min(W.length, j + 1); }; // a palavra depois da vírgula/ponto
  // onde a janela do brinde da menção q começa: na palavra dele; no meio da lista, logo depois da vírgula/do "e"
  const comeco = (q) => {
    const i = uso[q].i; let a = i;
    while (a > 0 && i - a < 2 && MIUDA.test(pal(W[a - 1].w)) && !PONTO.test(W[a - 1].w)) a--;
    const sep = a > 0 && (PONTO.test(W[a - 1].w) || JUNTA.test(pal(W[a - 1].w)));
    return q > 0 && sep && uso[q - 1].i < a && frase[uso[q - 1].i] === frase[i] ? a : i;
  };
  for (let q = 0; q < uso.length; q++) {
    const a = comeco(q); let b = depois(uso[q].i);
    if (q + 1 < uso.length) {
      const c = comeco(q + 1);
      // até a vírgula ou o "e"; se dali até o próximo brinde sobra quase nada (só o "e", o "um"), vai até ele
      if (b >= c) b = c; else if (c - b <= 3 && frase[uso[q + 1].i] === frase[uso[q].i] && W[c].s - W[b].s < 0.6) b = c;
      if (b <= a) b = Math.min(c, a + 1);
    }
    if (b <= a) continue;
    out.push({ id: uso[q].id, a, b, t0: W[a].s, t1: b < W.length ? W[b].s : Math.max(fimAudio || 0, W[W.length - 1].e) });
  }
  // o último da frase: se depois da pontuação só sobra "de brinde"/"pra você", continua com ele
  for (let q = 0; q < out.length; q++) {
    const J = out[q], prox = out[q + 1]; const lim = prox ? prox.a : W.length; let k = J.b;
    if (k < lim && /,["”')\]]*$/.test(W[k - 1].w)) { let f = k; while (f < lim && frase[f] === frase[J.a]) f++; const resto = W.slice(k, f).map(x => pal(x.w)).join(' '); if (f > k && f - k <= 5 && /^(tudo |tudo isso |isso tudo )?(de (brinde|presente|graca)|gratis|como brinde)\b/.test(resto) && !(prox && prox.a < f)) { J.b = f; J.t1 = f < W.length ? W[f].s : Math.max(fimAudio || 0, W[W.length - 1].e); } }
  }
  return out;
}
