import { exigirSenha, soPost, corpo, temClaude } from './_comum.js';
import { pedirReserva, provedoresReserva } from './_reserva.js';

export const config = { maxDuration: 300 };

// Faz o papel da capacidade "sample" do Claude: texto (+ imagens) → resposta em texto ou JSON.
// Modelo: CLAUDE_MODEL (padrão claude-sonnet-5-5); nas tarefas marcadas como complexas, CLAUDE_MODEL_COMPLEXO.
// modelos atuais, do mais indicado ao mais leve: se o configurado na Vercel (CLAUDE_MODEL) não existir mais, a
// função passa para o próximo em vez de falhar
const MODELOS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'];
const espera = (ms) => new Promise(r => setTimeout(r, ms));
// Claude sem créditos / sem chave aceita: por 10 min esta instância vai direto para a IA reserva (não paga a espera de novo)
let claudeForaAte = 0;

// De qual organização do Console é a chave configurada: os créditos são POR organização, e a chave só gasta os
// da organização onde foi criada. Toda resposta da API traz o ID dela (anthropic-organization-id); o nome vem
// de /v1/organizations/me quando a chave tem permissão para ler. Nada da chave é exposto além dos 4 últimos
// caracteres, que o próprio Console mostra na lista de chaves.
async function orgDaChave(idCabecalho) {
  let id = idCabecalho || '', nome = '';
  try {
    const r = await fetch('https://api.anthropic.com/v1/organizations/me', { headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' } });
    if (!id) id = r.headers.get('anthropic-organization-id') || '';
    if (r.ok) { const j = await r.json().catch(() => ({})); if (j && j.name) nome = String(j.name).slice(0, 120); if (j && j.id) id = String(j.id); }
  } catch {}
  return id || nome ? { id, nome } : null;
}
const fimDaChave = () => { const k = String(process.env.ANTHROPIC_API_KEY || '').trim(); return k.length > 16 ? '…' + k.slice(-4) : ''; };
const nomeOrg = (o) => !o ? 'da chave' : o.nome ? `«${o.nome}»` : `de ID ${o.id}`;

export default async function handler(req, res) {
  if (!soPost(req, res) || !exigirSenha(req, res)) return;
  const reservas = provedoresReserva();
  if (!temClaude() && !reservas.length) { res.status(503).json({ erro: 'Falta a variável ANTHROPIC_API_KEY no projeto da Vercel.' }); return; }
  const b = corpo(req);
  const t0 = Date.now();
  // teste rápido (botão "Testar o Claude"): texto e, se vier, uma imagem pequena
  const prompt = b.teste || b.testeReserva ? 'Teste de conexão do Estúdio de Criativos. Responda só com a palavra ok e, se houver imagem, a cor dela.' : String(b.prompt || '').slice(0, 400000);
  if (!prompt) { res.status(400).json({ erro: 'Pedido vazio.' }); return; }
  const imagens = (Array.isArray(b.imagens) ? b.imagens : []).slice(0, 8).filter(i => i && typeof i.data === 'string' && /^image\/(jpeg|png|webp|gif)$/.test(i.media_type || ''));
  const pedidos = [...new Set([b.nivel === 'complex' ? process.env.CLAUDE_MODEL_COMPLEXO : null, process.env.CLAUDE_MODEL, ...MODELOS].filter(Boolean))];
  const content = [...imagens.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })), { type: 'text', text: prompt }];
  const system = b.json ? 'Responda somente com o JSON pedido, sem nenhum texto antes ou depois e sem bloco de código.' : undefined;
  // IA reserva: o mesmo pedido (texto, imagens, formato) na próxima IA com visão; se ela também falhar, vale o erro do Claude
  const viaReserva = async (motivo, status, corpoErro) => {
    if (reservas.length && !b.teste && !b.soClaude) { // soClaude: a pessoa escolheu só o Claude, então o erro dele volta e nenhuma outra IA responde
      try {
        const r = await pedirReserva({ prompt: b.testeReserva ? 'Teste de conexão do Estúdio de Criativos. Responda só com a palavra ok e, se houver imagem, a cor dela.' : prompt, imagens, json: !!b.json && !b.testeReserva, maxTokens: b.testeReserva ? 60 : 16000, validar: b.json && !b.testeReserva ? (t) => lerJson(t) !== undefined : null });
        const info = { modelo: `${r.provedor} · ${r.modelo}`, reserva: { provedor: r.provedor, modelo: r.modelo, motivo } };
        if (b.testeReserva) { res.status(200).json({ ok: true, ms: Date.now() - t0, text: r.text.slice(0, 200), ...info }); return true; }
        if (!b.json) { res.status(200).json({ text: r.text, truncated: false, ...info }); return true; }
        res.status(200).json({ json: lerJson(r.text), truncated: false, ...info }); return true;
      } catch (e) { corpoErro = { ...corpoErro, erro: (corpoErro.erro || '') + ' A IA reserva também não respondeu: ' + String(e && e.message || e).slice(0, 400) }; }
    }
    res.status(status).json(corpoErro); return true;
  };
  if (b.testeReserva) { await viaReserva('teste', 503, { erro: 'Nenhuma IA reserva configurada (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY ou HF_TOKEN).' }); return; }
  if (b.soGratis) { await viaReserva('escolha', 503, { erro: 'Nenhuma IA grátis configurada no site (GEMINI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY ou HF_TOKEN).' }); return; } // a pessoa escolheu não usar o Claude
  if (!temClaude()) { await viaReserva('sem_chave', 503, { erro: 'Falta a variável ANTHROPIC_API_KEY no projeto da Vercel.' }); return; }
  if (!b.teste && !b.soClaude && (b.semClaude || Date.now() < claudeForaAte) && reservas.length) { await viaReserva('sem_creditos', 402, { codigo: 'sem_creditos', erro: 'O Claude está sem créditos de API.' }); return; }
  let ultimo = null;
  for (const model of pedidos) {
    for (let tent = 0; tent < 3; tent++) {
      let r, j;
      try {
        r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model, max_tokens: b.teste ? 50 : 16000, ...(system ? { system } : {}), messages: [{ role: 'user', content }] }),
        });
        j = await r.json().catch(() => ({}));
      } catch (e) {
        ultimo = { model, msg: 'Não consegui falar com a API do Claude: ' + (e && e.message ? e.message : e) };
        if (tent < 2) { await espera(1500 * (tent + 1)); continue; }
        break;
      }
      if (r.ok) {
        const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
        const truncated = j.stop_reason === 'max_tokens', ms = Date.now() - t0;
        if (b.teste) { const org = await orgDaChave(r.headers.get('anthropic-organization-id')); res.status(200).json({ ok: true, modelo: model, ms, text: text.slice(0, 200), org, chave: fimDaChave() }); return; }
        if (!b.json) { res.status(200).json({ text, truncated, modelo: model }); return; }
        const json = lerJson(text);
        if (json === undefined) { res.status(502).json({ erro: 'A resposta do Claude veio fora do formato JSON.', text: text.slice(0, 500), modelo: model }); return; }
        res.status(200).json({ json, truncated, modelo: model }); return;
      }
      const msg = (j && j.error && j.error.message) || `Erro ${r.status} da API do Claude`;
      ultimo = { model, msg, status: r.status };
      if (r.status === 401 || r.status === 403) { claudeForaAte = Date.now() + 600e3; await viaReserva('chave_recusada', 502, { erro: 'A Anthropic recusou a chave ANTHROPIC_API_KEY. Confira a chave nas variáveis do projeto na Vercel. (' + msg + ')' }); return; }
      if (/credit balance|billing|purchase credits/i.test(msg)) {
        const org = await orgDaChave(r.headers.get('anthropic-organization-id')), ch = fimDaChave();
        if (!b.teste) claudeForaAte = Date.now() + 600e3;
        await viaReserva('sem_creditos', 402, {
          codigo: 'sem_creditos', org, chave: ch,
          erro: `A Anthropic diz que a organização ${nomeOrg(org)} está sem créditos — é dela que a chave configurada na Vercel${ch ? ` (termina em ${ch})` : ''} gasta. `
            + 'Os créditos valem só para a organização onde a chave foi criada: em platform.claude.com/settings/billing, com essa organização selecionada no canto superior esquerdo, confira o saldo. '
            + 'Se os créditos estão em outra organização, crie a chave nela (Settings → API keys), troque ANTHROPIC_API_KEY na Vercel e faça Redeploy. '
            + 'A assinatura do claude.ai (Pro/Max) não paga a API; nos planos Max e Team os créditos mensais de API só valem depois de ligar uma organização do Console ao plano.',
        });
        return;
      }
      if (r.status === 404 || (r.status === 400 && /model/i.test(msg))) break;           // modelo não existe: tenta o próximo
      if (r.status === 413 || /too large|too long|exceed/i.test(msg)) { res.status(413).json({ erro: msg }); return; }
      if ([429, 500, 502, 503, 504, 529].includes(r.status) && tent < 2) { await espera(2000 * (tent + 1) * (tent + 1)); continue; }  // sobrecarga: espera e tenta de novo
      await viaReserva(r.status === 429 ? 'limite' : 'fora_do_ar', r.status === 429 ? 429 : 502, { erro: msg, modelo: model }); return;
    }
  }
  await viaReserva('fora_do_ar', 502, { erro: `O Claude não respondeu${ultimo ? ` (${ultimo.model}: ${ultimo.msg})` : ''}.` });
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
