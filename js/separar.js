// v103: cola tudo de uma vez e cada roteiro vai para o seu lugar.
// Entende: ROTEIRO 1 / Roteiro 01 - Oferta / Copy #2: / Versão B / 3º roteiro / C4 / **Script 5** / 1. / 2) / (3) / 4️⃣ /
// linhas de ---, ===, ***, ••• / linhas em branco / um roteiro por linha / planilha, CSV e tabela / JSON / e até tudo
// emendado num parágrafo só (separa no "Clique em Saiba Mais"). O texto de cada roteiro não muda: só saem o título e os rótulos.
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20 };
const ORD = { primeiro: 1, primeira: 1, segundo: 2, segunda: 2, terceiro: 3, terceira: 3, quarto: 4, quarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, setimo: 7, setima: 7, oitavo: 8, oitava: 8, nono: 9, nona: 9, decimo: 10, decima: 10 };
const FAM = { roteiro: 'roteiro', roteiros: 'roteiro', rot: 'roteiro', script: 'roteiro', copy: 'copy', copie: 'copy', criativo: 'criativo', anuncio: 'anuncio', ad: 'anuncio', ads: 'anuncio', narracao: 'narracao', locucao: 'narracao', versao: 'versao', variacao: 'versao', variante: 'versao', opcao: 'opcao', alternativa: 'opcao', texto: 'texto', audio: 'audio', video: 'video', reels: 'video', reel: 'video', story: 'video', peca: 'peca', modelo: 'modelo', ideia: 'ideia', angulo: 'angulo', abordagem: 'angulo', conceito: 'angulo', gancho: 'gancho', hook: 'gancho', c: 'letra', r: 'letra', v: 'letra' };
const sa = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nPal = (s) => (String(s).match(/[\p{L}\p{N}%$]+/gu) || []).length;
const CTA = /\b(clique|clica|(?:toque|toca|aperte|aperta) (?:em saiba|em compr|em \S*mais|n[oa] (?:bot|link|tela)|aqui|abaixo|agora)|arrast[ae] (?:pra|para) cima|acesse (?:o|a|agora|já)|saiba mais|link (?:na|da|do|abaixo|aqui)|cham[ae] no (?:direct|whats|zap|pv))\b/i;
const romano = (s) => { if (!/^(x{0,3})(ix|iv|v?i{0,3})$/i.test(s) || !s) return 0; const v = { i: 1, v: 5, x: 10 }; let t = 0; const w = s.toLowerCase(); for (let i = 0; i < w.length; i++) t += v[w[i]] < (v[w[i + 1]] || 0) ? -v[w[i]] : v[w[i]]; return t; };
const valor = (s) => { const w = sa(s || ''); return /^\d+$/.test(w) ? +w : NUM[w] || romano(w) || (/^[a-z]$/.test(w) ? w.charCodeAt(0) - 96 : 0); };

// tira enfeite do começo e do fim da linha (#, *, _, >, emoji, tracinho, colchete)
const ENF = /^[\s#>*_~`"“”'|•●▪►▶➡→★☆✅🔥🎬🎥📢📝🎯✨💬🎙🎤📌🟢🔵🟡🔴⭐️‍\-–—=\[(<{]+/u, ENFF = /[\s#*_~`"“”'|•●★☆✨🔥\-–—=\])>}:️‍]+$/u;
const limpa = (l) => l.replace(ENF, '').replace(ENFF, '');

// "ROTEIRO 1", "Roteiro nº 2 – Oferta", "3º roteiro: Mulher…", "Versão B" → { fam, n, resto }
function lerTitulo(linha) {
  const cru = linha.trim(); if (!cru || cru.length > 4000) return null;
  const l = cru.replace(ENF, ''), pal = l.match(/^([\p{L}]+)/u); let m;
  if ((m = l.match(/^(\d{1,3})\s*(?:[ºª°]|o\b|a\b)?\s*[-.)]?\s*([\p{L}]+)\s*(.*)$/su)) && /[ºª°]|^\d+\s*(o|a)\b/i.test(l.slice(0, 6)) && FAM[sa(m[2])] && sa(m[2]).length > 1) return fecha(FAM[sa(m[2])], +m[1], m[3], cru);
  if (pal && ORD[sa(pal[1])] && (m = l.match(/^[\p{L}]+\s+([\p{L}]+)\s*(.*)$/su)) && FAM[sa(m[1])] && sa(m[1]).length > 1) return fecha(FAM[sa(m[1])], ORD[sa(pal[1])], m[2], cru);
  if ((m = l.match(/^[crv]\s?-?(\d{1,3})\b(?![\d%])\s*(.*)$/isu))) return fecha('letra', +m[1], m[2], cru); // C1, R2, V3
  if (!pal || !FAM[sa(pal[1])]) return null;
  const fam = FAM[sa(pal[1])], solta = l.slice(pal[1].length); if (fam === 'letra' || (solta && /^[\p{L}\p{N}]/u.test(solta) && !/^\d/.test(solta))) return null;
  let r = solta.replace(/^\s*(?:de\s+(?:narra[çc][ãa]o|v[íi]deo|an[úu]ncio|venda[s]?)\s*)?/iu, '');
  r = r.replace(/^\s*(?:n[º°o]?\.?\s*(?=\d)|n[úu]mero\s+|[#\-–—:.(\[]\s*(?=\d))/iu, '').replace(/^\s+/, '');
  if ((m = r.match(/^(\d{1,3})(?![\d%,]|\s*(?:%|por\b|x\b|reais\b))\s*(?:[ºª°])?(.*)$/su))) return fecha(fam, +m[1], m[2], cru);
  if ((m = r.match(/^([\p{L}]+)(.*)$/su)) && valor(m[1]) && (!m[2].trim() || /^\s*[:.)\]\-–—|*_]/.test(m[2]))) return fecha(fam, valor(m[1]), m[2], cru);
  if (!r.trim() || /^\s*[:\-–—|]/.test(solta) || /^[*_\s:]+$/.test(r)) return fecha(fam, 0, solta, cru);
  return null;
}
function fecha(fam, n, resto, cru) { return { fam, n, resto: resto.replace(/^[\s:.)\]}\-–—|*_>"“”/\\]+/u, '').replace(/[\s*_|]+$/u, '').trim(), cru }; }

// ---------- limpeza de cada roteiro ----------
const FORA = /^[\s*_#>\-–—•]*(t[íi]tulo|[âa]ngulo|dura[çc][ãa]o|tempo|produto|p[úu]blico|objetivo|formato|tom(?: de voz)?|obs(?:erva[çc][ãa]o|erva[çc][õo]es)?|nota|legenda do post|hashtags?|palavras|cena|visual|imagem|m[úu]sica|trilha)[\s*_]*:[\s\S]*$/iu;
const ROTULO = /^[\s*_#>\-–—•]*(?:gancho|hook|abertura|corpo|desenvolvimento|benef[íi]cios?|oferta|prova|fechamento|encerramento|cta|chamada(?: para (?:a )?a[çc][ãa]o)?|call to action|narra[çc][ãa]o|narradora?|locu[çc][ãa]o|locutora?|texto|fala|voz|off|v\.?o\.?|roteiro|copy|script)\s*(?:\([^)]{0,30}\)|\d{0,2})?[\s*_]*:[\s*_]*/iu;
const TEMPO = /^[\s*_]*[\[(]?\s*\d{1,2}(?::\d{2})?\s*s?(?:eg(?:undos)?)?\s*(?:-|–|—|a|até|→)\s*\d{1,2}(?::\d{2})?\s*s?(?:eg(?:undos)?)?\s*[\])]?[\s*_:\-–—]*/iu;
const CONVERSA = /^(?:se (?:quiser|preferir)|quer que eu|posso (?:tamb[ée]m|fazer|criar|adaptar|gerar)|caso queira|me avis|espero que|qualquer (?:coisa|ajuste)|gostou|fico [àa] disposi)/iu;
function limparTexto(t, titulo = '') {
  let L = String(t).split('\n').map(l => l.replace(/\s+$/, ''));
  L = L.filter(l => !separador(l) && !(FORA.test(l) && nPal(l) <= 30)).map(l => { let x = l.replace(/^\s*(?:#{1,6}|>+)\s+/, '').replace(/^\s*[-•▪●]\s+/, ''); if (/^[\s*_]*[\[(]?\s*\d{1,2}(?::\d{2})?\s*s?\s*(?:-|–|—|a|até)\s*\d{1,2}(?::\d{2})?\s*s/iu.test(x) || /^[\s*_]*[\[(]\s*\d{1,2}:\d{2}/.test(x)) x = x.replace(TEMPO, ''); return x.replace(ROTULO, ''); });
  while (L.length > 1 && (!L[L.length - 1].trim() || CONVERSA.test(L[L.length - 1].trim()))) L.pop();
  let s = L.join('\n').replace(/\*\*|__/g, '').replace(/(^|\s)[*_]([^*_\n]+)[*_](?=\s|$|[.,!?])/g, '$1$2').replace(/[\u200b\ufeff]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
  s = s.replace(/^```\w*\s*|\s*```$/g, '').trim(); if (/^["“'«][\s\S]*["”'»]$/.test(s) && !/["“”«»]/.test(s.slice(1, -1))) s = s.slice(1, -1).trim();
  return { titulo: titulo.replace(ENFF, '').slice(0, 60), texto: s };
}
const separador = (l) => { const s = l.replace(/\s/g, ''); return s.length >= 1 && !/[\p{L}\p{N}]/u.test(s) && (/^([-–—=*_~#+•.·/\\|<>])\1{2,}$/u.test(s) || /^(?:—|⸻|\/\/|\|\||###|\*|•••|⁂)$/u.test(s) || /^[-–—=*_~#+•·/\\|<>]{4,}$/u.test(s) || /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f]*$/u.test(s)); };

// ---------- as formas de separar ----------
function porTitulo(L) {
  const T = []; L.forEach((l, i) => { const t = lerTitulo(l); if (t) T.push({ ...t, i }); }); if (!T.length) return null;
  // um título de verdade é curto, ou tem o roteiro emendado depois dos dois-pontos; "Texto:" e "Narração:" sem número são rótulos
  const G = {}; for (const t of T) { (G[t.fam] = G[t.fam] || []).push(t); }
  let mel = null; for (const [fam, v] of Object.entries(G)) { const nn = new Set(v.filter(x => x.n).map(x => x.n)).size, p = nn >= 2 ? nn + 1 : nn ? 1 : v.length >= 2 && ['roteiro', 'copy', 'criativo', 'anuncio', 'versao', 'opcao'].includes(fam) ? v.length * 0.5 : 0; if (p > 0 && (!mel || p > mel.p || (p === mel.p && v[0].i < mel.v[0].i))) mel = { fam, v: nn ? v.filter(x => x.n) : v, p }; }
  if (!mel) return null; const v = mel.v, R = [];
  if (mel.p === 1 && nPal(L[v[0].i]) > 12 && !/[:\n]/.test(L[v[0].i].slice(0, 24))) return null; // "Vídeo 1 minuto…" no meio de um texto
  const antes = L.slice(0, v[0].i).join('\n').trim(); if (nPal(antes) >= 25 && !/:\s*$/.test(antes) && CTA.test(antes)) R.push(limparTexto(antes));
  v.forEach((t, k) => { const corpo = L.slice(t.i + 1, k + 1 < v.length ? v[k + 1].i : L.length).join('\n'), curto = nPal(t.resto) <= 12;
    R.push(nPal(limparTexto(corpo).texto) >= 4 && curto && !/[!?.]\s*$/.test(t.resto) ? limparTexto(corpo, t.resto) : limparTexto((t.resto ? t.resto + '\n' : '') + corpo)); });
  return R;
}
// 1.  1)  (1)  1 -  01  #1  1️⃣  Nº 1  A)  a sequência tem de começar no 1 e não pular ("50% de desconto" não é item 50)
function porNumero(L) {
  const re = /^[\s*_#>]*(?:n[º°.]\s*)?[(\[#]?\s*(\d{1,3})\s*[ºª°]?\s*(?:[.)\]:\-–—|](?!\d)|\t)[\s*_.)\-–—:|]*(.*)$/iu, so = /^[\s*_#>(\[]*(?:n[º°.]?\s*)?(\d{1,3})[\s*_)\].:\-–—ºª°]*$/iu, le = /^[\s*_#>(\[]*([a-h])[)\].][\s*_]*(.+)$/iu;
  for (const modo of ['n', 'l']) {
    const T = []; let esp = null; L.forEach((l, i) => { const m = modo === 'n' ? (l.match(so) || l.match(re)) : l.match(le); if (!m) return; const n = modo === 'n' ? +m[1] : sa(m[1]).charCodeAt(0) - 96; if (esp === null ? n === 1 || n === 0 : n === esp) { T.push({ i, resto: (m[2] || '').trim() }); esp = n + 1; } });
    if (T.length < 2) continue;
    const R = T.map((t, k) => { const corpo = L.slice(t.i + 1, k + 1 < T.length ? T[k + 1].i : L.length).join('\n'), tit = nPal(t.resto) <= 8 && nPal(corpo) >= 12 && !/[!?.,]\s*$/.test(t.resto); return tit ? limparTexto(corpo, t.resto) : limparTexto((t.resto ? t.resto + '\n' : '') + corpo); });
    if (roteiros(R, 12)) return R;
  }
  return null;
}
const roteiros = (R, min) => R.length >= 2 && R.every(r => nPal(r.texto) >= Math.min(8, min)) && mediana(R.map(r => nPal(r.texto))) >= min;
const mediana = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const blocos = (L, quebra) => { const R = []; let a = []; const fim = () => { if (a.join('').trim()) R.push(a.join('\n')); a = []; }; let vaz = 0; for (const l of L) { if (!l.trim()) { vaz++; if (vaz === quebra) fim(); else if (vaz < quebra) a.push(l); continue; } vaz = 0; a.push(l); } fim(); return R; };
function porSeparador(L) {
  if (!L.some(separador)) return null; const R = []; let a = []; for (const l of [...L, '---']) { if (separador(l)) { const t = limparTexto(a.join('\n')); if (nPal(t.texto) >= 4 && !(nPal(t.texto) < 25 && (/:$/.test(a.join('\n').trim()) || CONVERSA.test(t.texto)))) R.push(t); a = []; } else a.push(l); }
  return roteiros(R, 12) ? R : null;
}
// títulos de markdown: "## Oferta na frente" + texto embaixo; ou "**Dor do dia a dia**"
function porMarcador(L) {
  for (const re of [/^\s*#{1,6}\s+(.{2,80})$/, /^\s*\*\*([^*]{2,80})\*\*:?\s*$/]) { const T = []; L.forEach((l, i) => { const m = l.match(re); if (m && nPal(m[1]) <= 12) T.push({ i, t: m[1] }); }); if (T.length < 2) continue;
    const R = T.map((t, k) => limparTexto(L.slice(t.i + 1, k + 1 < T.length ? T[k + 1].i : L.length).join('\n'), t.t)).filter(r => nPal(r.texto) >= 4); if (roteiros(R, 18)) return R; }
  return null;
}
// parágrafos: só separa quando cada um é um roteiro inteiro. Um roteiro só, em 3 parágrafos, continua um roteiro só
function porParagrafo(L) {
  for (const q of [3, 2, 1]) { const B = blocos(L, q).filter(b => !(nPal(b) < 25 && /:\s*$/.test(b.trim())) && !CONVERSA.test(b.trim())); if (B.length < 2) continue; const c = B.filter(b => CTA.test(b)).length;
    if (c >= 2 && c >= B.length * 0.7 && roteiros(B.map(b => ({ texto: b })), 15)) return B.map(b => limparTexto(b));
    if (c <= 1 && B.length >= 2 && B.every(b => nPal(b) >= 45)) return B.map(b => limparTexto(b));
    if (c >= 2) { const R = []; let a = []; for (const b of B) { a.push(b); if (CTA.test(b)) { R.push(a.join('\n')); a = []; } } if (a.length) { if (nPal(a.join(' ')) >= 25) R.push(a.join('\n')); else R[R.length - 1] += '\n' + a.join('\n'); } const X = R.map(b => limparTexto(b)); if (roteiros(X, 20)) return X; } }
  return null;
}
function porLinha(L) { const V = L.filter(l => l.trim()); if (V.length < 2) return null; const c = V.filter(l => CTA.test(l)).length, P = V.map(nPal); if ((c >= V.length * 0.7 && mediana(P) >= 15) || (P.every(n => n >= 45))) return V.map(l => limparTexto(l)); return null; }
// tudo emendado: "… ROTEIRO 2 Mulher, …" no meio da linha, ou um roteiro acabando em cada "Clique em Saiba Mais…"
function porEmenda(t) {
  const s = t.replace(/\s+/g, ' ').trim(), re = /(?:^|\s)((?:roteiro|script|copy|criativo|vers[ãa]o|varia[çc][ãa]o|op[çc][ãa]o|an[úu]ncio)\s*(?:n[º°.]?\s*)?#?(\d{1,3}))(?=\s*[:.)\-–—|]|\s)/giu, T = []; let m, esp = 1; while ((m = re.exec(s))) if (+m[2] === esp) { T.push({ i: m.index, f: re.lastIndex }); esp++; }
  if (T.length >= 2) { const R = T.map((x, k) => limparTexto(s.slice(x.f, k + 1 < T.length ? T[k + 1].i : s.length).replace(/^[\s:.)\-–—|]+/, ''))); if (roteiros(R, 12)) return R; }
  const F = s.match(/[^.!?…]+(?:[.!?…]+["”']?|$)/g) || [], R = []; let a = '', cta = 0;
  for (const f of F) { if (cta && !(nPal(f) <= 7 && !/\?/.test(f) && f !== f.toUpperCase() && !/^\s*(mulher|amiga|gente|olha|fala|ei)\b/i.test(f))) { R.push(a); a = ''; cta = 0; } a += f; if (CTA.test(f) && nPal(a) >= 18) cta = 1; } if (a.trim()) { if (nPal(a) < 15 && R.length) R[R.length - 1] += a; else R.push(a); }
  const X = R.map(r => limparTexto(r)); return X.length >= 2 && R.slice(0, -1).every(r => CTA.test(r)) && X.every(r => nPal(r.texto) >= 12) && roteiros(X, 25) ? X : null;
}
// planilha colada (tabulação), CSV, tabela de markdown e JSON
function csv(t, sep) { const R = []; let l = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"' && !c.trim()) { q = true; c = ''; } else if (ch === sep) { l.push(c); c = ''; } else if (ch === '\n') { l.push(c); R.push(l); l = []; c = ''; } else c += ch; } l.push(c); R.push(l); return q ? null : R; }
function porTabela(t) {
  const j = t.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '');
  if (/^[\[{]/.test(j)) { try { const o = JSON.parse(j), v = []; const anda = (x, tit) => { if (typeof x === 'string') { if (nPal(x) >= 6) v.push(limparTexto(x, tit || '')); } else if (Array.isArray(x)) x.forEach(y => anda(y, '')); else if (x && typeof x === 'object') { const ks = Object.keys(x), k = ks.find(y => /^(texto|roteiro|script|copy|narra|text|content|fala)/i.test(y) && typeof x[y] === 'string'); if (k) v.push(limparTexto(x[k], String(x.titulo || x.angulo || x.nome || x.title || ''))); else ks.forEach(y => anda(x[y], y)); } }; anda(o); if (v.length) return v; } catch { /* não é JSON */ } }
  const tenta = (R, min = 1) => { if (!R) return null; R = R.filter(l => l.some(c => c.trim())); if (R.length < 1) return null; const nc = Math.max(...R.map(l => l.length)); if (nc < min) return null; let mel = -1, mp = 0; for (let c = 0; c < nc; c++) { const p = mediana(R.map(l => nPal(l[c] || ''))); if (p > mp) { mp = p; mel = c; } } if (mel < 0 || mp < 15) return null; const V = R.filter(l => nPal(l[mel] || '') >= 8).map(l => limparTexto(l[mel], l.filter((c, i) => i !== mel && nPal(c) > 0 && nPal(c) <= 8 && !/^\s*\d+\s*$/.test(c))[0] || '')); return V.length >= 2 && V.length >= R.length - 1 ? V : null; };
  if (/^\s*\|.+\|\s*$/m.test(t)) { const v = tenta(t.split('\n').filter(l => /^\s*\|/.test(l) && !/^[\s|:\-]+$/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split('|'))); if (v) return v; }
  if (t.includes('\t')) { const v = tenta(csv(t, '\t')); if (v) return v; }
  if (/^\s*"[\s\S]+"\s*$/.test(t) || /^[^\n]{0,60}[;,]\s*"/m.test(t) || /^(?:n[º°]?|id|roteiro|texto|t[íi]tulo)[;,]/i.test(t.trim())) for (const s of [';', ',']) { const v = tenta(csv(t, s), 2); if (v) return v; }
  if (/^\s*"[^"]{40,}"\s*\n\s*"/.test(t)) { const v = tenta(csv(t, '\t')); if (v) return v; }
  return null;
}

export const COMO = { titulo: 'pelos títulos', numero: 'pela numeração', separador: 'pelas linhas de divisão', marcador: 'pelos títulos', paragrafo: 'pelas linhas em branco', linha: 'um por linha', emenda: 'pelo fim de cada um', tabela: 'pela tabela', um: '' };
// → { lista: [{ titulo, texto }], como, repetidos }
export function separarRoteiros(bruto) {
  let t = String(bruto ?? '').replace(/\r\n?|\u2028|\u2029|\u000b|\u000c/g, '\n').replace(/[\u200b\ufeff]/g, '')
    .replace(/^([\s*_#>]*)((?:\d\ufe0f?\u20e3)+|\u{1f51f})/gmu, (_, a, b) => `${a}${b === '\u{1f51f}' ? 10 : b.replace(/\D/g, '')}. `); // 1️⃣ 2️⃣ 🔟
  if (!t.trim()) return { lista: [], como: 'um', repetidos: 0 };
  // "Aqui estão os 16 roteiros:" não é fala
  { const i = t.search(/\S/), l = t.slice(i).split('\n')[0].trim(); if (/:[\s*_]*$/.test(l) && nPal(l) <= 22 && /roteiro|cop(?:y|ies)|script|vers[õo]es|op[çc][õo]es|an[úu]ncio|criativo|texto|narra|ideia/i.test(l) && !lerTitulo(l) && nPal(t) > nPal(l) + 15) t = t.slice(i + l.length); }
  const L = t.split('\n'), jeitos = [['tabela', () => porTabela(t)], ['titulo', () => porTitulo(L)], ['numero', () => porNumero(L)], ['separador', () => porSeparador(L)], ['marcador', () => porMarcador(L)], ['paragrafo', () => porParagrafo(L)], ['linha', () => porLinha(L)], ['emenda', () => porEmenda(t)]];
  let R = null, como = 'um'; for (const [k, f] of jeitos) { const r = f(); if (!r) continue; const v = r.filter(x => nPal(x.texto) >= 3); if (v.length >= 2) { R = v; como = k; break; } if (v.length === 1 && !R && k === 'titulo') { R = v; como = k; const e = porEmenda(t); if (e) { R = e; como = 'emenda'; } break; } }
  if (!R) { const u = limparTexto(t); return { lista: u.texto ? [u] : [], como: 'um', repetidos: 0 }; }
  const ja = new Set(), lista = R.filter(x => { const c = sa(x.texto).replace(/[^a-z0-9]/g, ''); if (ja.has(c)) return false; ja.add(c); return true; });
  return { lista, como, repetidos: R.length - lista.length };
}

// ---------- arquivos: TXT, MD, CSV, JSON, RTF e Word (.docx) ----------
export const ARQ_ROT = /\.(txt|md|markdown|csv|tsv|json|rtf|docx|text)$/i;
export async function lerArquivoDeRoteiro(f) {
  const u = new Uint8Array(await f.arrayBuffer());
  if (/\.docx$/i.test(f.name) || (u[0] === 0x50 && u[1] === 0x4b)) return textoDoDocx(u);
  let s; if (u[0] === 0xff && u[1] === 0xfe) s = new TextDecoder('utf-16le').decode(u); else if (u[0] === 0xfe && u[1] === 0xff) s = new TextDecoder('utf-16be').decode(u); else { s = new TextDecoder('utf-8').decode(u); if (s.includes('\ufffd')) s = new TextDecoder('windows-1252').decode(u); }
  return /^\s*\{\\rtf/.test(s) ? textoDoRtf(s) : s;
}
function textoDoRtf(s) { // lê o RTF grupo a grupo; tabelas de fonte, cor e estilo não são texto
  const FORA_G = /^(?:fonttbl|colortbl|stylesheet|info|pict|header\w*|footer\w*|listtable|listoverridetable|generator|themedata|datastore|xmlnstbl|rsidtbl|pgdsctbl)$/, w = new TextDecoder('windows-1252'); let o = '', pula = 0; const pilha = [];
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (c === '{') { pilha.push(pula); if (s.startsWith('\\*', i + 1)) pula = 1; continue; } if (c === '}') { pula = pilha.pop() || 0; continue; }
    if (c === '\\') { const m = /^\\(?:'([0-9a-f]{2})|([a-z]+)(-?\d+)? ?|([\s\S]))/i.exec(s.slice(i, i + 40)); if (!m) continue; i += m[0].length - 1; if (m[2] && FORA_G.test(m[2])) pula = 1; if (pula) continue;
      if (m[1]) o += w.decode(new Uint8Array([parseInt(m[1], 16)])); else if (m[2] === 'u') { o += String.fromCharCode((+m[3] + 65536) % 65536); const k = /^(?:\\'[0-9a-f]{2}|[^\\{}])/i.exec(s.slice(i + 1, i + 6)); if (k) i += k[0].length; } else if (m[2] === 'par' || m[2] === 'line' || m[2] === 'row') o += '\n'; else if (m[2] === 'tab' || m[2] === 'cell') o += '\t'; else if (m[4] === '\n' || m[4] === '\r') o += '\n'; else if (m[4] === '~') o += ' '; else if (m[4] && /[\\{}]/.test(m[4])) o += m[4]; continue; }
    if (!pula && c !== '\n' && c !== '\r') o += c; }
  return o;
}
async function textoDoDocx(u) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('não é um arquivo do Word válido');
  let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
  for (let k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
    const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true), nome = new TextDecoder().decode(u.subarray(p + 46, p + 46 + ln));
    if (nome === 'word/document.xml') {
      const i = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true), dado = u.subarray(i, i + tam);
      const xml = met === 0 ? new TextDecoder().decode(dado) : await new Response(new Blob([dado]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return textoDoXml(xml);
    }
    p += 46 + ln + lx + lc;
  }
  throw new Error('não achei texto neste arquivo do Word');
}
export function textoDoXml(xml) { // cada parágrafo vira uma linha; item de lista numerada ganha o número dele de volta
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }, cont = {}, R = [];
  for (const m of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    const p = m[0], num = p.match(/<w:numPr>[\s\S]*?<w:ilvl w:val="(\d+)"[\s\S]*?<w:numId w:val="(\d+)"/), nivel0 = num && num[1] === '0' && num[2] !== '0';
    const t = p.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '').replace(/<(?!w:t[ >]|\/w:t>)[^>]*>/g, '').replace(/<\/?w:t[^>]*>/g, '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (_, x) => x[0] === '#' ? String.fromCodePoint(x[1] === 'x' ? parseInt(x.slice(2), 16) : +x.slice(1)) : ent[x] ?? '');
    if (nivel0 && t.trim()) { cont[num[2]] = (cont[num[2]] || 0) + 1; R.push({ t, n: cont[num[2]] }); } else R.push({ t });
  }
  const itens = R.filter(r => r.n); const soItens = itens.length >= 2 && itens.every(r => nPal(r.t) >= 12); return R.map(r => r.n && soItens ? `${r.n}. ${r.t}` : r.t).join('\n');
}
