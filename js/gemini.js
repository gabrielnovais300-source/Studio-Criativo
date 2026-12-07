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
- Pacing: Energetic, punchy and continuous: one sentence flows right into the next, with no silence between sentences or between the parts of the script. Build suspense before the price with emphasis, not with pauses.
- Articulation: Crisp and projected, emphasizing product details, prices and the call to action.`;

const WEB = () => (typeof window !== 'undefined' && window.__estudioWeb) || null;
export async function disponivel() { const w = WEB(); if (!w) return false; try { const st = await w.status; return !!(st && st.gemini); } catch { return false; } }

export function errorText(e) {
  const m = e && e.message ? String(e.message) : '';
  if (e && e.code === 'not_granted') return 'Falta a senha de acesso do estúdio (variável ACESSO).';
  if (e && e.code === 'rate_limited') return 'O Gemini pediu para esperar um pouco (limite de uso). Tente de novo em instantes.';
  return 'O Gemini não gerou a voz' + (m ? `: ${m.slice(0, 240)}` : '.');
}

// tempo de FALA de um WAV PCM 16 bits (sem contar os silêncios, que são cortados depois): para conferir se a voz
// veio inteira. Lê o cabeçalho, mede o nível em janelas de 10 ms e conta as que estão a menos de 35 dB do pico.
export function falaDoWav(bytes) {
  try {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let taxa = 24000, canais = 1, bits = 16, o = 12;
    while (o + 8 <= v.byteLength) {
      const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), n = v.getUint32(o + 4, true);
      if (id === 'fmt ') { canais = v.getUint16(o + 10, true) || 1; taxa = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true) || 16; }
      if (id === 'data') {
        const ini = o + 8, len = Math.min(n, v.byteLength - ini), passo = canais * (bits / 8), total = Math.floor(len / passo);
        if (bits !== 16) return { dur: total / taxa, fala: total / taxa };
        const jan = Math.max(1, Math.round(taxa / 100)), nj = Math.floor(total / jan), rms = new Float32Array(nj); let pico = 0;
        for (let j = 0; j < nj; j++) { let s2 = 0; for (let i = 0; i < jan; i++) { const x = v.getInt16(ini + (j * jan + i) * passo, true) / 32768; s2 += x * x; } rms[j] = Math.sqrt(s2 / jan); if (rms[j] > pico) pico = rms[j]; }
        const lim = pico * 0.0178; let ativas = 0; for (let j = 0; j < nj; j++) if (rms[j] > lim) ativas++;
        return { dur: total / taxa, fala: ativas / 100 };
      }
      o += 8 + n + (n & 1);
    }
  } catch { /* não é WAV */ }
  return null;
}
const palavrasDe = (t) => (String(t).replace(/\[[^\]]*\]/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;
// a fala de anúncio anda a ~3,4 palavras por segundo: fala bem mais curta veio cortada; bem mais longa, saiu errada
// (repetição, enrolação). Os silêncios não contam: eles são tirados depois.
export function vozInteira(m, texto) {
  const p = palavrasDe(texto); if (!p || !m) return { ok: true };
  const esperado = p / 3.4;
  if (m.fala < Math.max(1, esperado * 0.45)) return { ok: false, motivo: `veio cortada (${m.fala.toFixed(1)} s de fala para ${p} palavras)` };
  if (m.fala > esperado * 2 + 4) return { ok: false, motivo: `veio com fala demais (${m.fala.toFixed(1)} s para ${p} palavras)` };
  return { ok: true };
}

export async function generate({ texto, voz, modelo, estilo, tag }, onStep = () => {}) {
  const w = WEB(); if (!w) { const e = new Error('Gerar voz com o Gemini funciona no site (Vercel) com a chave GEMINI_API_KEY.'); e.code = 'not_granted'; throw e; }
  onStep('Pedindo a narração ao Gemini…', 0.03);
  const t0 = Date.now(); let fase = 'Gerando a voz no Gemini';
  const tick = setInterval(() => onStep(`${fase}… ${Math.round((Date.now() - t0) / 1000)} s`, Math.min(0.85, 0.05 + (Date.now() - t0) / 40000)), 1000);
  // a marcação de estilo vai no começo do texto (como no AI Studio); nos modelos 3.8 ela entra na direção da voz
  const t = String(tag || '').trim(), m38 = String(modelo || '').startsWith('gemini-3.8');
  const pedido = { texto: t && !m38 ? `${t} ${texto}` : texto, voz, modelo, estilo: t && m38 ? `${estilo || ''}\nDelivery: ${t.replace(/[\[\]]/g, '')}`.trim() : estilo };
  let erro = null;
  try {
    // o servidor já tenta de novo e troca de modelo; aqui ainda confere se o áudio veio inteiro e repete até 3 vezes
    for (let k = 0; k < 3; k++) {
      try {
        const bytes = new Uint8Array(await w.api('gemini', pedido, { binario: true }));
        const conf = vozInteira(falaDoWav(bytes), texto);
        if (conf.ok) return { bytes, ext: 'wav', type: 'audio/wav' };
        erro = new Error(`a voz ${conf.motivo}`);
      } catch (e) {
        erro = e;
        if (e && (e.code === 'not_granted' || /recusou|API key|suspend|GEMINI_API_KEY|senha/i.test(String(e.message || '')))) throw e; // não adianta repetir
      }
      if (k < 2) { fase = `Tentando de novo no Gemini (${erro && erro.message ? String(erro.message).slice(0, 80) : 'falhou'})`; await new Promise(r => setTimeout(r, 2500 * (k + 1))); }
    }
    throw erro || new Error('o Gemini não devolveu a voz');
  } finally { clearInterval(tick); }
}

// Várias versões de roteiro para o mesmo produto (texto do Gemini, mesma chave). Devolve [{ angulo, texto }].
export async function roteiros({ brief, base, n, seg, publico }) {
  const w = WEB(); if (!w) { const e = new Error('Criar roteiros com o Gemini funciona no site (Vercel) com a chave GEMINI_API_KEY.'); e.code = 'not_granted'; throw e; }
  const r = await w.api('gemini', { modo: 'roteiros', brief, base, n, seg, publico });
  return (r && r.roteiros) || [];
}
