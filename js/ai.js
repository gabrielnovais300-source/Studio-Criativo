// Claude dentro do app (capacidade "sample"): olha as miniaturas dos planos e descreve cada um;
// depois monta o plano de takes (grupos de 5 blocos, vídeo + segundos exatos), com justificativa por take.
// Tudo que vem do Claude é validado no código (sem repetição, dentro do trecho limpo, duração certa).
import { TAGS, PROBLEMAS, PARTES, freeWindows, literalScore, exigencia, anguloDoTake, falaVisual, temEscrita, soComEscrita, DE_VESTIR, leiturasConcordam } from './planner.js?v=112';
import { mesmaCena } from './visao.js?v=112';
import { regrasDaMontagem, pedidosDaFala } from './processo.js?v=112';
import { contactSheet, thumbAt, quadroNitido, soltarQuadros, adiantarQuadros } from './video.js?v=112';
import { CATEGORIAS } from './text.js?v=103';
import { lembrar, guardar } from './memoria.js?v=105';
const IA = () => (globalThis.__nomeIA ? globalThis.__nomeIA() : 'O Claude'), ia = () => IA().replace(/^A /, 'a ').replace(/^O /, 'o '), aoIA = () => (IA().startsWith('O ') ? 'ao ' : 'à ') + IA().slice(2), proIA = () => (IA().startsWith('O ') ? 'pro ' : 'para a ') + IA().slice(2);

let _sample;
export async function getSample() {
  if (_sample !== undefined) return _sample;
  try { if (localStorage.getItem('estudio-motor') === 'logica') return (_sample = null); } catch {} // v99: a pessoa escolheu "só a lógica": nenhuma IA
  try { _sample = (window.claude && typeof window.claude.use === 'function') ? await window.claude.use('sample') : null; }
  catch { _sample = null; }
  return _sample;
}
export function resetSample() { _sample = undefined; } // a IA disponível mudou (ex.: a pessoa ligou a IA local)
export async function imageLimits() {
  const s = await getSample(); if (!s) return null;
  try { const l = await s.limits(); return l.images || null; } catch { return null; }
}

export function errorText(e) {
  const c = e && e.code;
  return ({
    not_granted: 'Você não liberou o uso do Claude neste app.',
    sampling_disabled: 'O Claude não está disponível nesta conta.',
    rate_limited: e && e.reason === 'usage_limit' ? 'Seu limite de uso do Claude acabou por agora.' : 'Muitos pedidos seguidos — espere um pouco e tente de novo.',
    images_unavailable: 'Este app não pode mandar imagens pro Claude aqui.',
    image_rejected: 'Uma das imagens foi recusada.',
    invalid_json: 'A resposta do Claude veio fora do formato. Tente de novo.',
    prompt_too_large: 'Material grande demais para um pedido só.',
    session_expired: 'Sua sessão expirou: entre de novo no Claude.',
    cancelled: 'Cancelado.',
    refused: 'O Claude recusou este pedido.',
    sem_creditos: `A conta da API do Claude${e && e.org && e.org.nome ? ` («${e.org.nome}»)` : ''} está sem créditos.`,
  })[c] || ('Falha ao falar com ' + ia() + (e && e.message ? ': ' + e.message : '.'));
}

// ---------- 1) descrever os planos ----------
// caixa da peça devolvida pelo Claude: 4 frações [x0, y0, x1, y1] com área razoável, senão null
function caixaValida(c) {
  if (!Array.isArray(c) || c.length !== 4) return null;
  const v = c.map(Number); if (v.some(x => !isFinite(x))) return null;
  let [x0, y0, x1, y1] = v.map(x => Math.max(0, Math.min(1, x)));
  if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0];
  if (x1 - x0 < 0.08 || y1 - y0 < 0.08) return null;
  return [x0, y0, x1, y1].map(x => +x.toFixed(3));
}
// v98: a análise com a IA do computador (Ollama). O tempo dela é quase todo o de ESCREVER a resposta, então:
// 1) cada take vira uma linha curta (descrição | etiquetas | partes | quantidade | cores | pessoa | objetos), no lugar
//    de um bloco com 12 campos por extenso; 2) as instruções vão no começo fixo do pedido, que o Ollama lê uma vez só;
// 3) takes praticamente iguais (mesmo quadro e mesma cor) recebem a descrição do primeiro; 4) take já analisado antes,
//    com o mesmo produto e o mesmo modelo, vem da memória do computador (js/memoria.js).
const SO_DESCREVER = (produto, publico, pede) => ` Neste trabalho você descreve trechos de vídeos crus para um editor de anúncios de ${produto || 'um produto'} (para ${publico === 'H' ? 'homens' : 'mulheres'}). A imagem é uma folha com células numeradas em amarelo; cada célula tem 2 quadros do mesmo trecho (início e meio). Para CADA número escreva uma linha com 7 campos separados por | nesta ordem:
descrição | etiquetas | partes | quantidade | cores | pessoa | objetos
descrição = até 10 palavras, só o que se vê: que parte do produto aparece e o que a mão ou a pessoa faz (close no cós com as mãos puxando, mão amassando o tecido, vestida de costas andando, vapor saindo do tecido, várias peças penduradas).
etiquetas = 1 a 3 destas: ${DE_VESTIR() ? 'corpo_inteiro, meio_corpo' : 'corpo_inteiro (o produto inteiro na tela, no lugar onde é usado), meio_corpo (boa parte do produto)'}, close_tecido (tecido bem de perto), mao_no_tecido, esticando (mãos puxando), amassando (torcendo ou dobrando), cintura_cos, costas, lateral, detalhe (parte bem de perto), andando, movimento, kit_varias (2 ou mais peças juntas), dobrado_pilha, segurando_peca (peça na mão, fora do corpo), cabide, brinde, calcado, externo, forro.
partes = as que estão em destaque, destas: ${Object.keys(PARTES).join(', ')}; ou -
quantidade = quantas unidades do produto aparecem juntas (calçado conta em pares); 0 se só aparece um brinde.
cores = cor do produto (até 3).
pessoa = mulher, homem ou nenhum.
objetos = brinde ou acessório em destaque que não é o produto (relógio, óculos, boné…); ou -
Ignore legendas e letreiros escritos no vídeo.${regrasDaMontagem(produto)}${pede && pede.length ? `
A fala deste anúncio cita: ${pede.join('; ')}. Se o trecho mostra uma dessas coisas, diga isso na descrição com a mesma palavra; se não mostra, não invente.` : ''}`;
export function lerLinhaTake(x) { // uma linha da resposta → campos do take (null = não deu para ler)
  if (Array.isArray(x)) x = x.join(' | '); if (x && typeof x === 'object') x = Object.values(x).join(' | ');
  const c = String(x || '').split('|').map(t => t.trim()); if (c.length < 4 || !c[0]) return null;
  const nada = (t) => !t || /^(-|—|nenhum[ao]?|n\/?a|0)$/i.test(t), lista = (t) => (nada(t) ? [] : t.toLowerCase().split(/[,;/]|\se\s/).map(q => q.trim()).filter(q => q && !nada(q)));
  const chave = (q) => q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
  const tags = [...new Set(lista(c[1]).map(chave).filter(t => TAGS[t]))], lidas = [...new Set([...lista(c[2]), ...lista(c[1])].map(chave).filter(p => PARTES[p]))];
  // às vezes o modelo despeja a lista inteira de partes: aí só valem as que a própria descrição confirma
  const d = chave(c[0]), partes = lidas.length > 3 ? lidas.filter(p => (p === 'cos' ? /(^|_)(cos|cintura|elastico)/ : new RegExp('(^|_)' + p.slice(0, 5))).test(d)) : lidas;
  const q = parseInt(c[3], 10), cores = lista(c[4]).map(q => q.slice(0, 20)).slice(0, 5), objetos = lista(c[6]).map(o => o.slice(0, 40)).slice(0, 6), pes = chave(c[5] || '');
  return { desc: c[0].slice(0, 140), tags, partes, qtd: Number.isFinite(q) ? Math.max(0, Math.min(20, q)) : 1, cores, cor: cores[0] || '', objetos, genero: /^mulher/.test(pes) ? 'mulher' : /^homem/.test(pes) ? 'homem' : 'nenhum', quadro: 0 };
}
const distHash = (a, b) => { if (!a || !b || a.length !== b.length) return 999; let d = 0; for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } } return d; };
const corMeio = (s) => { const c = (s.corAm || []).filter(Boolean); return c.length ? c[c.length >> 1] : null; };
// mesmo enquadramento (até 8 de 96 pontos diferentes) e mesma cor: nas referências, 37 de 37 cópias eram a mesma cena
const mesmoTake = (a, b) => { if (distHash(a.hash, b.hash) > 8) return false; const x = corMeio(a), y = corMeio(b); return !!x && !!y && x.every((v, i) => Math.abs(v - y[i]) <= 25); };
async function descreverLocal(sample, all, { publico, produto, onStep, signal, novo, foco = null, falas = [] }) {
  const results = {}, erros = [], tempos = s => [s.start + Math.min(0.15, (s.end - s.start) / 4), (s.start + s.end) / 2];
  let modelo = ''; try { modelo = await window.__estudioWeb.iaLocal.modelo(); } catch {}
  const chave = (s) => ['v104', modelo || 'navegador', publico, String(produto || '').toLowerCase().trim(), s.v.name, s.v.file ? s.v.file.size : 0, s.start.toFixed(2), s.end.toFixed(2)].join('|');
  const ja = novo ? new Map() : await lembrar(all.map(chave)); let daMemoria = 0;
  for (const s of all) { const r = ja.get(chave(s)); if (r) { results[s.id] = structuredClone(r); daMemoria++; } }
  // um take de cada grupo de iguais vai para a IA; os outros recebem a descrição dele
  const olhar = [], iguais = new Map();
  // v104: com a leitura rápida pronta, a IA descreve só os takes que disputam lugar no vídeo (foco); os outros ficam com a leitura rápida
  const sistema = SO_DESCREVER(produto, publico, pedidosDaFala(falas)), alvo = foco ? all.filter(s => foco.has(s.id)) : all, igual = (o, s) => mesmoTake(o, s) || mesmaCena(o, s);
  for (const s of alvo) { if (results[s.id]) continue; const m = all.find(o => o !== s && results[o.id] && igual(o, s)) || olhar.find(o => igual(o, s)); if (!m) olhar.push(s); else if (results[m.id]) results[s.id] = structuredClone(results[m.id]); else iguais.set(s, m); }
  const poupados = daMemoria ? ` ${daMemoria} já estavam na memória.` : '', t0 = performance.now(); let feitos = 0;
  onStep(olhar.length ? `${IA()} vai conferir de perto ${olhar.length} de ${all.length} takes${foco ? ' (os que disputam lugar no vídeo)' : ''}.${poupados}` : `Os ${alvo.length} takes já estavam na memória: não precisei analisar de novo.`);
  const rodada = async (lista, porFolha) => {
    adiantarQuadros(lista.flatMap(s => tempos(s).map(t => [s.v, t])));
    for (let i = 0, n = 0; i < lista.length; i += n) {
      if (signal && signal.aborted) throw { code: 'cancelled' };
      n = lista.length - i === porFolha + 1 ? porFolha + 1 : porFolha; // não deixa um take sozinho na última folha (ele sai pior)
      const g = lista.slice(i, i + n), ns = g.map((_, j) => String(j + 1));
      const cells = await Promise.all(g.map(async (s, j) => ({ id: ns[j], frames: (await Promise.all(tempos(s).map(t => quadroNitido(s.v, t)))).filter(Boolean) })));
      const img = await contactSheet(cells, { cols: Math.min(4, g.length), fw: 144, fh: 256 }); let ans = null;
      try { ans = await sample.json(`Descreva as células ${ns.join(', ')}. Responda só com JSON neste formato: {"1":"descrição | etiquetas | partes | quantidade | cores | pessoa | objetos"${ns.length > 1 ? ',"2":"…"' : ''}}`, { images: [img], modelTier: 'default', signal, sistema, maxTokens: 60 + 90 * g.length }); }
      catch (e) { if ((signal && signal.aborted) || ['not_granted', 'sampling_disabled', 'session_expired', 'images_unavailable'].includes(e && e.code)) throw e; erros.push(e); }
      const pares = [];
      g.forEach((s, j) => { const r = ans && lerLinhaTake(Array.isArray(ans) ? ans[j] : ans[ns[j]]); if (r) { results[s.id] = r; pares.push([chave(s), r]); } });
      if (pares.length) guardar(pares); // cada folha já fica guardada: se fechar no meio, continua de onde parou
      feitos += g.length; const falta = Math.max(0, lista.length - feitos), seg = (performance.now() - t0) / 1000 / Math.max(1, feitos) * falta;
      onStep(`${IA()} descreveu ${Math.min(feitos, lista.length)} de ${lista.length} takes${falta ? `, falta${seg < 75 ? ` ~${Math.max(5, Math.round(seg / 5) * 5)} s` : `m ~${Math.round(seg / 60)} min`}` : ''}.${poupados}`);
    }
  };
  try {
    await rodada(olhar, 6);
    const faltam = olhar.filter(s => !results[s.id]); if (faltam.length && faltam.length < olhar.length) { feitos = 0; await rodada(faltam, 3); } // linha que não deu para ler: pede de novo em folha menor
  } finally { soltarQuadros(); }
  if (foco) for (const s of all) if (!results[s.id] && !iguais.has(s)) { const m = all.find(o => o !== s && results[o.id] && igual(o, s)); if (m) iguais.set(s, m); } // a mesma cena em outro vídeo: aproveita a descrição
  const copias = []; for (const [s, m] of iguais) if (results[m.id]) { results[s.id] = structuredClone(results[m.id]); copias.push([chave(s), results[s.id]]); }
  guardar(copias);
  if (!Object.keys(results).length && erros.length) throw erros[erros.length - 1];
  return results;
}
export async function tagShots(videos, { publico = 'M', produto = '', onStep = () => {}, signal, novo = false, foco = null, falas = [] } = {}) {
  const sample = await getSample(); if (!sample) throw { code: 'not_granted' };
  const lim = await imageLimits(); if (!lim) throw { code: 'images_unavailable' };
  const all = videos.flatMap(v => v.shots.map(s => ({ ...s, v })));
  if (lim.local) return await descreverLocal(sample, all, { publico, produto, onStep, signal, novo, foco, falas });
  const perCall = Math.max(1, Math.min(lim.maxCount || 4, 4));
  const results = {}, erros = [];
  const tempos = s => [s.start + Math.min(0.15, (s.end - s.start) / 4), (s.start + s.end) / 2];
  const rodada = async (lista, perSheet, extra) => {
    adiantarQuadros(lista.flatMap(s => tempos(s).map(t => [s.v, t])));
    const sheets = [];
    for (let i = 0; i < lista.length; i += perSheet) sheets.push(lista.slice(i, i + perSheet));
    for (let c = 0; c < sheets.length; c += perCall) {
      const group = sheets.slice(c, c + perCall);
      onStep(`${extra ? 'Conferindo de novo ' : 'Mostrando '}${group.reduce((n, g) => n + g.length, 0)} planos ${proIA()} (${Math.min(c + perCall, sheets.length)}/${sheets.length} folhas)…`);
      const imgs = [];
      // quadros nítidos do vídeo original (não as miniaturas), 4 trechos por linha, 144×256 cada quadro
      for (const g of group) {
        const cells = await Promise.all(g.map(async s => ({ id: s.id, frames: (await Promise.all(tempos(s).map(t => quadroNitido(s.v, t)))).filter(Boolean) })));
        imgs.push(await contactSheet(cells, { cols: 4, fw: 144, fh: 256 }));
      }
      const ids = group.flat().map(s => s.id);
      const prompt = `Você é editor de criativos de anúncio (Meta Ads) de produtos (roupa, calçado, roupa íntima, acessório ou outro). As imagens são folhas de contato de trechos de vídeos crus do Douyin. Cada célula tem um rótulo amarelo (ID do trecho) e 2 quadros desse trecho (início e meio).
Produto anunciado: ${produto || 'o produto que mais aparece nos vídeos'}. Público do anúncio: ${publico === 'H' ? 'homens' : 'mulheres'}.

Para CADA ID abaixo, descreva o que aparece, olhando só a imagem:
${ids.join(', ')}

Seja literal e preciso: conte as peças do produto que aparecem (calçado: conte os PARES), diga as cores e quais partes do produto estão em destaque.
Na desc, diga QUAL PARTE do produto aparece e O QUE acontece, com as palavras que um vendedor usaria na narração: ex. "close na sola de borracha tratorada da bota", "mão apertando a palmilha macia do tênis", "mãos puxando o elástico do cós da cueca", "bota no pé andando na chuva", "close no visor do relógio aceso". Essa descrição é usada para casar cada take com a fala, então nomeie a parte e o material quando der para ver.
Responda APENAS um array JSON, um objeto por ID, neste formato:
[{"id":"V1-S3","desc":"até 14 palavras, em português, dizendo exatamente o que se vê","tags":["..."],"qtd":1,"cores":["preto","bege"],"partes":["bolso"],"objetos":[],"cor":"cor principal do produto","genero":"mulher|homem|nenhum","problemas":["..."],"nota":1-5,"caixa":[0.18,0.22,0.84,0.71],"quadro":0}]

qtd = quantas unidades do produto aparecem juntas (ex.: 3 calças lado a lado = 3; uma pessoa vestindo uma calça = 1; calçado conta em PARES: 2 pares de botas = 2, uma pessoa calçando um par = 1). Se o trecho mostra só um brinde/acessório e NÃO o produto anunciado, qtd = 0.
Se o trecho mostra uma DEMONSTRAÇÃO, diga na desc: vapor/fumaça saindo do tecido, água ou gotas no tecido/produto, escova/lixa passando no tecido, mãos dobrando ou torcendo o calçado, produto batendo/caindo, peças penduradas lado a lado (e conte em qtd: 6 bermudas penduradas = 6).
objetos = brindes e acessórios que aparecem em destaque além do produto anunciado, em português e curtos (ex.: ["relógio tático"], ["óculos de sol"], ["boné"], ["carteira"], ["garrafa"]); [] se não houver.
partes possíveis (só as que estão em destaque, em close ou sendo mostradas pela mão): ${Object.keys(PARTES).join(', ')}.

tags possíveis (use só estas, quantas couberem): ${Object.keys(TAGS).join(', ')}.
problemas possíveis: ${Object.keys(PROBLEMAS).join(', ')} (texto_na_tela = letreiro/legenda/texto chinês queimado no vídeo; pessoa_oposta = pessoa que não é do público do anúncio).
nota = força visual para anúncio (5 = plano bonito, nítido, produto bem visível e com vida; 1 = fraco).
caixa = onde está o PRODUTO anunciado no 2º quadro da célula (o do meio), como frações da largura e da altura desse quadro: [esquerda, topo, direita, base], de 0 a 1. Ex.: shorts vestido no meio da tela = [0.2,0.25,0.8,0.65]. Se o produto não aparece, use null.
quadro = em qual dos 2 quadros aparece o que você contou em qtd e partes: 1 = só no primeiro, 2 = só no segundo, 0 = nos dois.`;
      // um lote que falha (tempo, sobrecarga, resposta fora do formato) tenta de novo uma vez; se ainda falhar, os
      // outros lotes seguem — só desiste de tudo se NENHUM lote der certo
      let ans = null;
      for (let tent = 0; tent < 2 && ans === null; tent++) {
        try { ans = await sample.json(prompt, { images: imgs, modelTier: 'default', signal }); }
        catch (e) {
          if ((signal && signal.aborted) || ['not_granted', 'sampling_disabled', 'session_expired', 'images_unavailable'].includes(e && e.code)) throw e;
          erros.push(e); if (tent === 0) { onStep(`${IA()} não respondeu este lote; tentando de novo…`); await new Promise(r => setTimeout(r, 2500)); }
        }
      }
      for (const r of Array.isArray(ans) ? ans : []) {
        if (!r || typeof r.id !== 'string' || !ids.includes(r.id)) continue;
        results[r.id] = {
          desc: String(r.desc || '').slice(0, 140),
          qtd: Math.max(0, Math.min(20, Math.round(+r.qtd) || 0)),
          cores: (Array.isArray(r.cores) ? r.cores : []).map(x => String(x).toLowerCase().slice(0, 20)).slice(0, 5),
          partes: (Array.isArray(r.partes) ? r.partes : []).map(String).filter(p => PARTES[p]),
          objetos: (Array.isArray(r.objetos) ? r.objetos : []).map(x => String(x).toLowerCase().slice(0, 40)).filter(Boolean).slice(0, 6),
          tags: (Array.isArray(r.tags) ? r.tags : []).map(String).filter(t => TAGS[t]),
          cor: String(r.cor || '').toLowerCase().slice(0, 30),
          genero: ['mulher', 'homem', 'nenhum'].includes(r.genero) ? r.genero : '',
          problemas: (Array.isArray(r.problemas) ? r.problemas : []).map(String).filter(p => PROBLEMAS[p]),
          nota: Math.max(1, Math.min(5, +r.nota || 3)),
          caixa: caixaValida(r.caixa),
          quadro: [0, 1, 2].includes(+r.quadro) ? +r.quadro : 0,
        };
      }
    }
  };
  try { await rodada(all, 12, false);
  // numa folha cheia o Claude às vezes pula um ID: pede de novo só os que faltaram, em folhas menores
  // (trecho sem descrição pode ser de pessoa do outro público ou ter letreiro — não dá pra usar às cegas)
  const faltam = all.filter(s => !results[s.id]);
  if (faltam.length && !(signal && signal.aborted)) await rodada(faltam, 8, true).catch(() => {});
  } finally { soltarQuadros(); }
  if (!Object.keys(results).length && erros.length) throw erros[erros.length - 1];
  return results;
}

// ---------- 2) plano de takes ----------
export async function planWithClaude(slots, blocks, videos, { publico = 'M', produto = '', publicoIdade = '', onStep = () => {}, signal } = {}) {
  const sample = await getSample(); if (!sample) throw { code: 'not_granted' };
  const catalog = videos.flatMap(v => v.shots.map(s => ({
    id: s.id, video: v.name, inicio: +s.start.toFixed(2), fim: +s.end.toFixed(2), dur: +(s.end - s.start).toFixed(2),
    desc: s.desc || '', tags: s.tags || [], qtd: s.qtd || null, cores: s.cores || (s.cor ? [s.cor] : []), partes: s.partes || [], nota: s.nota ?? null, problemas: s.problemas || [], ...(s.letreiro && s.letreiro.trechos ? { escrita_na_tela: s.letreiro.tipo === 'todo' ? 'o tempo todo' : s.letreiro.trechos } : {}),
  })));
  const linhas = slots.map(s => { const ex = exigencia(falaVisual(s)); const pede = ex.itens.map(i => i.rotulo).join(' + '); return `T${s.k + 1} | ${s.t0.toFixed(2)}–${s.t1.toFixed(2)}s (${s.dur.toFixed(2)}s) | blocos ${s.b0 + 1}${s.b1 > s.b0 ? '–' + (s.b1 + 1) : ''} | "${s.fala}"${pede ? ` | precisa mostrar: ${pede}` : ''}`; }).join('\n');
  const guia = Object.values(CATEGORIAS).map(c => `- ${c.nome}: ${c.mostrar}`).join('\n');
  onStep(`${IA()} está montando o plano de takes (pode levar 1–2 minutos)…`);
  const prompt = `Você é o editor de criativos de anúncio mais exigente do Brasil. Monte o plano de takes de um criativo vertical (9:16) de ${produto || 'produto'} para ${publico === 'H' ? 'homens' : 'mulheres'}${publicoIdade ? ' (' + publicoIdade + ')' : ''}. Os vídeos são considerados SEM áudio: a escolha é só visual.

TAKES (já cortados no início de blocos do SRT — não mude tempos):
${linhas}

TRECHOS DISPONÍVEIS (cada um é um plano contínuo e limpo, sem transição; use qualquer janela dentro de [inicio, fim]):
${JSON.stringify(catalog)}

PADRÃO DOS CRIATIVOS CAMPEÕES DESTE ANUNCIANTE (o que mostrar quando a narradora fala):
${guia}
Regras:
1. O take mostra LITERALMENTE o que a narração fala naquele momento. Se a fala cita uma quantidade ("3 calças", "kit de 6"), use um trecho com essa quantidade de peças (campo qtd). Se cita uma cor, use a peça dessa cor. Se cita uma parte (bolso, cós, cordão, fenda, botão, tecido…; num calçado: sola, cano, bico, salto, palmilha, cadarço; numa roupa íntima: elástico, frente, alça, bojo; num acessório: visor, lente, pulseira, fecho), use o close dessa parte (campos partes e desc). Se cita uma ação (andar, agachar, esticar, girar), use essa ação. Só quando não existir trecho assim, use o mais próximo e diga isso no motivo. Lista de itens ("nylon, algodão e lycra", "regata, cropped, tênis") = um take DIFERENTE para cada item, mesmo que seja rápido; material, textura e detalhe (bolso, cós, fenda) sempre em ângulo mais FECHADO (close no tecido/detalhe, mão tocando), nunca corpo inteiro; calçado citado como look de uma roupa (tênis, rasteirinha) = look com os pés na tela; se o PRODUTO é o calçado, "essa bota/esse tênis" = o calçado no pé ou na mão, e cada parte citada é o close dela. O ritmo dos cortes é o mesmo para qualquer público (masculino ou feminino): o dos criativos de referência.
2. Abertura (T1): o plano mais forte, nítido, com o produto em uso (vestido, no pé, no pulso…) e vida/movimento — prende o público desde o 1º segundo.
3. CTA (último take): produto de frente, melhor cor, plano estável.
4. NUNCA repita trecho: a mesma janela de tempo de um vídeo não pode aparecer duas vezes (deixe 0,25 s de folga entre janelas do mesmo plano).
5. Evite dois takes seguidos do mesmo vídeo e da mesma cor. O padrão do criativo de referência do anunciante é o "corte casado": o take seguinte mantém o MESMO ângulo e a mesma posição da pessoa do take anterior e só troca a COR da peça (o shorts muda de cor no mesmo lugar, o movimento continua). Use isso sempre que houver takes assim; troque de ângulo quando a fala pede outra coisa (close, costas, várias peças).
6. Evite trechos com problemas (texto na tela, pessoa do outro público, borrado). "escrita_na_tela" diz em que segundos há legenda ou letreiro (chinês ou outro) queimado na imagem: use um trecho sem escrita sempre que outro parecido fizer sentido para a fala.
7. A janela precisa caber no trecho: inicio_no_video + duração do take <= fim do trecho.

Pense em grupos de 5 takes, mas responda tudo de uma vez: APENAS um array JSON, um objeto por take, em ordem:
[{"take":1,"trecho":"V2-S4","inicio_no_video":3.4,"motivo":"até 20 palavras: por que esse plano casa com a fala"}]`;
  const ans = await sample.json(prompt, { modelTier: 'complex', signal });
  return Array.isArray(ans) ? ans : [];
}

// ---------- 2b) o Claude ESCOLHE OLHANDO: de 5 em 5 blocos, vê a opção atual e as 3 melhores alternativas ----------
// Cada linha da imagem é um take (T7…), as colunas A–D são as opções; cada célula mostra 2 quadros da janela
// exata que vai entrar no vídeo (começo e meio). O Claude escolhe por take, com confiança e motivo.
export async function escolherVendo(slots, plan, videos, { publico = 'M', produto = '', onStep = () => {}, signal, grupo = 4, onParcial = () => {} } = {}) {
  const sample = await getSample(); if (!sample) throw { code: 'not_granted' };
  const lim = await imageLimits(); if (!lim) throw { code: 'images_unavailable' };
  if (lim.local) return escolherVendoLocal(slots, plan, videos, { publico, produto, onStep, signal, onParcial, sample }); // v89: um take por pedido
  const LET = 'ABCD';
  const sv = new Map(videos.flatMap(v => v.shots.map(s => [s.id, { s, v }])));
  const opcoes = {};
  for (const sl of slots) {
    const p = plan[sl.k];
    opcoes[sl.k] = !p || p.faltou ? [] : [{ shotId: p.shotId, videoId: p.videoId, in: p.in, nota: p.nota }, ...(p.alts || []).slice(0, 3)].filter(o => sv.has(o.shotId));
  }
  const grupos = []; for (let i = 0; i < slots.length; i += grupo) grupos.push(slots.slice(i, i + grupo).map(sl => sl.k).filter(k => opcoes[k].length > 1));
  const perCall = Math.max(1, Math.min(lim.maxCount || 4, 4));
  const jobs = []; for (let g = 0; g < grupos.length; g += perCall) jobs.push(grupos.slice(g, g + perCall).filter(x => x.length));
  const comEscrita = (k, o) => temEscrita(sv.get(o.shotId).s, o.in, o.in + slots[k].dur);
  // v101: a opção escolhida tem escrita na tela e outra, limpa, mostra a mesma coisa: fica a limpa
  const limpa = (k, i) => { const o = opcoes[k][i], l = (q) => literalScore(sv.get(q.shotId).s, slots[k]); if (!comEscrita(k, o)) return i; const j = opcoes[k].findIndex(q => !comEscrita(k, q) && l(q) >= l(o) - 1); return j < 0 ? i : j; };
  const descr = (k, o) => { const x = sv.get(o.shotId); const s = x.s; const bits = [s.desc || (s.tags || []).map(t => TAGS[t] || t).join(', ') || 'sem descrição']; if (s.qtd > 1) bits.push(`${s.qtd} peças`); if ((s.partes || []).length) bits.push('close: ' + s.partes.map(q => PARTES[q] || q).join('/')); if ((s.problemas || []).length) bits.push('problema: ' + s.problemas.map(q => PROBLEMAS[q] || q).join('/')); if (comEscrita(k, o)) bits.push('TEM ESCRITA NA TELA: só se nenhuma outra opção mostrar o que a fala pede'); return `${o.shotId} — ${bits.join('; ')} (nota ${o.nota ?? '?'})`; };
  const res = {}; let feitos = 0;
  // começo e meio da janela exata que entra no vídeo; já pede todos os quadros na ordem dos lotes
  const temposOp = (sl, o) => [o.in + Math.min(0.15, sl.dur / 4), o.in + sl.dur / 2];
  adiantarQuadros(jobs.flat(2).flatMap(k => opcoes[k].slice(0, 4).map(o => [sv.get(o.shotId).v, temposOp(slots[k], o)]).flatMap(([v, ts]) => ts.map(t => [v, t]))));
  const runJob = async (job) => {
    const imgs = [], linhas = [];
    for (let gi = 0; gi < job.length; gi++) {
      const ks = job[gi]; const cells = [];
      for (const k of ks) {
        const sl = slots[k]; const ops = opcoes[k];
        cells.push(...await Promise.all([0, 1, 2, 3].map(async i => {
          const o = ops[i]; const x = o && sv.get(o.shotId);
          return x ? { id: `T${k + 1}${LET[i]}`, frames: (await Promise.all(temposOp(sl, o).map(t => quadroNitido(x.v, t)))).filter(Boolean) } : { id: '', frames: [] };
        })));
        const ex = exigencia(falaVisual(sl)); const pede = ex.itens.map(i => i.rotulo).join(' + ');
        linhas.push(`T${k + 1} | ${sl.t0.toFixed(2)}–${sl.t1.toFixed(2)} s (${sl.dur.toFixed(2)} s) | fala: "${sl.fala}"${pede ? ` | A IMAGEM PRECISA MOSTRAR: ${pede}${ex.angulo ? ` (ângulo ${ex.angulo})` : ''}` : ''}\n` + ops.map((o, i) => `   ${LET[i]}${i === 0 ? ' (atual)' : ''}: ${descr(k, o)} · ângulo ${anguloDoTake(sv.get(o.shotId).s)}`).join('\n'));
      }
      imgs.push(await contactSheet(cells, { cols: 4, fw: 128, fh: 228 }));
      linhas.push('');
      linhas.splice(linhas.length - 1 - ks.length, 0, `— IMAGEM ${gi + 1}: takes ${ks.map(k => 'T' + (k + 1)).join(', ')} (uma linha por take, colunas A, B, C, D)`);
    }
    const prompt = `Você é o editor de criativos de anúncio (Meta Ads) mais exigente do Brasil, editando um vídeo vertical de ${produto || 'produto'} para ${publico === 'H' ? 'homens' : 'mulheres'}. Os vídeos não têm áudio; a narração é a fala de cada take.
Nas imagens, cada LINHA é um take e cada COLUNA uma opção (A = escolha atual, B/C/D = alternativas). Cada célula tem o rótulo amarelo (ex.: T7B) e 2 quadros da janela exata que entra no vídeo (começo e meio).

${linhas.join('\n')}
Escolha a melhor opção para CADA take, olhando as imagens:
0. O MAIS IMPORTANTE É O SENTIDO: a imagem precisa fazer sentido total com o que a narradora fala naquele take. Quando a linha diz "A IMAGEM PRECISA MOSTRAR", escolha a opção cuja IMAGEM (não a descrição) mostra exatamente isso nos 2 quadros — vale mais que beleza, corte casado, variedade ou o tempo exato do corte (o take certo que entra uma fração antes ou depois da palavra é melhor que um take bonito que mostra outra coisa). Cada material citado é um take diferente, cada um mostrando o tecido de perto. Ex.: fala "nylon" → close no tecido/mão tocando ou esticando o tecido, nunca mão no bolso; fala "bolsos" → o bolso na tela; "compre 3, leve 6" → várias peças juntas, nunca 1 peça só.
1. O take mostra LITERALMENTE o que a fala diz naquele momento: quantidade de peças ("3 calças" = 3 peças juntas, "2 pares" = 2 pares), cor citada, parte citada (bolso, cós, cordão, tecido…; num calçado: sola, cano, bico, salto, palmilha, cadarço; numa cueca: elástico, frente anatômica, perna; num acessório: visor, pulseira, fecho) e ação (andar, agachar, esticar, dobrar). Lista de itens ("nylon, algodão e lycra", "regata, cropped, tênis") = um take DIFERENTE para cada item, mesmo que seja rápido; material, textura e detalhe (bolso, cós, fenda) sempre em ângulo mais FECHADO (close no tecido/detalhe, mão tocando), nunca corpo inteiro; calçado citado como look de uma roupa (tênis, rasteirinha) = look com os pés na tela; se o PRODUTO é o calçado, "essa bota/esse tênis" = o calçado no pé ou na mão, e cada parte citada é o close dela. O ritmo dos cortes é o mesmo para qualquer público (masculino ou feminino): o dos criativos de referência.
1b. Como nos criativos de referência do anunciante: "X peças/kit" → as peças juntas (penduradas lado a lado, na mão ou empilhadas) ou, se não houver, uma sequência de cores diferentes; material citado → close com a mão puxando/esticando o tecido; "regulação térmica", "fresquinha", "dias quentes" → vapor/fumaça saindo do tecido SE existir esse take; se não, um take normal da peça vestida de frente ou na mão (é assim em 33 de 35 takes dos criativos), nunca o mesmo gesto já usado nos materiais; "valoriza", "modela a silhueta", "caimento" → a peça vestida de frente (2 de cada 3), de lado ou de costas; "não amassa" → mão amassando o tecido; "não laceia" → cós sendo esticado; "antiodor" → mãos esticando a barra/tecido de perto; "resistente", "não desfia" → escova ou puxão no tecido; brinde citado (relógio, óculos…) → o próprio objeto; "conforto" → corpo inteiro andando ou agachando. Produto que não é de tecido (calçado, relógio, óculos, bolsa): "resistente", "aguenta impacto", "não quebra" → o produto batendo, caindo, sendo pisado ou dobrado; "flexível", "dobra" → mãos dobrando/torcendo; "à prova d'água" → água no produto; "antiderrapante", "não escorrega" → a sola de perto ou o pé firme no chão molhado. Cada gesto aparece uma vez só no vídeo.
1c. Abertura e fechamento como nos criativos: T1 é o produto em uso de frente (vestido, no pé, no pulso) ou as unidades juntas na mão, nunca um detalhe de perto; os dois últimos takes são o produto de frente, parado, em duas cores diferentes. Closes podem vir em sequência na lista de materiais e provas; depois de um close não venha com plano aberto de longe.
2. O primeiro take do vídeo (T1) prende no 1º segundo: o plano mais forte, nítido, produto em uso e com movimento.
3. O último take (chamada "Clique em Saiba Mais") mostra o produto de frente, estável e bonito.
4. Corte casado (o padrão do criativo de referência do anunciante): compare com a linha de cima (take anterior). Quando a fala não pede outra coisa, prefira a opção com o MESMO ângulo e a mesma posição da pessoa, mas com a peça de OUTRA COR — o shorts troca de cor no mesmo lugar e o movimento continua. Nunca dois takes seguidos iguais (mesmo vídeo, mesma cor e mesma pose).
5. Fuja de escrita na tela (legenda ou letreiro, em chinês ou qualquer língua): só escolha uma opção com escrita se nenhuma outra mostrar o que a fala pede. Fuja também de pessoa do outro público, imagem borrada, escura ou parada.
6. Sincronize com o movimento: prefira a opção em que a ação da pessoa (mão tocando, esticando, amassando, girando, andando) acontece junto com a fala, e em que o ângulo continua natural em relação ao take anterior.
7. Nenhuma opção repete um take já usado no vídeo: escolha pela imagem, sem medo de trocar.
8. Se nenhuma opção mostra o que a fala cita, escolha a mais próxima e dê confiança baixa.
Responda APENAS um array JSON, um objeto por take listado:
[{"take":7,"escolha":"B","confianca":0-100,"motivo":"até 18 palavras: o que a imagem mostra que casa com a fala"}]`;
    const ans = await sample.json(prompt, { images: imgs, modelTier: 'default', signal });
    const ksAll = job.flat();
    for (const r of Array.isArray(ans) ? ans : []) {
      const k = (+r.take) - 1; if (!ksAll.includes(k)) continue;
      let i = LET.indexOf(String(r.escolha || '').trim().toUpperCase()[0]); if (!opcoes[k][i]) continue; i = limpa(k, i); const o = opcoes[k][i];
      res[k] = { shotId: o.shotId, videoId: o.videoId, in: o.in, opcao: LET[i], confClaude: Math.max(0, Math.min(100, Math.round(+r.confianca || 60))), motivo: String(r.motivo || '').slice(0, 180) };
    }
    feitos += ksAll.length; onStep(`${IA()} escolheu ${feitos} de ${slots.length} takes olhando as opções…`); onParcial(res);
  };
  onStep(`Mostrando ${aoIA()} as opções de cada take (de ${grupo} em ${grupo} blocos)…`);
  // um lote que falha (tempo esgotado, sobrecarga) tenta de novo e não derruba os outros: os takes dele ficam
  // com a escolha das regras. Só para tudo quando não há crédito, permissão ou imagens.
  const falhas = [];
  const fatal = (e) => !!e && (e.code === 'cancelled' || e.code === 'sem_creditos' || e.code === 'not_granted' || e.code === 'images_unavailable' || e.code === 'needs_reauth' || /sem cr[eé]ditos/i.test(String(e.message || '')) || (signal && signal.aborted));
  const runSeguro = async (job) => {
    for (let t = 0; ; t++) {
      try { return await runJob(job); }
      catch (e) { if (fatal(e)) throw e; if (t >= 2) { falhas.push(e); return; } onStep(`Um lote de imagens não voltou ${IA().startsWith('O ') ? 'do' : 'da'} ${IA().slice(2)}; tentando de novo (${t + 2}ª vez)…`); await new Promise(r => setTimeout(r, 3000 * (t + 1))); }
    }
  };
  const fila = jobs.slice(); const workers = Array.from({ length: Math.min(2, fila.length) }, async () => { while (fila.length) await runSeguro(fila.shift()); });
  try { await Promise.all(workers); } finally { soltarQuadros(); }
  if (falhas.length && falhas.length === jobs.length) throw falhas[0]; // nenhum lote voltou
  Object.defineProperty(res, 'lotesFalharam', { value: falhas.length, enumerable: false });
  return res;
}

// ---------- 2c) IA local (Ollama no Mac, Qwen3-VL): um take por pedido, as opções grandes numa folha 2×2 ----------
// v97: a IA do computador só olha os trechos em que a fala pede algo que dá para ver (quantidade, cor, material, parte,
// ação, brinde) e a abertura; nos outros valem as regras calibradas nas referências. Para cada opção ela responde só
// uma nota (0–100: quanto a imagem mostra o que a fala pede), sem escrever descrição. A nota de cada take para cada
// fala fica guardada: nos próximos vídeos da leva só as opções que ela ainda não viu são mandadas.
const notasLocais = new Map(), SO_NOTA = (produto) => regrasDaMontagem(produto) + ' Neste trabalho você recebe o que a imagem precisa mostrar e uma folha com opções marcadas por letras em amarelo; cada opção tem 2 quadros do mesmo trecho de vídeo. Dê a CADA opção uma nota de 0 a 100: 100 = dá para ver claramente o que foi pedido; 50 = dá para ver só em parte; 0 = mostra outra coisa. A opção que mais mostra o pedido recebe a maior nota. Ignore as letras e legendas escritas dentro dos quadros. O nome da fibra (algodão, poliéster, lycra…) não dá para ver: quando o pedido é o tecido, vale qualquer imagem bem de perto do tecido.';
// o que a fala pede, dito como algo que se VÊ (o modelo pequeno procurava a fibra do tecido e zerava todas as opções)
function pedidoVisivel(ex) {
  const TEC = 'o tecido bem de perto, com a mão tocando, puxando ou esticando', fora = !DE_VESTIR(), NOLUGAR = 'o produto inteiro, no lugar onde é usado', L = ex.itens.map(i => i.tipo === 'material' || i.tipo === 'textura' ? TEC
    : i.tipo === 'qtd' ? (i.chave === 'qtdN' ? 'várias peças juntas na mesma imagem' : `várias peças juntas na mesma imagem (${i.chave.slice(3)} peças)`)
    : i.tipo === 'caimento' ? fora ? NOLUGAR : (i.chave === 'aperta' ? 'a peça vestida, de lado ou de costas, ou com as mãos na cintura ou no quadril' : 'a peça vestida no corpo de uma pessoa')
    : i.tipo === 'tamanho' ? fora ? NOLUGAR : 'a peça vestida, de corpo inteiro' : i.tipo === 'termico' ? fora ? TEC : 'vapor saindo do tecido ou a peça vestida no corpo de uma pessoa'
    : i.chave === 'odor' ? 'o tecido ou a barra da peça bem de perto, com as mãos esticando' : i.rotulo);
  return [...new Set(L)].join(' ou ');
}
const MARGEM = 20; // só troca o take das regras quando a outra opção mostra bem melhor
const chaveNota = (sl, pede, x, o, contexto) => [contexto, String(sl.fala || '').toLowerCase().replace(/[^\p{L}\p{N}%$ ]+/gu, '').trim(), pede, x.v.name, x.v.file ? x.v.file.size : 0, x.s.start.toFixed(2), Math.round(o.in)].join('|');
export function esquecerNotas() { notasLocais.clear(); }
async function escolherVendoLocal(slots, plan, videos, { publico = 'M', produto = '', onStep = () => {}, signal, onParcial = () => {}, sample }) {
  const LET = 'ABCD', contexto = `${produto}|${publico}`, soNota = SO_NOTA(produto);
  const sv = new Map(videos.flatMap(v => v.shots.map(s => [s.id, { s, v }])));
  const opcoes = {}, pedido = {};
  for (const sl of slots) {
    const p = plan[sl.k], ex = exigencia(falaVisual(sl)), o = !p || p.faltou ? [] : [{ shotId: p.shotId, videoId: p.videoId, in: p.in, nota: p.nota }, ...(p.alts || []).slice(0, 3)].filter(o => sv.has(o.shotId));
    pedido[sl.k] = ex.itens.length ? pedidoVisivel(ex) : sl.k === 0 ? `o produto ${DE_VESTIR() ? 'em uso (vestido ou no pé), de frente' : 'inteiro, no lugar onde é usado'}, nítido e com movimento: é a abertura do vídeo` : '';
    opcoes[sl.k] = pedido[sl.k] && o.length > 1 ? o : [];
  }
  // v104: quando a leitura rápida E a descrição já concordam que o take das regras mostra o que a fala pede (e nenhuma opção mostra
  // mais), não há o que conferir: a IA olha só as falas em dúvida. É aqui que ia quase todo o tempo da revisão
  const res = {}; let concordam = 0;
  for (const sl of slots) if (opcoes[sl.k].length > 1) { const L = opcoes[sl.k].map(o => sv.get(o.shotId).s); if (leiturasConcordam(L[0], sl, L.slice(1))) { const o = opcoes[sl.k][0]; res[sl.k] = { shotId: o.shotId, videoId: o.videoId, in: o.in, opcao: 'A', confClaude: 85, motivo: 'Duas leituras (a rápida e a descrição) concordam: mostra o que a fala pede' }; opcoes[sl.k] = []; concordam++; } }
  const ks = slots.map(sl => sl.k).filter(k => opcoes[k].length > 1);
  const chaves = {}, falta = {}; let guardadas = 0;
  for (const k of ks) { chaves[k] = opcoes[k].map(o => chaveNota(slots[k], pedido[k], sv.get(o.shotId), o, contexto)); falta[k] = opcoes[k].map((_, i) => i).filter(i => !notasLocais.has(chaves[k][i])); guardadas += opcoes[k].length - falta[k].length; }
  const temposOp = (sl, o) => [o.in + Math.min(0.15, sl.dur / 4), o.in + sl.dur / 2];
  const olhar = ks.filter(k => falta[k].length);
  adiantarQuadros(olhar.flatMap(k => falta[k].map(i => [sv.get(opcoes[k][i].shotId).v, temposOp(slots[k], opcoes[k][i])]).flatMap(([v, ts]) => ts.map(t => [v, t]))));
  const fatal = (e) => !!e && (e.code === 'cancelled' || e.name === 'AbortError' || e.code === 'not_granted' || e.code === 'images_unavailable' || (signal && signal.aborted));
  const quem = publico === 'H' ? 'homens' : 'mulheres'; let feitos = 0, falhas = 0;
  const decidir = (k) => {
    const n = chaves[k].map(c => notasLocais.get(c)); if (!Number.isFinite(n[0])) return;
    let m = 0; n.forEach((x, i) => { if (Number.isFinite(x) && x > n[m]) m = i; });
    // v101: trocar um take limpo por um com escrita na tela só quando ele mostra muito melhor
    const comE = (i) => { const o = opcoes[k][i]; return temEscrita(sv.get(o.shotId).s, o.in, o.in + slots[k].dur); }; if (m && comE(m) && !comE(0)) { m = 0; n.forEach((x, i) => { if (Number.isFinite(x) && x > n[m] && !comE(i)) m = i; }); let t = -1; n.forEach((x, i) => { if (comE(i) && Number.isFinite(x) && x - n[m] >= 45 && (t < 0 || x > n[t])) t = i; }); if (t >= 0) m = t; }
    if (m && n[m] - n[0] < MARGEM) m = 0;
    const o = opcoes[k][m];
    res[k] = { shotId: o.shotId, videoId: o.videoId, in: o.in, opcao: LET[m], confClaude: m ? Math.min(99, 55 + n[m] - n[0]) : Math.max(50, n[0]), motivo: m ? `Mostra melhor o que a fala pede: nota ${n[m]} contra ${n[0]} do take das regras` : `Conferido pela fala (nota ${n[0]})` };
  };
  for (const k of ks) if (!falta[k].length) decidir(k);
  onStep(olhar.length ? `${IA()} vai conferir ${olhar.length} takes pela fala${concordam ? ` (${concordam} já certos nas duas leituras)` : ''}${guardadas ? ` (${guardadas} opções já vistas nos vídeos anteriores)` : ''}…` : `${IA()} já tinha visto todos os takes deste vídeo.`); onParcial(res);
  try {
    for (const k of olhar) {
      if (signal && signal.aborted) throw { code: 'cancelled' };
      const sl = slots[k], F = falta[k], letras = LET.slice(0, F.length).split('');
      const cells = await Promise.all(F.map(async (i, j) => { const o = opcoes[k][i], x = sv.get(o.shotId); return { id: LET[j], frames: (await Promise.all(temposOp(sl, o).map(t => quadroNitido(x.v, t)))).filter(Boolean) }; }));
      const img = await contactSheet(cells, { cols: 2, fw: 180, fh: 320 });
      const prompt = `A imagem precisa mostrar: ${pedido[k]}.
(É o vídeo de anúncio de ${produto || 'um produto'} para ${quem}; neste trecho a narradora diz: "${sl.fala}".)
Dê a nota de 0 a 100 de cada opção (${letras.join(', ')}). Responda só com JSON neste formato: {${letras.map(l => `"${l}":nota`).join(',')}}`;
      let ans = null;
      for (let t = 0; t < 2 && !ans; t++) {
        try { ans = await sample.json(prompt, { images: [img], modelTier: 'default', signal, sistema: soNota, maxTokens: 60 }); }
        catch (e) { if (fatal(e)) throw e; if (t) falhas++; }
      }
      if (Array.isArray(ans)) ans = ans[0];
      if (ans && typeof ans === 'object') letras.forEach((l, j) => { const v = ans[l] && typeof ans[l] === 'object' ? ans[l].nota : ans[l], n = parseFloat(v); if (Number.isFinite(n)) notasLocais.set(chaves[k][F[j]], Math.max(0, Math.min(100, Math.round(n)))); });
      decidir(k);
      feitos++; onStep(`${IA()} conferiu ${feitos} de ${olhar.length} takes pela fala…`); onParcial(res);
    }
  } finally { soltarQuadros(); }
  if (notasLocais.size > 6000) notasLocais.clear();
  if (olhar.length && falhas === olhar.length) { const e = new Error('A IA local não respondeu nenhuma conferência.'); e.code = 'server'; throw e; }
  Object.defineProperty(res, 'pedidos', { value: olhar.length, enumerable: false }); Object.defineProperty(res, 'guardadas', { value: guardadas, enumerable: false });
  return res;
}

// valida a resposta do Claude e devolve só o que respeita as regras
export function acceptClaudePlan(ans, slots, videos, margem = 0.25) {
  const shots = new Map(videos.flatMap(v => v.shots.map(s => [s.id, { ...s, videoId: v.id, videoName: v.name }])));
  const used = {}; const locked = {}; const rejeitados = [];
  for (const r of ans) {
    const k = (+r.take) - 1; const slot = slots[k]; const sh = shots.get(String(r.trecho));
    if (!slot || !sh) { rejeitados.push({ k, msg: 'trecho inexistente' }); continue; }
    let x = +r.inicio_no_video; if (!isFinite(x)) x = sh.start;
    x = Math.max(sh.start, Math.min(x, sh.end - slot.dur));
    if (x + slot.dur > sh.end + 1e-3) { rejeitados.push({ k, msg: 'trecho curto demais' }); continue; }
    // a fala cita quantidade/cor/parte e existe trecho que mostra isso: não aceito um trecho que não mostra
    const lit = literalScore(sh, slot), best = Math.max(...[...shots.values()].map(x => literalScore(x, slot)));
    if (best - lit >= 3) { rejeitados.push({ k, msg: 'não mostra o que a fala cita' }); continue; }
    const wins = freeWindows(sh, used, slot.dur, margem);
    if (!wins.length) { rejeitados.push({ k, msg: 'repetiria trecho' }); continue; }
    if (soComEscrita(sh, slot.dur) && [...shots.values()].some(o => o !== sh && !soComEscrita(o, slot.dur) && literalScore(o, slot) >= lit - 0.5 && freeWindows(o, used, slot.dur, margem).length)) { rejeitados.push({ k, msg: 'tem escrita na tela e há um take parecido sem' }); continue; }
    if (!wins.some(w => Math.abs(w - x) < 0.051)) x = wins.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
    (used[sh.videoId] = used[sh.videoId] || []).push([x, x + slot.dur]);
    locked[k] = { shotId: sh.id, in: +x.toFixed(3), fonte: 'Claude', motivo: String(r.motivo || '').slice(0, 200) };
  }
  return { locked, rejeitados };
}

// ---------- 3) revisar a transcrição (o reconhecimento de voz erra palavras parecidas) ----------
// Só corrige o que foi ouvido errado; a ordem das palavras e o sentido ficam iguais. O texto volta a ser
// alinhado à fala palavra por palavra, então uma troca errada aparece como "confiança baixa" no bloco.
export async function fixTranscript(text, { produto = '', publico = 'M', signal } = {}) {
  const sample = await getSample(); if (!sample) throw { code: 'not_granted' };
  const prompt = `Abaixo está a transcrição automática de uma narração de anúncio em português do Brasil (criativo de anúncio para ${publico === 'H' ? 'homens' : 'mulheres'}${produto ? `, produto: ${produto}` : ''}).
O reconhecimento de voz troca palavras por outras de som parecido (ex.: "laikra" em vez de "lycra", "cybermais" em vez de "Saiba Mais", "garanda" em vez de "garanta").
Corrija SOMENTE as palavras ouvidas errado, a pontuação e as maiúsculas. Use o nome do produto quando ele aparecer deformado.
Não resuma, não reescreva frases certas, não troque sinônimos, não mude a ordem, não acrescente nem tire nada que foi falado. Números falados podem ficar em algarismos; preço no formato 94,90.

TRANSCRIÇÃO:
${text}
FIM

Responda APENAS um objeto JSON: {"texto":"transcrição corrigida","trocas":[["errado","certo"]]}`;
  const ans = await sample.json(prompt, { modelTier: 'default', signal });
  const out = ans && typeof ans.texto === 'string' ? ans.texto.replace(/\s+/g, ' ').trim() : '';
  const n0 = (text.match(/\S+/g) || []).length, n1 = (out.match(/\S+/g) || []).length;
  if (!out || n1 < n0 * 0.8 || n1 > n0 * 1.2) return { texto: text, trocas: [], ok: false };
  return { texto: out, trocas: Array.isArray(ans.trocas) ? ans.trocas.filter(t => Array.isArray(t) && t.length === 2).map(t => [String(t[0]), String(t[1])]).slice(0, 60) : [], ok: true };
}

// ---------- 4) legenda no estilo dos criativos de referência (revisar + dividir em blocos) ----------
// Exemplo de divisão feito à mão pelo usuário: é o estilo que a legenda deve seguir.
export const EXEMPLO_LEGENDA = `Mulher!
Você
vai arrasar
com esse kit
De compre 3!
E Leve 6 Shorts!
Por apenas
NOVENTA E QUATRO E 90
Com
50% DE DESCONTO!
Feito em
poliéster,
lyocell
e nylon!
Os shorts
Liana
são levinhos!
Têm aquele
toque fosco
gostoso!
E um caimento
soltinho!
Que não aperta
em lugar
nenhum!
E o melhor!
Eles não rasgam!
Não amassam!
Não desbotam!
E ainda têm
regulação
térmica!
E antiodor!
Pra te deixar
fresquinha!
O dia inteiro!
O cós elástico
largo!
Abraça
sua cintura!
Do jeitinho
certo!
E os microfuros
dão aquele
charme
maravilhoso!
Que combina
com qualquer
look!
Mas corre!
Amiga!
Porque
a promoção
acaba neste
domingo!
Clique em Saiba Mais
Agora!
E garanta
os seus
antes
que acabe!`;
const normW = t => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
export async function legendaComClaude(text, { produto = '', publico = 'M', revisar = true, signal } = {}) {
  const sample = await getSample(); if (!sample) throw { code: 'not_granted' };
  const prompt = `Você vai preparar a LEGENDA de um anúncio em vídeo (português do Brasil, público ${publico === 'H' ? 'masculino' : 'feminino'}${produto ? `, produto: ${produto}` : ''}) a partir do texto da narração abaixo.
${revisar ? `1) O texto veio do reconhecimento de voz, que troca palavras por outras de som parecido (ex.: "laikra" → "lycra", "cybermais" → "Saiba Mais", "garanda" → "garanta"). Corrija SÓ as palavras ouvidas errado. Não troque palavras certas, não resuma, não mude a ordem, não acrescente nem tire nada que foi falado.` : `1) Não mude nenhuma palavra: só divida e pontue.`}
2) Divida em blocos curtos no MESMO estilo do exemplo: 1 a 3 palavras por bloco (no máximo ~16 letras), seguindo o ritmo da fala; cada frase termina com "!" (ou "?" se for pergunta); o bloco começa com "E", "Que", "Mas", "Porque", "Com"… em vez de terminar com eles; nunca termine bloco em artigo ou preposição solta (exceto quando a próxima parte é o preço ou o desconto, como "Por apenas" e "Com" no exemplo).
3) Não parta: o preço falado, "X% DE DESCONTO", "Clique em Saiba Mais", "Leve 6 Shorts". Preço e desconto em MAIÚSCULAS, como no exemplo.

EXEMPLO DO ESTILO (um bloco por linha):
${EXEMPLO_LEGENDA}

TEXTO DA NARRAÇÃO:
${text}
FIM

Responda APENAS um objeto JSON: {"blocos":["bloco 1","bloco 2"],"trocas":[["errado","certo"]]}`;
  const ans = await sample.json(prompt, { modelTier: 'default', signal });
  let blocos = Array.isArray(ans && ans.blocos) ? ans.blocos.map(b => String(b).replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  const w0 = normW(text).split(' ').filter(Boolean), w1 = normW(blocos.join(' ')).split(' ').filter(Boolean);
  let ok = blocos.length > 0 && blocos.every(b => b.length <= 30);
  if (ok && revisar) ok = w1.length >= w0.length * 0.8 && w1.length <= w0.length * 1.2;
  if (ok && !revisar) ok = w0.join(' ') === w1.join(' ');
  return { blocos: ok ? blocos : [], ok, trocas: ok && Array.isArray(ans.trocas) ? ans.trocas.filter(t => Array.isArray(t) && t.length === 2).map(t => [String(t[0]), String(t[1])]).slice(0, 60) : [] };
}
