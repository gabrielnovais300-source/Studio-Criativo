// IA local do app do Mac: o Ollama vem dentro do app (Resources/ollama) e roda só enquanto o app está aberto.
// Na 1ª vez baixa o modelo de visão (Qwen3-VL 8B, ~6 GB, fica em ~/.ollama/models). Depois a análise dos takes
// e a conferência de cada take pela fala rodam no próprio Mac: sem chave, sem crédito, sem mandar quadro para fora.
// Se o Ollama já estiver aberto no Mac (instalado à parte), usa o que está aberto.
// Sem dependência do Electron: dá para testar com o Node (ver teste_ia.js).
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const os = require('os');
// dois tamanhos (menu IA local): Leve = Qwen3-VL 4B (~3,3 GB, ~4 GB de memória ao analisar) e Preciso = 8B (~6,1 GB, ~7 GB).
// Mac com até 16 GB começa no Leve, para não travar com o estúdio, o Whisper e os vídeos abertos ao mesmo tempo.
const MODELOS = { leve: ['qwen3-vl:4b-instruct', 'qwen3-vl:4b'], preciso: ['qwen3-vl:8b-instruct', 'qwen3-vl:8b'] };
const MODELO = MODELOS.preciso[0];
const ACEITOS = [/^qwen3-vl/, /^qwen2\.5vl/, /^gemma3/, /^minicpm-v/, /^llama3\.2-vision/]; // reserva se o download falhar
const TAMANHO_PADRAO = () => (os.totalmem() <= 17e9 ? 'leve' : 'preciso');
const CAMINHOS = new Set(['/api/version', '/api/tags', '/api/chat', '/api/generate', '/api/show', '/api/ps']); // o que a página pode pedir
const espera = (ms) => new Promise(r => setTimeout(r, ms));

function criarIA({ bin, dados, origens = '*', avisar = () => {}, host = '127.0.0.1', porta = 11434 } = {}) {
  const base = { host, port: porta };
  const cfgArq = path.join(dados || '.', 'config.json');
  const lerCfg = () => { try { return JSON.parse(fs.readFileSync(cfgArq, 'utf8')); } catch { return {}; } };
  const tamanho = () => { const t = lerCfg().tamanho; return MODELOS[t] ? t : TAMANHO_PADRAO(); };
  let proc = null, estado = { fase: 'iniciando', pct: 0, modelo: '', tamanho: tamanho(), baixado: 0, total: 0, msg: 'IA local: iniciando…', externo: false }, baixando = null;
  const mudar = (p) => { estado = { ...estado, ...p }; try { avisar(estado); } catch {} };

  // uma requisição HTTP ao Ollama; onLinha = resposta em linhas JSON (stream do /api/pull)
  function pedir(caminho, corpo = null, { timeout = 600000, onLinha = null } = {}) {
    return new Promise((res, rej) => {
      const dados = corpo == null ? null : Buffer.from(JSON.stringify(corpo));
      const r = http.request({ ...base, path: caminho, method: dados ? 'POST' : 'GET', headers: dados ? { 'content-type': 'application/json', 'content-length': dados.length } : {} }, (x) => {
        let buf = '', tudo = '';
        x.setEncoding('utf8');
        x.on('data', (d) => {
          if (!onLinha) { tudo += d; return; }
          buf += d; let i;
          while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) { try { onLinha(JSON.parse(l)); } catch {} } }
        });
        x.on('end', () => {
          if (onLinha) { if (buf.trim()) { try { onLinha(JSON.parse(buf)); } catch {} } return res({ status: x.statusCode }); }
          let j = null; try { j = JSON.parse(tudo); } catch {}
          if (x.statusCode >= 400) { const e = new Error((j && j.error) || `Ollama respondeu ${x.statusCode}`); e.status = x.statusCode; return rej(e); }
          res(j);
        });
      });
      r.setTimeout(timeout, () => r.destroy(new Error('tempo esgotado falando com o Ollama')));
      r.on('error', rej);
      if (dados) r.write(dados);
      r.end();
    });
  }
  const vivo = async (t = 1500) => { try { return !!(await pedir('/api/version', null, { timeout: t })); } catch { return false; } };

  async function iniciar() {
    if (await vivo()) { mudar({ externo: true }); return garantirModelo(); }
    if (!bin || !fs.existsSync(bin)) { mudar({ fase: 'erro', msg: 'IA local: o Ollama não veio nesta cópia do app.' }); return estado; }
    try { fs.mkdirSync(dados, { recursive: true }); } catch {}
    let log = 'ignore'; try { log = fs.openSync(path.join(dados, 'ollama.log'), 'a'); } catch {}
    proc = spawn(bin, ['serve'], {
      cwd: path.dirname(bin), stdio: ['ignore', log, log],
      // memória: um modelo por vez, um pedido por vez, contexto de 4 mil tokens, cache em 8 bits e sai da memória 1 min
      // depois do último pedido (parado, o Ollama ocupa menos de 100 MB)
      env: { ...process.env, OLLAMA_HOST: `${host}:${porta}`, OLLAMA_ORIGINS: origens, OLLAMA_KEEP_ALIVE: '60s', OLLAMA_MAX_LOADED_MODELS: '1', OLLAMA_NUM_PARALLEL: '1',
        LLAMA_ARG_CACHE_RAM: '0', // sem guardar cópia de cada folha lida (~140 MB cada, até 8 GB: travava o Mac)
        OLLAMA_CONTEXT_LENGTH: '4096', OLLAMA_FLASH_ATTENTION: '1', OLLAMA_KV_CACHE_TYPE: 'q8_0' },
    });
    proc.on('error', (e) => { proc = null; mudar({ fase: 'erro', msg: 'IA local: o Ollama não abriu (' + e.message + ').' }); });
    proc.on('exit', (c) => { proc = null; if (estado.fase !== 'parado') mudar({ fase: 'erro', msg: `IA local: o Ollama fechou (código ${c}). Menu › IA local › Ligar de novo.` }); });
    for (let i = 0; i < 80; i++) { if (await vivo(1000)) return garantirModelo(); if (!proc) break; await espera(500); }
    mudar({ fase: 'erro', msg: 'IA local: o Ollama não respondeu. Veja o registro no menu IA local.' });
    return estado;
  }

  // o modelo de visão: usa o que já existe; senão baixa (com progresso; tenta de novo se a internet cair)
  async function garantirModelo() {
    if (baixando) return baixando;
    baixando = (async () => {
      let L = [];
      try { const t = await pedir('/api/tags', null, { timeout: 8000 }); L = ((t && t.models) || []).map(m => String(m.name || m.model || '')); } catch {}
      const tam = tamanho(), quero = MODELOS[tam], nome = tam === 'leve' ? 'Leve' : 'Preciso';
      const tem = quero.find(q => L.includes(q) || L.includes(q + ':latest'));
      if (tem) { mudar({ fase: 'pronto', pct: 100, modelo: tem, tamanho: tam, msg: `IA local pronta: ${tem} (${nome})` }); return estado; }
      mudar({ fase: 'baixando', pct: 0, modelo: quero[0], tamanho: tam, msg: `IA local: baixando o modelo ${nome} (~${tam === 'leve' ? '3,3' : '6,1'} GB, só na 1ª vez)…` });
      const ok = await baixar(quero, tam);
      if (ok) return estado;
      for (const re of ACEITOS) { const m = L.find(n => re.test(n)); if (m) { mudar({ fase: 'pronto', pct: 100, modelo: m, msg: `IA local pronta: ${m} (o download do ${nome} falhou; usando o que já estava no Mac)` }); return estado; } }
      mudar({ fase: 'erro', msg: 'IA local: não consegui baixar o modelo. Confira a internet e use Menu › IA local › Ligar de novo.' });
      return estado;
    })();
    try { return await baixando; } finally { baixando = null; }
  }
  async function baixar(quero, tam) {
    {
      const RESERVA = quero[1], modelo = quero[0];
      let alvo = modelo;
      for (let t = 0; t < 4; t++) {
        const camadas = new Map(); let erro = '', ok = false;
        try {
          await pedir('/api/pull', { model: alvo, stream: true }, { timeout: 3600e3, onLinha: (l) => {
            if (l.error) { erro = l.error; return; }
            if (l.digest && l.total) camadas.set(l.digest, { total: +l.total, feito: +(l.completed || 0) });
            if (l.status === 'success') ok = true;
            let tot = 0, feito = 0; for (const c of camadas.values()) { tot += c.total; feito += c.feito; }
            if (tot) { const pct = Math.min(99, Math.floor(100 * feito / tot)); if (pct !== estado.pct || feito - estado.baixado > 50e6) mudar({ pct, baixado: feito, total: tot, msg: `IA local: baixando o modelo de análise ${pct}% (${(feito / 1e9).toFixed(1)} de ${(tot / 1e9).toFixed(1)} GB)` }); }
            else if (l.status && !ok) mudar({ msg: 'IA local: ' + String(l.status).slice(0, 80) });
          } });
        } catch (e) { erro = e.message; }
        if (ok) { mudar({ fase: 'pronto', pct: 100, modelo: alvo, tamanho: tam, msg: `IA local pronta: ${alvo} (${tam === 'leve' ? 'Leve' : 'Preciso'})` }); return true; }
        if (alvo !== RESERVA && /does not exist|not found|manifest/i.test(erro)) { alvo = RESERVA; continue; } // outra etiqueta do mesmo modelo
        mudar({ msg: `IA local: o download parou (${erro || 'sem resposta'}); tentando de novo…` });
        await espera(5000 * (t + 1));
      }
      return false;
    }
  }
  // menu IA local: troca o tamanho do modelo (o outro sai da memória na hora; continua no disco até você apagar)
  async function definirTamanho(t) {
    if (!MODELOS[t] || t === tamanho()) return estado;
    try { fs.mkdirSync(dados, { recursive: true }); fs.writeFileSync(cfgArq, JSON.stringify({ ...lerCfg(), tamanho: t })); } catch {}
    if (estado.modelo) { try { await pedir('/api/generate', { model: estado.modelo, keep_alive: 0 }, { timeout: 15000 }); } catch {} }
    mudar({ tamanho: t });
    return garantirModelo();
  }
  // apaga do disco os modelos Qwen3-VL que não são o escolhido (só quando você pede no menu)
  async function apagarOutros() {
    let L = []; try { const x = await pedir('/api/tags', null, { timeout: 8000 }); L = ((x && x.models) || []).map(m => ({ n: String(m.name || m.model || ''), tam: +m.size || 0 })); } catch {}
    if (!estado.modelo) return { apagados: [], gb: 0 };
    const fora = L.filter(m => /^qwen3-vl/.test(m.n) && m.n !== estado.modelo);
    let gb = 0; const apagados = [];
    for (const m of fora) { try { await deletar(m.n); gb += m.tam / 1e9; apagados.push(m.n); } catch {} }
    return { apagados, gb };
  }
  function deletar(nome) { // o /api/delete usa o método DELETE
    return new Promise((res, rej) => { const d = Buffer.from(JSON.stringify({ model: nome })); const r = http.request({ ...base, path: '/api/delete', method: 'DELETE', headers: { 'content-type': 'application/json', 'content-length': d.length } }, x => { x.resume(); x.on('end', () => (x.statusCode < 300 ? res() : rej(new Error('status ' + x.statusCode)))); }); r.on('error', rej); r.write(d); r.end(); });
  }

  // pedido da página (análise dos takes): só os caminhos de leitura e de conversa, nunca apagar/baixar
  async function pedirDaPagina(caminho, corpo, timeout) {
    if (!CAMINHOS.has(caminho)) return { ok: false, erro: 'caminho não permitido' };
    try { return { ok: true, json: await pedir(caminho, corpo, { timeout: Math.min(+timeout || 600000, 1800000) }) }; }
    catch (e) { return { ok: false, erro: e.message, status: e.status || 0 }; }
  }
  function parar() { mudar({ fase: 'parado' }); if (proc) { try { proc.kill(); } catch {} proc = null; } }

  return { iniciar, garantirModelo, pedirDaPagina, parar, definirTamanho, apagarOutros, tamanho, estado: () => estado };
}
module.exports = { criarIA, MODELO, MODELOS };
