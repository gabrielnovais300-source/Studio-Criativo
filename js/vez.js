// Revezamento entre a transcrição na placa de vídeo (Whisper Turbo por WebGPU) e a leitura de quadros de vídeo na
// página (quadro nítido para a IA, folhas de contato, leitor do navegador). As duas coisas disputam a placa de vídeo:
// quando rodam juntas, cada leitura de quadro fica esperando a placa terminar o Whisper e a página para de responder.
// Aqui elas se revezam: a transcrição espera as leituras em andamento acabarem, e as novas leituras esperam o pedaço
// de áudio da vez (alguns segundos). Leituras podem rodar juntas entre si. Só os pontos "folha" usam isto (nada
// aqui dentro chama outro revezamento), então não há como travar um esperando o outro.
let gpus = 0, gpuDesde = 0, leitores = 0, gpuEsperando = 0;
const fila = [];
const acordar = () => { for (const r of fila.splice(0)) r(); };
const esperar = () => new Promise(r => { fila.push(r); setTimeout(r, 300); }); // reconfere de tempos em tempos
// nunca espera mais que isto: se um pedaço da placa de vídeo demora (o primeiro carregamento do modelo), as leituras
// seguem juntas com ele em vez de cada uma esperar de novo
const LIMITE = 2500; // v86: espera curta (25 s por pedaço de áudio deixava a transcrição lenta com vídeos sendo analisados)
const placaOcupada = () => gpus > 0 && Date.now() - gpuDesde < LIMITE;
export const estado = () => ({ gpu: gpus > 0, leitores, gpuEsperando });
export async function lendoQuadros(fn) {
  const t0 = Date.now();
  while ((placaOcupada() || gpuEsperando) && Date.now() - t0 < LIMITE) await esperar();
  leitores++;
  try { return await fn(); } finally { leitores--; acordar(); }
}
export async function usandoGpu(fn) {
  gpuEsperando++;
  const t0 = Date.now();
  try { while ((gpus || leitores) && Date.now() - t0 < LIMITE) await esperar(); } finally { gpuEsperando--; }
  if (!gpus) gpuDesde = Date.now();
  gpus++;
  try { return await fn(); } finally { gpus--; acordar(); }
}
// a transcrição só reveza quando de fato usa a placa (Turbo no navegador); "sempre" é para testar o revezamento
export const revezar = (modelo) => modelo === 'turbo' || (typeof localStorage !== 'undefined' && (() => { try { return localStorage.getItem('estudio-vez-sempre') === '1'; } catch { return false; } })());
