import { temClaude, temEleven, temSenha } from './_comum.js';
import { provedoresReserva } from './_reserva.js';

// O que este site tem configurado (sem revelar nenhuma chave).
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ claude: temClaude() && temSenha(), eleven: temEleven() && temSenha(), gemini: !!process.env.GEMINI_API_KEY && temSenha(), whisper: !!process.env.GROQ_API_KEY && temSenha(), voxcpm: !!process.env.VOXCPM_URL && temSenha(), reserva: temSenha() ? provedoresReserva() : [], senha: temSenha() });
}
