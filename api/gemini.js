import { exigirSenha, soPost, corpo } from './_comum.js';

export const config = { maxDuration: 300 };
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODELOS = new Set(['gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
const VOZ_OK = /^[A-Za-z]{3,20}$/;

// PCM 16-bit mono (o que o Gemini 3.1 devolve) → WAV com cabeçalho
function pcmParaWav(pcm, taxa = 24000, canais = 1, bits = 16) {
  const h = Buffer.alloc(44), byteRate = taxa * canais * bits / 8, bloco = canais * bits / 8;
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(canais, 22); h.writeUInt32LE(taxa, 24);
  h.writeUInt32LE(byteRate, 28); h.writeUInt16LE(bloco, 32); h.writeUInt16LE(bits, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const ehWav = (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE';
function paraWav(b64, mime = '') {
  const b = Buffer.from(b64, 'base64');
  if (ehWav(b) || /wav/i.test(mime)) return b;
  const taxa = +(/rate=(\d+)/i.exec(mime) || [])[1] || 24000;
  return pcmParaWav(b, taxa);
}
// procura o 1º pedaço de áudio em base64 em qualquer formato de resposta (3.1 e 3.8 diferem)
function acharAudio(o, d = 0) {
  if (!o || typeof o !== 'object' || d > 8) return null;
  const mime = o.mimeType || o.mime_type || '';
  if (typeof o.data === 'string' && o.data.length > 1000 && (!mime || /audio|l16|pcm|wav/i.test(mime))) return { data: o.data, mime };
  for (const v of Array.isArray(o) ? o : Object.values(o)) { const r = acharAudio(v, d + 1); if (r) return r; }
  return null;
}

// ---------- roteiros: várias versões do mesmo produto, na estrutura dos criativos de referência ----------
const MODELOS_TEXTO = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
function acharTexto(j) { try { return (j.candidates[0].content.parts || []).map(p => p.text || '').join(''); } catch { return ''; } }
function lerRoteiros(txt) {
  const t = String(txt || '').replace(/```(?:json)?/gi, ''); const i = t.indexOf('{'), f = t.lastIndexOf('}'); if (i < 0 || f <= i) return [];
  let o; try { o = JSON.parse(t.slice(i, f + 1)); } catch { return []; }
  return (Array.isArray(o.roteiros) ? o.roteiros : []).map(r => ({
    angulo: String(r.angulo || '').replace(/\s+/g, ' ').trim().slice(0, 60),
    texto: String(r.texto || '').replace(/\[[^\]]*\]|[*_#`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500),
  })).filter(r => r.texto.split(' ').length >= 30);
}
async function roteiros(b, H, res) {
  const brief = String(b.brief || '').trim().slice(0, 2500), base = String(b.base || '').trim().slice(0, 2500);
  if (brief.length < 15 && base.length < 40) { res.status(400).json({ erro: 'Descreva o produto e a oferta (ou escreva um roteiro-base) para eu criar as versões.' }); return; }
  const n = Math.min(6, Math.max(2, +b.n || 4)), seg = Math.min(60, Math.max(20, +b.seg || 32));
  const min = Math.round(seg * 3.2), max = Math.round(seg * 3.7);
  const publico = b.publico === 'H' ? 'homens' : 'mulheres';
  const prompt = `Você é redator de anúncios curtos em vídeo (Reels e Stories) de moda no Brasil. Escreva ${n} roteiros de NARRAÇÃO diferentes para o mesmo produto. O texto será lido por uma voz, palavra por palavra.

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
  let ultimo = '';
  for (const modelo of MODELOS_TEXTO) {
    const r = await fetch(`${BASE}/models/${modelo}:generateContent`, { method: 'POST', headers: H, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.9 } }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { ultimo = (j.error && (j.error.message || j.error.status)) || `Erro ${r.status} do Gemini`; if (r.status === 401 || r.status === 403) break; continue; }
    const lista = lerRoteiros(acharTexto(j)).slice(0, n);
    if (lista.length >= 2) { res.setHeader('Cache-Control', 'no-store'); res.status(200).json({ roteiros: lista, modelo }); return; }
    ultimo = 'O Gemini respondeu fora do formato.';
  }
  res.status(/quota|rate|429|exhaust/i.test(ultimo) ? 429 : 502).json({ erro: ultimo || 'O Gemini não devolveu os roteiros.' });
}

// Voz do Gemini TTS (Google). A persona/estilo vai como instrução; o texto é falado exatamente como está.
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  if (!process.env.GEMINI_API_KEY) { res.status(503).json({ erro: 'Falta a variável GEMINI_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req);
  if (b.modo === 'roteiros') { try { await roteiros(b, { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' }, res); } catch (e) { res.status(502).json({ erro: 'Não consegui falar com o Gemini: ' + (e && e.message ? e.message : e) }); } return; }
  const texto = String(b.texto || '').trim().slice(0, 6000);
  const voz = VOZ_OK.test(String(b.voz || '')) ? String(b.voz) : 'Fenrir';
  const modelo = MODELOS.has(String(b.modelo)) ? String(b.modelo) : 'gemini-3.1-flash-tts-preview';
  const estilo = String(b.estilo || '').trim().slice(0, 3000);
  if (!texto) { res.status(400).json({ erro: 'Faltou o texto.' }); return; }
  const H = { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' };
  try {
    let r, j;
    if (modelo.startsWith('gemini-3.8')) {
      // 3.8: API de interações; o estilo vai em speech_metadata e o texto é a transcrição literal
      r = await fetch(`${BASE}/interactions`, {
        method: 'POST', headers: H,
        body: JSON.stringify({
          model: modelo,
          input: [{ type: 'user_input', content: [{ type: 'text', text: texto, ...(estilo ? { annotations: [{ type: 'speech_metadata', style: estilo }] } : {}) }] }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice: voz }] },
        }),
      });
    } else {
      // 3.1 preview: generateContent com o perfil de áudio + notas do diretor + transcrição
      const prompt = (estilo ? estilo.trim() + '\n\n' : '') + '#### TRANSCRIPT\n' + texto;
      r = await fetch(`${BASE}/models/${modelo}:generateContent`, {
        method: 'POST', headers: H,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } },
        }),
      });
    }
    j = await r.json().catch(() => ({}));
    if (!r.ok) { const m = (j.error && (j.error.message || j.error.status)) || `Erro ${r.status} do Gemini`; res.status(r.status === 429 ? 429 : 502).json({ erro: m }); return; }
    const a = acharAudio(j);
    if (!a) { const motivo = j.candidates && j.candidates[0] && j.candidates[0].finishReason; res.status(502).json({ erro: 'O Gemini não devolveu áudio' + (motivo ? ` (${motivo})` : '') + '.' }); return; }
    const wav = paraWav(a.data, a.mime);
    res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(wav);
  } catch (e) {
    res.status(502).json({ erro: 'Não consegui falar com o Gemini: ' + (e && e.message ? e.message : e) });
  }
}
