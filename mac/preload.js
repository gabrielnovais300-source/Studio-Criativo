// Roda antes da página: avisa o estúdio que ele está no app do Mac (libera o VoxCPM local em http://127.0.0.1:8765).
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('__estudioApp', { versao: process.versions.electron, mac: process.platform === 'darwin' });
