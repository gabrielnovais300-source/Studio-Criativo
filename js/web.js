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
  function criarSample() {
    const pedir = async (input, opts = {}, json = false) => {
      const r = await api('claude', { prompt: String(input), json, nivel: opts.modelTier || 'default', imagens: await imagens(opts.images), semClaude: claudeFora() }, { signal: opts.signal });
      avisarIA(r);
      return r;
    };
    const sample = async (input, opts = {}) => { const r = await pedir(input, opts, false); return { text: r.text || '', truncated: !!r.truncated }; };
    sample.json = async (input, opts = {}) => {
      const r = await pedir(input, opts, true);
      if (r.json !== undefined) return r.json;
      const e = new Error('A resposta do Claude veio fora do formato.'); e.code = 'invalid_json'; throw e;
    };
    sample.limits = async () => ({ maxPromptBytes: 400000, images: { maxCount: 4, maxInputBytes: 3000000, mediaTypes: ['image/jpeg', 'image/png'] } });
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
  async function testarReserva(imagem) {
    try { const r = await api('claude', { testeReserva: true, imagens: await imagens(imagem ? [imagem] : []) }); avisarIA(r); return r; } catch (e) { return { ok: false, erro: e.message || String(e) }; }
  }
  async function testarClaude(imagem) {
    const st = await status;
    if (!st.claude && (st.reserva || []).length) { const r = await testarReserva(imagem); return r.ok ? { ...r, soReserva: true } : r; }
    if (!st.claude) return { ok: false, erro: st.senha === false ? 'Falta a variável ACESSO na Vercel.' : 'Falta a variável ANTHROPIC_API_KEY na Vercel.' };
    try { return await api('claude', { teste: true, imagens: await imagens(imagem ? [imagem] : []) }); } catch (e) { return { ok: false, erro: e.message || String(e), codigo: e.code === 'sem_creditos' ? 'sem_creditos' : undefined, org: e.org, chave: e.chave }; }
  }
  window.__estudioWeb = { status, api, testarClaude, testarReserva };
  window.claude = {
    use: async (nome) => {
      const st = await status;
      if (nome === 'downloads') return downloads;
      if (nome === 'sample') return st.claude || (st.reserva || []).length ? criarSample() : null; // sem o Claude, a IA reserva faz o mesmo trabalho
      return null; // 'mcp': o ElevenLabs vai pela função /api/eleven (ver js/eleven.js)
    },
  };
})();
