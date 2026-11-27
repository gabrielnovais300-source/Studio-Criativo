import { exigirSenha, soPost, corpo, temEleven } from './_comum.js';

export const config = { maxDuration: 300 };
const BASE = 'https://api.elevenlabs.io';

// Faz o papel do conector do ElevenLabs: lista as vozes da sua conta e gera a narração em MP3.
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  if (!temEleven()) { res.status(503).json({ erro: 'Falta a variável ELEVENLABS_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req); const H = { 'xi-api-key': process.env.ELEVENLABS_API_KEY };
  try {
    if (b.acao === 'vozes') {
      const r = await fetch(`${BASE}/v2/voices?page_size=100${b.search ? '&search=' + encodeURIComponent(String(b.search).slice(0, 60)) : ''}`, { headers: H });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { res.status(502).json({ erro: (j.detail && (j.detail.message || j.detail)) || `Erro ${r.status} do ElevenLabs` }); return; }
      let voices = (j.voices || []).map(v => ({ voice_id: v.voice_id, name: v.name, description: v.description || (v.labels && v.labels.description) || '', gender: (v.labels && v.labels.gender) || '' }));
      if (b.gender) { const g = voices.filter(v => !v.gender || v.gender === b.gender); if (g.length) voices = g; }
      res.status(200).json({ voices }); return;
    }
    if (b.acao === 'tts') {
      const text = String(b.text || '').slice(0, 5000), voice = String(b.voice_id || '').replace(/[^A-Za-z0-9]/g, '');
      if (!text || !voice) { res.status(400).json({ erro: 'Faltou o texto ou a voz.' }); return; }
      const r = await fetch(`${BASE}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
        method: 'POST', headers: { ...H, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text, model_id: String(b.model_id || 'eleven_multilingual_v2'), language_code: 'pt' }),
      });
      if (!r.ok) { const j = await r.json().catch(() => ({})); res.status(r.status === 429 ? 429 : 502).json({ erro: (j.detail && (j.detail.message || j.detail)) || `Erro ${r.status} do ElevenLabs` }); return; }
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(buf); return;
    }
    res.status(400).json({ erro: 'Ação desconhecida.' });
  } catch (e) {
    res.status(502).json({ erro: 'Não consegui falar com o ElevenLabs: ' + (e && e.message ? e.message : e) });
  }
}
