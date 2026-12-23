// Variações em massa: regras fixas, sem IA decidindo a edição.
// Cada voz ganha as versões pedidas. Cada versão = um perfil de acabamento (legenda, cores, estilos de CTA, preço e
// desconto, moldura, enquadramento,
// ritmo dos cortes, música) + uma seleção de takes que evita os trechos e as aberturas das versões anteriores.
// A escolha dos takes continua sendo a do estúdio (as mesmas regras de fala × imagem): o motor só diz o que
// evitar e confere o resultado. Nada aqui troca o roteiro, o preço, a oferta ou o produto.

// null = mantém o que está no criativo matriz
// publico: F = feminino, M = masculino, A = os dois (entram marcados conforme o público do criativo)
export const PERFIS = [
  { id: 'V01', publico: 'A', nome: 'Campeão', desc: 'Igual ao criativo matriz', cfg: {} },
  { id: 'V02', publico: 'F', nome: 'Dinâmico', desc: 'Cortes rápidos, legenda karaokê', cfg: { ritmo: 'rapido', legenda: 'karaoke', paleta: 'rosa', moldura: false, enquadrar: 'produto' } },
  { id: 'V03', publico: 'A', nome: 'Orgânico', desc: 'Imagem inteira, itálico, ritmo natural', cfg: { ritmo: 'padrao', legenda: 'italico', paleta: 'preto', moldura: false, enquadrar: 'inteiro' } },
  { id: 'V04', publico: 'A', nome: 'Premium', desc: 'Limpo, caixa alta, cortes calmos', cfg: { ritmo: 'calmo', legenda: 'caixa_alta', paleta: 'preto', moldura: false, enquadrar: 'produto' } },
  { id: 'V05', publico: 'F', nome: 'Oferta agressiva', desc: 'Desconto o vídeo todo, magenta', cfg: { ritmo: 'rapido', legenda: 'karaoke_cor', paleta: 'rosa', moldura: false, enquadrar: 'produto', descQuando: 'todo' } },
  { id: 'V06', publico: 'A', nome: 'Minimalista', desc: 'Imagem inteira, cortes calmos', cfg: { ritmo: 'calmo', legenda: 'italico', paleta: 'preto', moldura: false, enquadrar: 'inteiro' } },
  { id: 'V07', publico: 'M', nome: 'Demonstração', desc: 'Produto em destaque, verde', cfg: { ritmo: 'padrao', legenda: 'karaoke_cor', paleta: 'verde', moldura: false, enquadrar: 'produto' } },
  { id: 'V08', publico: 'F', nome: 'TikTok', desc: 'Modelo do .mov, ~1 s por corte', cfg: { ritmo: 'mov', legenda: 'mov', paleta: 'rosa', moldura: false, enquadrar: 'produto' } },
  { id: 'V09', publico: 'M', nome: 'Vitrine', desc: 'Vídeo em moldura, caixa alta', cfg: { ritmo: 'padrao', legenda: 'caixa_alta', paleta: 'verde', moldura: true, enquadrar: 'produto' } },
  { id: 'V10', publico: 'M', nome: 'Alta retenção', desc: 'Trocas frequentes, karaokê', cfg: { ritmo: 'rapido', legenda: 'karaoke', paleta: 'verde', moldura: false, enquadrar: 'produto', descQuando: 'inicio' } },
  { id: 'V11', publico: 'F', nome: 'Conversacional', desc: 'Fluido, imagem inteira', cfg: { ritmo: 'auto', legenda: 'italico', paleta: 'rosa', moldura: false, enquadrar: 'inteiro' } },
  { id: 'V12', publico: 'A', nome: 'Comercial', desc: 'Moldura, preto, caixa alta', cfg: { ritmo: 'padrao', legenda: 'caixa_alta', paleta: 'preto', moldura: true, enquadrar: 'produto' } },
  // com os estilos novos de legenda e de selo (presets.js)
  { id: 'V13', publico: 'A', nome: 'Redes', desc: 'Caixa branca, botão com cursor, etiqueta', cfg: { ritmo: 'rapido', legenda: 'caixa_branca', paleta: 'vermelho', moldura: false, enquadrar: 'produto', ctaEstilo: 'botao', precoEstilo: 'etiqueta', descEstilo: 'selo' } },
  { id: 'V14', publico: 'A', nome: 'Black Friday', desc: 'Amarela, preto, De/Por, faixas', cfg: { ritmo: 'rapido', legenda: 'amarela', paleta: 'preto', moldura: false, enquadrar: 'produto', ctaEstilo: 'fita', precoEstilo: 'de_por', descEstilo: 'fita', descQuando: 'todo' } },
  { id: 'V15', publico: 'A', nome: 'Liquidação', desc: 'Impacto, vermelho, preço em explosão', cfg: { ritmo: 'rapido', legenda: 'impacto', paleta: 'vermelho', moldura: false, enquadrar: 'produto', ctaEstilo: 'pulso', precoEstilo: 'explosao', descEstilo: 'selo' } },
  { id: 'V16', publico: 'F', nome: 'Premium dourado', desc: 'Elegante, cortes calmos, só os números', cfg: { ritmo: 'calmo', legenda: 'elegante', paleta: 'dourado', moldura: false, enquadrar: 'inteiro', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'caixa' } },
  { id: 'V17', publico: 'F', nome: 'Delicado', desc: 'Manuscrita, magenta, cupom', cfg: { ritmo: 'padrao', legenda: 'manuscrita', paleta: 'rosa', moldura: false, enquadrar: 'inteiro', ctaEstilo: 'botao', precoEstilo: 'cupom', descEstilo: 'selo' } },
  { id: 'V18', publico: 'F', nome: 'Neon', desc: 'Brilho roxo, botão pulsando', cfg: { ritmo: 'rapido', legenda: 'neon', paleta: 'roxo', moldura: false, enquadrar: 'produto', ctaEstilo: 'pulso', precoEstilo: 'minimal', descEstilo: 'fita' } },
  { id: 'V19', publico: 'M', nome: 'Parcelado', desc: 'Faixa escura, azul, preço em parcelas', cfg: { ritmo: 'padrao', legenda: 'faixa', paleta: 'azul', moldura: false, enquadrar: 'produto', ctaEstilo: 'botao', precoEstilo: 'parcelado', descEstilo: 'caixa' } },
  { id: 'V20', publico: 'M', nome: 'Marca-texto', desc: 'Palavra destacada, verde, De/Por', cfg: { ritmo: 'padrao', legenda: 'destaque', paleta: 'verde', moldura: false, enquadrar: 'produto', ctaEstilo: 'seta', precoEstilo: 'de_por', descEstilo: 'selo' } },
  { id: 'V21', publico: 'A', nome: 'Palavra por palavra', desc: 'Uma palavra por vez, laranja', cfg: { ritmo: 'rapido', legenda: 'palavra', paleta: 'laranja', moldura: false, enquadrar: 'produto', ctaEstilo: 'fita', precoEstilo: 'explosao', descEstilo: 'fita', descQuando: 'inicio' } },
  { id: 'V22', publico: 'A', nome: 'Contorno', desc: 'Contorno turquesa, imagem inteira', cfg: { ritmo: 'auto', legenda: 'contorno_cor', paleta: 'turquesa', moldura: false, enquadrar: 'inteiro', ctaEstilo: 'caixa', precoEstilo: 'etiqueta', descEstilo: 'selo' } },
  { id: 'V23', publico: 'A', nome: 'Oferta amarela', desc: 'Moldura, impacto, cupom', cfg: { ritmo: 'rapido', legenda: 'impacto', paleta: 'amarelo', moldura: true, enquadrar: 'produto', ctaEstilo: 'seta', precoEstilo: 'cupom', descEstilo: 'fita' } },
  { id: 'V24', publico: 'M', nome: 'Sóbrio', desc: 'Faixa escura, preto, cortes calmos', cfg: { ritmo: 'calmo', legenda: 'faixa', paleta: 'preto', moldura: false, enquadrar: 'inteiro', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'selo' } },
  { id: 'V25', publico: 'M', nome: 'Urbano', desc: 'Impacto, preto, seta, só os números', cfg: { ritmo: 'rapido', legenda: 'impacto', paleta: 'preto', moldura: false, enquadrar: 'produto', ctaEstilo: 'seta', precoEstilo: 'minimal', descEstilo: 'selo' } },
  { id: 'V26', publico: 'M', nome: 'Esportivo', desc: 'Palavra por palavra, azul, explosão', cfg: { ritmo: 'rapido', legenda: 'palavra', paleta: 'azul', moldura: false, enquadrar: 'produto', ctaEstilo: 'pulso', precoEstilo: 'explosao', descEstilo: 'fita' } },
];
// o que pode ser travado (fica igual ao matriz em todas as versões)
export const TRAVAS = { legenda: 'Legenda', paleta: 'Cores', ctaEstilo: 'Estilo do CTA', ctaTexto: 'Texto do CTA', precoEstilo: 'Estilo do preço', descEstilo: 'Estilo do desconto', moldura: 'Moldura', enquadrar: 'Enquadramento', ritmo: 'Ritmo dos cortes', descQuando: 'Hora do desconto', musica: 'Música' };
// campos que seguem a trava de outro (a cor própria vai com as cores, os textos do CTA com o texto do CTA...)
const TRAVA_DE = { corPers: 'paleta', ctaTopTxt: 'ctaTexto', ctaBigTxt: 'ctaTexto', precoChamada: 'precoEstilo' };

// metas (configuráveis)
export const METAS = { abertura: 3, sobreposicaoMax: 0.30, hashMin: 12, tentativas: 4 };

// ajustes de um perfil, respeitando as travas
export function ajustesDoPerfil(perfil, travas = {}) {
  const out = {};
  for (const [k, v] of Object.entries(perfil.cfg || {})) if (!travas[TRAVA_DE[k] || k] && v != null) out[k] = v;
  return out;
}

// ---------- composição ----------
// trechos de vídeo cru usados por um plano: [{ v, a, b, shot }]
export function trechos(plan) {
  // v93: o take do brinde não conta: cada brinde tem poucos takes e entra em todos os vídeos na palavra dele
  return (plan || []).filter(p => p && !p.faltou && p.videoId && !p.brinde).map(p => ({ v: p.videoId, a: +p.in, b: +(p.out ?? p.in), shot: p.shotId }));
}
const somaDur = (T) => T.reduce((s, x) => s + Math.max(0, x.b - x.a), 0);
// quanto do criativo A está também no B (em fração do menor dos dois)
export function sobreposicao(A, B) {
  const TA = Array.isArray(A) ? A : trechos(A.plan), TB = Array.isArray(B) ? B : trechos(B.plan);
  let comum = 0;
  for (const x of TA) for (const y of TB) if (x.v === y.v) comum += Math.max(0, Math.min(x.b, y.b) - Math.max(x.a, y.a));
  const base = Math.min(somaDur(TA), somaDur(TB));
  return base > 0 ? Math.min(1, comum / base) : 0;
}
// mesma sequência de takes do começo ao fim
export const mesmaSequencia = (A, B) => { const a = trechos(A.plan).map(x => x.shot).join('|'), b = trechos(B.plan).map(x => x.shot).join('|'); return !!a && a === b; };

// abertura: os takes dos primeiros `seg` segundos
export function abertura(plan, slots, seg = METAS.abertura) {
  const out = [];
  (slots || []).forEach((s, k) => { const p = plan[k]; if (s.t0 < seg - 1e-3 && p && !p.faltou) out.push({ k, v: p.videoId, a: +p.in, b: +(p.in + Math.min(s.t1, seg) - s.t0), shot: p.shotId }); });
  return out;
}
// duas aberturas são equivalentes quando começam no mesmo take (ou no mesmo trecho do vídeo cru), quando a
// sequência da abertura é a mesma, ou quando o primeiro quadro é praticamente a mesma imagem.
// Mudar só a cor, o zoom ou a velocidade do mesmo take não torna a abertura diferente.
export function aberturaEquivalente(A, B) {
  const a = A.abertura || [], b = B.abertura || [];
  if (!a.length || !b.length) return { igual: false };
  if (a[0].shot === b[0].shot) return { igual: true, motivo: 'começa no mesmo take' };
  if (a[0].v === b[0].v && Math.abs(a[0].a - b[0].a) < 1.5) return { igual: true, motivo: 'começa no mesmo trecho do vídeo' };
  if (a.map(x => x.shot).join('|') === b.map(x => x.shot).join('|')) return { igual: true, motivo: 'mesma sequência de abertura' };
  if (A.hash && B.hash && distancia(A.hash, B.hash) < METAS.hashMin) return { igual: true, motivo: 'primeiro quadro quase igual' };
  return { igual: false };
}

// ---------- imagem: "impressão digital" do primeiro quadro (dHash 64 bits), sem IA ----------
export function dHash(fonte) {
  const c = document.createElement('canvas'); c.width = 9; c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.drawImage(fonte, 0, 0, 9, 8);
  const d = g.getImageData(0, 0, 9, 8).data, cinza = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += cinza((y * 9 + x) * 4) > cinza((y * 9 + x + 1) * 4) ? '1' : '0';
  return bits;
}
export const distancia = (h1, h2) => { let n = 0; for (let i = 0; i < Math.min(h1.length, h2.length); i++) if (h1[i] !== h2[i]) n++; return n; };

// ---------- conferência de uma composição contra as anteriores ----------
// grupo = versões já feitas desta voz; outros = versões de outras vozes (aberturas só se der)
export function conferir(nova, grupo, outros = [], metas = METAS) {
  const problemas = [];
  for (const x of grupo) {
    const ab = aberturaEquivalente(nova, x);
    if (ab.igual) problemas.push({ tipo: 'abertura', com: x.nome, motivo: ab.motivo, trechos: nova.abertura });
    const s = sobreposicao(nova.trechos, x.trechos);
    if (s > metas.sobreposicaoMax) problemas.push({ tipo: 'sobreposicao', com: x.nome, valor: s });
    if (mesmaSequencia(nova, x)) problemas.push({ tipo: 'sequencia', com: x.nome });
  }
  const avisos = [];
  for (const x of outros) { const ab = aberturaEquivalente(nova, x); if (ab.igual) { avisos.push({ tipo: 'abertura_outra_voz', com: x.nome, motivo: ab.motivo }); break; } }
  const maior = grupo.reduce((m, x) => Math.max(m, sobreposicao(nova.trechos, x.trechos)), 0);
  return { ok: !problemas.length, problemas, avisos, maiorSobreposicao: maior };
}

// ---------- nomes ----------
const limpo = (s) => String(s || 'criativo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').toUpperCase() || 'CRIATIVO';
export const nomeDoCriativo = (produto, iVoz, iVar, tipo = 'VOZ') => `${limpo(produto)}_${tipo}${String(iVoz + 1).padStart(2, '0')}_VAR${String(iVar + 1).padStart(2, '0')}`;

// ---------- identidade estável (cache e retomada) ----------
export function chave(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 ^= c; h1 = Math.imul(h1, 0x01000193); h2 = Math.imul(h2 ^ c, 0x5bd1e995); h2 ^= h2 >>> 13; }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}
// impressão da narração matriz (para saber se a voz convertida guardada ainda vale)
export function chaveDoAudio(samples, sampleRate) {
  const n = samples.length, passo = Math.max(1, Math.floor(n / 4000)); let s = `${n}|${sampleRate}|`;
  for (let i = 0; i < n; i += passo) s += Math.round(samples[i] * 1000) + ',';
  return chave(s);
}

// ---------- estimativas ----------
// Voice Changer: ~1.000 créditos por minuto de áudio processado
export const creditosDaVoz = (durSeg) => Math.ceil(durSeg / 60 * 1000);

// ---------- áudio: WAV 16 bits para mandar ao Voice Changer (cabe no limite de envio do site) ----------
export function wavMono16(samples, sr) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Uint8Array(buf);
}
export function base64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
