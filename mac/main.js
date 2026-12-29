// Estúdio de Criativos para Mac: abre o estúdio numa janela própria e sobe o servidor local do VoxCPM (se estiver
// instalado) para clonar a voz sem servidor externo. As chaves (Claude, ElevenLabs, Gemini) continuam no site.
const { app, BrowserWindow, dialog, shell, Menu, powerSaveBlocker, ipcMain } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');
const montarMenu = require('./menu.js');
const { criarIA } = require('./ia.js');
const { criarRegistro, criarFreio } = require('./queda.js');

const SITE = process.env.ESTUDIO_URL || 'https://studio-criativo-zeta.vercel.app/app';

// ---- desempenho (Apple Silicon, ex.: MacBook Air M4 16 GB) ----
// a geração continua no mesmo ritmo com a janela atrás de outra ou minimizada (o Chrome desacelera abas escondidas)
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// memória do JavaScript da página: até 4 GB (o resto fica para o macOS, a IA local e os vídeos; com 8 GB o Mac de
// 16 GB entrava em swap e travava)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
// placa de vídeo do Mac para tudo: WebGPU (Whisper Turbo, IA do navegador), decodificação e desenho dos quadros
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
// arquivos que rodam fora do app (python e shell não leem de dentro do app.asar)
const FORA = __dirname.replace(/app\.asar(?=[\\/]|$)/, 'app.asar.unpacked');
const LOCAL = path.join(__dirname, '..', 'index.html');
let win = null, vox = null, voxEstado = 'VoxCPM: desligado';
// sem barra de título: a janela arrasta pela barra do topo do estúdio (e pela faixa acima dela); botões seguem clicáveis.
// A barra fica à direita dos três botões coloridos do macOS.
const CSS_APP = `
  body::before { content: ''; position: fixed; top: 0; left: 0; right: 0; height: 16px; z-index: 29; -webkit-app-region: drag; }
  header.top { -webkit-app-region: drag; margin-left: 88px !important; }
  header.top button, header.top a, header.top input, header.top select, header.top textarea, header.top label, header.top .chips, header.top [role="button"] { -webkit-app-region: no-drag; }
`;

function janela() {
  // o macOS pode pedir a janela ("activate", clique no Dock) antes de o app terminar de abrir: espera ficar pronto
  if (!app.isReady()) { app.whenReady().then(() => { if (!win) janela(); }); return; }
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 640, title: 'Estúdio de Criativos', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 26, y: 42 },
    backgroundColor: '#f7f7f5',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  // página ocupada demais por um instante (vídeo grande): espera em silêncio, sem a janela "a página não responde"
  win.on('unresponsive', () => { console.warn('o estúdio está ocupado; esperando'); });
  win.webContents.on('did-finish-load', () => { win.webContents.insertCSS(CSS_APP).catch(() => {}); });
  // 1.4.5: a página caiu (falta de memória, por exemplo): antes a janela ficava em branco. Agora abre de novo sozinha, e o estúdio
  // avisa que parou no meio e liga o "Modo leve"
  win.webContents.on('render-process-gone', async (_e, d) => {
    if (!d || d.reason === 'clean-exit') return;
    registro.anotar(`!!! a página caiu (${d.reason}, código ${d.exitCode})`); registro.parar(true); soltarIA();
    const abrir = () => { if (win && !win.isDestroyed()) win.loadURL(SITE); };
    if (freio.podeAbrir()) { setTimeout(abrir, 1500); return; }
    const r = await dialog.showMessageBox({ type: 'warning', buttons: ['Abrir de novo', 'Ver o registro'], defaultId: 0, message: 'O estúdio parou de novo.', detail: 'Feche os outros programas pesados e ligue o "Modo leve" em Como usar, no estúdio. O registro mostra quanta memória cada parte usava.' }).catch(() => ({ response: 0 }));
    if (r.response === 1) abrirRegistroMemoria(); abrir();
  });
  win.loadURL(SITE);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}
function recarregar() { if (win) win.webContents.reload(); }
// enquanto o estúdio transcreve, analisa ou gera os vídeos, o Mac não põe o app para dormir (App Nap) nem desacelera
let bloqueio = null;
ipcMain.on('ocupado', (_e, v) => {
  if (v && bloqueio == null) bloqueio = powerSaveBlocker.start('prevent-app-suspension');
  else if (!v && bloqueio != null) { try { powerSaveBlocker.stop(bloqueio); } catch {} bloqueio = null; }
  if (v) registro.comecar(); else registro.parar();
});
function abrirSite() { if (win) win.loadURL(SITE); }
function abrirLocal() { if (win && fs.existsSync(LOCAL)) win.loadFile(LOCAL); else dialog.showMessageBox({ message: 'A versão local não está nesta cópia do app. Use o site.' }); }

// ---- VoxCPM local (python + pacote voxcpm, em MPS no Apple Silicon) ----
function pythonDoVox() {
  const cands = [path.join(app.getPath('home'), '.estudio-voxcpm', 'bin', 'python3'), '/opt/homebrew/bin/python3.11', '/opt/homebrew/bin/python3.10', '/usr/local/bin/python3', 'python3'];
  for (const c of cands) if (c === 'python3' || fs.existsSync(c)) return c;
  return 'python3';
}
function voxVivo() { return new Promise(res => { const r = http.get('http://127.0.0.1:8765/info', { timeout: 1500 }, x => res(x.statusCode === 200)); r.on('error', () => res(false)); r.on('timeout', () => { r.destroy(); res(false); }); }); }
// v90: o VoxCPM não liga mais sozinho ao abrir o app (carregava ~4 GB toda vez); liga quando o estúdio vai clonar uma
// voz (ou pelo menu) e dá para desligar pelo menu
const voxInstalado = () => fs.existsSync(path.join(app.getPath('home'), '.estudio-voxcpm', 'bin', 'python3'));
async function ligarVox({ silencioso = false } = {}) {
  if (await voxVivo()) { voxEstado = 'VoxCPM: ligado (servidor já estava rodando)'; atualizarMenu(); return; }
  const py = pythonDoVox(), script = path.join(FORA, 'voxcpm_server.py');
  voxEstado = 'VoxCPM: carregando o modelo (a 1ª vez baixa ~4 GB)…'; atualizarMenu();
  vox = spawn(py, [script, '--port', '8765'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: '1' } });
  let log = '';
  vox.on('error', e => { vox = null; voxEstado = 'VoxCPM: não instalado (menu → Como instalar)'; log += String(e); atualizarMenu(); });
  vox.stdout.on('data', d => { log += d; if (/PRONTO/.test(log)) { voxEstado = 'VoxCPM: ligado em 127.0.0.1:8765'; atualizarMenu(); } });
  vox.stderr.on('data', d => { log += d; });
  vox.on('exit', code => {
    vox = null;
    if (/No module named|ModuleNotFoundError/.test(log) && silencioso) voxEstado = 'VoxCPM: não instalado (menu → Como instalar)';
    else if (/No module named|ModuleNotFoundError/.test(log)) { voxEstado = 'VoxCPM: não instalado (menu → Como instalar)'; dialog.showMessageBox({ message: 'O VoxCPM não está instalado neste Mac.', detail: 'Abra o Terminal e rode:\n\nbash "' + path.join(FORA, 'instalar_voxcpm.sh') + '"\n\nDepois, no menu do app: Estúdio → VoxCPM → Ligar o servidor.' }); }
    else if (voxParando) { voxParando = false; voxEstado = 'VoxCPM: desligado (liga sozinho quando você clonar uma voz)'; }
    else voxEstado = `VoxCPM: parou (código ${code})`;
    atualizarMenu();
  });
}
// ---- IA local (Ollama dentro do app): análise dos takes e conferência de cada take pela fala, sem chave ----
// O site do estúdio fala com ela pela ponte do preload (sem CORS e sem pedir acesso à rede local).
const ORIGENS = 'https://studio-criativo-zeta.vercel.app,https://*.vercel.app,app://*,file://*';
const ia = criarIA({
  bin: path.join(process.resourcesPath || __dirname, 'ollama', 'ollama'), dados: path.join(app.getPath('userData'), 'ia-local'), origens: ORIGENS,
  avisar: (st) => { atualizarMenu(); if (win && !win.isDestroyed()) win.webContents.send('ollama-estado', st); },
});
// ---- 1.4.5: registro de memória (menu › Abrir o registro de memória) ----
const ARQ_MEM = () => path.join(app.getPath('userData'), 'memoria.log'), freio = criarFreio();
async function medirMemoria() {
  const mb = {}; for (const m of app.getAppMetrics()) { const k = m.type === 'Tab' ? 'página' : m.type === 'GPU' ? 'placa de vídeo' : m.type === 'Browser' ? 'app' : 'outros'; mb[k] = (mb[k] || 0) + ((m.memory && m.memory.workingSetSize) || 0) / 1024; }
  let il = 'parada'; const p = ia.estado().fase === 'pronto' ? await ia.pedirDaPagina('/api/ps', null, 2500) : null;
  if (p && p.ok && p.json && (p.json.models || []).length) il = p.json.models.map(x => `${x.name || x.model} ${Math.round((+x.size || 0) / 1048576)} MB`).join(' + ');
  return Object.entries(mb).map(([k, v]) => `${k} ${Math.round(v)} MB`).join(' | ') + ` | IA local ${il} | Mac ${Math.round(os.totalmem() / 1073741824)} GB`;
}
const registro = criarRegistro({ get arquivo() { return ARQ_MEM(); }, medir: medirMemoria });
function abrirRegistroMemoria() { const f = ARQ_MEM(); if (fs.existsSync(f)) shell.openPath(f); else dialog.showMessageBox({ message: 'Ainda não há registro de memória.', detail: 'Ele começa quando o estúdio transcreve, analisa ou gera vídeos.' }); }
function soltarIA() { const m = ia.estado().modelo; if (m && ia.estado().fase === 'pronto') ia.pedirDaPagina('/api/generate', { model: m, keep_alive: 0 }, 15000).catch(() => {}); } // a página caiu: a IA sai da memória
app.on('child-process-gone', (_e, d) => { if (d && d.reason !== 'clean-exit') registro.anotar(`!!! ${d.type === 'GPU' ? 'a placa de vídeo' : d.type} parou (${d.reason})`); });
// ---- músicas que vêm dentro do app (Resources/musicas/Masculino e Feminino): o estúdio guarda na biblioteca dele na 1ª vez ----
const PASTA_MUS = path.join(process.resourcesPath || __dirname, 'musicas');
function listarMusicas() {
  const out = []; let subs = []; try { subs = fs.readdirSync(PASTA_MUS, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return out; }
  for (const d of subs) for (const f of fs.readdirSync(path.join(PASTA_MUS, d))) if (/\.(mp3|m4a|aac|wav|ogg)$/i.test(f)) out.push({ caminho: `${d}/${f}` });
  return out;
}
ipcMain.handle('musicas:lista', () => listarMusicas());
ipcMain.handle('musicas:ler', (_e, caminho) => { const x = listarMusicas().find(m => m.caminho === caminho); return x ? fs.readFileSync(path.join(PASTA_MUS, x.caminho)) : null; }); // só o que está na lista
ipcMain.handle('ollama:estado', () => ia.estado());
ipcMain.handle('ollama:pedir', (_e, { caminho, corpo, timeout } = {}) => ia.pedirDaPagina(String(caminho || ''), corpo ?? null, timeout));
function abrirRegistroIA() { const f = path.join(app.getPath('userData'), 'ia-local', 'ollama.log'); if (fs.existsSync(f)) shell.openPath(f); else dialog.showMessageBox({ message: 'Ainda não há registro da IA local.' }); }
function ligarIA() { const st = ia.estado(); (st.fase === 'erro' || st.fase === 'parado' ? ia.iniciar() : ia.garantirModelo()).catch(() => {}); }
let voxParando = false;
function desligarVox() { if (vox) { voxParando = true; try { vox.kill(); } catch {} vox = null; } voxEstado = 'VoxCPM: desligado (liga sozinho quando você clonar uma voz)'; atualizarMenu(); }
ipcMain.handle('vox:estado', async () => ({ instalado: voxInstalado(), ligado: await voxVivo() }));
ipcMain.handle('vox:ligar', async () => {
  if (await voxVivo()) return { ok: true };
  if (!voxInstalado()) return { ok: false, erro: 'O VoxCPM não está instalado neste Mac (menu Estudio de Criativos › VoxCPM › Como instalar).' };
  if (!vox) ligarVox({ silencioso: true }).catch(() => {});
  for (let i = 0; i < 600; i++) { await new Promise(r => setTimeout(r, 1000)); if (await voxVivo()) return { ok: true }; if (!vox && i > 3) break; }
  return { ok: false, erro: voxEstado };
});
async function escolherTamanhoIA(t) { await ia.definirTamanho(t).catch(() => {}); }
async function apagarModelosIA() {
  const st = ia.estado(); if (!st.modelo) return;
  const r = await dialog.showMessageBox({ type: 'question', buttons: ['Apagar', 'Cancelar'], defaultId: 1, cancelId: 1, message: 'Apagar os outros modelos Qwen3-VL do disco?', detail: `Fica só o que está em uso (${st.modelo}). Os outros saem de ~/.ollama/models e liberam espaço; dá para baixar de novo escolhendo o tamanho no menu.` });
  if (r.response !== 0) return;
  const x = await ia.apagarOutros().catch(() => ({ apagados: [], gb: 0 }));
  dialog.showMessageBox({ message: x.apagados.length ? `Apaguei ${x.apagados.join(', ')} (${x.gb.toFixed(1)} GB liberados).` : 'Não havia outro modelo para apagar.' });
}
function atualizarMenu() { montarMenu({ abrirRegistroMemoria, recarregar, abrirSite, abrirLocal, estadoVox: () => voxEstado, ligarVox, estadoIA: () => ia.estado().msg, ligarIA, abrirRegistroIA, tamanhoIA: () => ia.tamanho(), escolherTamanhoIA, apagarModelosIA, desligarVox }); }

// o que o estúdio baixa (o .zip com todos os criativos, vídeos soltos) vai direto para a pasta Downloads, sem a janela
// "Salvar como" — a leva inteira sai sozinha, mesmo com ninguém na frente do Mac. Nome repetido ganha (2), (3)…
function baixarSozinho(sessao) {
  sessao.on('will-download', (_e, item) => {
    const dir = app.getPath('downloads'), nome = item.getFilename() || 'criativos.zip';
    const ext = path.extname(nome), base = path.basename(nome, ext);
    let alvo = path.join(dir, nome);
    for (let k = 2; fs.existsSync(alvo) && k < 1000; k++) alvo = path.join(dir, `${base} (${k})${ext}`);
    item.setSavePath(alvo);
    item.once('done', (_ev, estado) => {
      if (estado !== 'completed') return;
      try { app.addRecentDocument(alvo); } catch {}
      if (process.platform === 'darwin' && app.dock) { try { app.dock.downloadFinished(alvo); } catch {} }
    });
  });
}
// uma cópia só do app: abrir de novo traz a janela que já está aberta (duas cópias = duas IAs locais na memória)
const unica = app.requestSingleInstanceLock();
if (!unica) app.quit();
else app.on('second-instance', () => { if (app.isReady()) janela(); });
app.whenReady().then(async () => {
  if (!unica) return;
  const { session } = require('electron'); baixarSozinho(session.defaultSession);
  atualizarMenu(); janela();
  // a janela primeiro; a IA local sobe 4 s depois (parada ela ocupa menos de 100 MB; o modelo só carrega ao analisar)
  setTimeout(() => { ia.iniciar().catch(() => {}); }, 4000);
  if (await voxVivo()) { voxEstado = 'VoxCPM: ligado (127.0.0.1:8765)'; atualizarMenu(); }
  else { voxEstado = voxInstalado() ? 'VoxCPM: desligado (liga sozinho quando você clonar uma voz)' : 'VoxCPM: não instalado (menu → Como instalar)'; atualizarMenu(); }
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (app.isReady() && !win) janela(); });
app.on('before-quit', () => { registro.parar(); if (vox) { try { vox.kill(); } catch {} } ia.parar(); });
