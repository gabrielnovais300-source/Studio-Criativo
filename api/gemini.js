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

// Voz do Gemini TTS (Google). A persona/estilo vai como instrução; o texto é falado exatamente como está.
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  if (!process.env.GEMINI_API_KEY) { res.status(503).json({ erro: 'Falta a variável GEMINI_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req);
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
