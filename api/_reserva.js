// IA reserva: quando o Claude não responde (sem créditos, limite, sobrecarga, fora do ar ou sem chave), o MESMO pedido
// — o mesmo texto com todas as regras dos criativos de referência, as mesmas imagens e o mesmo formato de resposta —
// vai para a próxima IA com visão que tiver chave no projeto da Vercel. Nada no estúdio muda: as respostas passam pelas
// mesmas validações (IDs conferidos, campos limpos, takes que repetiriam trecho recusados).
//
// Ordem (a de maior qualidade em análise de imagem primeiro; cada uma só entra se a anterior falhar):
//   1. Gemini Flash — GEMINI_API_KEY (a mesma da voz e dos roteiros; camada grátis do Google)
//   2. OpenRouter   — OPENROUTER_API_KEY: os modelos gratuitos (":free") com visão, Qwen primeiro; a lista é lida na hora
//   3. Groq         — GROQ_API_KEY: Llama 4 Maverick / Scout (visão, até 5 imagens)
//   4. Hugging Face — HF_TOKEN: Qwen2.5-VL-72B (HF_MODELO muda)
// Cada IA tenta de novo em sobrecarga (429/5xx) antes de passar para a próxima.

const espera = (ms) => new Promise(r => setTimeout(r, ms));
const GEM_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_MODELOS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];
const GROQ_MODELOS = ['meta-llama/llama-4-maverick-17b-128e-instruct', 'meta-llama/llama-4-scout-17b-16e-instruct'];

export const SISTEMA_RESERVA = 'Você está substituindo o Claude nesta tarefa do Estúdio de Criativos (anúncios de moda em vídeo vertical). '
  + 'Siga TODAS as regras do pedido ao pé da letra, na ordem de prioridade em que aparecem; elas vêm dos criativos de referência do anunciante. '
  + 'Olhe as imagens com atenção antes de responder: cada célula tem um rótulo amarelo (ex.: T7B ou V1-S3) e é esse rótulo que identifica a opção. '
  + 'Use exatamente os IDs, rótulos e valores permitidos que o pedido lista; não invente campos nem valores. Responda em português do Brasil.';

export function provedoresReserva() {
  const p = [];
  if (process.env.GEMINI_API_KEY) p.push('Gemini');
  if (process.env.OPENROUTER_API_KEY) p.push('OpenRouter');
  if (process.env.GROQ_API_KEY) p.push('Groq');
  if (process.env.HF_TOKEN) p.push('Hugging Face');
  return p;
}

// ---------- Gemini ----------
async function gemini({ prompt, imagens, json, maxTokens, validar }) {
  const lista = [...new Set([process.env.GEMINI_MODELO_VISAO, ...GEMINI_MODELOS].filter(Boolean))];
  const parts = [...imagens.map(i => ({ inline_data: { mime_type: i.media_type, data: i.data } })), { text: prompt }];
  let ult = '';
  for (const modelo of lista) {
    for (let t = 0; t < 2; t++) {
      const r = await fetch(`${GEM_BASE}/models/${modelo}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SISTEMA_RESERVA + (json ? ' Responda somente com o JSON pedido.' : '') }] }, contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.2, maxOutputTokens: Math.min(maxTokens, 32000), ...(json ? { responseMimeType: 'application/json' } : {}) } }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e && e.message || e) } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const text = ((j.candidates || [])[0]?.content?.parts || []).map(x => x.text || '').join('');
        if (text.trim() && (!validar || validar(text))) return { text, modelo };
        ult = text.trim() ? `${modelo}: resposta fora do formato pedido` : `${modelo}: resposta vazia (${(j.candidates || [])[0]?.finishReason || 'sem motivo'})`; break;
      }
      ult = `${modelo}: ${(j.error && j.error.message) || 'erro ' + r.status}`;
      if (r.status === 404 || r.status === 400) break;                         // modelo não existe aqui: o próximo
      if ([429, 500, 502, 503, 504].includes(r.status) && t === 0) { await espera(2500); continue; }
      break;
    }
  }
  throw new Error('Gemini não respondeu (' + ult.slice(0, 200) + ')');
}

// ---------- APIs no formato da OpenAI (OpenRouter, Groq, Hugging Face) ----------
async function openaiCompat({ url, chave, modelos, nome, prompt, imagens, json, maxTokens, maxImagens = 8, extraHeaders = {}, validar }) {
  if (imagens.length > maxImagens) throw new Error(`${nome}: aceita até ${maxImagens} imagens por pedido`);
  const content = [{ type: 'text', text: prompt }, ...imagens.map(i => ({ type: 'image_url', image_url: { url: `data:${i.media_type};base64,${i.data}` } }))];
  let ult = '';
  for (const modelo of modelos) {
    for (let t = 0; t < 2; t++) {
      const r = await fetch(url, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + chave, ...extraHeaders },
        body: JSON.stringify({ model: modelo, temperature: 0.2, max_tokens: maxTokens, messages: [{ role: 'system', content: SISTEMA_RESERVA + (json ? ' Responda somente com o JSON pedido, sem texto antes ou depois e sem bloco de código.' : '') }, { role: 'user', content }] }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e && e.message || e) } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const text = String(j.choices?.[0]?.message?.content || '');
        if (text.trim() && (!validar || validar(text))) return { text, modelo };
        ult = text.trim() ? `${modelo}: resposta fora do formato pedido` : `${modelo}: resposta vazia`; break;
      }
      ult = `${modelo}: ${(j.error && (j.error.message || j.error)) || 'erro ' + r.status}`;
      if ([429, 500, 502, 503, 504, 529].includes(r.status) && t === 0) { await espera(3000); continue; }
      break;
    }
  }
  throw new Error(`${nome} não respondeu (${String(ult).slice(0, 200)})`);
}

// OpenRouter: lê a lista de modelos e fica com os gratuitos que veem imagem (Qwen primeiro, os maiores e mais novos antes)
let orCache = { t: 0, ids: [] };
async function modelosOpenRouter() {
  if (process.env.OPENROUTER_MODELO) return [process.env.OPENROUTER_MODELO];
  if (Date.now() - orCache.t < 3600e3 && orCache.ids.length) return orCache.ids;
  const r = await fetch('https://openrouter.ai/api/v1/models').catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => ({})) : {};
  const livres = (j.data || []).filter(m => /:free$/.test(m.id) && (m.architecture?.input_modalities || []).includes('image'));
  const tam = (id) => { const m = /(\d+(?:\.\d+)?)b\b/i.exec(id); return m ? +m[1] : 0; };
  const nota = (m) => (/qwen/i.test(m.id) ? 1000 : /llama-4|gemma|mistral|pixtral|internvl/i.test(m.id) ? 500 : 0) + Math.min(400, tam(m.id)) + (m.created || 0) / 1e8;
  const ids = livres.sort((a, b) => nota(b) - nota(a)).map(m => m.id).slice(0, 4);
  orCache = { t: Date.now(), ids: ids.length ? ids : ['qwen/qwen2.5-vl-72b-instruct:free'] };
  return orCache.ids;
}

// pede à primeira IA reserva que responder; devolve { text, modelo, provedor }
export async function pedirReserva({ prompt, imagens = [], json = false, maxTokens = 16000, validar = null }) {
  const erros = [];
  const tentar = async (provedor, fn) => { try { const r = await fn(); return { ...r, provedor }; } catch (e) { erros.push(String(e && e.message || e)); return null; } };
  let r = null;
  if (process.env.GEMINI_API_KEY) r = await tentar('Gemini', () => gemini({ prompt, imagens, json, maxTokens, validar }));
  if (!r && process.env.OPENROUTER_API_KEY) r = await tentar('OpenRouter', async () => openaiCompat({ url: 'https://openrouter.ai/api/v1/chat/completions', chave: process.env.OPENROUTER_API_KEY, modelos: await modelosOpenRouter(), nome: 'OpenRouter', prompt, imagens, json, maxTokens, validar, extraHeaders: { 'X-Title': 'Estudio de Criativos' } }));
  if (!r && process.env.GROQ_API_KEY) r = await tentar('Groq', () => openaiCompat({ url: 'https://api.groq.com/openai/v1/chat/completions', chave: process.env.GROQ_API_KEY, modelos: [...new Set([process.env.GROQ_MODELO_VISAO, ...GROQ_MODELOS].filter(Boolean))], nome: 'Groq', prompt, imagens, json, validar, maxTokens: Math.min(maxTokens, 8192), maxImagens: 5 }));
  if (!r && process.env.HF_TOKEN) r = await tentar('Hugging Face', () => openaiCompat({ url: 'https://router.huggingface.co/v1/chat/completions', chave: process.env.HF_TOKEN, modelos: [process.env.HF_MODELO || 'Qwen/Qwen2.5-VL-72B-Instruct'], nome: 'Hugging Face', prompt, imagens, json, validar, maxTokens: Math.min(maxTokens, 8192) }));
  if (r) return r;
  const e = new Error(erros.length ? 'Nenhuma IA reserva respondeu: ' + erros.join(' | ') : 'Nenhuma IA reserva configurada (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY ou HF_TOKEN).');
  e.erros = erros; throw e;
}
