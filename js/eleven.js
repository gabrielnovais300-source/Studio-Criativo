// Narração gerada no ElevenLabs da própria conta do usuário, pelo conector (capacidade "mcp").
// A página não pode baixar o MP3 direto (a política da página bloqueia outros sites), então o áudio
// vem pelo próprio conector: o sandbox do ElevenLabs converte pra Opus 32 kbps mono e manda em
// pedaços de texto (base64), que eu junto aqui e confiro pelo SHA-256.
export const SERVER = 'ElevenLabs';
export const VOZES_PADRAO = {
  M: { voice_id: 'ohZOfA9iwlZ5nOsoY7LB', name: 'Roberta - Casual Sales' },
  H: { voice_id: 'PKoLMZQNTkKzc8W7Fy4P', name: 'Mateus - Anúncio, Notícia e Explicação' },
};
export const MODELOS = [
  { id: 'eleven_v4', nome: 'Eleven v4 (mais natural)' },
  { id: 'eleven_multilingual_v2', nome: 'Multilingual v2 (mais estável)' },
  { id: 'eleven_v3', nome: 'Eleven v3' },
];
const CHUNK = 7800;            // o sandbox devolve no máximo ~8 000 caracteres por saída
const sleep = ms => new Promise(r => setTimeout(r, ms));

let _mcp;
// no site próprio (Vercel) não existe conector: a voz sai da API do ElevenLabs por uma função do servidor
const WEB = () => (typeof window !== 'undefined' && window.__estudioWeb) || null;
export async function getMcp() {
  if (_mcp !== undefined) return _mcp;
  const web = WEB();
  if (web) { const st = await web.status; _mcp = st && st.eleven ? { web: true, listTools: async () => ({ servers: [{ server: SERVER, authStatus: 'connected' }] }) } : null; return _mcp; }
  try { _mcp = (window.claude && typeof window.claude.use === 'function') ? await window.claude.use('mcp') : null; }
  catch { _mcp = null; }
  return _mcp;
}

export class ElevenError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export function errorText(e) {
  const c = e && e.code;
  const m = {
    needs_reauth: 'Sua conexão com o ElevenLabs expirou. Reconecte em Configurações → Conectores do Claude.',
    server_not_connected: 'O ElevenLabs não está conectado na sua conta do Claude. Adicione em Configurações → Conectores.',
    selection_required: 'Você tem mais de um conector do ElevenLabs: escolha qual usar no aviso do Claude.',
    not_in_manifest: 'O uso do ElevenLabs foi recusado para este app.',
    approval_required: 'Falta você aprovar o uso do ElevenLabs neste app (o Claude pergunta na primeira vez).',
    consent_required: 'Falta você aprovar o uso do ElevenLabs neste app.',
    blocked_by_policy: 'A sua organização bloqueou essa ferramenta do ElevenLabs.',
    server_unavailable: 'O ElevenLabs não respondeu agora. Espere um pouco antes de tentar de novo.',
    not_granted: 'Este visualizador não liberou conectores para o app.',
    capability_disabled: 'Conectores não funcionam nesta visualização. Abra o app no Claude pelo computador.',
    cancelled: 'Cancelado.',
    gen_failed: 'O ElevenLabs não conseguiu gerar a narração.',
    voz_recusada: 'O ElevenLabs recusou esta voz',
    sem_creditos: 'Acabaram os créditos do ElevenLabs.',
    timeout: 'A geração demorou demais.',
    transfer: 'O áudio chegou incompleto.',
  }[c];
  if (m) return m + ((c === 'gen_failed' || c === 'voz_recusada') && e.message ? ` (${String(e.message).slice(0, 200)})` : '');
  if (c === 'tool_error') return 'O ElevenLabs recusou o pedido' + (e.message ? `: ${String(e.message).slice(0, 220)}` : '.');
  return 'Falha ao falar com o ElevenLabs' + (e && e.message ? `: ${String(e.message).slice(0, 220)}` : '.');
}

async function call(tool, input) {
  const mcp = await getMcp(); if (!mcp) throw new ElevenError('not_granted', 'sem mcp');
  const r = await mcp.callTool(SERVER, tool, input);
  return r && r.payload !== undefined ? r.payload : r;
}

// vozes da conta. No site: todas (as suas, as prontas e as salvas da biblioteca), com idioma e sotaque; pelo
// conector: as da biblioteca em português do Brasil. pt = fala português de origem (as outras falam com sotaque).
const falaPt = (v) => /(^|[\s,-])(pt|pt-br|portugu[eê]s|portuguese|brazil|brasil|brazilian)([\s,-]|$)/i.test([v.language, v.accent].join(' ')) || /portugu|brasil|brazil/i.test(v.desc || '');
export const TESTE = {}; // ganchos dos testes automáticos (sem efeito no uso normal)
export async function listVoices({ gender, search } = {}) {
  if (TESTE.listVoices) return TESTE.listVoices({ gender, search });
  if (WEB()) {
    const r = await WEB().api('eleven', { acao: 'vozes', gender, search });
    return (r.voices || []).map(v => { const o = { voice_id: String(v.voice_id), name: String(v.name || v.voice_id), desc: String(v.description || ''), gender: String(v.gender || ''), accent: String(v.accent || ''), language: String(v.language || ''), category: String(v.category || '') }; o.pt = falaPt(o); return o; });
  }
  const input = { languages: ['pt'], accent: 'brazilian', page_size: 40 };
  if (gender) input.gender = gender; if (search) input.search = search;
  const p = await call('creative_list_voices', input);
  return (p && Array.isArray(p.voices) ? p.voices : []).map(v => ({ voice_id: String(v.voice_id), name: String(v.name || v.voice_id), desc: String(v.description || ''), gender: v.labels?.gender || '', accent: 'brazilian', language: 'pt', pt: true }));
}

// ≈ 1 crédito por caractere (foi o que a narração do Shorts Celi gastou: 653 caracteres → 653 créditos)
export const estimateCredits = text => (text || '').length;

async function sandbox(flow_id, input, onWait) {
  let p = await call('creative_execute_sandbox', { flow_id, wait_seconds: 60, ...input });
  let guard = 0;
  while (p && p.status === 'running' && p.run_id && guard++ < 6) { onWait && onWait(); p = await call('creative_get_sandbox_run', { flow_id, run_id: p.run_id, wait_seconds: 60 }); }
  if (!p || p.status !== 'done') throw new ElevenError('transfer', 'o sandbox não terminou');
  if (p.exit_code !== undefined && p.exit_code !== 0) throw new ElevenError('transfer', String(p.stderr || '').slice(-300));
  return p;
}

async function sha256hex(u8) {
  const h = await crypto.subtle.digest('SHA-256', u8);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function b64ToBytes(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

// Traz uma geração já pronta (pelo id) pro navegador.
export async function fetchGeneration(flow_id, generation_id, onStep = () => {}) {
  onStep('Preparando o áudio no ElevenLabs…', 0.6);
  const prep = await sandbox(flow_id, {
    description: 'Preparar a narração para o Estúdio de Criativos',
    inputs: [{ generation_id, filename: 'narr.mp3' }],
    command: 'set -e; if ffmpeg -v error -y -i in/narr.mp3 -ac 1 -ar 48000 -c:a libopus -b:a 32k -f ogg o.bin; then F=ogg; else ffmpeg -v error -y -i in/narr.mp3 -ac 1 -c:a libmp3lame -b:a 64k -f mp3 o.bin; F=mp3; fi; base64 -w0 o.bin > o.b64; echo "F=$F LEN=$(stat -c%s o.b64) SHA=$(sha256sum o.bin | cut -c1-64)"',
  });
  const info = /F=(\w+) LEN=(\d+) SHA=([0-9a-f]{64})/.exec(String(prep.stdout || ''));
  if (!info || !prep.session_id) throw new ElevenError('transfer', 'sem informações do arquivo');
  const fmt = info[1], LEN = +info[2], SHA = info[3], session_id = prep.session_id;
  let parts = '', off = 0, size = CHUNK, n = 0; const total = Math.ceil(LEN / (2 * CHUNK));
  while (off < LEN) {
    n++; onStep(`Trazendo o áudio do ElevenLabs (parte ${Math.min(n, total)} de ${total})…`, 0.62 + 0.36 * off / LEN);
    const a = off, b = Math.min(LEN, off + size), c = Math.min(LEN, b + size);
    const p = await sandbox(flow_id, {
      session_id, description: `Enviar a narração para o app (parte ${n})`,
      command: `python3 -c "import sys;d=open('o.b64').read();sys.stdout.write(d[${a}:${b}]);sys.stderr.write(d[${b}:${c}])"`,
    });
    if (p.stdout_truncated || p.stderr_truncated) { size = Math.floor(size / 2); if (size < 500) throw new ElevenError('transfer', 'saída cortada'); n--; continue; }
    const s1 = String(p.stdout || '').replace(/\s+/g, ''), s2 = String(p.stderr || '').replace(/\s+/g, '');
    if (s1.length !== b - a || s2.length !== c - b) throw new ElevenError('transfer', `pedaço ${n} veio com tamanho errado`);
    parts += s1 + s2; off = c;
  }
  const bytes = b64ToBytes(parts);
  if (await sha256hex(bytes) !== SHA) throw new ElevenError('transfer', 'o áudio não bateu com o original');
  onStep('Áudio recebido.', 1);
  return { bytes, type: fmt === 'ogg' ? 'audio/ogg' : 'audio/mpeg', ext: fmt };
}

// Gera a narração e traz o áudio. Chame uma vez por clique: cada chamada gasta créditos.
export async function generate({ text, voice_id, model_id = 'eleven_v4', flow_id }, onStep = () => {}) {
  if (TESTE.generate) return TESTE.generate({ text, voice_id, model_id, flow_id }, onStep);
  onStep('Pedindo a narração ao ElevenLabs…', 0.03);
  if (WEB()) {
    const t0 = Date.now(); const tick = setInterval(() => onStep(`Gerando a voz… ${Math.round((Date.now() - t0) / 1000)} s`, Math.min(0.85, 0.05 + (Date.now() - t0) / 60000)), 1000);
    try {
      const buf = await WEB().api('eleven', { acao: 'tts', text, voice_id, model_id }, { binario: true });
      return { bytes: new Uint8Array(buf), ext: 'mp3', type: 'audio/mpeg', flow_id: null, generation_id: null, duration: null, credits: estimateCredits(text) };
    } catch (e) {
      if (e && (e.status === 402 || e.codigo === 'sem_creditos_voz')) throw new ElevenError('sem_creditos', 'Acabaram os créditos do ElevenLabs: ' + (e.message || ''));
      if (e && (e.status === 422 || e.codigo === 'voz_recusada')) throw new ElevenError('voz_recusada', e.message || '');
      throw new ElevenError(e.code || 'gen_failed', e.message || '');
    }
    finally { clearInterval(tick); }
  }
  const input = { prompt: text, model_id, voice_id, generations_count: 1 };
  if (flow_id) input.flow_id = flow_id;
  const g = await call('creative_generate_speech', input);
  const fid = g && g.flow_id, sessions = g && (g.session_ids || (g.session_id ? [g.session_id] : null));
  if (!fid || !sessions || !sessions.length) throw new ElevenError('gen_failed', 'resposta sem flow_id/session_ids');
  const t0 = Date.now(); let st;
  for (;;) {
    st = await call('creative_get_flow_run_status', { flow_id: fid, session_ids: sessions });
    if (st && (st.all_completed || st.has_failures)) break;
    const el = (Date.now() - t0) / 1000;
    if (el > 300) throw new ElevenError('timeout', '');
    onStep(`Gerando a voz… ${Math.round(el)} s`, Math.min(0.55, 0.05 + el / 120));
    await sleep(Math.max(2000, Math.min(6000, ((st && st.poll_after_seconds) || 3) * 1000)));
  }
  const gens = (st.generations || []).filter(x => x.status === 'completed' && (!x.modality || x.modality === 'audio'));
  if (!gens.length) { const f = (st.generations || []).find(x => x.status !== 'completed'); throw new ElevenError('gen_failed', f && (f.error || f.status) || ''); }
  const gen = gens[0];
  const audio = await fetchGeneration(fid, gen.id, onStep);
  return { ...audio, flow_id: fid, generation_id: gen.id, duration: gen.duration_secs || null, credits: gen.price?.credits ?? null };
}

// Voice Changer: a narração pronta (WAV) passa para outra voz, com a mesma interpretação, ritmo e pausas.
// Só no site (a chave do ElevenLabs fica na Vercel). Devolve o MP3 convertido.
export async function trocarVoz(wavBase64, voice_id, { seed } = {}) {
  if (!WEB()) throw new ElevenError('not_granted', 'O Voice Changer funciona no site (Vercel) com a chave ELEVENLABS_API_KEY.');
  try {
    const buf = await WEB().api('eleven', { acao: 'trocar', voice_id, audio: wavBase64, model_id: 'eleven_multilingual_sts_v2', ...(Number.isInteger(seed) ? { seed } : {}) }, { binario: true });
    return new Uint8Array(buf);
  } catch (e) {
    if (e && e.status === 402) throw new ElevenError('sem_creditos', 'Acabaram os créditos do ElevenLabs (ou a chave não permite o Voice Changer): ' + e.message);
    throw e;
  }
}
