// Roda antes da página: avisa o estúdio que ele está no app do Mac (libera o VoxCPM local em http://127.0.0.1:8765
// e a IA local do app, o Ollama com o Qwen3-VL)
// e deixa a página dizer quando está trabalhando (o Mac não põe o app para dormir no meio da geração).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('__estudioApp', {
  versao: process.versions.electron, mac: process.platform === 'darwin', memoriaLimpa: true, // 1.4.3: o Ollama abre sem guardar cópia de cada folha
  ocupado: (v) => ipcRenderer.send('ocupado', !!v),
  // 1.4.4: as músicas do masculino e do feminino que vêm dentro do app
  musicas: { lista: () => ipcRenderer.invoke('musicas:lista'), ler: (caminho) => ipcRenderer.invoke('musicas:ler', String(caminho || '')) },
  // VoxCPM: o app liga na hora de clonar a voz (não fica carregado à toa)
  vox: { estado: () => ipcRenderer.invoke('vox:estado'), ligar: () => ipcRenderer.invoke('vox:ligar') },
  // IA local (Ollama que vem no app): estado (baixando o modelo, pronta…) e pedidos de análise sem CORS
  ollama: {
    estado: () => ipcRenderer.invoke('ollama:estado'),
    pedir: (caminho, corpo = null, timeout = 600000) => ipcRenderer.invoke('ollama:pedir', { caminho, corpo, timeout }),
    aoMudar: (cb) => { const f = (_e, st) => { try { cb(st); } catch {} }; ipcRenderer.on('ollama-estado', f); return () => ipcRenderer.removeListener('ollama-estado', f); },
  },
});
