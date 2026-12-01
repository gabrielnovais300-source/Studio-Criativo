// Whisper large-v3 (o modelo completo da OpenAI) rodando na Groq, com o tempo de cada palavra.
// A página manda um trecho da narração (WAV 16 kHz, até ~30 s) e recebe { text, words: [{word, start, end}] }.
// A chave fica só na variável GROQ_API_KEY do projeto na Vercel.
import { exigirSenha, soPost, corpo } from './_comum.js';

const espera = (ms) => new Promise(r => setTimeout(r, ms));

export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  const KEY = process.env.GROQ_API_KEY;
  if (!KEY) { res.status(503).json({ erro: 'Falta a variável GROQ_API_KEY na Vercel (chave em console.groq.com/keys) para usar o Whisper large-v3.', codigo: 'sem_chave' }); return; }
  const b = corpo(req);
  if (!b.audio || typeof b.audio !== 'string') { res.status(400).json({ erro: 'Faltou o áudio.' }); return; }
  const wav = Buffer.from(b.audio, 'base64');
  if (wav.length > 4_000_000) { res.status(413).json({ erro: 'Trecho de áudio grande demais.' }); return; }
  const modelo = b.modelo === 'turbo' ? 'whisper-large-v3-turbo' : 'whisper-large-v3';
  let ultimo = '';
  for (let t = 0; t < 3; t++) {
    const fd = new FormData();
    fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'trecho.wav');
    fd.append('model', modelo);
    fd.append('response_format', 'verbose_json');
    fd.append('timestamp_granularities[]', 'word');
    fd.append('timestamp_granularities[]', 'segment');
    fd.append('language', String(b.idioma || 'pt').slice(0, 5));
    fd.append('temperature', '0');
    if (b.prompt) fd.append('prompt', String(b.prompt).slice(0, 800));
    let r;
    try { r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + KEY }, body: fd }); }
    catch (e) { ultimo = 'Sem conexão com a Groq (' + (e && e.message || e) + ').'; await espera(600 * (t + 1)); continue; }
    if (r.ok) {
      const j = await r.json();
      const words = (j.words || []).map(w => ({ word: String(w.word || '').trim(), start: +w.start, end: +w.end })).filter(w => w.word && Number.isFinite(w.start) && Number.isFinite(w.end));
      res.status(200).json({ text: String(j.text || '').trim(), words, modelo });
      return;
    }
    let msg = ''; try { const j = await r.json(); msg = (j.error && j.error.message) || j.message || ''; } catch {}
    if (r.status === 401 || r.status === 403) { res.status(502).json({ erro: 'A Groq recusou a chave GROQ_API_KEY configurada na Vercel (' + (msg || r.status) + ').', codigo: 'chave' }); return; }
    ultimo = `Groq ${r.status}: ${msg}`;
    if (r.status === 429 || r.status >= 500) { await espera(1200 * (t + 1)); continue; }
    break;
  }
  res.status(502).json({ erro: 'O Whisper large-v3 não respondeu: ' + ultimo });
}
