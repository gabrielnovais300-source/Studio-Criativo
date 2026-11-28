// Voz gerada no Gemini TTS (Google), pela função /api/gemini do site (a chave GEMINI_API_KEY fica na Vercel).
// Persona padrão: "The Game Show Host — A vibrant and theatrical host", adaptada para anúncio em português do Brasil.
export const MODELOS = [
  { id: 'gemini-3.1-flash-tts-preview', nome: 'Gemini 3.1 Flash TTS (preview)' },
  { id: 'gemini-3.8-flash-tts', nome: 'Gemini 3.8 Flash TTS (mais novo)' },
  { id: 'gemini-3.8-flash-lite-tts', nome: 'Gemini 3.8 Flash-Lite TTS (mais rápido)' },
];
// as 30 vozes prontas do Gemini (o idioma vem do próprio texto)
export const VOZES = [
  ['Fenrir', 'empolgado · masculina'], ['Puck', 'animado · masculina'], ['Charon', 'informativo · masculina'], ['Orus', 'firme · masculina'],
  ['Enceladus', 'soprado · masculina'], ['Iapetus', 'claro · masculina'], ['Umbriel', 'descontraído · masculina'], ['Algieba', 'suave · masculina'],
  ['Algenib', 'rouco · masculina'], ['Rasalgethi', 'informativo · masculina'], ['Alnilam', 'firme · masculina'], ['Schedar', 'equilibrado · masculina'],
  ['Achird', 'amigável · masculina'], ['Zubenelgenubi', 'casual · masculina'], ['Sadachbia', 'vivo · masculina'], ['Sadaltager', 'conhecedor · masculina'],
  ['Zephyr', 'brilhante · feminina'], ['Kore', 'firme · feminina'], ['Leda', 'jovem · feminina'], ['Aoede', 'leve · feminina'],
  ['Callirrhoe', 'tranquila · feminina'], ['Autonoe', 'brilhante · feminina'], ['Despina', 'suave · feminina'], ['Erinome', 'clara · feminina'],
  ['Laomedeia', 'animada · feminina'], ['Achernar', 'macia · feminina'], ['Gacrux', 'madura · feminina'], ['Pulcherrima', 'direta · feminina'],
  ['Vindemiatrix', 'gentil · feminina'], ['Sulafat', 'calorosa · feminina'],
].map(([id, desc]) => ({ id, desc }));
export const VOZ_PADRAO = { M: 'Laomedeia', H: 'Fenrir' };

export const ESTILO_PADRAO = `# AUDIO PROFILE: The Game Show Host
A vibrant and theatrical host.

## SCENE
A bright, high-energy television game show studio with a live audience, dramatic stage lights, and suspenseful anticipation before a big reveal. This is a short social-media ad read in Brazilian Portuguese.

## DIRECTOR'S NOTES
- Language: Brazilian Portuguese (pt-BR), natural Brazilian accent; read the transcript exactly as written.
- Style: Vibrant, theatrical, charismatic, larger-than-life broadcast delivery, warm smile in the voice.
- Pacing: Energetic and punchy, with short dramatic pauses to build suspense before the price and the offer.
- Articulation: Crisp and projected, emphasizing product details, prices and the call to action.`;

const WEB = () => (typeof window !== 'undefined' && window.__estudioWeb) || null;
export async function disponivel() { const w = WEB(); if (!w) return false; try { const st = await w.status; return !!(st && st.gemini); } catch { return false; } }

export function errorText(e) {
  const m = e && e.message ? String(e.message) : '';
  if (e && e.code === 'not_granted') return 'Falta a senha de acesso do estúdio (variável ACESSO).';
  if (e && e.code === 'rate_limited') return 'O Gemini pediu para esperar um pouco (limite de uso). Tente de novo em instantes.';
  return 'O Gemini não gerou a voz' + (m ? `: ${m.slice(0, 240)}` : '.');
}

export async function generate({ texto, voz, modelo, estilo }, onStep = () => {}) {
  const w = WEB(); if (!w) { const e = new Error('Gerar voz com o Gemini funciona no site (Vercel) com a chave GEMINI_API_KEY.'); e.code = 'not_granted'; throw e; }
  onStep('Pedindo a narração ao Gemini…', 0.03);
  const t0 = Date.now(); const tick = setInterval(() => onStep(`Gerando a voz no Gemini… ${Math.round((Date.now() - t0) / 1000)} s`, Math.min(0.85, 0.05 + (Date.now() - t0) / 40000)), 1000);
  try {
    const buf = await w.api('gemini', { texto, voz, modelo, estilo }, { binario: true });
    return { bytes: new Uint8Array(buf), ext: 'wav', type: 'audio/wav' };
  } finally { clearInterval(tick); }
}
