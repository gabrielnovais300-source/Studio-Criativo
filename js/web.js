// Edição para site próprio (Vercel). Dentro do Claude o app usa as capacidades do Claude (window.claude):
// Claude, downloads e o conector do ElevenLabs. Aqui elas viram funções do próprio site (/api/…), que
// usam as chaves guardadas nas variáveis do projeto na Vercel e pedem a senha de acesso do estúdio.
(() => {
  if (window.claude) return; // aberto dentro do Claude: usa o que o Claude oferece
  // dentro da Pagefy o estúdio abre em /criativos e as funções dele ficam em /criativos/api
  const API = location.pathname.startsWith('/criativos') ? '/criativos/api/' : '/api/';
  const status = fetch(API + 'status', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  const KEY = 'estudio-acesso';
  const lerSenha = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const guardarSenha = (v) => { try { localStorage.setItem(KEY, v); } catch {} };

  function pedirSenha(msg) {
    return new Promise((res) => {
      const d = document.createElement('dialog');
      d.setAttribute('aria-labelledby', 'senhaT');
      d.innerHTML = `<form method="dialog" style="display:grid;gap:12px"><h3 id="senhaT" style="margin:0">Senha de acesso do estúdio</h3>
        <p class="mute" style="margin:0">${msg}</p><label for="senhaIn" style="margin:0">Senha</label>
        <input id="senhaIn" type="password" autocomplete="current-password" required>
        <div class="row end"><button class="btn" value="no" type="button" id="senhaNo">Agora não</button><button class="btn pri" value="ok">Entrar</button></div></form>`;
      document.body.appendChild(d);
      const fim = (v) => { d.close(); d.remove(); res(v); };
      d.querySelector('#senhaNo').onclick = () => fim(null);
      d.querySelector('form').onsubmit = (e) => { e.preventDefault(); fim(d.querySelector('#senhaIn').value); };
      d.oncancel = (e) => { e.preventDefault(); fim(null); };
      d.showModal(); d.querySelector('#senhaIn').focus();
    });
  }

  // chamada às funções do site, com a senha; se a senha faltar ou estiver errada, pergunta uma vez
  async function api(nome, corpo, { binario = false, signal } = {}) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      let r;
      try { r = await fetch(API + nome, { method: 'POST', headers: { 'content-type': 'application/json', 'x-acesso': encodeURIComponent(lerSenha()) }, body: JSON.stringify(corpo), signal }); }
      catch (e) { if (e && e.name === 'AbortError') throw e; const x = new Error('Sem conexão com o site (' + (e && e.message ? e.message : e) + ').'); x.code = 'server'; throw x; }
      if (r.status === 401 && tentativa === 0) {
        const s = await pedirSenha(lerSenha() ? 'A senha guardada não confere. Digite a senha definida na Vercel (variável ACESSO).' : 'Para usar o Claude e o ElevenLabs neste site, digite a senha definida na Vercel (variável ACESSO).');
        if (!s) { const e = new Error('Sem a senha de acesso do estúdio.'); e.code = 'not_granted'; throw e; }
        guardarSenha(s); continue;
      }
      if (!r.ok) {
        let m = '', j = null; try { j = await r.json(); m = j.erro || j.error || ''; } catch {}
        if (j && j.codigo === 'sem_creditos') { const e = new Error(m); e.code = 'sem_creditos'; e.org = j.org || null; e.chave = j.chave || ''; e.status = r.status; throw e; }
        if (!m && r.status === 504) m = 'O site demorou demais para responder (tempo esgotado na Vercel).';
        if (r.status === 401) m = 'Senha de acesso do estúdio não confere (variável ACESSO na Vercel).';
        const e = new Error(m || `Falha ${r.status}`); e.code = r.status === 429 ? 'rate_limited' : r.status === 413 ? 'prompt_too_large' : 'server'; e.status = r.status; e.codigo = j && j.codigo; throw e;
      }
      return binario ? await r.arrayBuffer() : await r.json();
    }
  }

  const blobB64 = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
  async function imagens(list) {
    const out = [];
    for (const im of list || []) {
      const b = im instanceof Blob ? im : (im && im.data instanceof Blob ? im.data : null);
      if (b) out.push({ media_type: b.type || 'image/jpeg', data: await blobB64(b) });
    }
    return out;
  }
  // o mesmo formato da capacidade "sample" do Claude: sample(prompt) → { text }, sample.json(prompt) → objeto
  // IA reserva: quando o servidor avisa que o Claude está sem créditos (ou sem chave), os próximos pedidos já vão
  // direto para a reserva por 10 min; cada resposta diz qual IA analisou (o estúdio mostra no topo e na Exportação)
  const FORA = 'estudio-claude-fora';
  const claudeFora = () => { try { return Date.now() < +(sessionStorage.getItem(FORA) || 0); } catch { return false; } };
  function avisarIA(r) {
    if (r && r.reserva && /sem_creditos|sem_chave|chave_recusada/.test(r.reserva.motivo || '')) { try { sessionStorage.setItem(FORA, String(Date.now() + 600e3)); } catch {} }
    try { window.dispatchEvent(new CustomEvent('estudio-ia', { detail: { modelo: r && r.modelo || '', reserva: r && r.reserva || null } })); } catch {}
  }
  // ---------- IA local, sem chave nenhuma: Ollama rodando no computador da pessoa (http://127.0.0.1:11434) ----------
  // Totalmente grátis e sem limite: o modelo de visão (Qwen3-VL e parecidos) roda no próprio computador e os quadros
  // dos vídeos não saem dele. Recebe o MESMO pedido do Claude (texto com as regras, imagens, formato). Entra sozinha
  // quando o Claude e as reservas do site não respondem, ou sempre, se a pessoa escolher "IA local" no estúdio.
  const OLLAMA = 'http://127.0.0.1:11434', LOCAL_K = 'estudio-ia-local', LOCAL_ATE = 'estudio-local-ate';
  const FAMILIAS = ['qwen3-vl', 'qwen2.5vl', 'qwen3.5', 'gemma3', 'llama4', 'llama3.2-vision', 'minicpm-v', 'llava'];
  const SISTEMA_LOCAL = 'Você está substituindo o Claude nesta tarefa do Estúdio de Criativos (anúncios de produtos — roupa, calçado, roupa íntima, acessório, produtos para casa e outros — em vídeo vertical). Siga TODAS as regras do pedido ao pé da letra, na ordem de prioridade em que aparecem; elas vêm dos criativos de referência do anunciante. Olhe a imagem com atenção antes de responder: cada célula tem um rótulo amarelo (ex.: T7B ou V1-S3) e é esse rótulo que identifica a opção. Use exatamente os IDs, rótulos e valores permitidos que o pedido lista; não invente campos nem valores. Responda em português do Brasil.';
  let ollama = { t: 0, modelo: '' };
  // o Ollama guarda na memória do computador uma cópia de cada folha que lê (~140 MB cada, até 8 GB): num Mac de 16 GB
  // isso travava tudo no meio da análise. A cada 10 folhas o modelo sai da memória e volta limpo (~3 s). O app do Mac
  // a partir da 1.4.3 já abre o Ollama sem essa cópia (memoriaLimpa) e não precisa disso.
  let folhasLidas = 0;
  const ficar = () => { if (window.__estudioApp && window.__estudioApp.memoriaLimpa && !ollama.externo) return '60s'; if (++folhasLidas < 10) return '60s'; folhasLidas = 0; return 0; };
  // no app do Mac o Ollama vem dentro do app: a página fala com ele pela ponte do app (sem CORS, sem liberar nada)
  const ponteApp = () => (window.__estudioApp && window.__estudioApp.ollama) || null;
  async function ollamaPedir(caminho, corpo = null, { signal, timeout = 2500 } = {}) {
    const p = ponteApp();
    if (p) {
      const parou = () => { const e = new Error('Cancelado.'); e.name = 'AbortError'; return e; };
      if (signal && signal.aborted) throw parou();
      let solta = null; const parar = signal ? new Promise((_, rej) => { solta = () => rej(parou()); signal.addEventListener('abort', solta, { once: true }); }) : null; // cancelar ou trocar de IA não espera a resposta
      let r; try { r = await (parar ? Promise.race([p.pedir(caminho, corpo, corpo ? 900000 : timeout), parar]) : p.pedir(caminho, corpo, corpo ? 900000 : timeout)); } finally { if (solta) signal.removeEventListener('abort', solta); }
      if (!r || !r.ok) { const e = new Error(r && r.erro ? 'A IA local: ' + r.erro : 'A IA local não respondeu.'); e.code = 'server'; e.status = r && r.status; throw e; }
      return r.json;
    }
    const r = await fetch(OLLAMA + caminho, corpo ? { method: 'POST', headers: { 'content-type': 'application/json' }, signal, body: JSON.stringify(corpo) } : { signal: AbortSignal.timeout(timeout) });
    if (!r.ok) { const e = new Error('A IA local respondeu com erro ' + r.status); e.code = 'server'; e.status = r.status; throw e; }
    return r.json();
  }
  // modo da IA: 'claude' (padrão, com reserva automática), 'gratis' (nunca o Claude) ou 'local' (só no computador, sem chave)
  // v99: a escolha do começo ("Quem analisa?") vale para TUDO e é a única usada: 'claude' (só o Claude, sem reserva),
  // 'pc' (só a IA deste computador: Ollama ou, sem ele, a do navegador) ou 'logica' (nenhuma IA: as regras do estúdio)
  const motor = () => { try { const m = localStorage.getItem('estudio-motor'); return m === 'claude' || m === 'pc' || m === 'logica' ? m : ''; } catch { return ''; } };
  const modo = () => { const q = motor(); if (q) return q === 'pc' ? 'local' : 'claude'; try { const m = localStorage.getItem(LOCAL_K); return m === 'gratis' || m === 'local' ? m : 'claude'; } catch { return 'claude'; } };
  const sempreLocal = () => modo() === 'local';
  const localAtivo = () => { if (sempreLocal()) return true; if (motor()) return false; try { return Date.now() < +(sessionStorage.getItem(LOCAL_ATE) || 0); } catch { return false; } };
  async function ollamaModelo(forcar = false) { // o melhor modelo de visão instalado ('' = Ollama fechado, bloqueado ou sem modelo de visão)
    if (!forcar && Date.now() - ollama.t < 60e3) return ollama.modelo;
    let modelo = '', erro = '';
    try {
      const p = ponteApp(); if (p) { try { const st = await p.estado(); if (st && (st.fase === 'baixando' || st.fase === 'iniciando')) { ollama = { t: Date.now() - 55e3, modelo: '', erro: st.fase }; return ''; } if (st && st.fase === 'pronto' && st.modelo) { ollama = { t: Date.now(), modelo: st.modelo, erro: '', externo: !!st.externo }; return st.modelo; } } catch {} } // no app, vale o modelo escolhido no menu
      const j = await ollamaPedir('/api/tags');
      const L = (j.models || []).map(m => ({ nome: String(m.name || m.model || ''), tam: +m.size || 0 }));
      const querido = (() => { try { return localStorage.getItem('estudio-ia-local-modelo') || ''; } catch { return ''; } })();
      if (querido && L.some(m => m.nome === querido)) modelo = querido;
      else for (const f of FAMILIAS) { const c = L.filter(m => m.nome.startsWith(f)).sort((a, b) => b.tam - a.tam)[0]; if (c) { modelo = c.nome; break; } }
      if (!modelo) erro = L.length ? 'sem_modelo_visao' : 'sem_modelo';
    } catch { erro = 'fechado'; }
    ollama = { t: Date.now(), modelo, erro };
    if (modelo) { try { localStorage.setItem('estudio-ollama-visto', String(Date.now())); } catch {} } // o estúdio passa a usar o Ollama sozinho na geração
    return modelo;
  }
  // v105: cada pedido à IA do computador entra na fila das tarefas pesadas (js/vez.js): o Whisper e a leitura dos takes saem da memória
  // antes, e o Ollama sai quando for a vez de um deles (volta sozinho no pedido seguinte, em poucos segundos)
  let pedindo = 0, usado = 0, naFila = false;
  function conversar(corpo, signal) {
    const vai = async () => { pedindo++; try { return await ollamaPedir('/api/chat', corpo, { signal }); } finally { pedindo--; usado = Date.now(); } }, V = window.__vez; if (!V) return vai();
    if (!naFila) { naFila = true; V.registrarModelo('ollama', { grande: true, aberto: () => Date.now() - usado < 70e3, emUso: () => pedindo > 0,
      soltar: async () => { usado = 0; const p = ollamaPedir('/api/generate', { model: ollama.modelo, keep_alive: 0 }).catch(() => {}); await Promise.race([p, new Promise(r => setTimeout(r, 6000))]); } }); }
    return V.pesado('IA do computador', vai, { modelo: 'ollama', prio: 1, limite: 900000, signal });
  }
  // pergunta curta com uma imagem (data URL), para conferências de sim ou não (o take do kit)
  async function responderLocal(prompt, url, maxTokens = 8) {
    const modelo = await ollamaModelo(); if (!modelo) { const e = new Error('IA local não encontrada'); e.code = 'server'; throw e; }
    let img = null;
    if (url) { if (/^data:/.test(url)) img = String(url).replace(/^data:[^,]*,/, ''); else { const b = await (await fetch(url)).blob(); img = (await imagens([b]))[0].data; } }
    const j = await conversar({ model: modelo, stream: false, think: false, keep_alive: img ? ficar() : '60s', options: { temperature: 0, num_ctx: 4096, num_predict: maxTokens },
      messages: [{ role: 'user', content: String(prompt), ...(img ? { images: [img] } : {}) }] });
    return String(j.message && j.message.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  }
  const lerJsonSolto = (t) => {
    const x = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(x); } catch {}
    { const i = x.indexOf('{'), k = x.lastIndexOf('",'); if (i === 0 && k > 0 && !x.endsWith('}')) { try { return JSON.parse(x.slice(0, k + 1) + '}'); } catch {} } } // resposta cortada no fim: aproveita as linhas inteiras
    for (const [a, z] of [['[', ']'], ['{', '}']]) { const i = x.indexOf(a), k = x.lastIndexOf(z); if (i >= 0 && k > i) { try { return JSON.parse(x.slice(i, k + 1)); } catch {} } }
    return undefined;
  };
  async function pedirLocal(prompt, imgs, json, signal, motivo = 'local', { sistema = '', maxTokens = 0 } = {}) {
    const modelo = await ollamaModelo(); if (!modelo) { const e = new Error('IA local não encontrada'); e.code = 'server'; throw e; }
    for (let t = 0; t < 2; t++) {
      // think: false = responde direto (os modelos que "pensam" escreviam centenas de palavras antes de cada resposta)
      const j = await conversar({ model: modelo, stream: false, think: false, keep_alive: imgs.length ? ficar() : '60s', options: { temperature: 0.1, num_ctx: 4096, ...(maxTokens ? { num_predict: maxTokens } : {}) }, // sai da memória 1 min depois do último pedido
          messages: [{ role: 'system', content: SISTEMA_LOCAL + sistema + (json ? ' Responda somente com o JSON pedido, sem texto antes ou depois e sem bloco de código.' : '') }, { role: 'user', content: String(prompt), images: imgs.map(i => i.data) }] }, signal);
      const text = String(j.message && j.message.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      const info = { modelo: 'Ollama · ' + modelo, reserva: { provedor: 'IA local (Ollama)', modelo, motivo } };
      if (!json) { if (text) return { text, truncated: false, ...info }; continue; }
      const v = lerJsonSolto(text); if (v !== undefined) return { json: v, truncated: false, ...info };
    }
    const e = new Error('A IA local respondeu fora do formato pedido.'); e.code = 'invalid_json'; throw e;
  }
  // ---------- IA do navegador (sem chave e sem instalar nada): o Qwen do estúdio, por WebGPU ----------
  const nav = () => window.__qwenNavegador || null;
  let gpuOk = null;
  // no app do Mac a IA é a do Ollama: o modelo do navegador (2,2 GB) não carrega junto
  const navegadorOk = async () => { if (!nav() || ponteApp()) return false; if (gpuOk === null) { try { gpuOk = !!(await nav().temWebGPU()); } catch { gpuOk = false; } } return gpuOk; };
  async function pedirNavegador(prompt, imgs, json, motivo = 'local', { sistema = '', maxTokens = 0 } = {}) {
    if (!(await navegadorOk())) { const e = new Error('Este navegador não roda a IA (sem WebGPU).'); e.code = 'server'; throw e; }
    const url = imgs[0] ? `data:${imgs[0].media_type};base64,${imgs[0].data}` : null;
    const info = { modelo: 'Navegador · Qwen 3.5', reserva: { provedor: 'IA local (navegador)', modelo: 'Qwen 3.5 no navegador', motivo } };
    for (let t = 0; t < 2; t++) {
      const txt = String(await nav().responder(SISTEMA_LOCAL + sistema + (json ? ' Responda somente com o JSON pedido, sem texto antes ou depois.' : '') + '\n\n' + prompt, url, maxTokens || (json ? 1400 : 700))).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (!json) { if (txt) return { text: txt, truncated: false, ...info }; continue; }
      const v = lerJsonSolto(txt); if (v !== undefined) return { json: v, truncated: false, ...info };
    }
    const e = new Error('A IA do navegador respondeu fora do formato pedido.'); e.code = 'invalid_json'; throw e;
  }
  // as IAs sem chave em ordem: Ollama (se aberto, mais preciso) → IA do navegador
  async function pedirSemChave(prompt, imgs, json, signal, motivo, op = {}) {
    // v105: a do navegador (2,2 GB na página e na placa) só abre se o Ollama não estiver neste computador. Antes, uma resposta torta dele
    // já abria a outra por cima, com os dois modelos na memória
    if (await ollamaModelo()) { try { return await pedirLocal(prompt, imgs, json, signal, motivo, op); } catch (e) { if (e && e.name === 'AbortError') throw e; if (await ollamaModelo(true)) throw e; } }
    return await pedirNavegador(prompt, imgs, json, motivo, op);
  }
  const semChaveOk = async () => !!(await ollamaModelo()) || (await navegadorOk());
  // o Claude e as reservas do site estão fora (sem créditos, limite, sem chave)? então vale tentar a IA local
  const foraDoAr = (e) => !!e && (e.code === 'sem_creditos' || e.code === 'rate_limited' || e.status === 402 || e.status === 503 || /reserva também não respondeu/i.test(String(e.message || '')));
  function criarSample() {
    const pedir = async (input, opts = {}, json = false) => {
      const imgs = await imagens(opts.images), op = { sistema: opts.sistema || '', maxTokens: opts.maxTokens || 0 };
      const so = motor();
      if (so === 'logica') { const e = new Error('Você escolheu só a lógica: nenhuma IA é usada.'); e.code = 'sem_ia'; throw e; }
      if (so === 'claude') { // só o Claude: se ele falhar, o erro volta (nenhuma outra IA entra no lugar)
        const r = await api('claude', { prompt: (op.sistema ? op.sistema.trim() + '\n\n' : '') + String(input), json, nivel: opts.modelTier || 'default', imagens: imgs, soClaude: true }, { signal: opts.signal });
        if (r && r.reserva) { const e = new Error('O Claude não respondeu.'); e.code = 'server'; throw e; } // site com a função antiga: não aceita a resposta de outra IA
        avisarIA(r); return r;
      }
      if (localAtivo()) {
        try { const r = await pedirSemChave(input, imgs, json, opts.signal, sempreLocal() ? 'escolha' : 'local', op); avisarIA(r); return r; }
        catch (e) { if (e && e.name === 'AbortError') throw e; if (sempreLocal()) throw e; try { sessionStorage.removeItem(LOCAL_ATE); } catch {} }
      }
      try {
        if (sempreLocal()) { const e = new Error('A IA sem chave não respondeu.'); e.code = 'server'; throw e; }
        const r = await api('claude', { prompt: (op.sistema ? op.sistema.trim() + '\n\n' : '') + String(input), json, nivel: opts.modelTier || 'default', imagens: imgs, semClaude: claudeFora(), soGratis: modo() === 'gratis' }, { signal: opts.signal });
        avisarIA(r);
        return r;
      } catch (e) {
        if (e && (e.name === 'AbortError' || e.code === 'not_granted')) throw e;
        if (!(foraDoAr(e) || modo() !== 'claude') || !(await semChaveOk())) throw e;
        let r; try { r = await pedirSemChave(input, imgs, json, opts.signal, e.code === 'sem_creditos' ? 'sem_creditos' : 'fora_do_ar', op); } catch (e2) { if (e2 && e2.name === 'AbortError') throw e2; throw e; }
        try { sessionStorage.setItem(LOCAL_ATE, String(Date.now() + 600e3)); } catch {} // os próximos 10 min vão direto para a IA local
        avisarIA(r); return r;
      }
    };
    const sample = async (input, opts = {}) => { const r = await pedir(input, opts, false); return { text: r.text || '', truncated: !!r.truncated }; };
    sample.json = async (input, opts = {}) => {
      const r = await pedir(input, opts, true);
      if (r.json !== undefined) return r.json;
      const e = new Error('A resposta do Claude veio fora do formato.'); e.code = 'invalid_json'; throw e;
    };
    // IA local: uma folha de imagens por pedido e menos takes por folha (modelo pequeno enxerga melhor assim)
    sample.limits = async () => (localAtivo() && await ollamaModelo(), { maxPromptBytes: 400000, images: { maxCount: localAtivo() ? 1 : 4, local: localAtivo(), navegador: localAtivo() && !ollama.modelo, maxInputBytes: 3000000, mediaTypes: ['image/jpeg', 'image/png'] } });
    return sample;
  }
  // downloads: num site normal o navegador baixa direto
  const downloads = {
    save: async ({ filename, data, mimeType }) => {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = filename || 'arquivo'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { status: 'saved' };
    },
  };
  // teste de ponta a ponta: senha → função do site → API do Claude (com uma imagem pequena)
  async function testarLocal(imagem) { // a IA local responde e vê a imagem?
    const modelo = await ollamaModelo(true);
    if (!modelo) return { ok: false, erro: ollama.erro === 'baixando' ? 'A IA local do app ainda está baixando o modelo de análise (só na 1ª vez).' : ollama.erro === 'iniciando' ? 'A IA local do app está ligando; tente de novo em alguns segundos.' : ollama.erro === 'sem_modelo' ? 'O Ollama está aberto, mas sem nenhum modelo baixado.' : ollama.erro === 'sem_modelo_visao' ? 'O Ollama está aberto, mas sem modelo que veja imagem.' : 'Não achei o Ollama neste computador (fechado, não instalado ou sem a liberação do site).', motivo: ollama.erro };
    const t0 = performance.now();
    try { const r = await pedirLocal('Teste de conexão do Estúdio de Criativos. Responda só com a palavra ok e, se houver imagem, a cor dela.', await imagens(imagem ? [imagem] : []), false); return { ok: true, ms: performance.now() - t0, text: r.text.slice(0, 200), modelo: r.modelo, reserva: r.reserva, local: true }; }
    catch (e) { return { ok: false, erro: e.message || String(e) }; }
  }
  async function testarReserva(imagem) {
    if (motor() === 'claude' || motor() === 'logica') return { ok: false, erro: 'Só a IA escolhida é usada.' };
    if (motor() === 'pc') return testarLocal(imagem);
    const st = await status;
    if ((st.reserva || []).length) { try { const r = await api('claude', { testeReserva: true, imagens: await imagens(imagem ? [imagem] : []) }); avisarIA(r); if (r && r.ok) return r; } catch {} }
    const l = await testarLocal(imagem); if (l.ok) avisarIA(l);
    return l;
  }
  async function testarClaude(imagem) {
    const st = await status;
    if (motor() === 'claude' && !st.claude) return { ok: false, erro: st.senha === false ? 'Falta a variável ACESSO na Vercel.' : 'O Claude não está ligado neste site (falta a chave ANTHROPIC_API_KEY na Vercel).' };
    if (sempreLocal()) { const r = await testarLocal(imagem); return r.ok ? { ...r, soReserva: true } : r; }
    if (!st.claude) { const r = await testarReserva(imagem); if (r.ok) return { ...r, soReserva: true }; if ((st.reserva || []).length) return r; }
    if (!st.claude) return { ok: false, erro: st.senha === false ? 'Falta a variável ACESSO na Vercel.' : 'Falta a variável ANTHROPIC_API_KEY na Vercel.' };
    try { return await api('claude', { teste: true, imagens: await imagens(imagem ? [imagem] : []) }); } catch (e) { return { ok: false, erro: e.message || String(e), codigo: e.code === 'sem_creditos' ? 'sem_creditos' : undefined, org: e.org, chave: e.chave }; }
  }
  const iaLocal = { sempre: sempreLocal, modo, motor, definirModo: (m) => { try { if (m === 'gratis' || m === 'local') localStorage.setItem(LOCAL_K, m); else localStorage.removeItem(LOCAL_K); sessionStorage.removeItem(LOCAL_ATE); sessionStorage.removeItem(FORA); } catch {} }, testar: testarLocal, modelo: ollamaModelo, responder: responderLocal, origem: location.origin };
  window.__estudioWeb = { status, api, testarClaude, testarReserva, iaLocal };
  window.claude = {
    use: async (nome) => {
      const st = await status;
      if (nome === 'downloads') return downloads;
      // sem o Claude, a IA reserva faz o mesmo trabalho; sem nenhuma chave no site, a IA local (Ollama), se estiver aberta
      if (nome === 'sample' && motor()) return motor() === 'logica' ? null : motor() === 'claude' ? (st.claude ? criarSample() : null) : criarSample();
      if (nome === 'sample') return st.claude || (st.reserva || []).length || sempreLocal() || (await semChaveOk()) ? criarSample() : null;
      return null; // 'mcp': o ElevenLabs vai pela função /api/eleven (ver js/eleven.js)
    },
  };
})();
