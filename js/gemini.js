// Voz gerada no Gemini TTS (Google), pela função /api/gemini do site (a chave GEMINI_API_KEY fica na Vercel).
// Persona padrão: "The Game Show Host — A vibrant and theatrical host", adaptada para anúncio em português do Brasil.
export const MODELOS = [
  { id: 'gemini-3.1-flash-tts-preview', nome: 'Gemini 3.1 Flash TTS (preview)' },
  { id: 'gemini-3.8-flash-tts', nome: 'Gemini 3.8 Flash TTS (mais novo)' },
  { id: 'gemini-3.8-flash-lite-tts', nome: 'Gemini 3.8 Flash-Lite TTS (mais rápido)' },
];
// as 30 vozes prontas do Gemini, com o jeito e o tom que o AI Studio mostra (o idioma vem do próprio texto)
export const VOZES = [
  ['Achernar', 'macia · tom agudo', 'F'], ['Achird', 'amigável · tom médio-grave', 'M'], ['Algenib', 'rouca · tom grave', 'M'], ['Algieba', 'suave · tom grave', 'M'],
  ['Alnilam', 'firme · tom médio-grave', 'M'], ['Aoede', 'leve · tom médio', 'F'], ['Autonoe', 'brilhante · tom médio', 'F'], ['Callirrhoe', 'tranquila · tom médio', 'F'],
  ['Charon', 'informativa · tom grave', 'M'], ['Despina', 'suave · tom médio', 'F'], ['Enceladus', 'soprada · tom grave', 'M'], ['Erinome', 'clara · tom médio', 'F'],
  ['Fenrir', 'empolgada · tom médio-grave', 'M'], ['Gacrux', 'madura · tom médio', 'F'], ['Iapetus', 'clara · tom médio-grave', 'M'], ['Kore', 'firme · tom médio', 'F'],
  ['Laomedeia', 'animada · tom agudo', 'F'], ['Leda', 'jovem · tom agudo', 'F'], ['Orus', 'firme · tom médio-grave', 'M'], ['Puck', 'animada · tom médio', 'M'],
  ['Pulcherrima', 'direta · tom médio', 'F'], ['Rasalgethi', 'informativa · tom médio', 'M'], ['Sadachbia', 'viva · tom grave', 'M'], ['Sadaltager', 'conhecedora · tom médio', 'M'],
  ['Schedar', 'equilibrada · tom médio-grave', 'M'], ['Sulafat', 'calorosa · tom médio', 'F'], ['Umbriel', 'descontraída · tom médio-grave', 'M'], ['Vindemiatrix', 'gentil · tom médio', 'F'],
  ['Zephyr', 'brilhante · tom agudo', 'F'], ['Zubenelgenubi', 'casual · tom médio-grave', 'M'],
].map(([id, desc, sexo]) => ({ id, sexo, desc: desc + (sexo === 'F' ? ' · feminina' : ' · masculina') }));
export const TAG_PADRAO = '[high energy/active]';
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

export async function generate({ texto, voz, modelo, estilo, tag }, onStep = () => {}) {
  const w = WEB(); if (!w) { const e = new Error('Gerar voz com o Gemini funciona no site (Vercel) com a chave GEMINI_API_KEY.'); e.code = 'not_granted'; throw e; }
  onStep('Pedindo a narração ao Gemini…', 0.03);
  const t0 = Date.now(); const tick = setInterval(() => onStep(`Gerando a voz no Gemini… ${Math.round((Date.now() - t0) / 1000)} s`, Math.min(0.85, 0.05 + (Date.now() - t0) / 40000)), 1000);
  try {
    // a marcação de estilo vai no começo do texto (como no AI Studio); nos modelos 3.8 ela entra na direção da voz
    const t = String(tag || '').trim(), m38 = String(modelo || '').startsWith('gemini-3.8');
    const buf = await w.api('gemini', { texto: t && !m38 ? `${t} ${texto}` : texto, voz, modelo, estilo: t && m38 ? `${estilo || ''}\nDelivery: ${t.replace(/[\[\]]/g, '')}`.trim() : estilo }, { binario: true });
    return { bytes: new Uint8Array(buf), ext: 'wav', type: 'audio/wav' };
  } finally { clearInterval(tick); }
}

// Várias versões de roteiro para o mesmo produto (texto do Gemini, mesma chave). Devolve [{ angulo, texto }].
export async function roteiros({ brief, base, n, seg, publico }) {
  const w = WEB(); if (!w) { const e = new Error('Criar roteiros com o Gemini funciona no site (Vercel) com a chave GEMINI_API_KEY.'); e.code = 'not_granted'; throw e; }
  const r = await w.api('gemini', { modo: 'roteiros', brief, base, n, seg, publico });
  return (r && r.roteiros) || [];
}
