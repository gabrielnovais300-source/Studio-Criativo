// 1.4.5: REGISTRO DE MEMÓRIA. Enquanto o estúdio trabalha, grava a cada 5 s quanto a página, a placa de vídeo e a IA local estão
// usando. Se o Mac travar ou reiniciar, a última linha diz o que estava pesado. Fica só neste Mac (pasta de dados do app), só com
// números: nada de roteiro, áudio ou vídeo. Cada linha vai na hora para o disco (senão some junto com a queda).
const fs = require('fs');
const path = require('path');
const LIMITE = 600e3; // ~600 KB: passou disso, o arquivo vira .antigo e começa outro

function criarRegistro(cfg) { // cfg.arquivo é lido na hora (a pasta do app só existe depois que ele abre)
  const { medir, cada = 5000 } = cfg;
  let relogio = null, medindo = false;
  const hora = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  function anotar(texto) {
    try {
      const arquivo = cfg.arquivo;
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      try { if (fs.statSync(arquivo).size > LIMITE) fs.renameSync(arquivo, arquivo + '.antigo'); } catch {}
      const f = fs.openSync(arquivo, 'a'); try { fs.writeSync(f, `${hora()}  ${texto}\n`); fs.fsyncSync(f); } finally { fs.closeSync(f); }
    } catch {}
  }
  async function linha() { if (medindo) return; medindo = true; try { anotar(await medir()); } catch {} finally { medindo = false; } }
  return {
    anotar,
    comecar() { if (relogio) return; anotar('--- o estúdio começou a trabalhar'); linha(); relogio = setInterval(linha, cada); if (relogio.unref) relogio.unref(); },
    parar(caiu = false) { if (!relogio) return; clearInterval(relogio); relogio = null; if (!caiu) anotar('--- terminou'); }, // sem "terminou" no fim = o Mac ou o app caiu no meio
  };
}
// A página caiu: abre de novo sozinho, mas não para sempre (3 quedas em 10 minutos = pergunta antes)
function criarFreio({ maximo = 2, janela = 600e3 } = {}) {
  let quedas = [];
  return { podeAbrir(agora = Date.now()) { quedas = quedas.filter(t => agora - t < janela); quedas.push(agora); return quedas.length <= maximo; } };
}
module.exports = { criarRegistro, criarFreio };
