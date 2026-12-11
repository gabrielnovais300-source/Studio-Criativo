import { temClaude, temEleven, temSenha } from './_comum.js';

// O que este site tem configurado (sem revelar nenhuma chave).
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ claude: temClaude() && temSenha(), eleven: temEleven() && temSenha(), gemini: !!process.env.GEMINI_API_KEY && temSenha(), whisper: !!process.env.GROQ_API_KEY && temSenha(), voxcpm: !!process.env.VOXCPM_URL && temSenha(), senha: temSenha() });
}
