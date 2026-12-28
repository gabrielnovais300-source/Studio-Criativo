# Estúdio de Criativos

Edita criativos de anúncio a partir da narração e dos vídeos crus, em 6 etapas: narração, legenda, vídeos e takes, seleção, sincronia e exportação. A transcrição (Whisper) e a gravação do MP4 rodam no próprio navegador (Chrome ou Edge no computador).

## Timeline

Nas etapas Sincronia e Exportar, o botão **Abrir na timeline** abre o criativo num editor com trilhas (pasta `timeline/`): cada take, a narração, a legenda e os selos entram no mesmo quadro do vídeo final. O projeto é montado em `js/ponte.js`. A timeline é uma cópia do [FluxCut Studio](https://github.com/janarmel23-gif/fluxcut-studio) (licença MIT, em `timeline/LICENSE`); o que foi mudado nela está em `timeline/AVISO.md`.

## Escrita nos vídeos crus

Takes com legenda ou letreiro escrito na tela (chinês ou qualquer língua) ficam atrás dos takes parecidos sem escrita. Quando um deles é o único que mostra o que a fala pede, a escrita é apagada no próprio computador: `js/letras.js` separa as letras do fundo, `js/apagar.js` traz do próprio vídeo os pixels que aparecem limpos em outros quadros, e o resto é refeito pelo MI-GAN (licença MIT, em `models/apagador/LEIA.txt`), baixado uma vez.

## Claude e ElevenLabs neste site

Sem chaves, o site funciona com o áudio enviado, a legenda transcrita no navegador e a seleção de takes pelas regras. Para ligar o Claude (descrição e seleção dos takes, revisão da legenda) e a geração de voz, adicione em **Vercel → Settings → Environment Variables** e faça um novo deploy:

| Variável | Para quê |
|---|---|
| `ACESSO` | Senha do estúdio. Obrigatória para liberar o Claude e o ElevenLabs, para ninguém usar as suas chaves pelo link. |
| `ANTHROPIC_API_KEY` | Chave da API do Claude (console.anthropic.com). O uso é cobrado na conta da API. |
| `ELEVENLABS_API_KEY` | Chave da API do ElevenLabs. |
| `CLAUDE_MODEL` (opcional) | Modelo do Claude. Padrão: `claude-sonnet-5-5`. |

A página pede a senha uma vez e guarda no navegador.
