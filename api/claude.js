import { exigirSenha, soPost, corpo, temClaude } from './_comum.js';

export const config = { maxDuration: 300 };

// Faz o papel da capacidade "sample" do Claude: texto (+ imagens) → resposta em texto ou JSON.
// Modelo: CLAUDE_MODEL (padrão claude-sonnet-5-5); nas tarefas marcadas como complexas, CLAUDE_MODEL_COMPLEXO.
export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  if (!temClaude()) { res.status(503).json({ erro: 'Falta a variável ANTHROPIC_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req);
  const prompt = String(b.prompt || '').slice(0, 400000);
  if (!prompt) { res.status(400).json({ erro: 'Pedido vazio.' }); return; }
  const imagens = (Array.isArray(b.imagens) ? b.imagens : []).slice(0, 8).filter(i => i && typeof i.data === 'string' && /^image\/(jpeg|png|webp|gif)$/.test(i.media_type || ''));
  const model = b.nivel === 'complex' ? (process.env.CLAUDE_MODEL_COMPLEXO || process.env.CLAUDE_MODEL || 'claude-sonnet-5-5') : (process.env.CLAUDE_MODEL || 'claude-sonnet-5-5');
  const content = [...imagens.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })), { type: 'text', text: prompt }];
  const system = b.json ? 'Responda somente com o JSON pedido, sem nenhum texto antes ou depois e sem bloco de código.' : undefined;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 16000, ...(system ? { system } : {}), messages: [{ role: 'user', content }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j && j.error && j.error.message) || `Erro ${r.status} da API do Claude`;
      res.status(r.status === 429 ? 429 : r.status === 413 ? 413 : 502).json({ erro: msg }); return;
    }
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const truncated = j.stop_reason === 'max_tokens';
    if (!b.json) { res.status(200).json({ text, truncated }); return; }
    const json = lerJson(text);
    if (json === undefined) { res.status(502).json({ erro: 'A resposta do Claude veio fora do formato JSON.', text: text.slice(0, 500) }); return; }
    res.status(200).json({ json, truncated });
  } catch (e) {
    res.status(502).json({ erro: 'Não consegui falar com a API do Claude: ' + (e && e.message ? e.message : e) });
  }
}

// aceita JSON puro, JSON dentro de ```, ou o primeiro array/objeto do texto
function lerJson(t) {
  const s = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch {}
  for (const [a, z] of [['[', ']'], ['{', '}']]) {
    const i = s.indexOf(a), k = s.lastIndexOf(z);
    if (i >= 0 && k > i) { try { return JSON.parse(s.slice(i, k + 1)); } catch {} }
  }
  return undefined;
}
