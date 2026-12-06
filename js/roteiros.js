// Roteiros em várias versões: o pedido ao modelo e a leitura da resposta. Módulo puro, usado pela função do site
// (/api/gemini, com o Gemini) e pelo estúdio dentro do Claude (com o próprio Claude).
export function promptRoteiros({ brief = '', base = '', n = 4, seg = 32, publico = 'M' } = {}) {
  brief = String(brief).trim().slice(0, 2500); base = String(base).trim().slice(0, 2500);
  n = Math.min(6, Math.max(2, +n || 4)); seg = Math.min(60, Math.max(20, +seg || 32));
  const min = Math.round(seg * 3.2), max = Math.round(seg * 3.7);
  publico = publico === 'H' ? 'homens' : 'mulheres';
  return `Você é redator de anúncios curtos em vídeo (Reels e Stories) de moda no Brasil. Escreva ${n} roteiros de NARRAÇÃO diferentes para o mesmo produto. O texto será lido por uma voz, palavra por palavra.

REGRAS
- Português do Brasil falado, natural e correto: sem erro de gramática, de concordância ou de digitação. Frases curtas.
- Cada roteiro tem entre ${min} e ${max} palavras (cerca de ${seg} segundos falados).
- Um parágrafo só. Sem título, sem emoji, sem hashtag, sem colchetes, sem asteriscos, sem aspas em volta.
- Use SOMENTE os fatos do briefing (e do roteiro-base, se houver): não invente material, preço, quantidade, tamanho, prazo, brinde nem tecnologia. O que o briefing não diz, o roteiro não fala.
- Preço por extenso, como se fala: "noventa e quatro e noventa". Quantidade de peças também por extenso: "seis shorts".
- Público: ${publico}. Fale direto com ela/ele ("Mulher, ..." / "Homem, ..." ou equivalente natural).

ESTRUTURA (a dos criativos que já vendem; use nesta lógica, variando as palavras)
1. Gancho que chama o público e já apresenta o produto ou o kit com o preço.
2. Do que é feito (materiais), se o briefing disser.
3. O que faz no corpo: caimento, não aperta, não marca, não amassa (só o que for verdade no briefing).
4. Detalhes da peça e conforto: cós, cordão, bolsos, tecnologia do tecido.
5. Com o que combina, quando usar ou a grade de tamanhos.
6. Urgência da oferta (a oferta acaba, estoque, "corre").
7. Fecho, sempre: "Clique em Saiba Mais e garanta ..." (o seu, a sua, o seu kit).

CADA ROTEIRO COM UM ÂNGULO DIFERENTE (no gancho e na ordem dos argumentos), escolhendo entre: oferta e preço na frente; problema do dia a dia e a solução; elogio e desejo ("você vai ficar um arraso"); conforto no calor ou na rotina; prova prática dos detalhes; urgência do começo ao fim. Não repita o mesmo gancho.

BRIEFING DO PRODUTO E DA OFERTA
${brief || '(sem briefing: use os fatos do roteiro-base)'}
${base ? `\nROTEIRO-BASE (mantenha os fatos dele; as novas versões devem ser diferentes dele e entre si)\n${base}\n` : ''}
Responda SOMENTE com JSON válido, neste formato: {"roteiros":[{"angulo":"nome curto do ângulo","texto":"roteiro completo"}]}`;
}
// Aceita o texto cru do modelo (com ou sem cerca de código) ou o objeto já lido.
export function lerRoteiros(txt) {
  let o = txt;
  if (typeof txt === 'string') { const t = txt.replace(/```(?:json)?/gi, ''); const i = t.indexOf('{'), f = t.lastIndexOf('}'); if (i < 0 || f <= i) return []; try { o = JSON.parse(t.slice(i, f + 1)); } catch { return []; } }
  return (o && Array.isArray(o.roteiros) ? o.roteiros : []).map(r => ({
    angulo: String(r.angulo || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    texto: String(r.texto || '').replace(/\[[^\]]*\]|[*_#`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500),
  })).filter(r => r.texto.split(' ').length >= 30);
}
