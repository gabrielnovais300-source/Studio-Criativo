import { exigirSenha, soPost, corpo, temEleven } from './_comum.js';

export const config = { maxDuration: 300 };
const BASE = 'https://api.elevenlabs.io';

// Faz o papel do conector do ElevenLabs: lista as vozes da sua conta, gera a narração em MP3 e troca a voz de
// uma narração pronta (Voice Changer).
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  if (!temEleven()) { res.status(503).json({ erro: 'Falta a variável ELEVENLABS_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req); const H = { 'xi-api-key': process.env.ELEVENLABS_API_KEY };
  try {
    if (b.acao === 'vozes') {
      // todas as vozes da conta (as suas, as prontas e as salvas da biblioteca), página por página
      let voices = [], token = '';
      for (let pg = 0; pg < 6; pg++) {
        const q = `page_size=100${token ? '&next_page_token=' + encodeURIComponent(token) : ''}${b.search ? '&search=' + encodeURIComponent(String(b.search).slice(0, 60)) : ''}`;
        const r = await fetch(`${BASE}/v2/voices?${q}`, { headers: H });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { res.status(502).json({ erro: (j.detail && (j.detail.message || j.detail)) || `Erro ${r.status} do ElevenLabs` }); return; }
        for (const v of j.voices || []) {
          const L = v.labels || {}, ver = Array.isArray(v.verified_languages) ? v.verified_languages : [];
          voices.push({ voice_id: v.voice_id, name: v.name, description: v.description || L.description || '', gender: L.gender || '', accent: L.accent || '', age: L.age || '',
            language: [L.language, ...ver.map(x => [x.language, x.accent, x.locale].filter(Boolean).join('-'))].filter(Boolean).join(','), category: v.category || '' });
        }
        if (!j.has_more || !j.next_page_token) break; token = j.next_page_token;
      }
      if (b.gender) { const g = voices.filter(v => !v.gender || v.gender === b.gender); if (g.length) voices = g; }
      res.status(200).json({ voices }); return;
    }
    if (b.acao === 'tts') {
      const text = String(b.text || '').slice(0, 5000), voice = String(b.voice_id || '').replace(/[^A-Za-z0-9]/g, '');
      if (!text || !voice) { res.status(400).json({ erro: 'Faltou o texto ou a voz.' }); return; }
      let ultimo = null;
      for (let k = 0; k < 3; k++) {
        const r = await fetch(`${BASE}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
          method: 'POST', headers: { ...H, 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({ text, model_id: String(b.model_id || 'eleven_multilingual_v2'), language_code: 'pt' }), signal: AbortSignal.timeout(120000),
        }).catch(e => ({ ok: false, status: 504, json: async () => ({ detail: { message: String(e && e.message || e) } }) }));
        if (r.ok) {
          const buf = Buffer.from(await r.arrayBuffer());
          res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Tentativas', String(k + 1));
          res.status(200).send(buf); return;
        }
        const j = await r.json().catch(() => ({}));
        const msg = (j.detail && (j.detail.message || (typeof j.detail === 'string' ? j.detail : j.detail.status))) || `Erro ${r.status} do ElevenLabs`;
        ultimo = { status: r.status, erro: msg };
        if ([400, 401, 402, 403, 404, 422].includes(r.status) || /quota|credits|insufficient/i.test(msg)) break; // não adianta repetir
        await new Promise(ok => setTimeout(ok, r.status === 429 ? 5000 * (k + 1) : 2000 * (k + 1)));
      }
      const st = /quota|credits|insufficient/i.test(ultimo.erro) || ultimo.status === 402 ? 402 : ultimo.status === 429 ? 429 : [400, 404, 422].includes(ultimo.status) ? 422 : 502;
      res.status(st).json({ erro: ultimo.erro, codigo: st === 402 ? 'sem_creditos_voz' : st === 422 ? 'voz_recusada' : undefined }); return;
    }
    if (b.acao === 'trocar') {
      // Voice Changer (speech-to-speech): a narração matriz vira a mesma fala na voz escolhida, com a mesma
      // interpretação, ritmo e pausas. Áudio chega em WAV (base64) e volta em MP3.
      const voice = String(b.voice_id || '').replace(/[^A-Za-z0-9]/g, '');
      const audio = Buffer.from(String(b.audio || ''), 'base64');
      if (!voice || audio.length < 1000) { res.status(400).json({ erro: 'Faltou a voz ou o áudio da narração.' }); return; }
      let ultimo = null;
      for (let k = 0; k < 4; k++) {
        const f = new FormData();
        f.append('audio', new Blob([audio], { type: 'audio/wav' }), 'narracao.wav');
        f.append('model_id', String(b.model_id || 'eleven_multilingual_sts_v2'));
        f.append('remove_background_noise', 'false');
        if (Number.isInteger(b.seed)) f.append('seed', String(b.seed >>> 0));
        if (b.voice_settings) f.append('voice_settings', JSON.stringify(b.voice_settings));
        const r = await fetch(`${BASE}/v1/voice-changer/${voice}?output_format=mp3_44100_128`, { method: 'POST', headers: { ...H, accept: 'audio/mpeg' }, body: f, signal: AbortSignal.timeout(120000) }).catch(e => ({ ok: false, status: 599, json: async () => ({ detail: { message: String(e && e.message || e) } }) }));
        if (r.ok) {
          const buf = Buffer.from(await r.arrayBuffer());
          res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Tentativas', String(k + 1));
          res.status(200).send(buf); return;
        }
        const j = await r.json().catch(() => ({}));
        const msg = (j.detail && (j.detail.message || (typeof j.detail === 'string' ? j.detail : j.detail.status))) || `Erro ${r.status} do ElevenLabs`;
        ultimo = { status: r.status, erro: msg };
        // créditos acabaram, chave inválida, voz que não existe ou não permite: não adianta repetir
        if ([400, 401, 402, 403, 404, 422].includes(r.status) || /quota|credits|insufficient/i.test(msg)) break;
        await new Promise(ok => setTimeout(ok, r.status === 429 ? 5000 * (k + 1) : 2000 * (k + 1)));
      }
      const st = ultimo.status === 429 ? 429 : [401, 402, 403].includes(ultimo.status) || /quota|credits/i.test(ultimo.erro) ? 402 : 502;
      res.status(st).json({ erro: ultimo.erro, codigo: st === 402 ? 'sem_creditos_voz' : undefined }); return;
    }
    res.status(400).json({ erro: 'Ação desconhecida.' });
  } catch (e) {
    res.status(502).json({ erro: 'Não consegui falar com o ElevenLabs: ' + (e && e.message ? e.message : e) });
  }
}
