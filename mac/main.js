// Estúdio de Criativos para Mac: abre o estúdio numa janela própria e sobe o servidor local do VoxCPM (se estiver
// instalado) para clonar a voz sem servidor externo. As chaves (Claude, ElevenLabs, Gemini) continuam no site.
const { app, BrowserWindow, dialog, shell, Menu, powerSaveBlocker, ipcMain } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');
const montarMenu = require('./menu.js');
const { criarIA } = require('./ia.js');

const SITE = process.env.ESTUDIO_URL || 'https://studio-criativo-zeta.vercel.app/app';

// ---- desempenho (Apple Silicon, ex.: MacBook Air M4 16 GB) ----
// a geração continua no mesmo ritmo com a janela atrás de outra ou minimizada (o Chrome desacelera abas escondidas)
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// mais memória para o JavaScript da página (vídeos longos, 24 criativos na mesma sessão): 8 GB dos 16
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');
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
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 640, title: 'Estúdio de Criativos', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 26, y: 42 },
    backgroundColor: '#f7f7f5',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  // página ocupada demais por um instante (vídeo grande): espera em silêncio, sem a janela "a página não responde"
  win.on('unresponsive', () => { console.warn('o estúdio está ocupado; esperando'); });
  win.webContents.on('did-finish-load', () => { win.webContents.insertCSS(CSS_APP).catch(() => {}); });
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
async function ligarVox() {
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
    if (/No module named|ModuleNotFoundError/.test(log)) { voxEstado = 'VoxCPM: não instalado (menu → Como instalar)'; dialog.showMessageBox({ message: 'O VoxCPM não está instalado neste Mac.', detail: 'Abra o Terminal e rode:\n\nbash "' + path.join(FORA, 'instalar_voxcpm.sh') + '"\n\nDepois, no menu do app: Estúdio → VoxCPM → Ligar o servidor.' }); }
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
ipcMain.handle('ollama:estado', () => ia.estado());
ipcMain.handle('ollama:pedir', (_e, { caminho, corpo, timeout } = {}) => ia.pedirDaPagina(String(caminho || ''), corpo ?? null, timeout));
function abrirRegistroIA() { const f = path.join(app.getPath('userData'), 'ia-local', 'ollama.log'); if (fs.existsSync(f)) shell.openPath(f); else dialog.showMessageBox({ message: 'Ainda não há registro da IA local.' }); }
function ligarIA() { const st = ia.estado(); (st.fase === 'erro' || st.fase === 'parado' ? ia.iniciar() : ia.garantirModelo()).catch(() => {}); }
function atualizarMenu() { montarMenu({ recarregar, abrirSite, abrirLocal, estadoVox: () => voxEstado, ligarVox, estadoIA: () => ia.estado().msg, ligarIA, abrirRegistroIA }); }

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
app.whenReady().then(async () => {
  const { session } = require('electron'); baixarSozinho(session.defaultSession);
  atualizarMenu(); janela();
  ia.iniciar().catch(() => {}); // sobe o Ollama do app e, na 1ª vez, baixa o modelo de análise
  if (await voxVivo()) { voxEstado = 'VoxCPM: ligado (127.0.0.1:8765)'; atualizarMenu(); }
  else ligarVox().catch(() => {});
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!win) janela(); });
app.on('before-quit', () => { if (vox) { try { vox.kill(); } catch {} } ia.parar(); });
