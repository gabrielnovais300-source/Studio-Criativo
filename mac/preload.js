// Roda antes da página: avisa o estúdio que ele está no app do Mac (libera o VoxCPM local em http://127.0.0.1:8765)
// e deixa a página dizer quando está trabalhando (o Mac não põe o app para dormir no meio da geração).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('__estudioApp', {
  versao: process.versions.electron, mac: process.platform === 'darwin',
  ocupado: (v) => ipcRenderer.send('ocupado', !!v),
});
