# Timeline do Estúdio de Criativos

Esta pasta é uma cópia do **FluxCut Studio** (editor de vídeo de código aberto, licença MIT — arquivo `LICENSE`
ao lado), usada como a timeline do Estúdio de Criativos.
Origem: https://github.com/janarmel23-gif/fluxcut-studio

O estúdio monta o projeto (takes, narração, legenda, selos e marcadores) em `js/ponte.js` e abre esta página numa
tela por cima dele. Os arquivos de vídeo e áudio são os mesmos que já estão abertos no estúdio: nada é copiado para
o armazenamento do navegador.

## O que foi mudado nesta cópia

Tudo o que é do estúdio fica em `js/estudio/` e `css/estudio.css`. Nos arquivos originais, cada mudança está
marcada com um comentário `Estúdio:`.

| Arquivo | Mudança |
| --- | --- |
| `js/estudio/midia.js` | Arquivos entregues pelo estúdio em memória. |
| `js/estudio/entrada.js` | Abre o projeto entregue, botão "← Estúdio", devolve o vídeo exportado. |
| `js/estudio/legenda.js` | Estilos de legenda "Estúdio · …": o desenho é feito pela mesma função do vídeo final do estúdio. Também o modo "cobrir com o fundo ao redor". |
| `js/estudio/quadros.js` | Quadro exato na exportação: anda quadro a quadro em vez de buscar cada um, espera de verdade e confere o carimbo de tempo de cada quadro. |
| `js/estudio/aquecer.js` | Prévia sem engasgar nos cortes: os próximos clipes já ficam abertos e parados no primeiro quadro. |
| `js/estudio/pt.js` | Textos da tela em português (o que não está na lista continua em inglês). |
| `js/core/storage.js` | `getMedia` procura primeiro nos arquivos entregues pelo estúdio. |
| `js/core/defs.js` | Estilos de legenda do estúdio na lista. |
| `js/engine/media.js` | Vídeo marcado `semAudio` não tem o som decodificado (os takes entram sem som). |
| `js/engine/renderer.js` | Legenda do estúdio; cobertura de letreiro com o fundo; na exportação usa a cópia do quadro exato e nunca a miniatura; na prévia aquece os próximos clipes. |
| `js/engine/export.js` | Quadro exato (`js/estudio/quadros.js`); o gravador de MP4 é o `vendor/mp4-muxer.mjs` do estúdio. |
| `js/main.js` | Liga os textos em português. |
| `js/ui/app.js` | Projeto do estúdio vem antes do último salvo; botão de voltar; taxa de 9 Mbps; o vídeo exportado volta ao estúdio; nome do arquivo mantém acentos. |
| `js/ui/common.js` | Rótulo do botão de cancelar nas confirmações. |
| `js/ui/inspector.js` | Modo "fundo ao redor" na cobertura de regiões. |
| `js/ui/pwa.js` | Não registra o service worker (a cópia é atualizada junto com o estúdio). |
| `js/ui/timeline.js` | O clipe de legenda mostra o texto na faixa. |
| `css/estudio.css` | Letras dos modelos servidas da pasta `fonts/` do estúdio; nomes de trilha por extenso. |
| `index.html` | Título, idioma, folha `css/estudio.css`, sem o manifesto de aplicativo. |
