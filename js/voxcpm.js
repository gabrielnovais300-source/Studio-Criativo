// VoxCPM2 (OpenBMB, Apache-2.0): clona a voz de um áudio de referência ou cria uma voz por descrição, em 30 línguas,
// com saída em 48 kHz. O modelo roda num servidor seu: no site, pela função /api/voxcpm (que repassa para o endereço
// VOXCPM_URL); no app do Mac, num servidor local (http://127.0.0.1:8765) que o próprio app sobe. A API é a do
// Nano-vLLM-VoxCPM (a mesma do demo oficial): POST /generate com o texto, o áudio de referência e, no modo fiel,
// a transcrição da referência; POST /asr transcreve; GET /info diz o que está carregado.
import { encodeWav } from './audio.js?v=103';

const WEB = () => window.__estudioWeb;
export const LOCAL = 'http://127.0.0.1:8765';
export const TESTE = {}; // ganchos dos testes automáticos

let localOk = null;
const voxApp = () => (window.__estudioApp && window.__estudioApp.vox) || null; // v90: o app do Mac só liga o VoxCPM quando você usa
async function vivoLocal() { try { const r = await fetch(`${LOCAL}/info`, { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }
async function temLocal() {
  if (localOk !== null && Date.now() - localOk.em < 20000) return localOk.ok;
  let ok = await vivoLocal();
  if (!ok && voxApp()) { try { ok = !!(await voxApp().estado()).instalado; } catch { ok = false; } } // instalado e desligado: liga na hora de gerar
  localOk = { ok, em: Date.now() }; return ok;
}
// onde o VoxCPM está disponível: 'local' (app do Mac), 'site' (VOXCPM_URL na Vercel) ou '' (em lugar nenhum)
export async function onde() {
  if (TESTE.onde) return TESTE.onde;
  // dentro do Claude (artefato) a página não pode falar com o servidor local; no site e no app do Mac pode
  if ((WEB() || window.__estudioApp) && await temLocal()) return 'local';
  if (WEB()) { const st = await WEB().status; if (st && st.voxcpm) return 'site'; }
  return '';
}
export const disponivel = async () => !!(await onde());

// áudio de referência: mono, 16 kHz, até 40 s (o modelo aceita 16 kHz e recusa acima de 50 s), em WAV base64
export function referenciaWav(samples, sr, maxS = 40) {
  const n = Math.min(samples.length, Math.round(maxS * sr));
  const alvo = 16000, fator = sr / alvo, m = Math.floor(n / fator), y = new Float32Array(m);
  for (let i = 0; i < m; i++) { const a = i * fator, b = Math.min(n, (i + 1) * fator); let s = 0, c = 0; for (let k = Math.floor(a); k < b; k++) { s += samples[k]; c++; } y[i] = c ? s / c : 0; }
  return encodeWav(y, alvo);
}
const blobB64 = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });

async function chamar(corpo, binario, onStep) {
  const lugar = await onde();
  if (!lugar) { const e = new Error('O VoxCPM não está disponível: abra o app do Mac (que sobe o servidor local) ou coloque VOXCPM_URL no site.'); e.code = 'not_granted'; throw e; }
  if (lugar === 'local' || TESTE.chamar) {
    if (TESTE.chamar) return TESTE.chamar(corpo, binario);
    if (voxApp() && !(await vivoLocal())) { // desligado para não pesar no Mac: liga agora e espera o modelo carregar
      onStep && onStep('Ligando o VoxCPM no seu Mac (carrega o modelo, cerca de 1 minuto)…', 0.08);
      const r = await voxApp().ligar();
      if (!r || !r.ok) { const e = new Error((r && r.erro) || 'O VoxCPM do Mac não ligou.'); e.code = 'server'; throw e; }
    }
    const rota = corpo.acao === 'gerar' ? '/generate' : corpo.acao === 'asr' ? '/asr' : '/info';
    const b = corpo.acao === 'gerar' ? { target_text: corpo.control && !corpo.prompt_text ? `(${corpo.control})${corpo.texto}` : corpo.texto, cfg_value: corpo.cfg || 2,
        ...(corpo.ref_wav_base64 ? { ref_audio_wav_base64: corpo.ref_wav_base64, ref_audio_wav_format: 'wav' } : {}),
        ...(corpo.ref_wav_base64 && corpo.prompt_text ? { prompt_wav_base64: corpo.ref_wav_base64, prompt_wav_format: 'wav', prompt_text: corpo.prompt_text } : {}) }
      : corpo.acao === 'asr' ? { wav_base64: corpo.wav_base64, wav_format: 'wav' } : null;
    const r = await fetch(LOCAL + rota, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined, signal: AbortSignal.timeout(290000) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(j.detail || j.error || `Erro ${r.status} do servidor VoxCPM local`); e.code = 'server'; throw e; }
    return binario ? await r.arrayBuffer() : await r.json();
  }
  return WEB().api('voxcpm', corpo, { binario });
}

// Gera a fala de um texto. ref = { samples, sampleRate } do áudio cuja voz deve ser clonada (opcional);
// promptText = o que a referência diz (modo fiel, opcional); control = descrição da voz ("mulher jovem, animada…").
export async function generate({ texto, ref = null, promptText = '', control = '', cfg = 2 }, onStep = () => {}) {
  if (TESTE.generate) return TESTE.generate({ texto, ref, promptText, control, cfg }, onStep);
  onStep('Preparando a referência…', 0.05);
  const corpo = { acao: 'gerar', texto: String(texto || '').trim(), cfg };
  if (ref && ref.samples) corpo.ref_wav_base64 = await blobB64(referenciaWav(ref.samples, ref.sampleRate, ref.maxS || 25));
  if (promptText && corpo.ref_wav_base64) corpo.prompt_text = String(promptText).trim().slice(0, 1200);
  if (control) corpo.control = String(control).trim();
  const t0 = Date.now(); const tick = setInterval(() => onStep(`Gerando a voz no VoxCPM… ${Math.round((Date.now() - t0) / 1000)} s`, Math.min(0.9, 0.1 + (Date.now() - t0) / 120000)), 1000);
  try {
    const buf = await chamar(corpo, true, onStep);
    const u8 = new Uint8Array(buf); const wav = u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46; // "RIF"
    return { bytes: buf, ext: wav ? 'wav' : 'mp3', type: wav ? 'audio/wav' : 'audio/mpeg' };
  } finally { clearInterval(tick); onStep('Voz pronta.', 1); }
}
// transcrição da referência pelo servidor (SenseVoice), para o modo fiel quando a transcrição não existe
export async function transcrever(ref) {
  const r = await chamar({ acao: 'asr', wav_base64: await blobB64(referenciaWav(ref.samples, ref.sampleRate, ref.maxS || 25)) }, false);
  return String(r && r.text || '').trim();
}
export function errorText(e) {
  if (!e) return 'erro desconhecido';
  if (e.code === 'not_granted') return e.message;
  return e.message || String(e);
}
