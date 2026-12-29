# Estúdio de Criativos para Mac

O app abre o estúdio numa janela própria (mesmo site, mesmas chaves) e já traz a **IA local**: o Ollama (MIT) com o
modelo de visão Qwen3-VL 8B, que analisa os takes e confere cada take pela fala do narrador no próprio Mac, sem
chave e sem crédito. Também sobe o servidor do **VoxCPM2** (Apache-2.0) para clonar a sua voz sem servidor externo.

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

Para gerar o app a partir do código (precisa do Node.js LTS): `cd mac && npm install && npm run ollama && npm run dist`
(`npm run ollama` baixa o Ollama para Mac e deixa só a parte do Apple Silicon em `vendor/ollama`)
(sai em `dist/`; no Mac, `npm run dist` gera o .dmg). Para testar sem gerar: `npm start`.

## Versão 1.4.5

- Se a página cair por falta de memória, o app abre de novo sozinho e tira a IA local da memória (antes a janela ficava em branco). Três quedas em 10 minutos: ele pergunta antes.
- Registro de memória (menu › Abrir o registro de memória): enquanto o estúdio trabalha, anota a cada 5 s quanto a página, a placa de vídeo e a IA local usam. Só números, só neste Mac.

## Versão 1.4.4

- As músicas do masculino e do feminino podem vir dentro do app (`mac/musicas/Masculino` e `mac/musicas/Feminino`, fora do repositório). O estúdio guarda na biblioteca dele na 1ª vez que abre.

## Versão 1.4.3
- O Ollama abre sem guardar na memória uma cópia de cada folha analisada (`LLAMA_ARG_CACHE_RAM=0`). Antes eram ~140 MB
  por folha, até 8 GB, o que enchia um Mac de 16 GB no meio da análise.

## Versão 1.4.2

Corrige o aviso "Cannot create BrowserWindow before app is ready" (o macOS pedia a janela antes de o app terminar de abrir) e deixa uma cópia só do app aberta: abrir de novo traz a janela que já está aberta.

## IA local (versão 1.4.1, mais leve)

- O Ollama vem dentro do app e liga sozinho poucos segundos depois que a janela abre (e desliga quando você fecha
  o app). Parado, ele ocupa menos de 100 MB; o modelo só entra na memória quando o estúdio analisa os takes e sai
  1 minuto depois da última análise.
- Dois tamanhos, no menu Estudio de Criativos › IA local:
  Leve (Qwen3-VL 4B, ~3,3 GB no disco, ~4 GB de memória ao analisar) — o padrão nos Macs de 16 GB;
  Preciso (Qwen3-VL 8B, ~6,1 GB no disco, ~7 GB de memória ao analisar).
  O app baixa o tamanho escolhido na primeira vez. "Apagar os outros modelos do disco" libera o espaço do outro.
- O VoxCPM (clonar a voz) não liga mais ao abrir o app: liga sozinho quando você clona uma voz e dá para desligar
  pelo menu para liberar a memória.
- A página do estúdio usa no máximo 4 GB de memória (antes 8 GB).
- Quando o modelo fica pronto, o estúdio passa a usar a IA local para analisar o que cada take mostra e para
  conferir, take por take, qual opção mostra exatamente o que o narrador fala. Se você escolher outra IA em
  "Qual IA" (etapa Vídeos e takes), a sua escolha vale.
- Se você já tem o Ollama instalado e aberto, o app usa o seu (e baixa o modelo nele, se faltar).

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
