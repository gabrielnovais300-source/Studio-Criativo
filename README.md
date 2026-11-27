# Estúdio de Criativos

Edita criativos de anúncio a partir da narração e dos vídeos crus, em 6 etapas: narração, legenda, vídeos e takes, seleção, sincronia e exportação. A transcrição (Whisper) e a gravação do MP4 rodam no próprio navegador (Chrome ou Edge no computador).

## Claude e ElevenLabs neste site

Sem chaves, o site funciona com o áudio enviado, a legenda transcrita no navegador e a seleção de takes pelas regras. Para ligar o Claude (descrição e seleção dos takes, revisão da legenda) e a geração de voz, adicione em **Vercel → Settings → Environment Variables** e faça um novo deploy:

| Variável | Para quê |
|---|---|
| `ACESSO` | Senha do estúdio. Obrigatória para liberar o Claude e o ElevenLabs, para ninguém usar as suas chaves pelo link. |
| `ANTHROPIC_API_KEY` | Chave da API do Claude (console.anthropic.com). O uso é cobrado na conta da API. |
| `ELEVENLABS_API_KEY` | Chave da API do ElevenLabs. |
| `CLAUDE_MODEL` (opcional) | Modelo do Claude. Padrão: `claude-sonnet-5-5`. |

A página pede a senha uma vez e guarda no navegador.
