// IA local do app do Mac: o Ollama vem dentro do app (Resources/ollama) e roda só enquanto o app está aberto.
// Na 1ª vez baixa o modelo de visão (Qwen3-VL 8B, ~6 GB, fica em ~/.ollama/models). Depois a análise dos takes
// e a conferência de cada take pela fala rodam no próprio Mac: sem chave, sem crédito, sem mandar quadro para fora.
// Se o Ollama já estiver aberto no Mac (instalado à parte), usa o que está aberto.
// Sem dependência do Electron: dá para testar com o Node (ver teste_ia.js).
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const MODELO = 'qwen3-vl:8b-instruct';            // o melhor modelo de visão para 16 GB de memória unificada
const RESERVA = 'qwen3-vl:8b';                     // se a etiqueta "-instruct" não existir no registro
const ACEITOS = [/^qwen3-vl:(8b|30b|32b)/, /^qwen3-vl/, /^qwen2\.5vl/, /^gemma3/, /^minicpm-v/, /^llama3\.2-vision/];
const CAMINHOS = new Set(['/api/version', '/api/tags', '/api/chat', '/api/generate', '/api/show', '/api/ps']); // o que a página pode pedir
const espera = (ms) => new Promise(r => setTimeout(r, ms));

function criarIA({ bin, dados, origens = '*', avisar = () => {}, host = '127.0.0.1', porta = 11434, modelo = MODELO } = {}) {
  const base = { host, port: porta };
  let proc = null, estado = { fase: 'iniciando', pct: 0, modelo: '', baixado: 0, total: 0, msg: 'IA local: iniciando…', externo: false }, baixando = null;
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
      env: { ...process.env, OLLAMA_HOST: `${host}:${porta}`, OLLAMA_ORIGINS: origens, OLLAMA_KEEP_ALIVE: '15m', OLLAMA_MAX_LOADED_MODELS: '1', OLLAMA_NUM_PARALLEL: '1' },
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
      for (const re of ACEITOS) { const m = L.find(n => re.test(n)); if (m) { mudar({ fase: 'pronto', pct: 100, modelo: m, msg: `IA local pronta: ${m}` }); return estado; } }
      mudar({ fase: 'baixando', pct: 0, modelo, msg: 'IA local: baixando o modelo de análise (~6 GB, só na 1ª vez)…' });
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
        if (ok) { mudar({ fase: 'pronto', pct: 100, modelo: alvo, msg: `IA local pronta: ${alvo}` }); return estado; }
        if (alvo !== RESERVA && /does not exist|not found|manifest/i.test(erro)) { alvo = RESERVA; continue; } // outra etiqueta do mesmo modelo
        mudar({ msg: `IA local: o download parou (${erro || 'sem resposta'}); tentando de novo…` });
        await espera(5000 * (t + 1));
      }
      mudar({ fase: 'erro', msg: 'IA local: não consegui baixar o modelo. Confira a internet e use Menu › IA local › Baixar o modelo.' });
      return estado;
    })();
    try { return await baixando; } finally { baixando = null; }
  }

  // pedido da página (análise dos takes): só os caminhos de leitura e de conversa, nunca apagar/baixar
  async function pedirDaPagina(caminho, corpo, timeout) {
    if (!CAMINHOS.has(caminho)) return { ok: false, erro: 'caminho não permitido' };
    try { return { ok: true, json: await pedir(caminho, corpo, { timeout: Math.min(+timeout || 600000, 1800000) }) }; }
    catch (e) { return { ok: false, erro: e.message, status: e.status || 0 }; }
  }
  function parar() { mudar({ fase: 'parado' }); if (proc) { try { proc.kill(); } catch {} proc = null; } }

  return { iniciar, garantirModelo, pedirDaPagina, parar, estado: () => estado, modelo };
}
module.exports = { criarIA, MODELO };
