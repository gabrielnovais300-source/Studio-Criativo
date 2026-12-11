import { exigirSenha, soPost, corpo } from './_comum.js';

export const config = { maxDuration: 300 };

// VoxCPM2 (código aberto, Apache-2.0): clona a voz de um áudio de referência ou cria uma voz por descrição.
// O modelo roda num servidor seu (GPU) com a API do Nano-vLLM-VoxCPM (POST /generate, a mesma do demo
// oficial), apontado por VOXCPM_URL (e VOXCPM_KEY, se o servidor pedir). Esta função só repassa a chamada,
// para a chave não ir à página. No Mac, o app do estúdio sobe esse servidor localmente (sem este repasse).
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  const base = String(process.env.VOXCPM_URL || '').replace(/\/+$/, '');
  if (!base) { res.status(503).json({ erro: 'Falta a variável VOXCPM_URL (endereço do servidor VoxCPM) no projeto da Vercel.' }); return; }
  const H = { 'content-type': 'application/json' }; if (process.env.VOXCPM_KEY) H.authorization = `Bearer ${process.env.VOXCPM_KEY}`;
  const b = corpo(req);
  try {
    if (b.acao === 'info') {
      const r = await fetch(`${base}/info`, { headers: H, signal: AbortSignal.timeout(10000) }).catch(() => null);
      res.status(200).json({ ok: !!(r && r.ok), info: r && r.ok ? await r.json().catch(() => ({})) : null }); return;
    }
    if (b.acao === 'asr') {
      const r = await fetch(`${base}/asr`, { method: 'POST', headers: H, body: JSON.stringify({ wav_base64: String(b.wav_base64 || ''), wav_format: String(b.wav_format || 'wav') }), signal: AbortSignal.timeout(60000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { res.status(502).json({ erro: j.detail || j.error || `Erro ${r.status} do servidor VoxCPM` }); return; }
      res.status(200).json({ text: j.text || '' }); return;
    }
    if (b.acao === 'gerar') {
      const texto = String(b.texto || '').slice(0, 1200);
      if (!texto) { res.status(400).json({ erro: 'Faltou o texto.' }); return; }
      const corpoApi = { target_text: b.control && !b.prompt_text ? `(${String(b.control).slice(0, 200)})${texto}` : texto, cfg_value: Math.max(1, Math.min(3, +b.cfg || 2)) };
      if (b.ref_wav_base64) { corpoApi.ref_audio_wav_base64 = String(b.ref_wav_base64); corpoApi.ref_audio_wav_format = String(b.ref_fmt || 'wav'); }
      if (b.ref_wav_base64 && b.prompt_text) { corpoApi.prompt_wav_base64 = String(b.ref_wav_base64); corpoApi.prompt_wav_format = String(b.ref_fmt || 'wav'); corpoApi.prompt_text = String(b.prompt_text).slice(0, 1200); }
      const r = await fetch(`${base}/generate`, { method: 'POST', headers: H, body: JSON.stringify(corpoApi), signal: AbortSignal.timeout(280000) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); res.status(r.status === 429 ? 429 : 502).json({ erro: j.detail || j.error || `Erro ${r.status} do servidor VoxCPM` }); return; }
      const buf = Buffer.from(await r.arrayBuffer());
      const tipo = r.headers.get('content-type') || 'audio/mpeg';
      res.setHeader('content-type', tipo); res.setHeader('x-formato', /wav/.test(tipo) ? 'wav' : 'mp3');
      res.status(200).send(buf); return;
    }
    res.status(400).json({ erro: 'Ação desconhecida.' });
  } catch (e) {
    res.status(e && e.name === 'TimeoutError' ? 504 : 502).json({ erro: e && e.name === 'TimeoutError' ? 'O servidor VoxCPM demorou demais.' : (e && e.message) || String(e) });
  }
}
