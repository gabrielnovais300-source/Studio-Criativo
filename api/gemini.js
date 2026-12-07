import { exigirSenha, soPost, corpo } from './_comum.js';
import { promptRoteiros, lerRoteiros } from '../js/roteiros.js';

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
async function roteiros(b, H, res) {
  const brief = String(b.brief || '').trim(), base = String(b.base || '').trim();
  if (brief.length < 15 && base.length < 40) { res.status(400).json({ erro: 'Descreva o produto e a oferta (ou escreva um roteiro-base) para eu criar as versões.' }); return; }
  const n = Math.min(6, Math.max(2, +b.n || 4));
  const prompt = promptRoteiros({ brief, base, n, seg: b.seg, publico: b.publico });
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
  // Sem falha: cada pedido tenta de novo quando o Google devolve limite (429), sobrecarga (500/503), tempo esgotado
  // ou resposta sem áudio; se o modelo escolhido continuar falhando, passa para o próximo, com a MESMA voz.
  const ordem = [modelo, ...['gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'].filter(m => m !== modelo)];
  const t0 = Date.now(), LIMITE = 250000, tentativas = [];
  let ultimo = { status: 502, erro: 'O Gemini não devolveu áudio.' };
  for (const m of ordem) {
    for (let k = 0; k < 3; k++) {
      if (Date.now() - t0 > LIMITE) break;
      const r = await falar(m, texto, voz, estilo, H).catch(e => ({ erro: 'Não consegui falar com o Gemini: ' + (e && e.message ? e.message : e), status: 502, deNovo: true }));
      if (r.wav) {
        res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Modelo', m); res.setHeader('X-Tentativas', String(tentativas.length + 1));
        res.status(200).send(r.wav); return;
      }
      tentativas.push(`${m}: ${r.erro}`); ultimo = r;
      if (r.fatal) { res.status(r.status).json({ erro: r.erro }); return; }   // chave inválida, projeto suspenso, texto recusado
      if (!r.deNovo) break;                                                  // erro deste modelo: vai para o próximo
      await new Promise(ok => setTimeout(ok, r.status === 429 ? 4000 * (k + 1) : 1500 * (k + 1)));
    }
  }
  res.status(ultimo.status === 429 ? 429 : 502).json({ erro: ultimo.erro, tentativas: tentativas.slice(-6) });
}

async function falar(modelo, texto, voz, estilo, H) {
  let r;
  if (modelo.startsWith('gemini-3.8')) {
    // 3.8: API de interações; o estilo vai em speech_metadata e o texto é a transcrição literal. Uma marcação no
    // começo do texto (ex.: "[high energy/active]", o jeito do 3.1) vira direção de voz, para não ser lida em voz alta.
    const tag = /^\s*\[([^\]]{2,60})\]\s*/.exec(texto);
    if (tag) { texto = texto.slice(tag[0].length); estilo = `${estilo || ''}\nDelivery: ${tag[1]}`.trim(); }
    r = await fetch(`${BASE}/interactions`, {
      method: 'POST', headers: H, signal: AbortSignal.timeout(120000),
      body: JSON.stringify({
        model: modelo,
        input: [{ type: 'user_input', content: [{ type: 'text', text: texto, ...(estilo ? { annotations: [{ type: 'speech_metadata', style: estilo }] } : {}) }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: voz }] },
      }),
    });
  } else {
    // 3.1 preview (o do AI Studio): generateContent com o perfil de áudio + notas do diretor + transcrição
    const prompt = (estilo ? estilo.trim() + '\n\n' : '') + '#### TRANSCRIPT\n' + texto;
    r = await fetch(`${BASE}/models/${modelo}:generateContent`, {
      method: 'POST', headers: H, signal: AbortSignal.timeout(120000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } },
      }),
    });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const erro = (j.error && (j.error.message || j.error.status)) || `Erro ${r.status} do Gemini`;
    const fatal = r.status === 401 || (r.status === 403 && /suspend|denied|API key|permission/i.test(erro)) || /API key not valid/i.test(erro);
    return { erro, status: r.status === 429 ? 429 : fatal ? r.status : 502, fatal, deNovo: [408, 429, 500, 502, 503, 504].includes(r.status) };
  }
  const a = acharAudio(j);
  if (!a) {
    const motivo = j.candidates && j.candidates[0] && j.candidates[0].finishReason;
    if (/SAFETY|PROHIBITED|BLOCKLIST/i.test(motivo || '')) return { erro: `O Gemini recusou este texto (${motivo}).`, status: 422, fatal: true };
    return { erro: 'O Gemini não devolveu áudio' + (motivo ? ` (${motivo})` : '') + '.', status: 502, deNovo: true };
  }
  return { wav: paraWav(a.data, a.mime) };
}
