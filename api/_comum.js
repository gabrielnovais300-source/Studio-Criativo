// Ajudantes das funções do site. As chaves ficam só nas variáveis do projeto na Vercel, nunca na página.
import crypto from 'node:crypto';

export const temClaude = () => !!process.env.ANTHROPIC_API_KEY;
export const temEleven = () => !!process.env.ELEVENLABS_API_KEY;
export const temSenha = () => !!process.env.ACESSO;

// Sem senha definida, as funções pagas ficam desligadas: qualquer pessoa com o link gastaria as suas chaves.
export function exigirSenha(req, res) {
  const certa = process.env.ACESSO || '';
  if (!certa) { res.status(503).json({ erro: 'Defina a variável ACESSO (senha do estúdio) no projeto da Vercel para liberar o Claude e o ElevenLabs.' }); return false; }
  // a página manda a senha codificada (pode ter acento ou ç, que não cabem num cabeçalho HTTP)
  let veio = String(req.headers['x-acesso'] || ''); try { veio = decodeURIComponent(veio); } catch {}
  const a = crypto.createHash('sha256').update(veio).digest(), b = crypto.createHash('sha256').update(certa).digest();
  if (!crypto.timingSafeEqual(a, b)) { res.status(401).json({ erro: 'Senha de acesso inválida.' }); return false; }
  return true;
}

export function soPost(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).json({ erro: 'Use POST.' }); return false; }
  return true;
}

export function corpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
