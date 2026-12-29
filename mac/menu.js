const { Menu, shell, app } = require('electron');
module.exports = function montarMenu({ recarregar, abrirSite, abrirLocal, estadoVox, ligarVox, estadoIA = () => 'IA local', ligarIA = () => {}, abrirRegistroIA = () => {}, tamanhoIA = () => 'leve', escolherTamanhoIA = () => {}, apagarModelosIA = () => {}, desligarVox = () => {}, abrirRegistroMemoria = () => {} }) {
  const tpl = [
    { label: app.name, submenu: [
      { role: 'about', label: 'Sobre o Estúdio de Criativos' }, { type: 'separator' },
      { label: 'Abrir o site do estúdio', click: abrirSite },
      { label: 'Abrir a versão local (sem internet; só o que não precisa de chave)', click: abrirLocal },
      { type: 'separator' },
      { label: 'IA local (análise dos takes)', submenu: [
        { label: estadoIA(), enabled: false, id: 'iaEstado' },
        { type: 'separator' },
        { label: 'Leve: Qwen3-VL 4B (~4 GB de memória, mais rápido)', type: 'radio', checked: tamanhoIA() === 'leve', click: () => escolherTamanhoIA('leve') },
        { label: 'Preciso: Qwen3-VL 8B (~7 GB de memória)', type: 'radio', checked: tamanhoIA() === 'preciso', click: () => escolherTamanhoIA('preciso') },
        { type: 'separator' },
        { label: 'Ligar de novo / baixar o modelo', click: ligarIA },
        { label: 'Apagar os outros modelos do disco…', click: apagarModelosIA },
        { label: 'Abrir o registro da IA local', click: abrirRegistroIA },
      ] },
      { label: 'VoxCPM (clonar a voz)', submenu: [
        { label: estadoVox(), enabled: false, id: 'voxEstado' },
        { label: 'Ligar o servidor VoxCPM agora', click: () => ligarVox() },
        { label: 'Desligar o VoxCPM (libera a memória)', click: desligarVox },
        { label: 'Como instalar o VoxCPM no Mac', click: () => shell.openExternal('https://github.com/OpenBMB/VoxCPM#installation') },
      ] },
      { label: 'Abrir o registro de memória', click: abrirRegistroMemoria },
      { type: 'separator' }, { role: 'hide', label: 'Ocultar' }, { role: 'hideOthers', label: 'Ocultar os outros' }, { type: 'separator' }, { role: 'quit', label: 'Sair' } ] },
    { label: 'Editar', submenu: [{ role: 'undo', label: 'Desfazer' }, { role: 'redo', label: 'Refazer' }, { type: 'separator' }, { role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' }, { role: 'selectAll', label: 'Selecionar tudo' }] },
    { label: 'Ver', submenu: [{ label: 'Recarregar', accelerator: 'CmdOrCtrl+R', click: recarregar }, { role: 'togglefullscreen', label: 'Tela cheia' }, { type: 'separator' }, { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { role: 'resetZoom', label: 'Tamanho normal' }, { type: 'separator' }, { role: 'toggleDevTools', label: 'Ferramentas do desenvolvedor' }] },
    { label: 'Janela', submenu: [{ role: 'minimize', label: 'Minimizar' }, { role: 'close', label: 'Fechar' }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
};
