# Estúdio de Criativos para Mac

O app abre o estúdio numa janela própria (mesmo site, mesmas chaves) e sobe no seu Mac o servidor do **VoxCPM2**
(código aberto, Apache-2.0) para clonar a sua voz sem servidor externo e sem créditos.

## Instalar o app (uma vez)

1. Dê dois cliques em `Estudio de Criativos.dmg` (feito para Apple Silicon: M1 a M4, como o MacBook Air M4).
2. Na janela que abre, arraste `Estudio de Criativos.app` para a pasta **Applications** (o atalho está ao lado).
3. O app não é assinado pela Apple, então o macOS diz que ele está "danificado" na primeira vez. Rode uma vez no
   Terminal (Aplicativos › Utilitários › Terminal), cole e aperte Enter:

```bash
xattr -cr "/Applications/Estudio de Criativos.app" && codesign --force --deep --sign - "/Applications/Estudio de Criativos.app" && echo PRONTO
```

Quando aparecer `PRONTO`, abra o app pela pasta Aplicativos ou pelo Launchpad. O nome não tem acento de propósito:
o Electron acha os processos auxiliares pelo nome do app, e com acento ele fechava logo ao abrir.

Para gerar o app a partir do código (precisa do Node.js LTS): `cd mac && npm install && npm run dist`
(sai em `dist/`; no Mac, `npm run dist` gera o .dmg). Para testar sem gerar: `npm start`.

## O que o app faz de diferente do site no Chrome

- A geração segue no mesmo ritmo com a janela atrás de outra ou minimizada (o Chrome desacelera abas escondidas).
- Enquanto o estúdio transcreve, analisa ou gera, o Mac não põe o app para dormir (App Nap).
- Até 8 GB de memória para a página (vídeos longos, 24 criativos na mesma sessão) — metade dos 16 GB do M4.
- Placa de vídeo do Mac para tudo: o Whisper Turbo e a IA do navegador rodam em WebGPU (Metal).
- O Whisper e a leitura dos quadros dos vídeos se revezam na placa de vídeo, então a janela não trava ao transcrever
  e separar os takes.
- Cada vídeo gerado (e o .zip, se houver) vai direto para a pasta Downloads, sem a janela
  "Salvar como". Se você escolher uma pasta de saída na Exportação, cada vídeo vai para ela assim que fica pronto.
- Clona a voz no próprio Mac com o VoxCPM (abaixo), sem créditos.

A janela não tem barra de título: arraste pela barra do topo do estúdio (os três botões coloridos ficam à esquerda dela).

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
