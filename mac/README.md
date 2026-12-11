# Estúdio de Criativos para Mac

O app abre o estúdio numa janela própria (mesmo site, mesmas chaves) e sobe no seu Mac o servidor do **VoxCPM2**
(código aberto, Apache-2.0) para clonar a sua voz sem servidor externo e sem créditos.

## Instalar o app (uma vez)

Precisa do Node.js (https://nodejs.org, versão LTS). No Terminal:

```bash
cd mac
npm install
npm run dist        # gera dist/Estudio de Criativos-1.0.0-arm64.dmg (e o .zip)
```

Abra o .dmg e arraste o app para Aplicativos. O arquivo se chama `Estudio de Criativos.app`, sem acento: o
Electron acha os processos auxiliares pelo nome do app, e com acento ele fechava logo ao abrir.

Como o app não é assinado pela Apple, o macOS diz que ele está "danificado". Rode uma vez no Terminal
(troque `/Applications` por `~/Downloads` se ele ainda estiver em Downloads):

```bash
xattr -cr "/Applications/Estudio de Criativos.app" && codesign --force --deep --sign - "/Applications/Estudio de Criativos.app" && echo PRONTO
```

A janela não tem barra de título: arraste pela barra do topo do estúdio (os três botões coloridos ficam à esquerda dela).

Para testar sem gerar o .dmg: `npm start`.

## VoxCPM no Mac (clonar a voz)

```bash
cd mac
bash instalar_voxcpm.sh
```

Precisa de Python 3.10–3.12 (`brew install python@3.11`). Baixa o PyTorch e o VoxCPM2 (~4 GB na primeira vez).
No Apple Silicon roda em Metal (MPS): um roteiro de 30 s leva cerca de 1 minuto num M-series. O app liga o
servidor sozinho ao abrir (menu Estúdio → VoxCPM mostra o estado). O estúdio, na Narração → "Criar roteiro e
gerar a voz" → motor **VoxCPM**, clona a voz do áudio enviado ou cria uma voz pela descrição.

Sem o app, o site também usa o VoxCPM se houver um servidor seu (GPU) com a API do Nano-vLLM-VoxCPM:
coloque `VOXCPM_URL` (e `VOXCPM_KEY`, se precisar) nas variáveis do projeto na Vercel.
